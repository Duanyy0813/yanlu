# 言录 v1.0.2 发布说明 · 启动修复版（真实桌面已验证）

> 会议中的发言记录 · 本地语音转文字 · 声纹发言人识别 · 会末自动生成纪要文档

发布日期：2026-12-16　|　平台：Windows 10/11 x64　|　版本：1.0.2

## 为什么有 v1.0.2

v1.0.1 后你反馈「还是失败了」「双击 言录.exe 没反应或闪退」。这一次我没有再从发布包或启动环境层面推断，而是**直接操作你这台 Windows 的桌面**：从资源管理器打开 `release\言录-win-x64\言录.exe`，看屏幕、看日志。实测发现两个具体问题：

### 1）第一道拦截是 Windows Defender SmartScreen（不是闪退）

双击后屏幕中央出现一个 667×624 的蓝白 SmartScreen 窗口（截图 `docs/screenshots/10-smartscreen.png`）：

> 目前无法访问 Microsoft Defender SmartScreen　/　检查你的 Internet 连接。……
> 发布者：发布者未知　应用：言录.exe　　[运行] [不运行]

本机当时连不上微软的 SmartScreen 服务，加上 `言录.exe` 没有代码签名，所以它停在等待选择的状态。**点「运行」**（不是「不运行」）后，约 1 秒就进了主界面。此前把原因归到 Electron 沙箱上并不完整——在这个桌面环境里，第一刀其实砍在这里。

### 2）v1.0.1 启动器有残留就绪标记 bug：第二次起永远误判成功

第一次启动成功后留下 `user-data\.yanlu-ready`。v1.0.1 启动器下一次启动时不会先清它：尝试 1（普通模式）在受限环境 250 ms 就退出，随后看到旧 marker 便打印 `ready marker present after exit - success` 并 `return 0`——**不再尝试 `--no-sandbox` 的尝试 2**。于是用户第二次双击时，进程一闪而过、窗口没出现，看起来就是「没反应」。日志里三次时间点（17:16、17:17、19:57）都是这个路径。

**v1.0.2 修复**：启动器每次尝试前先删除 `.yanlu-ready`；尝试退出后仅当 marker 的 `LastWriteTimeUtc` 晚于本次尝试开始（-1 秒容差）才认成功；`src/main/main.js` 启动时也主动清理旧 marker。实测第二次启动日志出现 `cleared stale ready marker before attempt 1` → attempt 1 失败 → 重新尝试 2 → 成功进主界面。

## 本机实际验证（2026-12-16 20:09–20:10，用户当前这台 Windows）

| 步骤 | 结果 | 证据 |
|---|---|---|
| 在资源管理器 `release\言录-win-x64` 中打开 `言录.exe` | 弹出 SmartScreen 蓝色窗口（「运行」/「不运行」） | `docs/screenshots/10-smartscreen.png` |
| 点击「运行」 | 启动器 attempt 1 250ms 退出（0x80000003）→ attempt 2 加 `--no-sandbox` → 主进程 `ready`，约 1–2 秒后出现主窗口 | `docs/screenshots/11-v1.0.2-running.png`；`yanlu.log` 出现 `boot` / `ready` |
| 关闭窗口（此时旧 marker 仍在），再次从资源管理器打开 | 日志 `cleared stale ready marker before attempt 1` → 重新尝试 2 → 窗口再次出现 | `docs/screenshots/12-v1.0.2-relaunch.png` |
| 关闭窗口 | `process exit 0` / `quit`（干净退出） | `user-data\yanlu.log` |
| 窗口内加载示例会议（v1.0.1 实测同一构建路径） | 通过 UIA 点「查看示例会议」进入纪要页（摘要 / 要点 / 决议 / 行动项 / 逐字稿） | `docs/screenshots/09-app-meeting.png` |

窗口标题 `言录 · 会议发言记录`，1860×1192（居中显示），侧边栏左下角显示 `v1.0.2`。启动器 / 主进程日志摘录、原始日志副本（`docs/evidence/yanlu-launcher.log`、`docs/evidence/yanlu.log`）与完整排查表见 `docs/troubleshooting.md`。

## 发布产物

| 文件 | 说明 |
|---|---|
| `言录-win-x64-v1.0.2.zip` | 免安装便携版（含 Electron 运行时、源码、全部本地模型） |
| `言录-win-x64/` | 已解压的同版本便携目录 |
| `SHA256SUMS.txt` | zip 校验值 |
| `RELEASE_NOTES.md` | 本文件 |
| `docs/troubleshooting.md` | 启动与故障排查（v1.0.2，含本次真实桌面日志） |

**SHA-256（zip）**：见与 zip 同目录 / 同 Release 的 `SHA256SUMS.txt`（zip 内容会变，不能嵌入自己的哈希）。本地与 GitHub 的 `SHA256SUMS.txt` 一致。

- 发布页：<https://github.com/Duanyy0813/yanlu/releases/tag/v1.0.2>
- 直链：<https://github.com/Duanyy0813/yanlu/releases/download/v1.0.2/yanlu-win-x64-v1.0.2.zip>（GitHub 资产名用 ASCII）

## 下载与安装（请按顺序）

1. 下载 `yanlu-win-x64-v1.0.2.zip`，用资源管理器解压（约 722 MB；建议路径总长 ≤205 字符，避免 MAX_PATH）。
2. 双击 `言录-win-x64\言录.exe`（或 `启动言录.bat`）。
3. **若出现蓝色 SmartScreen 窗口：「目前无法访问 Microsoft Defender SmartScreen」→ 点「运行」；若是「Windows 已保护你的电脑」→「更多信息 → 仍要运行」。** 这是未签名 exe 的正常提示，不是病毒，也不是程序崩溃。
4. 约 1–2 秒后进入主界面（窗口标题「言录 · 会议发言记录」）。首次加载本地语音模型约 3–5 秒。
5. 也可以双击 `安装言录.bat`：复制到 `%LOCALAPPDATA%\Programs\言录` 并创建桌面快捷方式。

> **从 v1.0.0 / v1.0.1 升级请整体替换目录**：v1.0.1 起 `言录.exe` 是 9 KB 原生启动器，`言录-runtime.exe` 是 Electron 43.3.0 运行时（225 MB），二者必须和 `resources\` 等同目录。不要只替换 exe。会议数据在 `%APPDATA%\言录\data`，一般不受影响；为稳妥可先备份。

## 启动失败时怎么查

完整表见 `resources/app/docs/troubleshooting.md`。先看两份日志：

- `言录-win-x64\yanlu-launcher.log`：`attempt N ... exited code=...`、`cleared stale ready marker`、`attempt N alive after 8000ms`。
- `<userData>\yanlu.log`：`boot ... notes=[...]`、`ready ...`、`process exit N`；userData 一般是 `%APPDATA%\言录`，不可写时回退到 `言录-win-x64\user-data` 或 `%TEMP%\yanlu-user-data`。

如果日志里三次尝试都失败，请把这两份日志 + Windows 版本发给开发者。不要从受管终端 / 自动化会话里直接拉 `言录.exe`：那种环境会继承宿主的 Chromium 沙箱限制（本次构建会话里仍会在 ~5.7 秒后以 mojo `0x5` 杀掉进程），请从桌面资源管理器启动。

## 本版功能（与 v1.0.0 相同）

- **实时发言记录**：麦克风或系统声音（Windows loopback）采集，16 kHz 单声道；流式 Zipformer 实时字幕（延迟 <1 s），Silero VAD 断句。
- **离线精修 + 标点**：每句结束后 SenseVoice 离线重解码 + CT-Transformer 标点 + 领域热词表纠错。
- **声纹发言人识别**：CAM++ 192 维 embedding，长句（≥1.5 s）锚点聚类 + 短句就近归属；支持改名 / 合并 / 跨会议声纹库续名；8 色标记与时长占比。
- **会末文档**：四步流水线（转写收尾 → 声纹校准 → 生成纪要 → 整理文档）；摘要、要点、决议、行动项表（负责人 / 截止 / 状态）、待跟进、逐字稿。
- **云端 + 本地双引擎**：默认 DeepSeek（OpenAI 兼容服务均可配）；无 Key 自动回退本地抽取式纪要。
- **导出**：Word（.docx，样式/表格/页眉页脚/页码）与 Markdown；WAV 导入；一键示例会议。
- **本地优先**：会议 JSON、可选音频 WAV、声纹库、设置全部在本机；API Key 用 Electron `safeStorage`（DPAPI）加密。

## 验证结果

| 验证 | 结果 |
|---|---|
| **真实桌面启动（v1.0.2）** | SmartScreen 点「运行」→ 主界面出现；关闭后第二次启动仍成功（旧 marker 已清）；`process exit 0`。截图 10/11/12 + 日志摘录 |
| `tests/unit.js` | 33 项断言全部通过（WAV、聚类 26/26、改名合并、声纹库匹配、本地纪要、MD/docx 导出、存储） |
| `tests/e2e-demo.js`（127.8 s，3 人 TTS 会议） | 3 位发言人 / 14 轮次 / 26/26 段归属正确；本地纪要 4 决议 + 4 行动项 |
| `tests/e2e-real.js`（AISHELL-4 真实会议 0–180 s） | 13 轮 / 29 段 / 4 簇，3 位主要发言人分开，时长覆盖 95.9%，近似 DER 8.2%（见 `docs/real-meeting-test.md`） |
| `tests/renderer-smoke.js` | jsdom 载入真实渲染层，27 项通过 |
| `tests/startup-smoke.js` | mock Electron 跑真实 `main.js`：whenReady → 建窗口 → 25 个 IPC handler → demo 会议 → 导出 MD/docx，19 项全过 |
| 真实 Chromium 界面截图 | 2560×1380 的 Edge 预览截图 8 张 + 真实 Electron 窗口截图（08/09/11/12）与 SmartScreen 截图（10） |

## 已知限制（请先读）

- **exe 未做代码签名**：首次运行会遇 SmartScreen（本机实测为「无法访问 Microsoft Defender SmartScreen」蓝窗）。点「运行」即可；想避免每次看到提示，可右键 zip → 属性 → 勾选「解除锁定」后再解压，或加入信任。
- 真实窗口里已确认主界面与示例会议加载；**麦克风实采、系统声音 loopback、保存对话框、点击导出**这些窗口内交互尚未在真实 Electron 窗口里逐项点过（由单元测试、jsdom 冒烟、mock 启动冒烟、真实 Chromium 预览覆盖）。
- 没有可用的云端 API Key：云端纪要请求/解析仅代码与「测试连接」就绪，未做真实联网生成；e2e 用本地兜底纪要。
- 本地抽取式纪要基于规则：结构完整，但摘要偏口语，行动项可能把问句当承诺——推荐配置 API Key。
- 声纹依赖 ≥1.5 s 长句建立锚点；串音、音色相近时会分错，可用「改名 / 合并」或声纹库纠正；真实远场会议中 3 个 <1.5 s 的零星说话人被并入主要簇。
- 导入音频仅支持 WAV；流式中间字幕不带发言人（句子结束后才定）；仅 Windows 优化。
- 在 DSH 构建环境的受管终端里直接拉起的 Electron 仍会被宿主沙箱在约 5.7 秒后杀掉；这是宿主限制，不是应用问题。请从桌面资源管理器启动。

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

## v1.0.2 变更清单

- `scripts/launcher.cs`：每次尝试前删除旧 `.yanlu-ready`（日志 `cleared stale ready marker before attempt N`）；退出后仅认本次尝试的新鲜 marker（`LastWriteTimeUtc >= attemptStart - 1s`）；忽略旧 marker 时写日志。重编译为 9216 字节（v1.0.1 为 8704）。
- `src/main/main.js`：启动日志写入前清理旧 `.yanlu-ready`；其余启动自检 / 日志 / 单实例逻辑不变。
- `scripts/package.js`：`使用说明.txt` 改为读取 `package.json` 版本并加入 SmartScreen 操作指引（点「运行」）。
- 文档：`docs/troubleshooting.md` 重写为 v1.0.2（新增 SmartScreen、残留 marker 说明、真实桌面证据、日志摘录）；README / RELEASE_NOTES / 使用说明同步；新增截图 `10-smartscreen.png`、`11-v1.0.2-running.png`、`12-v1.0.2-relaunch.png`。
- 版本号 1.0.1 → 1.0.2（package.json / package-lock / 文档）。

## 发布包目录速览

```text
言录-win-x64/
├─ 言录.exe                   原生启动器（v1.0.2，9.0 KB）
├─ 言录-runtime.exe           Electron 43.3.0 运行时（原 electron.exe 改名，225 MB）
├─ 启动言录.bat / 安装言录.bat / 使用说明.txt / LICENSE / LICENSES.chromium.html
├─ yanlu-launcher.log         启动器日志（首次启动后生成）
├─ user-data/                 仅在 %APPDATA% 不可写时回退使用（含 yanlu.log、data/）
├─ resources/models/          vad / streaming-zipformer / sense-voice / speaker / punct（约 698 MB）
└─ resources/app/             src/、scripts/、docs/、tests/、test-fixtures/、assets/、README.md、node_modules/
```
