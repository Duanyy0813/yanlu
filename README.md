# 言录 · 会议发言记录

> 本地流式转写 · 声纹发言人识别 · 会末一键生成纪要文档

言录是一个面向 Windows 的会议记录桌面应用：会议进行中实时把语音转成文字，自动按声纹区分发言人；会议结束后在本机完成离线精修与声纹校准，再调用云端大模型（或本地抽取式引擎）生成结构化纪要，并导出 Word / Markdown 文档。语音识别与声纹模型全部在本机 CPU 上运行，音频不出设备。

![言录 · 会议纪要页](docs/screenshots/01-meeting.png)

## 功能一览

- **实时转写**：边说边出字，流式字幕延迟约 1 秒内；句末自动断句、加标点。
- **声纹发言人识别**：CAM++ 192 维声纹嵌入 + 长句锚点聚类，自动给出「发言人 1 / 2 / 3」；支持改名、合并，声纹库可复用（下次会议直接叫出名字）。
- **离线精修**：每段语音结束后用 SenseVoice 重新解码，修正流式同音字；CT-Transformer 恢复标点；支持自定义热词表。
- **会末纪要**：会议结束后走「转写收尾 → 声纹校准 → 生成纪要 → 整理文档」四步，生成摘要、要点、决议、行动项（负责人 / 截止时间 / 状态）、待跟进与逐字稿。
- **云端 + 本地双引擎**：默认 DeepSeek（任何 OpenAI 兼容 `chat/completions` 服务都可配置）；未填 API Key 或调用失败时自动退回本地抽取式纪要，永不空手而归。
- **导出**：一键导出 Word（.docx，带样式、表格、页眉页脚、页码）与 Markdown（.md），可另存为任意位置。
- **本地优先**：会议 JSON、可选音频 WAV、声纹库、设置全部保存在本机；API Key 用 Electron `safeStorage`（Windows DPAPI）加密落盘。
- **三种开始方式**：麦克风录音、Windows 系统声音（loopback）、导入 WAV 音频；另有一场完整的「示例会议」用于体验。

## 截图

| 会议纪要 | 实时录音 |
|---|---|
| ![会议纪要](docs/screenshots/01-meeting.png) | ![实时录音](docs/screenshots/02-recording.png) |
| **整理中** | **声纹库** |
| ![整理中](docs/screenshots/03-processing.png) | ![声纹库](docs/screenshots/04-voices.png) |
| **行动项** | **设置** |
| ![行动项](docs/screenshots/06-action-items.png) | ![设置](docs/screenshots/05-settings.png) |

其余截图：`docs/screenshots/00-home.png`（首页）、`07-transcript.png`（逐字稿）。

**真实桌面启动验证（v1.0.2）**：`docs/screenshots/10-smartscreen.png`（双击后出现的 SmartScreen 蓝窗，点「运行」）、`11-v1.0.2-running.png`（进入主界面）、`12-v1.0.2-relaunch.png`（带残留就绪标记的第二次启动成功）。详见 [docs/troubleshooting.md](docs/troubleshooting.md) §2。

## 下载与发布（v1.0.2 · 启动修复版 · 真实桌面已验证）

> **GitHub 发布页**：<https://github.com/Duanyy0813/yanlu/releases/tag/v1.0.2>　|　**源码仓库**：<https://github.com/Duanyy0813/yanlu>
>
> 直接下载：<https://github.com/Duanyy0813/yanlu/releases/download/v1.0.2/yanlu-win-x64-v1.0.2.zip>（GitHub 上资源文件名用 ASCII；与本地 `release/言录-win-x64-v1.0.2.zip` 字节一致）

| 产物（`release/`） | 大小 | 说明 |
|---|---|---|
| `言录-win-x64-v1.0.2.zip` | 约 722 MB | 免安装便携版：解压后双击 `言录.exe` 即用（含 Electron 运行时、源码、全部模型） |
| `言录-win-x64/` | 约 1.04 GB | 同版本已解压目录，可直接运行 |
| `RELEASE_NOTES.md` | — | v1.0.2 发布说明：SmartScreen 与残留标记修复、真实桌面验证、已知限制、许可 |
| `SHA256SUMS.txt` | — | 发布包校验值 |
| `docs/troubleshooting.md` | — | 启动与故障排查（SmartScreen、残留标记 bug、日志位置、原因表、手动启动） |

**SHA-256（zip）**：见 `release/SHA256SUMS.txt`（唯一权威校验值；因 zip 内含本 README，自引用哈希会循环，故不写在这里）。

```powershell
Get-FileHash .\言录-win-x64-v1.0.2.zip -Algorithm SHA256   # 与 release\SHA256SUMS.txt 中记录的值比对
Expand-Archive .\言录-win-x64-v1.0.2.zip -DestinationPath .
.\言录-win-x64\言录.exe
```

也可以解压后双击 `言录-win-x64\安装言录.bat`：复制到 `%LOCALAPPDATA%\Programs\言录` 并创建桌面快捷方式（无需管理员权限）；`启动言录.bat` 直接启动便携版。

> **v1.0.2 修复「双击 言录.exe 没反应 / 闪退」**（已在本机真实桌面验证）：
> 1. **第一道拦截是 Windows Defender SmartScreen 蓝窗**：本机显示「目前无法访问 Microsoft Defender SmartScreen / 检查你的 Internet 连接…发布者未知 应用：言录.exe」，按钮「运行」/「不运行」——**请点「运行」**（不要点「不运行」或直接关窗）；若是经典蓝框「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」。因为 exe 未做代码签名，这个提示是正常的。截图见 `docs/screenshots/10-smartscreen.png`。**点「运行」后约 1 秒就能看到主界面**（截图 11）。
> 2. **v1.0.1 残留就绪标记 bug**：第一次启动成功后留下的 `user-data\.yanlu-ready` 没被清掉，下一次启动在尝试 1 失败 250 ms 后看到旧标记就误判成功直接退出、不再尝试 `--no-sandbox`。v1.0.2 每次尝试前先删旧标记，只认本次尝试新写出的标记（`main.js` 启动时也会清理）。本机第二次启动日志出现 `cleared stale ready marker before attempt 1` → 重新尝试 2 → 再次进入主界面（截图 12）。
> 3. 启动架构不变：`言录.exe` 是 9 KB 原生启动器（清 `ELECTRON_RUN_AS_NODE`、自动选可写 userData：`%APPDATA%\言录` → 程序目录 `user-data` → `%TEMP%`、按「普通 → `--no-sandbox` → 兼容模式」自动重试、写 `yanlu-launcher.log` / `yanlu.log`）；`言录-runtime.exe` 是 Electron 43.3.0 运行时。
>
> v1.0.2 的 zip 由 Python zipfile 生成（UTF-8 文件名标记，解压中文路径不乱码）；`node_modules` 已精简（最长路径 205 字符，避免 Windows MAX_PATH）。**从 v1.0.0 / v1.0.1 升级请整体替换目录**，不要只换 exe。

---
## 运行

### 方式 A：便携版（推荐，免安装）

从 GitHub Releases 下载（见上方「下载与发布」），或使用本地 `release/` 目录。

```text
release\言录-win-x64\言录.exe        （或双击「启动言录.bat」）
```

`release/言录-win-x64` 已经是完整可运行目录（约 1.1 GB）：Electron 运行时 + 源码 + 约 730 MB 本地语音模型，双击即可启动，无需 Node.js。可以整个目录拷到别的 Windows 机器运行。

> 说明（v1.0.2）：`言录.exe` 是原生启动器（9 KB），`言录-runtime.exe` 是 Electron 运行时。**首次启动请留意 SmartScreen 蓝窗并点「运行」**（截图 10）；若启动异常，请先看 `言录-win-x64\yanlu-launcher.log` 与 `<userData>\yanlu.log`，并参照 [docs/troubleshooting.md](docs/troubleshooting.md)。2026-12-16 已在用户这台 Windows 的真实桌面实测：资源管理器双击 `言录.exe` → SmartScreen 点「运行」→ 主窗口「言录 · 会议发言记录」出现（1860×1192，截图 11）；关闭后（旧标记仍在）再次启动成功（截图 12）；`process exit 0` 干净退出。从 DSH 受管终端直接拉起的 Electron 仍会被宿主沙箱在约 5.7 s 后以 mojo `0x5` 杀死，请从资源管理器启动；若仍失败，请反馈两份日志。

### 方式 B：源码运行

```bash
# 需要 Node.js 20+ 与可用的 Electron 运行时
npm install --ignore-scripts          # 或 npm install
npm run setup                         # 校验/下载 models（已随仓库附带则只需 --check）
npm start                             # = node scripts/start.js（自动清 ELECTRON_RUN_AS_NODE）
# 等价于：npx electron .
```

`scripts/start.js` 会按顺序查找 Electron：`ELECTRON_PATH` → `node_modules/electron/dist` → `~/.dsh/electron` → `release/言录-win-x64/electron.exe`。

### 模型

`models/` 共约 732 MB（已随本项目提供，也可 `npm run setup` 重新下载，默认走 hf-mirror 镜像）：

| 用途 | 模型 | 体积 |
|---|---|---|
| VAD 语音活动检测 | Silero VAD (int8) | 0.6 MB |
| 流式转写（实时字幕） | sherpa-onnx Streaming Zipformer zh int8 | 167 MB |
| 离线精修 | SenseVoice Small (zh/en/ja/ko/yue int8) | 237 MB |
| 标点恢复 | CT-Transformer zh-en int8 | 299 MB |
| 声纹嵌入 | 3D-Speaker CAM++ (192 维) | 28 MB |

## 使用流程

1. 首页点击 **开始录音**（选麦克风 / 系统声音）或 **导入音频**（WAV），也可以 **载入示例会议** 直接看成品。
2. 录音页：中间是实时字幕流，发言人带色标；右侧是每位发言人的发言时长占比。点发言人可 **改名 / 合并**。
3. 点击 **结束会议** → 进入「整理中」：转写收尾 → 声纹校准 → 生成纪要 → 整理文档，四步实时展示。
4. 纪要页：摘要 / 要点 / 决议 / 行动项表 / 待跟进 / 逐字稿；行动项状态可点击切换（待办 → 进行中 → 已完成）；可 **重新生成** 纪要（例如改好发言人名字后）。
5. 右上角 **导出**：Word / Markdown，可直接保存或另存为。
6. 设置页：配置大模型（Base URL、模型名、API Key，可测试连接），或用「强制本地纪要」；也可调声纹阈值、VAD 切句、查看模型与数据目录。
7. 声纹库：把确认过的发言人登记为声纹（可在纪要页逐人登记），之后的会议可自动沿用姓名。

## 目录结构

```text
yanlu/
├─ src/
│  ├─ main/main.js              Electron 主进程：窗口 / 菜单 / 单实例 / 25 个 IPC / 会话调度 / 导入 / 导出
│  ├─ main/core/
│  │  ├─ engine.js              sherpa-onnx 封装：VAD、流式 Zipformer、SenseVoice、标点、CAM++、热词表
│  │  ├─ session.js             RealtimeSession：16k PCM → VAD 切句 → 字幕 → 离线精修 + 声纹 → 轮次归并 → 收尾
│  │  ├─ speaker-tracker.js     声纹在线聚类：长句锚点 / 短句就近 / 声纹库匹配 / 改名 / 合并
│  │  ├─ summary.js             云端 LLM 纪要（OpenAI 兼容）+ 本地抽取式兜底 + JSON 校验归一化
│  │  ├─ export.js              Markdown 生成；docx（docx 包）构建与样式
│  │  ├─ storage.js             会议 JSON / WAV / 设置 / 声纹库 的落盘
│  │  └─ wav.js                 手写 WAV 解析、16k 重采样、WAV 写出
│  ├─ preload/preload.js        contextBridge 暴露 window.yanlu（全部 API + 事件订阅）
│  └─ renderer/                 纯 HTML/CSS/JS 无框架 SPA
│     ├─ index.html / styles.css / app.js（视图 + 路由 + 状态 + 事件）
│     └─ mock.js                浏览器预览用 Mock（window.yanlu 不存在时启用）
├─ scripts/                     start.js / setup.js / package.js / make-zip.py / make-fixtures.js
│  └─ launcher.cs / build-launcher.js / yanlu-launcher.exe   原生启动器（v1.0.2）
├─ tests/                       unit.js / renderer-smoke.js / startup-smoke.js / e2e-demo.js / e2e-real.js / preview-server.js
├─ test-fixtures/               meeting-demo.wav（128 秒三人会议语料）、demo-meeting.json、e2e-out/
│  └─ real/                     真实会议音频 raw-16k.wav（AISHELL-4 180 s）+ RTTM 真值 + out-real/ 结果
├─ assets/demo-voices.json      示例声纹库
├─ docs/architecture.md         实现方案（技术选型、模块划分、数据流、核心代码）
├─ docs/screenshots/            界面截图
├─ docs/real-meeting-test.md    真实公开会议音频端到端测试报告
├─ docs/troubleshooting.md      启动与故障排查（v1.0.2，含真实桌面实测）
├─ docs/RELEASE_NOTES.md        当前版本发布说明
└─ release/言录-win-x64/        便携版（打包产物：言录.exe 启动器 + 言录-runtime.exe）
```

## 技术选型（一句话版）

| 关注点 | 选型 | 原因 |
|---|---|---|
| 桌面壳 | Electron 43（Chromium + Node） | 仅 Windows，本地原生模块 / 文件 / 系统声音 / 托盘菜单都顺手；UI 用 Web 技术做精细 |
| 语音引擎 | sherpa-onnx-node 2.0.4（onnxruntime CPU） | 同一套 Node 原生绑定覆盖 VAD / 流式 / 离线 / 标点 / 声纹；全本地、离线可跑 |
| VAD | Silero VAD | 512 帧窗口、轻量、中文会议切句稳 |
| 实时识别 | Streaming Zipformer (zh, int8) | 边说边出字，~1s 延迟 |
| 离线精修 | SenseVoice Small int8 | 句末重解码，同音字显著改善（如「流失识别→流式识别」） |
| 标点 | CT-Transformer | 恢复「，。？」，后接规则清洗 |
| 声纹 | CAM++ 192 维 | 中文说话人区分能力强；自研锚点聚类（26/26 正确） |
| 纪要 | DeepSeek `deepseek-chat`（OpenAI 兼容） | 低成本、中文会议纪要质量好；接口可换任意兼容服务；失败回退本地 |
| 文档导出 | docx 8.5.0 + 手写 Markdown | 原生 docx 样式可控（标题/表格/页眉页码） |
| 界面 | 原生 HTML/CSS/JS，无框架 | 零构建步骤、启动快、易审计；`contextIsolation` + preload 白名单 API |

更完整的模块图、数据流、参数依据、核心代码见 **[docs/architecture.md](docs/architecture.md)**。

## 核心实现要点

### 1. 实时管线：VAD 切句，流式字幕，句末精修

```text
麦克风 / 系统声音 / WAV
   │ Float32Array 16 kHz mono（每 ~100–200 ms 一块）
   ▼
VAD (Silero, 512 采样帧) ──► 语音段 [start, samples]
   │                              │
   │ 每帧喂流式 Zipformer          ├─► SenseVoice 离线重解码 + 热词纠正 + CT 标点
   │ → partial 字幕（每 120 ms）    ├─► CAM++ 192 维声纹 → SpeakerTracker 归簇
   ▼                              ▼
partial 事件           新段 → 与上一段（同人、间隔 ≤2 s、长度 ≤45 s）合并为「发言轮次」
                                  ▼
               live 事件 { speakers, turns } → 渲染层左字幕 / 右发言人占比
```

核心在 `src/main/core/session.js`：`feed(samples)` 逐 512 帧喂 VAD，同时喂流式识别器出 partial；VAD 吐出语音段后重置流式流，异步队列做「离线重解码 + 声纹 + 聚类」，再用 `_rebuildTurns()` 把相邻同人的短段并成一条发言轮次。

```js
// 简化示意（完整见 src/main/core/session.js）
feed(samples) {
  for (let i = 0; i < samples.length; i += 512) {
    this.vad.acceptWaveform(samples.subarray(i, i + 512));   // 1) VAD 切句
    while (!this.vad.isEmpty()) this._onSpeech(this.vad.front(false));
  }
  this.stream.acceptWaveform({ samples, sampleRate: 16000 }); // 2) 流式字幕
  while (this.online.isReady(this.stream)) this.online.decode(this.stream);
  // 3) 每 120ms 发 partial 给界面
}
```

### 2. 声纹发言人：长句锚点 + 短句就近 + 声纹库

- 只有 **时长 ≥ 1.5 s** 的「长句」才能新建 / 更新簇的质心（锚点）；短句（「好的」「同意」）只在已有锚点间按余弦相似度就近分配，阈值更低（0.45）。
- 长句归入已有簇需相似度 ≥ 0.62，否则新建簇。已登记声纹库的发言人用 centroid 直接匹配，相似度 ≥ 0.60 就沿用该姓名（`libraryThreshold`）。
- 阈值来源：26 段演示语料 embedding 上的网格实验（0.50–0.72）；纯贪心在线聚类在 0.60–0.68 时 26/26 但对 X/Y 有分裂，锚点方案在 0.60–0.65 时 3 簇、26/26 全对；以 0.62 / 0.45 / 0.60 作为默认。
- 真实会议音频复测（AISHELL-4 180 s）后把 VAD 的 `minSilenceDuration` 从 0.45 改为 **0.25 s**、锚点最短时长从 2.0 改为 **1.5 s**：覆盖率 78.6% → 95.9%。详见 [docs/real-meeting-test.md](docs/real-meeting-test.md)。
- 界面上可对任意发言人 **改名** 或 **合并**（质心按发言时长加权，段归属迁移）；把确认过的发言人 **登记声纹库** 后跨会议复用。

### 3. 会末纪要：云端 JSON + 本地兜底

- 触发：`session.stop()` 最后阶段调用 `generateSummary(meeting, llm, {forceLocal})`。
- 云端：向 `{baseUrl}/chat/completions` POST，system+user prompt 约束「只依据逐字稿、行动项负责人必须来自发言人、due 无则空」并要求纯 JSON；`response_format: {type:"json_object"}`；对返回做宽松 JSON 解析 + 字段归一化（缺 id、状态、默认值）。**只发送文本（带发言人姓名与时间戳的逐字稿），不发送音频。**
- 本地兜底：基于文本特征的规则抽取——要点取有效陈述句、决议按「第一/第二/第三，」或「确认」句拆分、行动项抓「我来/我负责/我会/下周…」并关联发言人 / 时间词，保证没有 API Key 也能得到可用纪要。
- 失败不阻断：`summaryError` 记录原因，界面显示「本地整理」徽标；可随时「重新生成」。

### 4. 文档导出

- Word：`buildDocx(meeting)` → 封面标题 + 元信息表 + 摘要 + 要点 + 决议（带序号圆点）+ 行动项表（负责人、截止、状态）+ 待跟进 + 逐字稿（按发言人分色/时间）+ 页眉「言录 · 会议纪要」与页码。
- Markdown：同结构的纯文本，表格为 pipe table，方便进 Wiki。
- 默认保存到 `数据目录/exports/<会议id>/<标题>.docx|md`；「另存为」弹系统保存对话框。

### 5. 安全与隐私边界

- **不出本机**：音频采集、VAD、流式/离线 ASR、标点、声纹嵌入与聚类全部在本地 CPU 推理；默认会把录音 WAV 存到会议目录（可关）。
- **会上云**：仅当配置 API Key 且未勾选「强制本地总结」时，会末把 **逐字稿文本** 发往你配置的 LLM 服务。
- **API Key**：主进程用 `safeStorage.encryptString`（Windows DPAPI）加密后写入 `settings.json`（`enc:…`）；渲染层通过 IPC 读取 / 保存；`contextIsolation: true`、`nodeIntegration: false`、CSP `default-src 'self'`；preload 只暴露白名单 API。
- **数据位置**：`%APPDATA%\言录\data\`（`meetings/<id>/meeting.json`、可选 `audio.wav`、`exports/…`、`settings.json`、`voices.json`）；可用 `YANLU_DATA_DIR` / `YANLU_MODEL_DIR` 覆盖。

## 测试与验证

```bash
npm test              # 33 项单元断言 + 27 项渲染层 jsdom 冒烟
npm run test:e2e      # 真实模型跑完整 128 秒三人会议（无 GUI），落盘纪要 JSON / MD / DOCX
npm run test:real     # 真实公开会议音频 180 秒端到端 + RTTM 说话人评分（test-fixtures/real）
npm run preview       # 浏览器预览 http://127.0.0.1:4321/  （Mock 数据，?view=home|meeting|recording|processing|voices|settings）
```

**已验证（实际跑过）**

- `tests/unit.js`：33 项断言 **全部通过** —— WAV 解析/重采样、26 段真实 embedding 聚 3 簇 26/26、改名/合并、声纹库匹配、本地纪要、Markdown/docx、存储深合并与删除。
- `tests/e2e-demo.js`：用真实模型跑 `test-fixtures/meeting-demo.wav`（127.8 s，3 位 TTS 说话人、14 句）。结果：**3 位发言人、14 个发言轮次，26/26 段归属正确**；耗时约 16–32 s（≈4–8× 实时）；转写经离线精修 + 标点 + 热词表，示例：
  > 「本地的流式识别基本是准实时的延迟在一秒以内。每句话结束后，我们还会再做一次离线精修，加上标点。」
  > 「那很好。纪要部分呢？会议结束之后，能不能直接生成一份可以发给所有人的文档。」
  产出 `test-fixtures/e2e-out/meeting.json`、`meeting.md`、`会议纪要.docx`（可直接打开）。本地纪要得到 4 项决议、4 项行动项（负责人 / 截止时间）。
- `tests/renderer-smoke.js`：jsdom 载入真实 `app.js` + `mock.js`，27 项渲染冒烟 **全部 PASS**（首页 / 纪要 / 声纹库 / 设置 / 录音 / 整理中 / 运行示例 / 行动项状态切换）。
- `tests/startup-smoke.js`（v1.0.1 新增，v1.0.2 回归通过）：mock Electron 加载**真实** `src/main/main.js`，走完 `whenReady` → 创建窗口 → `loadFile` → 25 个 IPC handler（另有 `session:audio` 监听）→ `demo:run` → 导出 MD / docx，**19 项全过**。
- **真实桌面启动（v1.0.2，2026-12-16 20:09–20:10，用户当前这台 Windows）**：在资源管理器里打开 `release\言录-win-x64\言录.exe` → 出现 SmartScreen 蓝窗（截图 10）→ 点「运行」→ 启动器 attempt 1 失败（0x80000003，250 ms）→ attempt 2 `--no-sandbox` 成功 → 主窗口「言录 · 会议发言记录」（1860×1192）出现，侧边栏显示 v1.0.2（截图 11）；关闭后旧 `.yanlu-ready` 仍在，再次打开 → 日志 `cleared stale ready marker before attempt 1` → 重新尝试 2 → 再次进入主界面（截图 12）；关闭时 `process exit 0` / `quit`。日志摘录与证据见 [docs/troubleshooting.md](docs/troubleshooting.md) §2。同一台机器 v1.0.1 窗口里还通过 UI Automation 点击「查看示例会议」进入纪要页（摘要 / 要点 / 决议 / 行动项 / 逐字稿，截图 09），说明 preload、IPC 与渲染层在真实 Electron 窗口中工作。
- v1.0.1 启动器早期实跑（本构建环境终端）：`言录.exe` 尝试 1 失败 → 尝试 2 `--no-sandbox` → 主进程日志出现 `ready`，`data/{meetings,exports}` 已创建；约 5.7 s 后被宿主沙箱以 `platform_channel.cc:108 ... 拒绝访问 (0x5)` 杀死，窗口未能常驻（见下）。
- `tests/e2e-real.js`：**真实公开中文会议音频**（AISHELL-4 test `L_R004S03C01`，0–180 s，家长会对话，从 hf-mirror 下载，文件在 `test-fixtures/real/`）跑通导入 → VAD 切段 → 流式字幕 → 离线转写 → 声纹 → 本地纪要 → 导出。结果：13 轮 / 29 段 / 4 簇，3 位主要发言人正确分开（时长覆盖 **95.9%**，近似 DER 8.2%），转写可读但有近音错字，无 Key 的本地纪要仅 1 条误判行动项。详情见 [docs/real-meeting-test.md](docs/real-meeting-test.md)。
- 界面截图：用 **Microsoft Edge（真实 Chromium）** 打开 `tests/preview-server.js` 静态服务逐页截图（`docs/screenshots/`，2560×1380），验证了布局、中文字体、滚动、行动项表、逐字稿。
- 便携版：`release/言录-win-x64` 已生成（约 1.04 GB），打包后的 `resources/app/node_modules` 用 Node 验证可正常 `require("sherpa-onnx-node")`、`docx`、`engine.js`。v1.0.2 结构：`言录.exe`=原生启动器（9 KB），`言录-runtime.exe`=Electron 43.3.0。

**尚未验证 / 已知限制**

- ✅ **真实桌面已能启动（v1.0.2）**：从资源管理器启动 · 点 SmartScreen「运行」→ 主界面出现；关闭后带旧标记再次启动也成功；关闭干净。真实窗口内已验证首页与示例会议纪要页（截图 09/11/12）。**仍未在真实窗口里逐项点过**：麦克风实采、系统声音 loopback、保存对话框、导出按钮——这些由单元测试、jsdom 冒烟、mock 启动冒烟与真实 Chromium 预览覆盖。
- ⚠️ 在 DSH 的受管终端（pwsh / 自动化）里直接拉起的 Electron 进程仍会被宿主沙箱在约 5.7 s 后以 mojo `0x5` 杀死（宿主限制）；请从桌面资源管理器启动。若仍失败，见 [docs/troubleshooting.md](docs/troubleshooting.md) 并反馈两份日志。
- 云端纪要的 prompt / 请求 / 解析路径已实现并有「测试连接」；本环境没有 DeepSeek API Key，未做真实联网生成，e2e 走的是本地兜底。
- 本地抽取式纪要基于规则，质量明显弱于 LLM：要点可能抓到口语片段、行动项可能把问句当承诺（建议配置 API Key 或在设置里「重新生成」）。
- 声纹是单模型 embedding 聚类：需要一段 ≥1.5 s 的发言建立锚点；音色相近或串音时可能并错，用界面「改名 / 合并」或登记声纹库可纠正；短句（<1 s）置信度低。
- 导入音频仅支持 WAV（16-bit PCM 或可解析格式）；其他格式请先转 WAV。
- 说话人在「句子结束」后才确定，流式 intermediate 字幕不标发言人；跨句打断时按 VAD 切段顺序归并。
- 仅 Windows 优化（系统声音 loopback、DPAPI、打包脚本）；其他平台未验证。

## 扩展点

- **换 LLM**：设置页改 Base URL / 模型名即可接任意 OpenAI 兼容服务（通义、Kimi、本地 Ollama 的 `/v1` 等）。
- **换语音模型**：`src/main/core/engine.js` 的 `modelPaths()` + 构造参数集中管理；同形状 sherpa-onnx 模型可替换。
- **热词表**：`engine.js` 的 `DEFAULT_GLOSSARY`；可按会议领域扩展。
- **声纹库**：`assets/demo-voices.json` 可预置团队声纹；`storage.registerVoice` 可批量导入。
- **导出模板**：`src/main/core/export.js` 中 `toMarkdown` / `buildDocx` 独立可扩展（可加会议邀约、PDF）。
- **UI**：`src/renderer/app.js` 视图函数与事件委托集中，新增页面只需加 `xView()` 与该视图下的事件分支。

## 许可与致谢

模型来自 sherpa-onnx 生态：silero-vad、csukuangfj 的 Zipformer / SenseVoice / CAM++ / punctuation 发布；推理引擎 sherpa-onnx（Apache-2.0）；文档库 docx（MIT）。本应用代码为演示项目，license MIT。
