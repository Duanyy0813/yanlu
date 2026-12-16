# 言录 · 整体实现方案

> 面向 Windows 的本地会议发言记录与纪要桌面应用  
> 技术选型 · 模块划分 · 数据流 · 核心代码 · 阈值与依据 · 隐私边界 · 扩展点

## 1. 目标与约束

| 需求 | 实现 |
|---|---|
| 会议中实时发言记录 | 16 kHz 单声道音频流 → Silero VAD 切句 → 流式 Zipformer 逐帧出字；每 120 ms 推送 partial 字幕 |
| 发言人识别 | CAM++ 192 维声纹嵌入 + 在线锚点聚类；长句建簇、短句就近、声纹库匹配；支持改名 / 合并 / 登记声纹 |
| 语音转文字 | 全部本地：流式 Zipformer（实时）+ SenseVoice Small（句末离线重解码）+ CT-Transformer 标点 + 领域热词表 |
| 会末总结为文档 | 四阶段收尾：转写收尾 → 声纹校准 → 生成纪要（云端 LLM，可回退本地抽取）→ 整理文档并落盘；导出 Word / Markdown |
| 会话与历史 | 会议 JSON + 可选 WAV 保存在本地数据目录；侧边栏历史列表、重命名、删除、重新生成 |

已澄清的选择：**仅 Windows**；**本地语音识别 + 云端总结**；**自动按声纹区分发言人**（非人工标注）。

设计原则：

1. **本地优先**：音频与声纹推理全在本机 CPU，默认零网络请求；只有「生成纪要」这一步会把逐字稿文本发给用户配置的 LLM。
2. **失败可退化**：无 API Key、网络失败、LLM 返回不合法 JSON 时自动回退本地抽取式纪要，会议仍能产出一份可导出的文档。
3. **可纠正**：自动聚类的错误可以通过「改名 / 合并」在会议中或会后修正，修正后的说话人姓名会进入后续的摘要、行动项与导出。
4. **零构建前端**：界面为原生 HTML/CSS/JS，无打包器；Electron 只负责窗口、文件、系统声音与安全存储。

## 2. 技术选型

| 层 | 选型 | 版本 | 理由与备选 |
|---|---|---|---|
| 桌面壳 | Electron | 43.3.0 | Chromium 渲染 + Node 主进程，原生模块（onnxruntime）、文件对话框、系统声音采集（setDisplayMediaRequestHandler + loopback）、DPAPI 均可用；备选 Tauri（Rust 原生语音绑定生态弱）、.NET WPF（UI 成本高） |
| 语音推理 | sherpa-onnx-node + sherpa-onnx-win-x64 | 2.0.4 | 一个 Node 绑定覆盖 VAD / 流式 / 离线 / 标点 / 声纹；CPU int8 即可 4–8× 实时；纯 WASM 方案在 Electron 中性能和内存都更差 |
| VAD | Silero VAD int8 | onnx 0.6 MB | 轻量、中文会议切句稳；用 512 采样帧（32 ms）逐帧检测 |
| 实时 ASR | Streaming Zipformer (zh, int8) | 167 MB | 边说边出字，首字延迟亚秒级；贪心解码（greedy_search），modelType: zipformer2 |
| 离线精修 | SenseVoice Small int8 | 237 MB | 句末整段重解码，中文同音字显著改善，且自带语言识别；替换流式文本后进入纪要 |
| 标点 | CT-Transformer zh-en int8 | 299 MB | 恢复逗号、句号、问号；若模型缺失自动跳过不影响主流程 |
| 声纹 | 3D-Speaker CAM++ zh-en | 28 MB | 192 维 embedding，对中文说话人区分度好；推理时 compute(stream, false) 绕过 external buffer 限制 |
| 纪要 LLM | DeepSeek deepseek-chat（OpenAI 兼容） | — | 中文会议纪要质量好、价格低；请求形状 POST {baseUrl}/chat/completions，可换通义 / Kimi / Ollama 等；response_format: json_object |
| 文档 | docx | 8.5.0 | 纯 JS 生成原生 .docx，可控制表格、颜色、页眉页码；Markdown 手写模板 |
| 数据 | JSON 文件 + WAV | — | 零外部依赖，便于备份/审计；单会议一个目录，删除即删干净 |
| 界面 | 原生 HTML / CSS / JS | — | 无构建步骤、启动快、易审计；CSP 限制脚本来源；8 色发言人色板 |
| 密钥 | Electron safeStorage | — | Windows 上走 DPAPI 加密，enc:base64 存 settings.json；不可用时回退明文并在设置页提示 |

## 3. 总体架构

```mermaid
flowchart LR
  subgraph Renderer["渲染进程 · Chromium"]
    UI["app.js 视图/路由/状态<br/>index.html + styles.css"]
    CAP["音频采集<br/>getUserMedia / loopback<br/>AudioContext 4096 → 16 kHz"]
  end
  subgraph Preload["preload.js · contextBridge"]
    API["window.yanlu 白名单 API<br/>invoke + onEvent + sendAudio"]
  end
  subgraph Main["主进程 · Node"]
    M["main.js<br/>窗口 / 菜单 / IPC / 会话 / 导出"]
    RS["RealtimeSession<br/>VAD → 流式字幕 → 离线精修 → 声纹 → 轮次"]
    ST["SpeakerTracker<br/>锚点在线聚类 + 声纹库"]
    SM["summary.js<br/>云端 LLM / 本地抽取"]
    EX["export.js<br/>docx / Markdown"]
    DB["storage.js<br/>meetings / voices / settings"]
  end
  subgraph Local["本地模型 · CPU int8（~732 MB）"]
    VAD["Silero VAD"]
    ON["Zipformer 流式"]
    OFF["SenseVoice 离线 + CT 标点"]
    SPK["CAM++ 声纹"]
  end
  NET["云端 LLM（可选）<br/>OpenAI 兼容"]
  UI --> API --> M
  CAP -->|"Float32Array 16 kHz"| API
  M --> RS
  RS --> VAD & ON & OFF & SPK
  RS --> ST
  RS --> SM
  M --> EX & DB
  SM -.->|"仅文本（逐字稿）"| NET
  SM -.->|"失败/无 Key 回退"| SM
  DB -->|"meeting.json + audio.wav"| UI
```

### 进程职责与边界

- **渲染进程**：只做展示与采集。不能 require，通过 window.yanlu 的 20 余个方法与主进程通信；收到 session:event 后更新 S 状态并局部重绘。
- **preload**：contextBridge.exposeInMainWorld，每个 IPC 通道对应一个具名方法，绝不暴露 ipcRenderer 本身；订阅返回取消函数。
- **主进程**：窗口、菜单、单实例、文件读写、模型加载、会话状态机、导出对话框、DPAPI。模型仅在首次需要时惰性加载（SpeechEngine.get*），启动快。

## 4. 模块划分

```text
src/
├─ main/
│  ├─ main.js                  应用入口：生命周期、窗口、菜单、IPC（25 个 handler）、startSession / stopSession / runImportedAudio
│  └─ core/
│     ├─ engine.js             SpeechEngine：模型路径、惰性加载、识别、标点、声纹、VAD、热词表
│     ├─ session.js            RealtimeSession：整条实时管线与会末四阶段状态机
│     ├─ speaker-tracker.js    SpeakerTracker：声纹归一化余弦、在线聚类、改名、合并、声纹库匹配
│     ├─ summary.js            generateSummary：Prompt、LLM 调用、JSON 解析归一化、localSummary 兜底
│     ├─ export.js             toMarkdown / buildDocx / safeFileName
│     ├─ storage.js            Storage：会议、WAV、设置（深合并）、声纹库
│     └─ wav.js                parseWav / resample / writeWav
├─ preload/preload.js          window.yanlu 白名单 API + 事件订阅
└─ renderer/
   ├─ index.html               shell + CSP
    ├─ styles.css               暖纸 / 墨绿设计系统（437 行）
   ├─ app.js                   SPA：home / recording / processing / meeting / voices / settings
   └─ mock.js                  浏览器预览 Mock（无 window.yanlu 时启用）
```

辅助：scripts/setup.js 下载/校验模型；scripts/package.js 生成便携版；scripts/start.js 定位 Electron 并清 ELECTRON_RUN_AS_NODE；tests/ 三层测试。

## 5. 数据流与状态机

### 5.1 录制 → 收尾

```mermaid
sequenceDiagram
  participant U as 用户
  participant R as Renderer
  participant M as main.js
  participant S as RealtimeSession
  participant E as SpeechEngine
  participant T as SpeakerTracker
  U->>R: 开始录音（麦克风 / 系统声音 / 导入 WAV）
  R->>M: yanlu.startSession({title, source})
  M->>S: new RealtimeSession({engine, llm, settings, handlers})
  loop 每 ~100–200 ms
    R->>M: session:audio (Float32Array 16 kHz)
    M->>S: feed(samples)
    S->>E: vad.acceptWaveform(512) → 语音段
    S->>E: online.acceptWaveform → decode → partial
    S-->>R: partial（即时字幕，带 gen、startMs）/ level（波形）
    S->>E: recognize(seg) + embed(seg)  [异步队列]
    S->>T: addSegment({embedding, duration})
    S-->>R: live {turns, speakers, segments, reason, gen?, durationMs}
  end
  U->>R: 结束会议
  R->>M: yanlu.stopSession()
  M->>S: stop() → _finalize()
  S-->>R: stage×4（finalize → diarize → summarize → export）
  S->>M: handlers.save(meeting, audio)
  S-->>R: done {meeting}（status: ready）
```

### 5.2 会议对象（meeting.json）

```jsonc
{
  "id": "mtg_…", "title": "12月16日 会议", "isSample": false,
  "startedAt": "ISO", "endedAt": "ISO", "durationMs": 127836,
  "source": "mic | system | import | demo", "status": "recording | processing | ready",
  "speakers": [{ "id": "spk_1", "name": "发言人 1", "color": "#C2603F",
                 "origin": "auto | library", "libraryId": null,
                 "weightMs": 41000, "segmentCount": 11, "firstMs": 5200, "centroid": [192 维] }],
  "turns": [{ "id": "turn_3", "speakerId": "spk_1", "startMs": 16250, "endMs": 22300,
              "text": "本地的流式识别基本是准实时的…", "segIds": [3] }],
  "summary": { "abstract": "…", "keyPoints": [], "decisions": [],
               "actionItems": [{ "id": "a1", "task": "…", "owner": "发言人 2", "due": "下周一", "status": "待办" }],
               "followUps": [], "generatedAt": "ISO", "source": "llm | local" },
  "summaryError": null, "createdAt": "ISO", "updatedAt": "ISO"
}
```

speakers[].centroid 只落盘在本机会议 JSON 中；转发到渲染层前由 publicMeeting() / attachSession() 剥离（体积与隐私）。

渲染层 S 状态：{ view, settings, info, meetings, meeting, voices, rec, proc, transcriptOpen, busy }。home / meeting / voices / settings / processing 等视图由 setView(v) → render() 重绘；**录制页只在进入时全量渲染一次**，之后 partial / live / level 事件走增量函数 paintRecording()，不再整页 innerHTML 重建（v1.0.4，见 §6.6）。所有点击用 document 级事件委托 [data-act] 分发。

### 5.3 事件协议（主 → 渲染）

| type | 触发 | 载荷 |
|---|---|---|
| partial | 流式识别有变化（≥120 ms） | {meetingId, text, startMs, gen} — gen 是当前句的代次，startMs 锚定句首 |
| live | 新句完成 + 声纹归簇 / 改名 / 合并 | {meetingId, turns, speakers, segments, reason: "segment" / "rename" / "merge", gen?, durationMs} — turns 是按发言人归并后的轮次（纪要/导出用）；segments 是按 VAD 段的稳定列表 {id, speakerId, startMs, endMs, text}（录制页逐段显示用）；gen 仅 segment 时携带 |
| level | 每 100 ms | 0–1 的峰值电平（驱动波形） |
| stage | 会末四步 | {id: finalize|diarize|summarize|export, label, state: active|done, …} |
| done | 收尾完成 | {meeting} |
| error | 单句识别失败 / 收尾失败 | {message} |
| import-progress | 导入 WAV 模拟 | {index, total, percent} |
| menu | 应用菜单「开始录音」 | {action:'record'} |

**v1.0.4 录制页显示不变量**：一个 VAD 段 = 一个稳定行（data-row=段 id）；partial 只对应唯一灰色预览节点 #rec-partial；live 到达时只把「同一 gen」的预览原地转正，旧行不重建、不重排。上一句的离线解码可能晚于下一句 partial 到达：前端比较 gen，迟到的 live 只更新/转正它自己那一代的行，不会清掉下一句的预览。最终会议对象仍只保存归并后的 turns，segments 仅存在于 live 事件与 UI 状态。

## 6. 核心实现

### 6.1 实时管线：VAD 切句 + 流式字幕 + 句末异步精修（session.js:53-126）

feed(samples) 是全链路入口：每 512 采样（32 ms）一帧，同时喂 VAD 与流式识别器；VAD 检出句尾后重置流式流（下一句从头开始字幕），并把语音段推入串行 Promise 队列做离线重解码与声纹（不阻塞主线程事件循环）。

```js
// src/main/core/session.js:53-77（节选）
feed(samples) {
  this.audio.push(samples.slice());
  this.totalSamples += samples.length;
  for (let i = 0; i < samples.length; i += FRAME) {
    const fr = samples.subarray(i, Math.min(i + FRAME, samples.length));
    this.vad.acceptWaveform(fr);
    this._drainVad();                                  // VAD 出段 → 重置流式流 → 入队精修
    this.stream.acceptWaveform({ samples: fr, sampleRate: 16000 });
    while (this.online.isReady(this.stream)) this.online.decode(this.stream);
  }
  if (now - this.lastPartialAt > 120) this._emitPartial();  // 节流推送 partial
}

// session.js:83-95  VAD 出段
_drainVad() {
  while (!this.vad.isEmpty()) {
    const seg = this.vad.front(false);        // false：外部缓冲禁用，必须拷贝
    this.vad.pop();
    const samples = new Float32Array(seg.samples);
    try { this.online.reset(this.stream); } catch (e) {}  // 句尾：字幕流清零
    this.queue = this.queue.then(() => this._processSegment({ id, startMs, durationMs, samples }))
                          .catch((e) => this.emit('error', e));
  }
}
```

**关键设计**：

- **两级识别**：流式结果只用于「即时字幕」；落库的每句文本来自 engine.recognize(samples)（SenseVoice 整段重解码 + 热词 + 标点）。e2e 里流式「流失识别 / 准时时 / 沃尔特文档」经离线精修后成为「流式识别 / 准实时 / Word 文档」。
- **句子级串行队列**：this.queue = this.queue.then(...) 保证声纹簇更新顺序 = 语音时间顺序，避免并发乱序破坏在线聚类；stop() 里 await this.queue 等全部句处理完再收尾。
- **延迟**：真实语料上 partial 首次在语音开始后约 0.5–1 s 出现；整场 128 s 音频离线推理 + 聚类 + 纪要（本地）总耗时约 16–32 s（≈4–8× 实时，随 CPU 负载波动）。
- **参数**（storage.defaultSettings.vad，可在设置页调）：threshold 0.5、minSilenceDuration **0.25 s**、minSpeechDuration 0.25 s、maxSpeechDuration 20 s、windowSize 512。短静音会被合并，避免把一句拆碎；minSpeech 0.25 s 可抓住「好的」这类短应答。此默认值经真实会议音频调参得到 —— 0.45 s 会把不同人的话并进 20 s 长段，0.45 → 0.25 后覆盖 78.6% → 95.9%（见 docs/real-meeting-test.md §5）。
- **VAD 段 → 发言轮次**（_rebuildTurns, session.js:134-154）：相邻段同发言人、间隔 ≤ 2 s 且合并后 ≤ 45 s 时用 joinText 合并为一条 turn。两个常量：MERGE_GAP_MS = 2000、MERGE_MAX_MS = 45000。

```js
// session.js:142 合并条件
if (last && speakerId && last.speakerId === speakerId &&
    s.startMs - last.endMs <= MERGE_GAP_MS && s.endMs - last.startMs <= MERGE_MAX_MS) {
  last.text = joinText(last.text, s.text);   // 短文直连，长文加「，」
  last.endMs = s.endMs; last.segIds.push(s.id);
} else { last = { id: 'turn_' + s.id, speakerId, startMs: s.startMs, endMs: s.endMs, text: s.text, segIds: [s.id] }; turns.push(last); }
```

### 6.2 声纹发言人：长句锚点 + 短句就近 + 声纹库（speaker-tracker.js）

算法（addSegment, speaker-tracker.js:76-116）：

1. 每段 embedding 先 L2 归一化（余弦 = 点积）。
2. **长句（≥ 1.5 s）**：与已有「种子簇」比余弦；最高相似度 ≥ seedThreshold (0.62) → 归入并按时长加权更新质心；否则**新建簇**（第一句长句成为锚点）。
3. **短句（< 1.5 s）**：只在已有种子簇中找最近的，相似度 ≥ assignThreshold (0.45) 才分配；不更新质心（防止「好的」「对」把质心拉偏）；暂未命中则进 pending。
4. **收尾**（finalize，:137）：仍悬空的短句归入最近簇（置信度 ≤ 0.5，weak 标记），保证不丢文本。
5. **声纹库**：若构造时传入 library（已登记发言人 centroid），它们作为 origin:"library" 的种子簇参与匹配，阈值 libraryThreshold (0.60)；命中即沿用登记姓名与颜色。
6. **人工纠正**：renameSpeaker(id, name)；mergeSpeakers(source, target) 把源簇的 segmentIds 迁到目标簇，质心按时长加权平均（speaker-tracker.js:177）。

```js
// speaker-tracker.js:90-107（长句锚点）
if ((seg.duration || 0) >= this.minSeedDuration && emb) {
  const { cluster, sim } = this._bestCluster(emb, seeded);
  if (cluster && sim >= this._thresholdFor(cluster, true)) {
    const r = this._addSegment(cluster, seg, sim); this._assignPending(); return { ...r, created: false };
  }
  const clusterNew = { id: 'spk_' + (this.nextAuto++), name: '', color: COLORS[(this.colorCursor++) % COLORS.length],
    centroid: normalize(emb), weight: 0, seed: true, origin: 'auto', segmentIds: [] };
  const r = this._addSegment(clusterNew, seg, 1); this.clusters.push(clusterNew); this._assignPending();
  return { ...r, created: true };
}
// 短句只找最近锚点，不新建、不更新质心
const { cluster, sim } = this._bestCluster(emb, seeded);
if (cluster && sim >= this._thresholdFor(cluster, false)) return this._addSegment(cluster, seg, sim);
this.pending.push(seg);
```

**阈值怎么来的**（test-fixtures/speaker-probe.json：14 句 TTS 会议、3 位说话人、26 个 VAD 段，带人工真值标签）：

| 方案 | 阈值 | 簇数 | 段归属正确 |
|---|---|---|---|
| 朴素贪心（所有段都参与建簇/更新） | 0.50 / 0.55 | 3 | 23/26（Z 混入 Y） |
| 朴素贪心 | 0.60–0.68 | 5 | 26/26（但 X、Y 各分裂） |
| **锚点方案（现用）** | **0.62 / 0.45** | **3** | **26/26** |
| 已登记声纹库最近邻 | ≥ 0.60 | 3 | 26/26（最低相似度 0.61） |

选 0.62 作为「建新簇」阈值：低于它容易把两位男声（Yunxi / Xiaoyi 近似）并簇，高于它同一人会被拆成两簇；0.45 给短句宽容分配，再用 1.5 s 锚点约束质心（真实会议调参值）。阈值全部在设置页可调（speaker.seedThreshold 等），也随每次会议落盘。

### 6.3 会末四阶段与纪要（session.js:184-233 + summary.js）

_finalize()：vad.flush() → _drainVad() → await queue → tracker.finalize() → 重建 turns → status: processing → 依次 emit stage：

1. finalize 转写收尾：冲刷 VAD 尾巴，等待所有离线精修完成；
2. diarize 声纹校准：悬空短句归簇，重算每位发言人的轮次/时长/占比；
3. summarize 生成纪要：generateSummary(meeting, llm, {forceLocal})；
4. export 整理文档：handlers.save(meeting, audio) 落盘（纪要 + WAV），完成后置 status: ready 并 emit done。

**云端 LLM 路径**（summary.js:194-246）：

- useLLM = llm.apiKey && !forceLocal；POST {baseUrl}/chat/completions，Authorization: Bearer，body：{model, messages:[{role:'system',…},{role:'user', prompt}], temperature:0.2, response_format:{type:'json_object'}}；超时 60 s。
- Prompt（buildPrompt, summary.js:20-42）显式约束「只依据逐字稿、不编造」「行动项 owner 必须从发言人姓名中选择，没有明确负责人填『未指定』」「due 原文没有则空」「只输出 JSON」。输入为带时间戳的 [mm:ss] 姓名：文本 逐字稿，**不含音频、不含声纹**。
- 解析：parseJsonLoose（去 json 围栏、取首 { 到末 }、容错），再 normalizeSummary 归一化：字段补空数组、actionItems 补 id（a1…）/ status: '待办'、source: 'llm'。
- 任何异常（无 Key、HTTP 非 2xx、超时、JSON 不合法）→ 捕获并回退 localSummary，summaryError 记录中文原因，界面显示「本地整理」徽标。

```js
// summary.js:226-246（节选）
async function generateSummary(meeting, llm, { fetchImpl = fetch, forceLocal = false, onStage } = {}) {
  const useLLM = !!(llm && llm.apiKey && !forceLocal);
  if (useLLM) {
    try {
      const raw = await callLLM(meeting, llm, fetchImpl);
      return { summary: normalizeSummary(parseJsonLoose(raw), meeting, 'llm'), error: null };
    } catch (e) {
      return { summary: { ...localSummary(meeting), source: 'local' }, error: '云端纪要失败，已使用本地整理：' + e.message };
    }
  }
  return { summary: localSummary(meeting), error: forceLocal ? null : '未配置 API Key，已使用本地整理。' };
}
```

**本地抽取式兜底**（localSummary, summary.js:82-180）：不依赖任何模型或网络。摘要取开场 + 结论句；要点取有效陈述句（去语气词、限长）；决议从「第一/第二/第三，…」或「确认…」拆句并去掉序号前缀；行动项识别「我来 / 我负责 / 我会 / 下周…」等承诺句，负责人取该句发言人，截止时间正则抓「下周一 / 周二之前 / 下个迭代」；「待跟进」取疑问句与未决话题。这是「永不空手」的保底，不是 LLM 的替代品。

### 6.4 文档导出（export.js）

- toMarkdown(meeting)（:21-58）：# 标题 → 元信息表 → ## 摘要 / ## 要点 / ## 决议 / ## 行动项（pipe 表格：任务 | 负责人 | 截止 | 状态）→ ## 待跟进 → ## 逐字稿（[mm:ss] 姓名 分块）。escapeMd 转义 |。
- buildDocx(meeting)（:69-116）：docx 8.5.0 Document，A4，页边距 900 twips；品牌墨绿 #2F6F5E、正文 #1F2A2A、次要 #6E7B78、微软雅黑；标题 36pt 粗体；元信息表；摘要段落首行缩进；要点/决议带圆点；行动项 4 列表格（表头深绿底白字、斑马纹、负责人列 1200 twips）；逐字稿按发言人着色；页眉「言录 · 会议纪要」+ 页脚页码（PAGE 字段）。
- 文件命名 safeFileName：非法字符 \ / : * ? " < > | 换空格、trim、截 60 字，空则「会议纪要」。
- 落盘：默认写 数据目录/exports/<meetingId>/<标题>.docx|md；「另存为」由主进程 dialog.showSaveDialog 选择位置。

### 6.5 存储、IPC 与安全

**数据目录**（main.js:24，%APPDATA%\言录\data，可用 YANLU_DATA_DIR 覆盖）：

```text
data/
├─ meetings/<id>/meeting.json     会议 + 逐字稿 + 纪要 + 声纹质心
├─ meetings/<id>/audio.wav        16 kHz mono PCM16（settings.recording.saveAudio）
├─ exports/<id>/<标题>.docx|md    导出默认位置
├─ settings.json                  LLM / 录音 / 声纹 / VAD / UI 设置（API Key 为 enc:…）
└─ voices.json                    声纹库 [{id, name, centroid[192], weightMs, samples, meetingId, speakerId}]
```

**IPC 分域（25 个 ipcMain.handle，main.js:192 起；另 1 个 ipcMain.on(session:audio)）**

| 域 | 通道 |
|---|---|
| app | app:info, app:openPath |
| 设置 | settings:get, settings:save, settings:testLLM |
| 会议 | meetings:list/get/delete/patch/renameSpeaker/regenerateSummary/export/showInFolder |
| 声纹库 | voices:list/register/remove/rename |
| 会话 | session:start/stop/cancel/rename/merge；session:audio（ipcRenderer.send，不等待）；session:event（主→渲染） |
| 其他 | audio:import, demo:run, demo:reset |

**安全**：

- BrowserWindow：contextIsolation: true、nodeIntegration: false、sandbox: false（preload 需 require）、webSecurity 默认开。
- index.html CSP：default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: mediastream:。
- API Key：settings:save 时若 llm.apiKey 非空 → safeStorage.encryptString → 'enc:' + base64；回读给渲染层时 decKey 解密（设置页可显示/隐藏）；给引擎时用解密后的 key。safeStorage.isEncryptionAvailable() 为假时退化为明文并在设置页提示。
- 密钥不写入会议 JSON；publicMeeting() 在发给渲染层前剔除 speakers[].centroid。
- webContents.setWindowOpenHandler 拒绝新窗口；外链用 shell.openPath（仅本地路径）。
- 单实例锁（app.requestSingleInstanceLock()），二次启动聚焦已有窗口。

### 6.6 渲染层（app.js 1195 行 / styles.css 437 行）

六个视图：

| 视图 | 内容 |
|---|---|
| home | 印章 Logo + 主张 + 三张入口卡（开始录音 / 导入音频 / 载入示例会议）+「如何使用」三步 |
| recording | 计时徽标、46 根波形条（level 驱动）、实时字幕（唯一的灰色预览 #rec-partial + 已完成 segments 稳定行）、右侧发言人色卡（占比条、时长、改名/合并）。**v1.0.4 起只做增量更新**：已上屏行节点只复用；预览原地转正；计时、侧栏、计数局部刷新；靠底才自动滚动 |
| processing | 四步清单：转写收尾 → 声纹校准 → 生成纪要 → 整理文档，stage 事件驱动 done/active；展示统计与「正在整理」动效 |
| meeting | 报告式纪要：摘要、要点、决议、行动项表（负责人头像、截止、可循环切换状态）、待跟进、可折叠逐字稿；右栏参会成员、会议信息、导出按钮、重新生成、登记声纹 |
| voices | 声纹库卡片（头像、姓名、样本数、时长），改名 / 删除 / 查看相关会议；空状态引导 |
| settings | 大模型（Base URL、模型、API Key 显示隐藏、测试连接）、总结策略（强制本地）、声纹阈值、VAD 切句、数据/模型目录、示例会议重置 |

音频采集（`startCapture`，v1.0.3）：**麦克风**走 `getUserMedia`（约束 `channelCount:1`、`echoCancellation`、`noiseSuppression`、`autoGainControl`；指定设备时加 `deviceId:{exact}`；遇到 Overconstrained/NotFound/NotReadable/TypeError 自动回退默认或 `{audio:true}`，权限被拒 NotAllowed 不重试）。**系统声音**不再从 preload 调用，而是在渲染层主世界直接 `navigator.mediaDevices.getDisplayMedia({video:false, audio:true})`；主进程 `setDisplayMediaRequestHandler` 仅返回 `{audio:"loopback"}`，只有请求视频时才 `desktopCapturer.getSources`，因此不采集屏幕画面。原因：① v1.0.2 用 `video:true` 在真实桌面报 `NotReadableError: Could not start video source`，又被统一文案误报成「没有录音权限」；② `MediaStream` 经 contextBridge 返回会变成普通对象（`getAudioTracks is not a function`）。主进程另有 `setPermissionRequestHandler/setPermissionCheckHandler`（只允许本应用窗口的 `media`/`audioCapture`/`display-capture`/`speaker-selection`）、`media:status` IPC（`systemPreferences.getMediaAccessStatus`）；渲染层按 `DOMException.name` 给出可操作的中文错误文案，新建会议弹窗枚举 `audioinput` 设备供选择。采集链路：`MediaStream` → `AudioContext` → `ScriptProcessorNode(4096)`（兼容性最好）→ `Downsampler` 线性插值到 16 kHz → `window.yanlu.sendAudio(Float32Array)`；日志 `[yanlu] audio-inputs` / `permission-request` / `display-media request` / `capture-started` / `capture-failed` 由主进程 `console-message` 汇入 `yanlu.log`。导入 WAV 则由主进程按 3200 采样 / 55 ms 节流喂入 RealtimeSession，以约 3.6× 实时速度回放，便于验证与演示。

**浏览器预览**：mock.js 在 window.yanlu 不存在时注入同名 Mock（内嵌示例会议与声纹库、脚本化录音四阶段、脚本化导入）；?view=meeting|recording|processing|voices|settings|home 可直接打开指定页面，&step=2 可固定整理进度——用于在真实 Chromium（Edge）里对界面截图，见 tests/preview-server.js。

**v1.0.4 增量渲染（为什么文字不再抖）**：

- 旧实现：handleEvent 每收到 partial（约 120 ms 一次）或 live 就 setView / render，重建整页 innerHTML；每行 .turn 带 fadeUp 入场动画。于是已经显示的旧行也被销毁重挂、重播淡入上浮，滚动被重置，看起来就是文字抖动/重排。
- 数据结构：S.rec 增加 rows（来自 live.segments）、partial、partialGen、partialStartMs；最终 turns 仍照常保留。行 HTML：.turn data-row="段 id" 内含头像/姓名/时间/文本；预览是 .turn.partial#rec-partial；变量 rowSpeaker(r,id)、turnRowHTML、partialRowHTML、turnsHTML。
- paintTranscript(tr, r)：按 data-row 复用已有节点（缺失才 createTurnRow），移除过期节点，新行插在 #rec-partial 之前；若同一代预览 p 存在且有新段完成，则把 p **原地** removeClass("partial")、removeAttribute("id")、addClass("settled") 并用 final 文本 applyTurnRow——节点身份不变，所以不重播动画、不换位置。之后按需创建/更新/移除下一个预览。
- applyTurnRow(el,t,r) 只在字段变化时写 DOM（头像色/姓名/时长/时间/文本）；setRecClock(ms) 只改 #rec-clock.firstChild.nodeValue；paintSpeakerSidebar(r) 按 data-spk 复用 .spk-row，就地更新姓名、头像、占比条与时长（缺则创建，多余则删除）；paintRecordingCounts(r) 更新已识别句数/发言人数；rename/merge 回调拿到 segments 后只调 paintRecording()，不退出录音页。
- partial 事件：更新 S.rec.partial 与 partialGen（ev.gen）、partialStartMs（ev.startMs；同一句只锚定一次，句首时间不再随每次返回跳动）；paintRecording(true) 只更新预览文本。
- live 事件：更新 turns / speakers / rows；若 reason 为 rename/merge 则保留预览；否则当 ev.gen == null 或等于当前 partialGen 时清空预览与 partialStartMs。乱序 gen：若 partial 已进入下一代，迟到的上一代 live 不会清掉当前预览，新段仍按 startMs 插到正确位置。
- CSS：.transcript 关闭 scroll-behavior:smooth 与 overflow-anchor；.turn.partial .turn-text 灰色 #8A938C、常规字形，.turn-name / .turn-time 同步降低对比；.turn-text/color、.turn-avatar/background-color、.turn-name/color 用 .3–.35s 过渡；.turn.settled .turn-text 用 settleInk（仅颜色从灰过渡到墨色）——不改变布局，所以不跳动。
- 滚动：paintRecording 先算 nearBottom = scrollHeight - scrollTop - clientHeight < 140，只有本来就在底部时才跟到最新；用户向上回看时不打扰。
- 回归测试：tests/renderer-smoke.js 第 9 节 18 项断言（节点引用不变、时间不跳、预览原地增长、gen 乱序、rename 局部更新、CSS 规则、无 JS 错误），详见 §7。

## 7. 验证结果

| 测试 | 内容 | 结果 |
|---|---|---|
| `tests/unit.js` | WAV 读写/重采样、26 段声纹聚类与声纹库匹配、改名/合并、本地纪要、Markdown/docx、存储 | **33/33 通过** |
| `tests/e2e-demo.js` | 真实模型跑 127.8 s 三人会议语料（meeting-demo.wav），全链路：VAD → 流式 → 离线精修 → 声纹 → 纪要 → 导出 | **3 人 / 14 轮次 / 26 段归属 26/26 正确**；本地纪要 4 决议 + 4 行动项；feed ≈16–32 s；生成 test-fixtures/e2e-out/{meeting.json,meeting.md,会议纪要.docx} |
| `tests/renderer-smoke.js` | jsdom 加载真实 app.js + mock.js | **52/52 通过**（原 27 项 + v1.0.3 的 7 项弹窗回归 + v1.0.4 新增 18 项录制页转写稳定性） |
| `tests/startup-smoke.js` | mock Electron 加载真实 main.js：whenReady → 建窗口 → IPC → demo → 导出 | **19/19 通过**（28 个 IPC handler，version 1.0.4） |
| `tests/e2e-real.js` | 真实公开会议音频 AISHELL-4 test `L_R004S03C01` 0–180 s | **3 位主要发言人正确分开，4 簇 / 13 轮 / 29 段，覆盖 95.9%，近似 DER 8.2%**；详见 docs/real-meeting-test.md |
| 界面截图 | Edge 打开 preview-server.js 真实 Chromium 渲染 | docs/screenshots/00…07，2560×1380 |
| 真实桌面启动（v1.0.2） | 资源管理器启动 → SmartScreen 点「运行」→ 主窗口；带旧 marker 第二次再启动 | 成功；docs/screenshots/10–12，docs/evidence/ |
| **真实桌面录音（v1.0.3）** | 新建会议弹窗 + 麦克风设备列表；系统声音回环录音；麦克风采集启动；设置页权限状态 | **系统声音：录音页 + 波形 + 实时字幕成功**（00:02）；麦克风：两种设备均成功启动采集、`permission-request` 允许、无权限报错，但本机未拾到声学信号；docs/screenshots/13–19，docs/evidence/yanlu-v1.0.3.log |
| **真实桌面录制（v1.0.4）** | 从资源管理器启动 v1.0.4 → 新建会议 → 系统声音 → 播放 16 秒测试音频 → 观察逐句上屏 → 放弃记录 | **成功进入录音页并实时出字**：界面逐句显示 5 条已完成行、4 位发言人、时长占比（9s 38%、7s 30%、2s 10%、5s 23%）；节点稳定/原地转正；放弃后未落盘；关闭 exit 0。回环混入本机其它音频，已放弃并删除敏感截图，仅保留 21/22/25；详见 docs/troubleshooting.md §3.1 |

**验证边界（如实说明）**：

- ✅ 核心引擎、会话、声纹、纪要、导出：在 Node 中用**真实模型**完整跑通；
- ✅ 渲染层：jsdom（真实 app.js，52 项，含 18 项稳定性回归）+ Edge（真实 Chromium，2560×1380）逐页渲染截图；
- ✅ 真实桌面：v1.0.2 启动（SmartScreen → 主窗口 → 第二次启动 → 示例会议）；v1.0.3 新建会议、设备枚举与选择、**系统声音回环录音 + 实时字幕**、麦克风采集启动、设置页权限「已允许」；v1.0.4 系统声音录制、逐句稳定上屏（5 句/4 位/时长占比正常）、放弃不落盘；
- ⚠️ 仍未在真实窗口逐项点过：保存对话框、导出按钮、「打开系统设置」按钮、真实云端 LLM 生成、真实声学麦克风拾音（本机默认蓝牙耳机无声，换阵列并试播后也未见信号——设备/输出路由问题）；这些路径由单元测试、jsdom 冒烟、startup-smoke、真实 Chromium 预览与核心 e2e 覆盖。
- ⚠️ 在 DSH 的受管终端里直接拉起的 Electron 进程会被宿主沙箱在约 5.7 s 后以 mojo `0x5` 杀死；从桌面资源管理器启动可以常驻（已实测）。

## 8. 已知限制与扩展点

**限制**

- 说话人归属在「句子结束」后才确定；流式 partial 无发言人标签。
- 声纹聚类依赖 ≥1.5 s 的句长建立锚点；音色相近或串音可能并错——用改名 / 合并 / 声纹库纠正。
- 本地抽取式纪要质量弱于 LLM（要点偏碎片、行动项可能误收承诺句）；建议配置 API Key。
- 导入仅支持 WAV（16-bit PCM；可用 ffmpeg 转码）。
- 仅 Windows 验证；系统声音 loopback 需 Windows 10 2004+ 且已共享屏幕源。
- 逐字稿与摘要目前中文为主；模型本身支持中英混合。

**扩展点**

| 想改什么 | 改哪里 |
|---|---|
| 换 LLM 服务 | 设置页 Base URL / 模型名（或 storage.js:19 默认值） |
| 换 ASR / VAD / 声纹模型 | engine.js:19 modelPaths + get*() 构造参数 |
| 领域热词 | engine.js DEFAULT_GLOSSARY + applyGlossary |
| 聚类阈值 | 设置页或 storage.js speaker 默认值；speaker-tracker.js 构造参数 |
| 导出模板（PDF、周报格式） | export.js toMarkdown / buildDocx |
| 新页面 / 新交互 | app.js xView() 映射 + [data-act] 分支 |
| 新增 IPC | main.js registerIpc + preload.js 白名单 + 渲染层调用 |
| 预置团队声纹 | assets/demo-voices.json 或 storage.registerVoice |
| 自动同步到云端文档 | 新增 IPC 调用腾讯文档/飞书 API（当前隐私设计刻意只本机落盘） |

## 9. 关键文件索引

| 文件 | 行数 | 入口/要点 |
|---|---|---|
| src/main/main.js | 357 | createWindow:99 · attachSession:118 · startSession:130 · runImportedAudio:163 · registerIpc:192 · encKey:38 |
| src/main/core/session.js | 258 | RealtimeSession:11 · feed:53 · _drainVad:83 · _processSegment:110 · _rebuildTurns:134 · _finalize:184 |
| src/main/core/speaker-tracker.js | 204 | addSegment:76 · _assignPending:118 · finalize:137 · mergeSpeakers:177 |
| src/main/core/engine.js | 212 | modelPaths:19 · getOffline:63 · getPunctuation:82 · getOnline:103 · applyGlossary:150 · recognize:161 · embed:182 |
| src/main/core/summary.js | 247 | buildPrompt:20 · normalizeSummary:47 · localSummary:82 · parseJsonLoose:181 · callLLM:194 · generateSummary:226 |
| src/main/core/export.js | 121 | toMarkdown:21 · buildDocx:69 · safeFileName:118 |
| src/main/core/storage.js | 123 | defaultSettings:19 · saveMeeting:47 · listMeetings:64 · registerVoice:95 |
| src/main/core/wav.js | 103 | parseWav:4 · resample:64 · writeWav:79 |
| src/preload/preload.js | 58 | window.yanlu 白名单 |
| src/renderer/app.js | 1195 | 六视图 + 事件委托 + 采集 + 状态机 + v1.0.4 录制页增量渲染 |
| src/renderer/styles.css | 437 | 暖纸 / 墨绿 / 赤陶设计系统 + 灰字预览/颜色过渡 |
| src/renderer/mock.js | — | 浏览器预览 Mock + 示例数据 |

## 10. 运行与验证命令

```bash
npm start            # 源码启动 Electron（scripts/start.js 自动处理 ELECTRON_RUN_AS_NODE）
npm run setup        # 校验/下载模型（--check 仅校验；10 个文件）
npm test             # tests/unit.js + tests/renderer-smoke.js
npm run test:e2e     # 真实模型端到端（约 30 s）
npm run preview      # http://127.0.0.1:4321/ 浏览器 Mock 预览
npm run package      # 重新生成 release/言录-win-x64 便携版
```

便携版：release/言录-win-x64/言录.exe（或 启动言录.bat）。详细使用说明见 [README](../README.md)。
