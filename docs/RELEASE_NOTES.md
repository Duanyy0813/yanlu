# 言录 v1.0.3 发布说明 · 录音权限修复版（真实桌面已验证）

> 会议中的发言记录 · 本地语音转文字 · 声纹发言人识别 · 会末自动生成纪要文档

发布日期：2026-12-16　|　平台：Windows 10/11 x64　|　版本：1.0.3

## 为什么有 v1.0.3

v1.0.2 能启动之后，你点「新建会议」时界面提示「没有录音权限」。这一版专门修录音链路，并且在本机真实桌面（不是模拟环境）逐项点过：新建会议 → 看到麦克风列表 → 选系统声音开始录音 → 成功进入录音页并出现实时字幕；选麦克风也能进入录音页、出现权限允许日志与设备名。

### 根因 1：系统声音请求了视频，本机起不来视频源，被误报成「没有权限」

v1.0.2 的系统声音路径在 preload 里调用 `getDisplayMedia({ video: true, audio: true })`。真实桌面日志显示：

```text
display-media request ... video=true audio=true userGesture=true
display-media sources=2 first=screen:1:0
renderer[3] [yanlu] getDisplayMedia failed {"name":"NotReadableError","message":"Could not start video source"}
无法获取系统声音：NotReadableError: Could not start video source。请检查系统录音权限，或改用「导入音频」。
```

`NotReadableError: Could not start video source` 是**屏幕视频源**启动失败（远程/受限桌面常见），与麦克风权限无关；但 v1.0.2 对所有媒体错误都统一提示「请检查系统录音权限」，而且当时错误对象经 contextBridge 后序列化成了 `[object Object]`，看起来像权限被拒。

**修复**：系统声音改为只请求音频回环——在渲染层主世界调用 `navigator.mediaDevices.getDisplayMedia({ video: false, audio: true })`；主进程 `setDisplayMediaRequestHandler` 仅返回 `{ audio: "loopback" }`，不调用 `desktopCapturer.getSources`、不采集屏幕画面。

### 根因 2：MediaStream 不能经 contextBridge 返回

试过把 audio-only 的 `getDisplayMedia` 留在 preload 再经 `window.yanlu.captureSystemAudio()` 返回，结果渲染层报 `TypeError: stream.getAudioTracks is not a function`——隔离世界里的 MediaStream 跨 contextBridge 后变成普通对象。**结论**：系统声音的 `getDisplayMedia` 必须在渲染层主世界直接调用，preload 不再转交 MediaStream。

### 根因 3：权限/设备/错误处理都不够细

- 主进程新增 `setPermissionRequestHandler` / `setPermissionCheckHandler`：只允许本应用窗口申请 `media` / `audioCapture` / `display-capture` / `speaker-selection`，其余拒绝并写日志；新增 `media:status` IPC 读取 `systemPreferences.getMediaAccessStatus("microphone")`。
- 新增按 `DOMException.name` 分类的错误文案：`NotAllowedError/PermissionDeniedError` → 指路 Windows「设置 → 隐私和安全性 → 麦克风」；`NotFoundError` → 没有可用麦克风；`NotReadableError/TrackStartError` → 设备被占用或驱动异常；不再把所有失败都说成「没有录音权限」。Toast 支持「打开 Windows 麦克风设置」按钮。
- 新建会议弹窗新增「麦克风设备」下拉：枚举 audioinput（显示真实设备名），可选系统默认或指定设备；选择系统声音时隐藏设备下拉。
- 采集约束逐级回退：指定设备/带降噪约束失败（Overconstrained / NotFound / NotReadable 等）时退回默认设备或 `{ audio: true }`；权限被拒（NotAllowed）不重试。
- 日志补全：`[yanlu] audio-inputs`、`permission-request ... allowed=true`、`display-media request ... video=false audio=true`、`[yanlu] capture-started`、`[yanlu] capture-failed ...`，全部汇总进 `<userData>\yanlu.log`。

### 修 v1.0.3 时又发现并修掉的 bug：新建会议弹窗按钮无反应

第一次在 v1.0.3 真机点「新建会议」，弹窗卡在「正在读取本机麦克风…」，设备列表只有一项、点「开始录音」无反应。日志：`renderer[3] Uncaught TypeError: $(...).forEach is not a function`。原因是我重写弹窗时把数组遍历误写成了单元素 `$`（应为 `$$`），抛错让后续的「开始录音」按钮绑定与设备枚举都没执行。已改为 `$$`，并补了 7 项 jsdom 回归断言（弹窗打开、有设备下拉、默认单选、开始按钮已绑定、系统声音单选隐藏下拉、切回麦克风恢复、无 JS 错误）。另外顺手修了 `toast(msg, "error")` 传字符串时错误样式不生效的问题。

## 本机真实桌面实测（v1.0.3，2026-12-16 20:44–20:50，用户当前这台 Windows）

| 步骤 | 结果 | 证据 |
|---|---|---|
| 从资源管理器打开 `release\言录-win-x64\言录.exe` → SmartScreen 点「运行」 | 启动器 attempt 1 失败 → attempt 2 `--no-sandbox` → 主窗口出现（1860×1192），侧栏显示 v1.0.3 | `docs/screenshots/13-v1.0.3-home.png`；`docs/evidence/yanlu-v1.0.3.log` |
| 点「新建会议」 | 弹窗正常打开；约 1 秒后显示「找到 2 个麦克风」；下拉含「耳机 (3- ROSE OpenFeel) (Bluetooth)」「麦克风阵列 (网易虚拟音频设备)」；出现权限提示与设备选择 | `docs/screenshots/14-v1.0.3-new-meeting.png`；日志 `audio-inputs {"count":2,...}` |
| 选「系统声音」→ 开始录音 | **成功进入录音页**：新会议 / 系统声音 / 正在录音 / 00:02 / 波形 / 实时字幕；日志 `permission-request media own=true allowed=true` → `display-media request ... video=false audio=true` → `display-media callback done (audio only, loopback)` → `capture-started {"source":"system","label":"System audio","deviceId":"loopback",...}`。随后点「放弃本次记录」并确认，**未保存** | `docs/screenshots/15-v1.0.3-system-recording.png` |
| 麦克风（系统默认 = 蓝牙耳机）→ 开始录音 | **成功进入录音页**：新会议 / 麦克风 / 正在录音 / 00:04，**没有任何权限错误**；日志 `permission-request media ... allowed=true mediaTypes=["audio"]` → `capture-started {"source":"mic","label":"Default - 耳机 (3- ROSE OpenFeel) (Bluetooth)","deviceId":"default",...}`。但这台机器该蓝牙耳机当时没有拾到声音（波形平、0 轮发言）。已放弃，未保存 | `docs/screenshots/16-v1.0.3-mic-recording.png` |
| 在弹窗里展开「麦克风设备」下拉，选「麦克风阵列 (网易虚拟音频设备)」→ 开始录音 | 下拉可选 3 项（系统默认 / 蓝牙耳机 / 麦克风阵列）；选中后 ComboBox 值更新；开始录音成功进入录音页，日志 `capture-started {"source":"mic","label":"麦克风阵列 (网易虚拟音频设备)","deviceId":"9667cb8c...","sampleRate":44100,...}`。本机试播 8 秒示例音频后仍未见波形/字幕（可能当前默认输出也在蓝牙耳机上未出声），不能据此确认声学拾音效果。已放弃，未保存 | `docs/screenshots/17-v1.0.3-mic-array.png`、`18-v1.0.3-mic-audio-test.png` |
| 打开设置页 | 「麦克风权限」显示「已允许（系统设置）」（`mediaStatus.mic = granted`），并有「打开系统设置」按钮 | `docs/screenshots/19-v1.0.3-settings-mic.png` |
| 关闭窗口 | `process exit 0` / `quit` 干净退出；测试会议均未落盘 | `docs/evidence/yanlu-v1.0.3.log` |

> 说明：日志逐行原文见 `docs/evidence/yanlu-v1.0.3.log` 与 `docs/evidence/yanlu-launcher-v1.0.3.log`；SmartScreen（点「运行」）、启动链路、日志位置等见 `docs/troubleshooting.md`。

## 发布产物

| 文件 | 大小 | 说明 |
|---|---|---|
| `言录-win-x64-v1.0.3.zip` | 约 726 MB | 免安装便携版：解压后双击 `言录.exe`（含 Electron 43.3.0 运行时、源码、全部模型） |
| `yanlu-win-x64-v1.0.3.zip`（GitHub 资产名，ASCII） | 同左 | 与本地 zip 字节一致 |
| `言录-win-x64/` | 约 1.05 GB | 已解压目录 |
| `SHA256SUMS.txt` | — | zip 的 SHA-256 |
| `RELEASE_NOTES.md` | — | 本文件 |

**SHA-256（zip）**：见 `SHA256SUMS.txt`（zip 自引用，故不写进包内；发布页与本文件同目录均可查）。

- GitHub 发布页：<https://github.com/Duanyy0813/yanlu/releases/tag/v1.0.3>
- 直接下载：<https://github.com/Duanyy0813/yanlu/releases/download/v1.0.3/yanlu-win-x64-v1.0.3.zip>
- 源码仓库：<https://github.com/Duanyy0813/yanlu>

## 下载与安装（请按顺序）

1. 下载 `yanlu-win-x64-v1.0.3.zip`（约 726 MB），用资源管理器「全部解压缩」；**请解压到普通可写目录**（如 `D:\yanlu` 或桌面），不要在压缩包里直接运行。
2. 校验：`Get-FileHash .\言录-win-x64-v1.0.3.zip -Algorithm SHA256`，与 `SHA256SUMS.txt` / 上面的值比对。
3. 进入 `言录-win-x64\`，双击 `言录.exe`。首次运行会先出现 Windows Defender SmartScreen（本机为「目前无法访问 Microsoft Defender SmartScreen」蓝窗，发布者未知）——**点「运行」**（若为「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」）。未签名 exe 出现该提示是正常的；可选：右键 zip → 属性 → 勾选「解除锁定」后再解压，减少拦截。
4. 进入主界面后点「新建会议」：选择「麦克风」会列出本机可用的输入设备（默认 + 各麦克风）；选择「系统声音」则采集音频回环（不采集屏幕画面）。点「开始录音」。
5. 想免安装固定使用：双击 `安装言录.bat`，会复制到 `%LOCALAPPDATA%\Programs\言录` 并建桌面快捷方式（无需管理员权限）；`启动言录.bat` 直接启动便携版。

从 v1.0.2 / 更早版本升级：**整体替换目录**（或重新运行新版 `安装言录.bat`），不要只换 exe。旧版本留下的 `%APPDATA%\言录\data` 或 `user-data\data` 里的会议数据可保留，新版会继续读取同一个数据目录（在 `%APPDATA%\言录` 可写时）。

## 录音权限 / 开始录音失败时怎么查

1. **先看「新建会议」弹窗的麦克风设备列表**：能看到设备名说明枚举与权限探测正常。默认设备没声音（如本机蓝牙耳机）时，换一个麦克风再试；弹窗底部有「找到 N 个麦克风」提示。
2. **系统声音**：本版只采音频回环。开始后 1–3 秒进入录音页即成功；若仍失败，Toast 会给出具体原因（不再笼统说权限），并把 `[yanlu] capture-failed ...` 写入日志。
3. **错误文案对应**：`NotAllowedError` → Windows「设置 → 隐私和安全性 → 麦克风」打开「允许桌面应用访问麦克风」，或在设置页点「打开系统设置」；`NotFoundError` → 没插麦克风/被禁用；`NotReadableError` → 设备被其他程序独占、驱动异常，换一个设备；`OverconstrainedError` → 约束不满足（已自动回退）。
4. **看日志**：`<userData>\yanlu.log`（本机回退到 `言录-win-x64\user-data\yanlu.log`）搜索 `media access`、`permission-request`、`display-media request`、`[yanlu] audio-inputs`、`[yanlu] capture-started`、`[yanlu] capture-failed`。启动问题（SmartScreen、`.yanlu-ready` 残留、DSH 终端拉不起）仍见 `docs/troubleshooting.md`。

## 本版功能（与 v1.0.0–v1.0.2 相同）

言录是 Windows 桌面会议记录应用：会议中实时把语音转成文字、按声纹自动区分发言人；会末四步（转写收尾 → 声纹校准 → 生成纪要 → 整理文档）生成摘要、要点、决议、行动项（负责人 / 截止时间）、待跟进与逐字稿，并导出 Word / Markdown。语音识别与声纹全部在本机 CPU 运行（VAD + 流式 Zipformer + 离线 SenseVoice 精修 + CT-Transformer 标点 + CAM++ 声纹聚类），音频不出设备；仅会末把逐字稿文本（配置了 API Key 时）发给云端 LLM，无 Key 自动退回本地抽取式纪要。支持麦克风、Windows 系统声音回环、导入 WAV，以及内置示例会议。

## 验证结果

| 测试 | 结果 |
|---|---|
| `tests/unit.js` | 33 项断言全部通过 |
| `tests/renderer-smoke.js` | **34 项**全部 PASS（原 27 项 + v1.0.3 新增 7 项新建会议弹窗回归） |
| `tests/startup-smoke.js` | mock Electron 加载真实 `main.js`：whenReady → 建窗口 → 28 个 IPC handler → demo 会议 → 导出 MD/docx，**19 项全 PASS** |
| `tests/e2e-demo.js` | 3 位发言人 / 14 轮 / 26/26 段归属正确；4 项决议 + 4 项行动项（v1.0.2 时点，v1.0.3 未改核心管线） |
| `tests/e2e-real.js` | 真实 AISHELL-4 会议 0–180 s：覆盖 95.9%，近似 DER 8.2%（v1.0.2 时点） |
| 真实桌面录音（v1.0.3） | 系统声音：录音页 + 实时字幕成功；麦克风：默认设备与麦克风阵列均成功启动采集；设置页显示麦克风权限「已允许」 |

## 已知限制（请先读）

- **exe 未做代码签名**：首次运行会遇 SmartScreen，按上文点「运行」。
- **本机麦克风没有拾到可辨认的声学输入**：默认设备是蓝牙耳机（无信号），换「麦克风阵列 (网易虚拟音频设备)」后启动成功但试播时波形仍平；这是设备/输出路由问题，应用侧权限与采集启动已成功。若你的默认麦克风没声音，在「新建会议」里换一个设备。
- **系统声音回环**会录到本机正在播放的所有声音——测试或会议时请避免同时播放无关音频。我们在验证后立即「放弃本次记录」，未保存任何测试录音。
- 云端纪要未用真实 API Key 联网验证（本环境没有 Key）；本地兜底纪要基于规则，质量弱于 LLM。
- 保存对话框、另存为、导出按钮尚未在真实窗口逐项点击（由单元测试 / jsdom / 真实 Chromium 预览 / startup-smoke 覆盖）；「打开系统设置」按钮未实际点击。
- 声纹需要 ≥1.5 s 长句建立锚点；串音、音色相近时会分错，可用「改名 / 合并」或声纹库纠正；真实远场会议中 3 个 <1.5 s 的零星说话人被并入主要簇。
- 导入音频仅支持 WAV；流式中间字幕不带发言人（句子结束后才定）；仅 Windows 优化。
- 在 DSH 构建环境的受管终端里直接拉起的 Electron 仍会被宿主沙箱在约 5.7 秒后杀掉；请从桌面资源管理器启动。

## 技术栈与许可

- 应用代码：MIT；Electron 43.3.0（MIT）；docx（MIT）；sherpa-onnx-node 2.0.4（Apache-2.0）；启动器为自研 C#（.NET Framework 4 自带 WinForms，无需额外安装）。
- 模型（全部本地运行）：Silero VAD、Streaming Zipformer zh int8、SenseVoice Small int8、CT-Transformer 标点 int8、3D-Speaker CAM++（来源：sherpa-onnx 模型发布 / huggingface `csukuangfj/*`、`onnx-community/silero-vad`；随包保留 Electron `LICENSE` / `LICENSES.chromium.html`）。
- 真实会议测试音频：AISHELL-4（OpenSLR SLR111）测试切片 `L_R004S03C01` 前 180 s，来自 hf-mirror `ggfox00000/dia-aishell4-test`（Apache-2.0）。

## 从源码构建发布包

```bash
cd yanlu
npm install --ignore-scripts
npm run setup -- --check        # 校验 models/ 10 个文件
node scripts/build-launcher.js  # 用系统 csc 编译 scripts/launcher.cs → scripts/yanlu-launcher.exe
npm run package                 # 生成 release/言录-win-x64 便携目录（言录.exe=启动器，言录-runtime.exe=Electron）
python scripts/make-zip.py      # 生成 UTF-8 文件名 zip（需 Python 3.8+）
npm test                        # unit + renderer-smoke
node tests/startup-smoke.js     # 主进程启动冒烟（mock Electron）
```

## v1.0.3 变更清单

- `src/renderer/app.js`：重写 `beginRecording` / `startCapture` / `openMicStream`；新增 `mediaErrInfo` / `mediaErrorText` / `logMedia` / `loadMicDevices`；`promptNewMeeting` 加麦克风设备下拉与权限提示、修复 `$`→`$$` 导致的弹窗失效；设置页显示麦克风权限状态；`toast` 兼容字符串 type。
- `src/main/main.js`：引入 `systemPreferences`；`setupMediaPermissions()`（request/check handler 仅允许本应用窗口的媒体权限）；`media:status` / `app:openMicSettings` 两个 IPC；display-media handler 改为可 audio-only 回环、只在请求视频时才取屏幕源；`console-message` 转发到 yanlu.log；启动日志记录 media 状态。
- `src/preload/preload.js`：移除跨 contextBridge 返回 MediaStream 的 `captureSystemAudio`；新增 `getMediaStatus`、`openMicSettings`。
- `src/renderer/styles.css`：弹窗设备选择 `.m-field` / `.m-label` / `.m-hint` 样式。
- `src/renderer/mock.js`：补 `getMediaStatus` / `openMicSettings` mock（浏览器预览用）。
- `tests/renderer-smoke.js`：新增第 8 节 7 项新建会议弹窗回归；`tests/startup-smoke.js` 版本与 handler 数同步。
- 文档与截图：新增 `docs/screenshots/13..19`、`docs/evidence/yanlu-v1.0.3.log`、`yanlu-launcher-v1.0.3.log`；README / troubleshooting / RELEASE_NOTES 同步 v1.0.3。
- 版本号 1.0.2 → 1.0.3（package.json / package-lock.json / 测试断言）。

## 发布包目录速览

```text
言录-win-x64/
├─ 言录.exe                   原生启动器（v1.0.3，9 KB）
├─ 言录-runtime.exe           Electron 43.3.0 运行时（225 MB）
├─ 启动言录.bat / 安装言录.bat / 使用说明.txt / LICENSE / LICENSES.chromium.html
├─ yanlu-launcher.log         启动器日志（首次启动后生成）
├─ user-data/                 仅在 %APPDATA% 不可写时回退使用（含 yanlu.log、data/）
├─ resources/models/          vad / streaming-zipformer / sense-voice / speaker / punct（约 698 MB）
└─ resources/app/             src/、scripts/、docs/、tests/、test-fixtures/、assets/、README.md、node_modules/
```
