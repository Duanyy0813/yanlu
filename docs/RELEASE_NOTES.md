# 言录 v1.0.1 发布说明 · 启动修复版

> 会议中的发言记录 · 本地语音转文字 · 声纹发言人识别 · 会末自动生成纪要文档

发布日期：2026-12-16　|　平台：Windows 10/11 x64　|　版本：1.0.1

## 为什么有 v1.0.1

v1.0.0 反馈「无法启动」。排查结论：不是缺模型或依赖问题，而是 **Electron 在受限启动环境下的三个启动期障碍**：

1. `言录.exe` 当时就是 `electron.exe` 改名；如果父进程（受管终端 / IDE / 自动化会话）设置了 `ELECTRON_RUN_AS_NODE=1`，它会被当作 Node 脚本运行并静默退出。
2. Chromium 的 userData 默认在 `%APPDATA%\言录`；当该位置不可写时，profile 初始化失败，进程在窗口出现前退出。
3. Chromium 子进程沙箱初始化失败（`--no-sandbox` 未带、或沙箱初始化报 `0x5 拒绝访问` / 退出码 `2147483651`），窗口创建后立刻被杀。

**v1.0.1 修复**：新增原生启动器 `言录.exe`（C# WinForms，`scripts/launcher.cs`），`言录-runtime.exe` 才是 Electron 运行时。启动器会清 `ELECTRON_RUN_AS_NODE`、挑选可写 userData、按 `普通 → --no-sandbox → 兼容模式` 自动重试，并把每一步写入日志。主进程 `src/main/main.js` 亦增加独立可写探测回退与启动/崩溃日志。

## 发布产物

| 文件 | 大小 | 说明 |
|---|---|---|
| `言录-win-x64-v1.0.1.zip` | 见下方 SHA 段 | 免安装便携版（解压即用，含 Electron 运行时、源码与全部本地模型） |
| `言录-win-x64/` | 约 1.04 GB | 已解压的同版本便携目录，可直接运行 |
| `SHA256SUMS.txt` | — | 发布包校验值 |
| `RELEASE_NOTES.md` | — | 本文件 |

**SHA-256（zip）**：见与 zip 同目录/同 Release 的 `SHA256SUMS.txt`（zip 自身无法嵌入自己的哈希，故此处不重复写值；本地 `release/SHA256SUMS.txt` 与 GitHub Release 资产 `SHA256SUMS.txt` 内容一致）。

校验（PowerShell）：`Get-FileHash .\言录-win-x64-v1.0.1.zip -Algorithm SHA256`。GitHub Release 的资产名是 ASCII：`yanlu-win-x64-v1.0.1.zip`（内容与本地 `release/言录-win-x64-v1.0.1.zip` 字节一致）。

## 下载与安装

- 发布页：<https://github.com/Duanyy0813/yanlu/releases/tag/v1.0.1>
- 直链：<https://github.com/Duanyy0813/yanlu/releases/download/v1.0.1/yanlu-win-x64-v1.0.1.zip>

1. 解压 `言录-win-x64-v1.0.1.zip` 到任意目录（建议路径总长 ≤205 字符，避免 MAX_PATH）。
2. 双击 `言录-win-x64\言录.exe`（或 `启动言录.bat`）。首次会加载本地模型约 3–5 秒。
3. 也可以双击 `安装言录.bat`：复制到 `%LOCALAPPDATA%\Programs\言录` 并创建桌面快捷方式。

> **从 v1.0.0 升级：v1.0.0 的 `言录.exe` 是旧运行时，请整体换用 v1.0.1 目录**（不能只替换 exe；v1.0.1 的 `言录.exe` 是启动器，`言录-runtime.exe` 是运行时）。会议数据在 `%APPDATA%\言录\data`，一般不受影响；为稳妥可先备份。首次启动后请先点「载入示例会议」确认界面，再试一次「开始录音」。

## 启动失败时怎么查

完整排查表见 `resources/app/docs/troubleshooting.md`。先看两份日志：

- `言录-win-x64\yanlu-launcher.log`：启动器尝试了哪些模式、进程退出码、是否出现 `.yanlu-ready`。
- `<userData>\yanlu.log`：主进程是否 `boot` / `ready`，以及 `uncaughtException`、`render-process-gone`、`did-fail-load`。userData 通常是 `%APPDATA%\言录`；不可写时回退到 `言录-win-x64\user-data` 或 `%TEMP%\yanlu-user-data`。

若弹窗「言录启动失败」，请把弹窗给出的日志文件发给开发者；也可手动尝试：

```powershell
cd 言录-win-x64
$env:ELECTRON_RUN_AS_NODE = $null
.$env:YANLU_USER_DATA_DIR = "$PWD\user-data"
.\言录-runtime.exe --no-sandbox --user-data-dir="$env:YANLU_USER_DATA_DIR"
```

## 本版功能（与 v1.0.0 相同）

- **实时发言记录**：麦克风或系统声音（Windows loopback）采集，16 kHz 单声道；流式 Zipformer 实时字幕（延迟 <1 s），Silero VAD 断句。
- **离线精修 + 标点**：每句结束后 SenseVoice 离线重解码 + CT-Transformer 标点 + 领域热词表纠错。
- **声纹发言人识别**：CAM++ 192 维 embedding，长句（≥1.5 s）锚点聚类 + 短句就近归属；支持改名 / 合并 / 跨会议声纹库续名；8 色标记与时长占比。
- **会末文档**：四步流水线（转写收尾 → 声纹校准 → 生成纪要 → 整理文档）；摘要、要点、决议、行动项表（负责人 / 截止 / 状态）、待跟进、逐字稿。
- **云端 + 本地双引擎**：默认 DeepSeek（OpenAI 兼容服务均可配）；无 Key 自动回退本地抽取式纪要。
- **导出**：Word（.docx，样式/表格/页眉页脚/页码）与 Markdown。
- **导入音频**：WAV 走同一管线回放式转写；另有「示例会议」一键体验。
- **本地优先**：会议 JSON、可选音频 WAV、声纹库、设置全部在本机；API Key 用 Electron `safeStorage`（DPAPI）加密。

## 验证结果

| 验证 | 结果 |
|---|---|
| `tests/unit.js` | 33 项断言全部通过（WAV、聚类 26/26、改名合并、声纹库匹配、本地纪要、MD/docx 导出、存储） |
| `tests/e2e-demo.js`（127.8 s，3 人 TTS 会议） | 3 位发言人 / 14 轮次 / 26/26 段归属正确；本地纪要 4 决议 + 4 行动项 |
| `tests/e2e-real.js`（AISHELL-4 真实会议 0–180 s） | 13 轮 / 29 段 / 4 簇，3 位主要发言人分开，时长覆盖 95.9%，近似 DER 8.2%（见 `docs/real-meeting-test.md`） |
| `tests/renderer-smoke.js` | jsdom 载入真实渲染层，27 项通过 |
| `tests/startup-smoke.js`（**v1.0.1 新增**） | mock Electron 跑真实 `main.js`：whenReady → 建窗口 → 26 个 IPC → demo 会议 → 导出 MD/docx，**20 项全过** |
| 真实 Electron 43.3.0 启动器实跑（本构建环境） | 启动器尝试 1 失败 → 尝试 2 `--no-sandbox` → 主进程 `ready` 且 `data/` 已创建；仍被宿主沙箱在 ~5.7 s 后以 mojo `0x5` 杀死，**未能看到常驻窗口** |
| 真实 Chromium（Edge）页面截图 | 8 张 2560×1380 截图（`resources/app/docs/screenshots/`） |

## 已知限制（请先读）

- **exe 未做代码签名**：`言录-runtime.exe` 仍是 Electron 43.3.0 版本资源；首次运行可能遇 SmartScreen →「更多信息 → 仍要运行」。
- **Electron 窗口未在本构建环境（DSH 沙箱）实机常驻**：宿主「部分沙箱」拦截 Chromium 子进程命名管道（`platform_channel.cc:108 ... 拒绝访问 (0x5)`），连 `--no-sandbox` / `--single-process` / Electron 33 均被拦截。v1.0.1 的启动器、userData 回退与日志就是针对这类受限环境的修复；**普通 Windows 桌面能否常驻仍需你在本机确认一次**。若仍失败，请反馈两份日志。麦克风实采、loopback、保存对话框等窗口内交互尚未在真实 Electron 窗口点过。
- 没有可用的云端 API Key：云端纪要请求/解析仅代码与「测试连接」就绪，未做真实联网生成；e2e 用本地兜底纪要。
- 本地抽取式纪要基于规则：结构完整，但摘要偏口语，行动项可能把问句当承诺——推荐配置 API Key。
- 声纹依赖 ≥1.5 s 长句建立锚点；串音、音色相近时会分错，可用「改名 / 合并」或声纹库纠正；真实远场会议中 3 个 <1.5 s 的零星说话人被并入主要簇。
- 导入音频仅支持 WAV；流式中间字幕不带发言人（句子结束后才定）；仅 Windows 优化。

## 技术栈与许可

- 应用代码：MIT；Electron 43.3.0（MIT）；docx（MIT）；sherpa-onnx-node 2.0.4（Apache-2.0）；启动器为自研 C#（.NET Framework 4 自带 WinForms，无需额外安装）。
- 模型（全部本地运行）：Silero VAD、Streaming Zipformer zh int8、SenseVoice Small int8、CT-Transformer 标点 int8、3D-Speaker CAM++。来源：sherpa-onnx 模型发布（huggingface `csukuangfj/*` / onnx-community/silero-vad）；许可见各模型上游说明；随包保留 Electron `LICENSE` / `LICENSES.chromium.html`。
- 真实会议测试音频：AISHELL-4（OpenSLR SLR111，Apache-2.0 / CC BY-SA 4.0）测试切片 `L_R004S03C01` 前 180 s，来源 hf-mirror `ggfox00000/dia-aishell4-test`（Apache-2.0）。

## 从源码构建发布包

```bash
cd yanlu
npm install --ignore-scripts
npm run setup -- --check        # 校验 models/ 10 个文件
node scripts/build-launcher.js  # 用系统 csc 重新编译 scripts/launcher.cs → scripts/yanlu-launcher.exe
npm run package                 # 生成 release/言录-win-x64 便携目录（言录.exe=启动器，言录-runtime.exe=Electron）
python scripts/make-zip.py      # 生成 UTF-8 文件名 zip（需 Python 3.8+）
npm test                        # unit + renderer-smoke
node tests/startup-smoke.js     # 主进程启动冒烟（mock Electron）
```

脚本：`scripts/package.js`、`scripts/make-zip.py`、`scripts/build-launcher.js`、`scripts/launcher.cs`、`scripts/start.js`。

## v1.0.1 变更清单

- 新增 `scripts/launcher.cs` / `scripts/yanlu-launcher.exe` / `scripts/build-launcher.js`：原生启动器（可写 userData 选择、清 `ELECTRON_RUN_AS_NODE`、三次启动尝试、日志、失败弹窗、单实例 42 码识别）。
- `scripts/package.js`：`言录.exe` = 启动器，`言录-runtime.exe` = Electron 运行时；拷贝 docs/screenshots/tests/fixtures/scripts 进 `resources/app`。
- `src/main/main.js`：启动期自检（自定义 `YANLU_USER_DATA_DIR` → 可写探测 → 多级回退）、`<userData>\yanlu.log`、uncaughtException / render-process-gone / child-process-gone / did-fail-load 日志、`ELECTRON_RUN_AS_NODE` 下写 `%TEMP%\yanlu-run-as-node.log` 并以 78 退出、`.yanlu-ready` / `.yanlu-already-running` 标记、单实例退出码 42。
- 新增 `tests/startup-smoke.js`（20 项）、`docs/troubleshooting.md`、本说明；README 更新下载与排查段落。
- 版本号 1.0.0 → 1.0.1（package.json、RELEASE_NOTES、文档）。

## 发布包目录速览

```text
言录-win-x64/
├─ 言录.exe                   原生启动器（v1.0.1 新增；作者自研 C# WinForms，8.7 KB）
├─ 言录-runtime.exe           Electron 43.3.0 运行时（原 electron.exe 改名）
├─ 启动言录.bat / 安装言录.bat
├─ yanlu-launcher.log         启动器日志（首次启动后生成）
├─ user-data/                 仅在 %APPDATA% 不可写时回退使用（含 yanlu.log、data/）
├─ 使用说明.txt / LICENSE / LICENSES.chromium.html
├─ resources/models/          vad / streaming-zipformer / sense-voice / speaker / punct（约 698 MB）
└─ resources/app/             src/、scripts/、docs/、tests/、test-fixtures/、assets/、README.md、node_modules/
```
