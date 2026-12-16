# 言录 v1.0.4 · 转写稳定版

> 发布日期：2026-12-16 ｜ 适用：Windows 10 / 11 x64 ｜ 代号：逐段上屏、原地转正
>
> 本版修复 v1.0.3 的录制页文字抖动 / 抖动重排问题：**已经显示出来的文字不再被重建、不换位置、不重播入场动画；正在说的那一句是灰色实时预览，整句识别完成后就地变成正常墨色，不瞬移、不闪烁。**

## 1. 为什么有 v1.0.4

v1.0.3 修复了「新建会议 → 开始录音」的权限误报与系统声音回环问题，真实桌面已经可以录音。随后反馈：

> 录制页里的文字在实时识别时抖得厉害——已经出来的句子会动、会重排，正在识别的那句也在跳。

排查确认不是识别模型的问题，而是录制页的**渲染方式**：

- v1.0.3 的录制页在每次流式 partial 事件（约每 120 ms 一次）和每个端点 live 事件到达时，都调用 setView / render 整页重绘：.transcript 的 innerHTML 被整体替换。
- 每一行 .turn 都带 fadeUp 入场动画。整段重写后，**已经完成的旧行也重新挂载、重新播放淡入上浮**，看起来就是全部文字在抖。
- 每次重绘还会把滚动位置、展开状态拉回初始值；计时器文本也参与整页替换。
- 每句结束时，流式累字（无标点、可能同音错）与离线精修结果（有标点）如果走同一条「重建」路径，就会出现整段文本换掉、换行的观感。

## 2. 修复方案（为什么这样就不抖了）

### 2.1 后端：把「正在说」和「已说完」分开，并给每句一个编号

- 每个 VAD 切出的语音段在离线精修完成后得到一个稳定的段编号 id；每次 live 事件携带完整 segments 列表（id、speakerId、startMs、endMs、text）和 reason（segment / rename / merge）。会议结束时的 turns 仍然是「按发言人合并后的轮次」，纪要/导出不受影响。
- 每个 partial 事件带当前识别代次 gen 与句首 startMs。gen 解决乱序：上一句的离线结果可能比下一句的 partial 晚到——前端只会把「同一代」的灰色预览原地转正，不会误把下一句的预览清掉，也不会让上一句窜到下一句后面。
- 流式 partial 的 startMs 锚定在句首，时间戳不再随每次局部返回跳动。

### 2.2 前端：增量 DOM，只改变化的部分

- 已完成的行用 data-row="段编号" 标记，#rec-partial 是唯一的灰色预览行。
- partial 到来时只更新 #rec-partial 的文本（若只是同一句更长），绝不重建已有 .turn 节点。
- live 到来时，同一代的灰色预览节点**原地转正**：去掉 partial 类、改 id 为所在行、换成墨色与 final 文本，并更新发言人/时间/姓名；不删、不建、不重新挂载，所以不会重播入场动画、不会换行抖动。
- 新的已完成段插在 #rec-partial 之前；旧行节点引用保持不变。rename / merge 也只改受影响行的文字与侧栏，不重建列表。
- 样式：已正常上屏的文字用 color 过渡（--ink）；预览用低对比灰 #8A938C、保持常规字形；转正动画 settleInk 只把颜色从灰过渡到墨色（不改变布局、不位移）。.transcript 关闭 scroll-behavior: smooth 与 overflow-anchor。
- 滚动：只有用户本来就在底部（距底 < 140px）时才自动跟随；否则不打扰正在回看的用户。
- 计时：#rec-clock 只更新自己的文本节点，不再触发整页重绘；发言人侧栏的占比条/时长/姓名按 data-spk 就地更新。
- 「识别流程不变」：仍然是本地 Silero VAD 切句 + 流式 Zipformer 即时字幕 + 句末 SenseVoice 离线精修 + CAM++ 声纹聚类；最终导出的会议对象结构与 v1.0.3 相同（只增加 live 协议字段）。

## 3. 本机真实桌面录制验证（2026-12-16 21:37–21:39，v1.0.4）

从资源管理器启动言录 v1.0.4 → SmartScreen 点「运行」→ 主界面（侧栏版本 v1.0.4）→「新建会议」→ 选「系统声音」→「开始录音」。

| 时间（本地） | 观察 / 日志 |
|---|---|
| 21:37:17 | 主进程 boot / ready；media access {mic: granted, screen: granted} |
| 21:37:54 | 新建会议弹窗列出 2 个麦克风：耳机 (ROSE OpenFeel) (Bluetooth)、麦克风阵列 (网易虚拟音频设备) |
| 21:38:17 | permission-request media own=true allowed=true；display-media request video=false audio=true；display-media callback done (audio only, loopback)；capture-started {source:"system", deviceId:"loopback", sampleRate:44100} |
| 21:38:20 左右 | 录音页「正在录音 · 新会议 · 系统声音」；波形有电平（截图 22）；开始播放 16 秒测试音频 |
| 播放期间 | 约每 1.7 秒通过 UI Automation 读取界面文本：逐句出现 5 条已完成行（00:00、00:10、00:18、00:21、00:24） |
| 21:39 左右 | 界面为「已经识别 5 句」「发言人与时长 4 位（9s 38%、7s 30%、2s 10%、5s 23%）」，纯文本朗读下实时识别正常累积；没有再出现旧版那种整页重绘 |
| 21:39 | 点「放弃本次记录」→ 确认「放弃记录」→ 回到首页；meetings / exports 目录为空，没有保存任何测试会议 |
| 21:40 | 关闭窗口，日志 process exit 0 / quit |

**隐私与诚实说明**：这次用系统回环录制时，本机还有其它音频在播放，回环按设计把整机声音一并收了进来，导致最终逐字稿里混入与本任务无关的环境声音。因此验证期间的部分截图（23-*、24-*）已在当场删除、不进入仓库/发布包；这次测试录音全程约 1 分钟并已立即「放弃本次记录」，没有落盘。本节只陈述界面行为与日志事实；**稳定性的判定来自下面 18 项 DOM 级回归测试 + 真实录音页观察到逐句上屏**，转写准确率由导入音频的 e2e 测试单独覆盖。发布包只保留不含敏感内容的三张截图：

- docs/screenshots/21-v1.0.4-new-meeting.png（新建会议弹窗，设备列表）
- docs/screenshots/22-v1.0.4-recording-start.png（录制页起始：波形、计时、正在聆听）
- docs/screenshots/25-v1.0.4-discarded.png（放弃后回到首页）

详情见 docs/troubleshooting.md §3 与 docs/evidence/。

## 4. 自动化测试结果

| 测试 | 命令 | 结果 |
|---|---|---|
| 单元测试 | npm run test:unit | 33 项 PASS（WAV 解析、声纹聚类、离线纪要、Markdown/docx、存储等） |
| 渲染层 jsdom 冒烟 | npm run test:renderer | **52 项 PASS / 0 FAIL**（原有 34 项 + 新增 18 项录制页转写稳定性） |
| 主进程启动冒烟 | node tests/startup-smoke.js | ALL PASS（28 个 IPC handler、version 1.0.4、demo 会议、MD/docx 导出） |
| 离线 e2e（示例会议） | npm run test:e2e | 3 位发言人、14 轮、26/26 段归属正确、4 决议、4 行动项 |
| 真实公开会议音频 e2e | npm run test:real | v1.0.3 时已验证：13 轮、29 段、4 簇；覆盖 95.9%，DER 8.2%（本版未改后端识别/声纹，未重跑） |

新增的 18 项断言覆盖：partial 连续 6 次更新时已完成行节点引用、文本、时间戳完全不变；灰色预览节点原地增长；live gen0 把当前预览原地转正；gen1 预览到达后，迟到的 gen1 live 只转正对应预览、新行排在旧预览之前；rename 只改姓名不重建节点；CSS 含颜色过渡且无 smooth 滚动；全程无 JS 错误。

## 5. 下载与安装

- 发布页：https://github.com/Duanyy0813/yanlu/releases/tag/v1.0.4
- 直接下载：https://github.com/Duanyy0813/yanlu/releases/download/v1.0.4/yanlu-win-x64-v1.0.4.zip
- 校验：下载 SHA256SUMS.txt（随附于发布页），或本地执行 sha256sum / Get-FileHash 对比。
- 压缩包内是完整便携目录 言录-win-x64（已含全部模型与运行时，约 1.05 GB，解压后约 1.05 GB，zip 约 760 MB）。

安装（任选其一）：

1. 便携：解压整个 言录-win-x64 目录（不要在压缩包里直接双击）→ 进入目录双击 言录.exe。
2. 安装：先解压，然后双击 安装言录.bat（装到 %LOCALAPPDATA%\Programs\言录 并创建桌面快捷方式 言录），之后从桌面 言录 启动。
3. 运行 启动言录.bat（直接拉起同目录的 言录.exe）。

**启动时的两个提示（务必看）**

- 若出现 Windows Defender SmartScreen 蓝色窗口「目前无法访问 Microsoft Defender SmartScreen … 发布者未知 应用：言录.exe」：点 **运行**（不是「不运行」，也不是直接关窗）。若出现经典蓝框「Windows 已保护你的电脑」：点「更多信息 → 仍要运行」。原因：本版可执行文件未做代码签名。
- 从资源管理器双击 言录.exe 启动。在 DSH 等受管终端里直接拉起 Electron 可能被宿主的沙箱在约 5.7 秒后杀掉（宿主限制，不是言录自身崩溃）。

升级：退出正在运行的言录 → 用 v1.0.4 的目录替换旧目录（或用安装包重装）即可；会议数据在 %APPDATA%\言录\data（不可写时在程序目录 user-data\data），不会被覆盖。升级不需要迁移数据。

## 6. 本版功能（v1.0.0–v1.0.3 已有，保持）

- **会议中实时发言记录**：实时字幕、波形、计时、逐句上屏；已完成段落稳定呈现，正在识别的一句为灰色预览。
- **声纹自动区分发言人**：CAM++ 声纹嵌入 + 长句锚点聚类 + 短句就近分配 + 声纹库身份匹配；录制页与会议页可改名/合并，可把发言人登记到声纹库，下次识别出姓名。
- **本地语音转文字**：Silero VAD → 流式 Zipformer 即时字幕 → SenseVoice 离线精修 → 中文 CT-Transformer 标点 → 领域词表纠错。全部在本机 CPU 推理，不上传音频。
- **会末自动总结为文档**：停止录音后四阶段（转写收尾 → 声纹校准 → 生成纪要 → 整理文档）；摘要、要点、决议、行动项（负责人/截止/状态）、待跟进、逐字稿；云端 OpenAI 兼容 LLM（默认 DeepSeek，需在设置填 API Key）；无 Key 或失败时使用离线抽取式纪要兜底。
- **保存与导出**：会议 JSON + WAV 保存在本机；一键导出 Markdown 或 Word（docx），可另存为。
- **导入音频**：WAV 导入复用整条转写/声纹/纪要管线（e2e 与人工试用均走此入口验证）。
- **示例会议**：首页「查看示例会议」/设置里载入示例，查看完整成品纪要。

## 7. 已知限制（如实列出）

- exe 未做代码签名，SmartScreen 会拦一下，请点「运行」。
- 系统声音（Windows 回环）采集的是整机正在播放的全部声音；测试时请关闭其它播放器，或用麦克风 / 导入音频。
- 麦克风需要系统允许桌面应用访问。若默认设备无输入信号（本机默认蓝牙耳机即无输入），请在新建会议弹窗的「麦克风设备」换一个设备再试。
- 导入目前只支持 WAV；本地离线纪要（无 API Key）是抽取式，文采与归纳弱于云端 LLM；真实云端总结需用户自己的 API Key。
- 声纹对远场、混响、重叠说话有误差；自动聚类可能把一个人拆成两个或把两人并成一个，可用页面的改名/合并修正，或先把长段声纹存入声纹库。
- 本轮真机验证只到「进入真实主界面 → 新建会议 → 系统声音录音 → 实时出字 → 放弃记录」以及此前 v1.0.3 的麦克风采集启动；保存/另存为对话框、导出按钮点击、云端 LLM 生成、真实麦克风拾音质量尚未在本机逐项手点验证（由 jsdom/mock/单元测试与离线 e2e 覆盖）。
- 跨平台未支持（仅 Windows）。

## 8. 变更文件（v1.0.3 → v1.0.4）

| 文件 | 变更 |
|---|---|
| src/main/core/session.js | live 事件新增 segments（按段稳定列表）与 reason；partial 新增 gen、startMs；segmentsView()；rename/merge 后返回 segments |
| src/main/main.js | live 转发 segments/reason/gen；partial 透传 gen；session:rename / merge 返回 segments |
| src/renderer/app.js | 录制页增量渲染：data-row 节点复用、#rec-partial 原地转正、gen 乱序保护、partialStartMs、setRecClock、paintRecording/paintSpeakerSidebar/paintRecordingCounts；改名/合并局部更新；新增回归导出 __YANLU_APP__.handleEvent |
| src/renderer/styles.css | 预览灰 #8A938C、颜色过渡、settleInk 转正动画、关闭 smooth 滚动与 overflow-anchor |
| src/renderer/mock.js | 浏览器预览/冒烟同样发 segments、gen 与 reason |
| tests/renderer-smoke.js | 新增第 9 节「录制页转写稳定性」18 项断言（共 52 项） |
| tests/startup-smoke.js | 断言版本 1.0.4 |
| package.json / package-lock.json | version 1.0.4 |
| README.md、docs/RELEASE_NOTES.md、docs/troubleshooting.md、docs/architecture.md | v1.0.4 说明 / 事件协议 / 渲染层实现 / 验证结果 |
| docs/screenshots/21、22、25-*.png | v1.0.4 真实桌面截图（不含敏感内容的三张） |

## 9. 技术栈与许可

- 运行时：Electron 43.3.0（Windows x64）、Node 24、纯 HTML/CSS/JS 渲染层（无前端框架）、C# 原生启动器（.NET Framework 4.x WinForms）。
- 本地语音：sherpa-onnx（Apache-2.0）及模型——Silero VAD（MIT）、streaming Zipformer 中文模型（Apache-2.0，csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30 等，详见 README 模型表）、SenseVoiceSmall int8（MIT）、3D-Speaker CAM++ 中文说话人嵌入（Apache-2.0）、CT-Transformer 中文标点（Apache-2.0）。
- 文档：docx（MIT）生成 Word；Markdown 为纯文本生成；总结走 OpenAI 兼容 Chat Completions（默认 https://api.deepseek.com/v1，deepseek-chat）。
- 本项目源码以 MIT 许可发布（见仓库 LICENSE）；第三方组件与模型许可见发布包内 LICENSE / LICENSES 及 README。

## 10. 从源码运行 / 构建

~~~powershell
cd yanlu
npm install --ignore-scripts
node scripts/setup.js --check      # 检查模型是否齐全（10/10）；缺失时 node scripts/setup.js 下载
npm start                           # 开发模式（需本机可用 Electron；无显卡/受限环境会由 start.js 处理环境变量）
npm run test:unit; npm run test:renderer
node tests/startup-smoke.js
npm run test:e2e
node scripts/package.js             # 生成 release/言录-win-x64
C:\msys64\ucrt64\bin\python.exe scripts/make-zip.py   # 生成 UTF-8 文件名的 release/言录-win-x64-v1.0.4.zip
~~~

发布包目录速览：

~~~text
言录-win-x64/
  言录.exe                 原生启动器（v1.0.4，9 KB）
  言录-runtime.exe         Electron 43.3.0 运行时（225 MB）
  安装言录.bat / 启动言录.bat / 使用说明.txt
  resources/app/           源码、node_modules、README、docs、tests
  resources/models/        全部本地模型（VAD、流式 ASR、SenseVoice、声纹、标点，约 698 MB）
  locales/  *.dll  *.pak  LICENSE*   Electron 运行时文件
~~~

历史版本：v1.0.0（首版，启动失败）→ v1.0.1（原生启动器 + userData 回退）→ v1.0.2（SmartScreen 指引 + 残留就绪标记修复）→ v1.0.3（录音权限 / 系统声音回环修复）→ **v1.0.4（录制页转写稳定）**。请使用 v1.0.4；旧版本发布页已加提示。
