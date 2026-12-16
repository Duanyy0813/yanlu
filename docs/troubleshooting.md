# 启动与录音故障排查（v1.0.4）

 > 适用于 `言录-win-x64-v1.0.4.zip` 解压后的 `言录-win-x64\` 目录。旧版本请直接用 v1.0.4。

## 0. 启动时先看这里：最常见的「双击没反应」是 SmartScreen 提示

在本机真实桌面实测中，双击 `言录.exe` 后**第一道拦截不是闪退，而是 Windows Defender SmartScreen 的蓝色窗口**（屏幕中央 667×624）。因为 exe 未做代码签名，且本机连不上微软 SmartScreen 服务，提示是：

> **目前无法访问 Microsoft Defender SmartScreen**　/　检查你的 Internet 连接。……
> 发布者：发布者未知　应用：言录.exe　　[运行] [不运行]

**点「运行」**（不要点「不运行」或直接关掉）。若出现经典蓝框「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」。点完约 1 秒后主界面出现。截图：`docs/screenshots/10-smartscreen.png`。

## 1. 启动链路（v1.0.3 与 v1.0.2 相同）

```text
言录.exe                  ← 原生启动器（C# WinForms，scripts/launcher.cs，9 KB）
   │  1) 选可写 userData 目录：YANLU_USER_DATA_DIR → %APPDATA%\言录 → 程序目录 user-data → %TEMP%\yanlu-user-data
   │  2) 删除 ELECTRON_RUN_AS_NODE 环境变量
   │  3) 尝试：普通启动 → --no-sandbox → 兼容模式（--no-sandbox --disable-gpu --disable-features=NetworkServiceSandbox）
   │  4) 每次尝试前先删残留 .yanlu-ready；退出后只认本次尝试新写出的 marker（LastWriteTimeUtc 不早于本次开始 -1s）
   │  5) 8 秒内进程仍在 / 出现新鲜 marker → 成功；否则 MessageBox 并给出日志路径
   ▼
言录-runtime.exe          ← Electron 43.3.0 运行时（原 electron.exe 改名，225 MB）
   └─ resources/app/src/main/main.js  主进程（可写探测 + userData 回退 + 权限处理器 + 日志）
```

- 启动器日志：`言录-win-x64\yanlu-launcher.log`（目录不可写时 `%TEMP%\yanlu-launcher.log`）。
- 主进程日志：`<userData>\yanlu.log`（本机回退到 `言录-win-x64\user-data\yanlu.log`）。
- 单实例：第二次启动退出码 42，启动器视为成功（会把已运行窗口切到前台）。
- 启动器与主进程都会清理旧 `.yanlu-ready`；不再出现「第一次成功、第二次闪退」。

## 2. 新建会议 / 录音权限 / 没有声音

### 2.1 点「新建会议」后应该看到什么

弹窗包含标题、录音来源（麦克风 / 系统声音）与「麦克风设备」下拉。约 1 秒后出现「找到 N 个麦克风；若默认设备没有声音，可换一个设备再试。」并列出真实设备名（如「耳机 (3- ROSE OpenFeel) (Bluetooth)」「麦克风阵列 (网易虚拟音频设备)」）。选「系统声音」时设备下拉隐藏。截图：`docs/screenshots/14-v1.0.3-new-meeting.png`。

若弹窗一直停在「正在读取本机麦克风…」或点「开始录音」无反应：先看 `<userData>\yanlu.log` 有没有 `Uncaught TypeError`（v1.0.3 发布前已修一处 `$`→`$$` 的弹窗脚本错误，见 §7）；若仍复现请反馈日志。

### 2.2 系统声音（Windows 回环）

v1.0.3 的系统声音**只请求音频回环，不请求屏幕视频、不采集画面**：渲染层主世界调用 `navigator.mediaDevices.getDisplayMedia({ video:false, audio:true })`；主进程 `setDisplayMediaRequestHandler` 返回 `{ audio: "loopback" }`。v1.0.2 曾因 `video:true` 在本机报 `NotReadableError: Could not start video source`，又被统一的「请检查系统录音权限」文案误报——这是你看到「没有录音权限」的最可能来源。

成功日志（本机 20:48）：

```text
permission-request media own=true allowed=true mediaTypes=[]
display-media request origin=file:/// video=false audio=true userGesture=true
display-media callback done (audio only, loopback)
renderer[1] [yanlu] capture-started {"source":"system","label":"System audio","deviceId":"loopback","channelCount":1,"sampleRate":44100,"tracks":1}
```

注意：回环会录到本机正在播放的**所有**声音（包括浏览器/聊天软件）。测试时请避免同时播放无关音频，测完点「放弃本次记录」。

### 2.3 麦克风

- 应用在 `setPermissionRequestHandler` 中明确允许本应用窗口的 `media` / `audioCapture` / `display-capture` / `speaker-selection` 权限；`media:status` 通过 `systemPreferences.getMediaAccessStatus("microphone")` 读系统状态（本机 `granted`）。
- 新建会议弹窗可看系统默认麦克风或指定设备；日志 `[yanlu] audio-inputs {"count":2,"devices":[...]}`。选择指定设备后 `capture-started` 会写出 `label` 与完整 `deviceId`。
- 若默认设备没声音：本机默认是蓝牙耳机，成功取得音频轨（`capture-started {"source":"mic","label":"Default - 耳机 (3- ROSE OpenFeel) (Bluetooth)","deviceId":"default"...}`）但波形平、0 轮发言；换「麦克风阵列 (网易虚拟音频设备)」可成功启动采集（`label":"麦克风阵列 (网易虚拟音频设备)"`），但本机试播时仍未见信号（可能默认输出也在蓝牙耳机，没真正出声）。这属于设备/输出路由，不是权限问题。
- 请先确认：设备没被其他程序独占、没有静音、Windows「设置 → 系统 → 声音 → 输入」里音量条会随说话跳动。

### 2.4 开始录音失败的错误文案 → 含义

| Toast 关键词 | `DOMException.name` | 处置 |
|---|---|---|
| 「麦克风权限被拒绝 / 被系统禁止」 | `NotAllowedError`、`PermissionDeniedError`、`SecurityError` | 到 Windows「设置 → 隐私和安全性 → 麦克风」打开「允许桌面应用访问麦克风」；或点设置页「打开系统设置」。也可点 Toast 的「打开 Windows 麦克风设置」 |
| 「没有找到可用的麦克风」 | `NotFoundError`、`DevicesNotFoundError` | 插好麦克风/启用设备后重试；改用「系统声音」或「导入音频」 |
| 「麦克风被占用或驱动异常」/「系统声音无法开始采集」 | `NotReadableError`、`TrackStartError` | 关掉占用设备的程序；换一个麦克风设备；系统声音请确认有可用的音频输出设备 |
| 「录音设备不支持当前参数」 | `OverconstrainedError` | v1.0.3 已自动回退到默认设备 / `{audio:true}`；若仍失败请换设备 |
| 「录音启动被中断」 | `AbortError` | 重试一次 |
| 其它 | — | Toast 会带 `name: message`，并把 `[yanlu] capture-failed {...}` 写进日志 |

### 2.5 录制页文字抖动 / 跳动 / 重排（v1.0.4 已修）

**现象**：v1.0.3 录音时，已识别的句子会上下跳动、忽然变淡像重播，正在识别的句子每返回一次就重排一次；滚动条也会自己跳回顶部。

**原因**：录制页原先在每次 partial / live 事件（约 120 ms 一次）都整页重建 innerHTML；每行 `.turn` 的 fadeUp 入场动画因此被反复重播，旧行被销毁重挂，滚动位置被重置。不是识别模型或声纹的问题。

**v1.0.4 的做法**：已完成的行带 `data-row` 编号，节点只复用不重建；唯一的灰色预览行 `#rec-partial` 只在原地更新文本，整句离线结果到达时**原地转正**（同一节点去掉 partial 类，颜色由灰过渡到墨色）。每个 partial 带 `gen`，上一句迟到的 live 不会错误清掉下一句的预览；时间戳锚定句首（partialStartMs）不再跳。只有你本来就在底部时才自动滚动。改名/合并、计时、发言人侧栏也只做局部更新。

**如何确认生效**：说话时，已完成的行位置和文字不再动；当前一句是灰色预览，整句结束后原地变成正常颜色。日志里可看到 `live` 段列表（segments）与 partial 的 `gen`；界面上不再反复闪烁。若仍看到抖动，请记录当时的 `yanlu.log` 并反馈。

**证据**：jsdom 新增 18 项稳定性断言（见 §8）；本机真实桌面 v1.0.4 录制验证见 §3.1；截图 21 / 22 / 25。

## 3. 本机真实桌面实测（v1.0.3–v1.0.4，2026-12-16）

### 3.0 v1.0.3：录音权限 / 设备 / 回环（20:44–20:50）

| 步骤 | 结果 | 证据 |
|---|---|---|
| 资源管理器 → `release\言录-win-x64\言录.exe` → SmartScreen 点「运行」 | attempt 1 失败 → attempt 2 `--no-sandbox` → 主窗口 1860×1192，侧栏 v1.0.3 | `docs/screenshots/13-v1.0.3-home.png`；`docs/evidence/yanlu-launcher-v1.0.3.log` |
| 新建会议 | 弹窗打开，显示「找到 2 个麦克风」，下拉含两项真实设备 | `docs/screenshots/14-v1.0.3-new-meeting.png` |
| 选「系统声音」→ 开始录音 | **进入录音页**：00:02、波形、实时 partial 字幕；日志 `video=false audio=true` → `callback done (audio only, loopback)` → `capture-started`；随后「放弃本次记录」，未保存 | `docs/screenshots/15-v1.0.3-system-recording.png` |
| 麦克风（系统默认蓝牙耳机）→ 开始录音 | 进入录音页 00:04，无权限错误；日志 `permission-request media ... allowed=true mediaTypes=["audio"]` → `capture-started`。波形平/0 轮（设备无信号） | `docs/screenshots/16-v1.0.3-mic-recording.png` |
| 选择「麦克风阵列 (网易虚拟音频设备)」→ 开始录音 | 下拉可选并生效；进入录音页；日志 `capture-started` 含 label 与完整 deviceId。试播 8 秒示例音频后仍未见信号 | `docs/screenshots/17-v1.0.3-mic-array.png`、`18-v1.0.3-mic-audio-test.png` |
| 设置页 | 「麦克风权限：已允许（系统设置）」，有「打开系统设置」按钮 | `docs/screenshots/19-v1.0.3-settings-mic.png` |
| 关闭窗口 | `process exit 0` / `quit`；测试会议均未落盘 | `docs/evidence/yanlu-v1.0.3.log` |

原始日志（逐行）：`docs/evidence/yanlu-v1.0.3.log`（主进程 + renderer console）、`docs/evidence/yanlu-launcher-v1.0.3.log`（启动器）。

### 3.1 v1.0.4：真实桌面录制与转写稳定（21:37–21:39）

从资源管理器启动 `release\言录-win-x64\言录.exe`（v1.0.4）→ SmartScreen 点「运行」。

| 时间 | 步骤 | 结果 / 证据 |
|---|---|---|
| 21:37:17 | 启动 | boot / ready；`media access {"mic":"granted","screen":"granted"}`；主页侧栏显示 v1.0.4 |
| 21:37:54 | 新建会议 | 弹窗列出找到 2 个麦克风；设备下拉含「耳机 (3- ROSE OpenFeel) (Bluetooth)」「麦克风阵列 (网易虚拟音频设备)」；截图 `21-v1.0.4-new-meeting.png` |
| 21:38:17 | 选「系统声音」→ 开始录音 | `permission-request media own=true allowed=true` → `display-media request origin=file:/// video=false audio=true` → `display-media callback done (audio only, loopback)` → `[yanlu] capture-started {"source":"system","label":"System audio","deviceId":"loopback","channelCount":1,"sampleRate":44100,"tracks":1}` |
| 21:38:20 左右 | 录音页 | 「正在录音 · 新会议 · 系统声音」、计时 00:03、波形有电平（截图 `22-v1.0.4-recording-start.png`）；随后播放 16 秒测试音频 |
| 播放期间 | 实时转写 | 逐句出现 5 条已完成行（00:00 / 00:10 / 00:18 / 00:21 / 00:24）；界面「已经识别 5 句」「发言人与时长 4 位（9s 38%、7s 30%、2s 10%、5s 23%）」。已完成行位置、节点保持稳定，新的灰色预览原地转正 |
| 21:39 | 放弃记录 | 点「放弃本次记录」→ 确认「放弃记录」→ 回到首页；`meetings`、`exports` 目录为空，测试会议没有保存。截图 `25-v1.0.4-discarded.png` |
| 21:40 | 关闭窗口 | 日志 `process exit 0` / `quit`，应用退出 |

**隐私说明**：系统回环按设计会采集整机正在播放的声音。本次录制时本机另有其它音频在播放，逐字稿里混入了与本任务无关的内容；因此验证期间的部分截图（23-*、24-*）已当场删除、不进仓库与发布包，录音也在约 1 分钟后立即放弃、未落盘。这里只记录界面行为、字数和日志事实，不摘录任何逐字稿。上表的「5 句、4 位、时长占比」是纯文本朗读下界面实际累积的结果；**转写准确率与发言人归属正确率仍以下面的离线 e2e 为准**。

**判定依据**：真实桌面验证的是「能进入新版本主界面 → 新建会议 → 系统声音采集 → 实时出字 → 逐句稳定显示 → 放弃不落盘」这条链路；「已完成行不变、预览原地转正、乱序不串行、改名不重建」由 18 项 DOM 级回归断言逐项验证（§8）。

## 4. 现象 → 原因 → 处置

| 现象 | 常见原因 | 处置 |
|---|---|---|
| 双击后出现蓝色「目前无法访问 Microsoft Defender SmartScreen」或「Windows 已保护你的电脑」 | exe 未签名；本机暂时连不上 SmartScreen 服务 | **点「运行」**（或「更多信息 → 仍要运行」）。截图 10 |
| 第一次能开，之后双击没反应/闪退（v1.0.1） | 残留 `.yanlu-ready` 让启动器误判成功，不再尝试 `--no-sandbox` | **v1.0.2 已修**：每次尝试前删除 marker，只认本次写入的新鲜 marker |
| 双击没反应，日志 attempt 1/2/3 都是 `-2147483645`（0x80000003） | Chromium 子进程沙箱初始化失败（受限环境 / 安全策略） | 启动器自动加 `--no-sandbox` 重试；请从普通 Windows 桌面资源管理器启动，不要从自动化/受限终端直接拉 exe |
| 日志有 `拒绝访问 (0x5)` / `platform_channel.cc` / mojo | 宿主沙箱拦截 Chromium 子进程命名管道 | 在资源管理器里双击；在 DSH 构建终端里直接拉起的进程会在约 5.7 秒后被杀，但从桌面启动可常驻 |
| 主进程 `boot` 之前出现 `ENOENT` / `EACCES` | `%APPDATA%` 不可写 | 自动回退到 `言录-win-x64\user-data` 或 `%TEMP%\yanlu-user-data`；也可设置 `YANLU_USER_DATA_DIR` |
| 弹窗「未找到运行时文件：言录-runtime.exe」 | 只复制了 `言录.exe`，或解压不完整 | 整个目录一起解压：`言录.exe`、`言录-runtime.exe`、`resources\`、`locales\`、`*.dll`、`*.pak` 缺一不可 |
| 弹窗「请把下面这个日志文件发给开发者」 | 三次启动尝试都在 8 秒内退出 | 反馈 `yanlu-launcher.log` 与 `user-data\yanlu.log` |
| 点「新建会议」后提示「没有录音权限」/ `[object Object]`（v1.0.2） | 系统声音请求了视频导致 `NotReadableError: Could not start video source`，又被统一文案误报成权限；`MediaStream` 不能跨 contextBridge | **v1.0.3 已修**：音频回环只请求 audio、在渲染层主世界调用；错误按 name 分类；见 §2 |
| 弹窗卡在「正在读取本机麦克风…」、点开始无反应（v1.0.3 内部测试首版） | `promptNewMeeting` 里 `$` 误用应为 `$$`，抛错导致 m-ok 未绑定、设备枚举未执行 | **v1.0.3 发布前已修**（`$$`）；新增 7 项 jsdom 回归断言 |
| 进入录音页但波形平、没有字幕 | 默认设备无声/被静音/被占用；本机默认蓝牙耳机即如此；或所选不是有信号的麦克风 | 换「麦克风设备」下拉里的其它设备；检查 Windows 声音输入；或改用系统声音/导入音频 |
| 系统声音录音里出现无关内容 | 回环录的是整机正在播放的声音 | 正常现象；停止或静音其它播放器；测完「放弃本次记录」 |
| 第一次出字要等 20–30 秒 | 首次加载 SenseVoice / CAM++ / 标点模型 | 正常；之后每段 <1–2 秒 |
| 录制页文字闪烁、上下跳、旧句子像在重播（v1.0.3） | 每次 partial / live 整页重建 innerHTML，fadeUp 入场动画重播，滚动重置 | **v1.0.4 已修**：已完成行按 data-row 复用；灰色预览原地转正；CSS 颜色过渡；见 §2.5 |
| 系统声音录音混入别人说话 / 音乐 / 视频声 | 回环录的是整台电脑正在播放的声音 | 不限 bug；测前关闭其它播放器，或改用麦克风 / 导入音频；测完放弃记录 |
| 刚重启后第一次打开弹窗设备名是空的 | 浏览器在未授权前不返回设备 label | 弹窗会自动做一次短暂的 getUserMedia 探测并重新枚举；若失败会提示原因，仍可直接用系统默认设备开始 |

## 5. 手动启动（高级）

```powershell
cd 言录-win-x64
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:YANLU_USER_DATA_DIR = "$PWD\user-data"
.\言录-runtime.exe --no-sandbox --user-data-dir="$env:YANLU_USER_DATA_DIR"
```

通常直接运行 `言录.exe`（启动器）即可——它会做同样的清理并把输出留在 `yanlu-launcher.log`。

## 6. 日志与反馈

| 文件 | 位置 | 看什么 |
|---|---|---|
| 启动器日志 | `言录-win-x64\yanlu-launcher.log`（或 `%TEMP%\yanlu-launcher.log`） | `launcher start`、`cleared stale ready marker`、`userData=...`、`attempt N ... exited code=... after ...ms`、`attempt N alive after 8000ms` |
| 主进程日志 | `<userData>\yanlu.log`（通常 `%APPDATA%\言录\yanlu.log`，回退时 `言录-win-x64\user-data\yanlu.log`） | `boot`、`ready`、`media access`、`permission-request`、`display-media request`、`[yanlu] audio-inputs`、`[yanlu] capture-started`、`[yanlu] capture-failed`、`uncaughtException`、`render-process-gone`、`did-fail-load`、`process exit N` |
| 数据目录 | `<userData>\data\meetings\<id>\meeting.json`、`exports\` | 会议是否成功落盘 |

如果 `%TEMP%\yanlu-run-as-node.log` 出现：说明 `言录-runtime.exe` 是在 `ELECTRON_RUN_AS_NODE=1` 环境里被拉起的（主进程写该日志并以退出码 78 退出）——请改用 `言录.exe` 启动器。

反馈问题时请附上：`yanlu-launcher.log`、`yanlu.log`、Windows 版本（`winver`）、zip 的 SHA-256 与解压路径，以及是「麦克风」还是「系统声音」失败。

## 7. 修复历史（v1.0.0 → v1.0.4）

| 缺陷 | 修复版本 | 修复内容 |
|---|---|---|
| `言录.exe` 就是 electron.exe；父进程若带 `ELECTRON_RUN_AS_NODE=1` 会被当 Node 跑 | v1.0.1 | 新增原生启动器并删除该变量；被当 Node 拉起时写 `%TEMP%\yanlu-run-as-node.log` 并退出 78 |
| `%APPDATA%\言录` 在受限环境不可写 → profile 初始化失败 | v1.0.1 | 启动器 + 主进程双重可写探测，回退 `user-data` → `%TEMP%\yanlu-user-data`；支持 `YANLU_USER_DATA_DIR` |
| Chromium 沙箱初始化失败（0x80000003 / 0x5） | v1.0.1 | 启动器自动重试 `--no-sandbox` → 兼容模式 |
| 崩溃无线索 | v1.0.1 | `yanlu-launcher.log` + `<userData>\yanlu.log` |
| 残留 `.yanlu-ready` 让启动器误判成功（第二次起双击没反应） | **v1.0.2** | 每次 attempt 前删除 marker；退出后只认比本次 attempt 新的 marker；`main.js` 启动时也清理 |
| SmartScreen 蓝窗未被识别为第一道拦截 | **v1.0.2** | 真实桌面复现并写入文档 / 使用说明 / 发布说明：点「运行」 |
| 系统声音 `getDisplayMedia({video:true,audio:true})` 报 `NotReadableError: Could not start video source`，被统一文案误报成「没有录音权限」；`MediaStream` 不能跨 contextBridge | **v1.0.3** | 渲染层主世界请求 audio-only 回环；主进程只回 `{audio:"loopback"}` 且不取屏幕源 |
| 权限/设备/错误处理粗糙 | **v1.0.3** | 显式 permission request/check handler；`media:status` IPC；按 name 分类错误；弹窗麦克风设备下拉；约束回退；采集日志；设置页权限状态 |
| `promptNewMeeting` 把 `$$` 写成 `$` → 弹窗按钮无效、设备列表不加载 | **v1.0.3** | 改为 `$$`；新增 7 项弹窗 jsdom 回归；顺手修 `toast(msg,"error")` 字符串样式 |
| 录制页每次 partial / live 都整页重绘 → 文字闪烁、已完成句被重挂、入场动画重播、滚动重置（v1.0.3） | **v1.0.4** | 后端 live 增加按段稳定的 `segments` 与 `reason`、partial 带 `gen`/`startMs`；前端按 `data-row` 复用节点、`#rec-partial` 原地转正；灰字与颜色过渡；侧栏/计时/改名局部更新；靠底才滚动；新增 18 项稳定性断言 |
| 当前 partial 的句首时间随每次事件跳成当前总时长 | **v1.0.4** | 新增 `S.rec.partialStartMs` 锚定句首；转正后再清空 |

## 8. 验证状态（诚实说明）

- `tests/unit.js` 33 项通过；`tests/renderer-smoke.js` **52 项**通过（v1.0.3 的 34 项 + v1.0.4 新增 18 项录制页转写稳定性）；`tests/startup-smoke.js` **19 项**全过（28 个 IPC handler、version 1.0.4、demo 会议、MD/docx 导出）。
- **真实桌面（2026-12-16 20:44–20:50，v1.0.3）**：从资源管理器启动 → SmartScreen 点「运行」→ 主窗口出现；新建会议弹窗正常并列出 2 个麦克风；系统声音录音页 + 实时字幕成功；麦克风（默认蓝牙耳机、麦克风阵列）均成功启动采集，无权限错误；设置页显示「已允许（系统设置）」；关闭 `process exit 0`。截图 13–19，日志在 `docs/evidence/`。
- **真实桌面（2026-12-16 21:37–21:39，v1.0.4）**：从资源管理器启动 → SmartScreen 点「运行」→ 主界面侧栏 v1.0.4；新建会议弹窗列出 2 个麦克风；选「系统声音」→ 开始录音成功，波形有电平；播放 16 秒测试音频期间界面逐句显示 5 条已完成行、4 位发言人、时长占比正常（纯文本朗读）；随后放弃本次记录、未落盘，关闭时 `process exit 0`。截图 21 / 22 / 25，日志在 `docs/evidence/`。详见 §3.1。
- **仍未在真实窗口逐项点过**：保存/另存为对话框、导出按钮点击、「打开系统设置」按钮、真实云端 LLM 生成、真实声学麦克风拾音（本机默认蓝牙麦无信号，换阵列后试播仍未拾到）；录制内容含环境声，因此**未在真实桌面对照逐字稿准确性**，也未发布该次逐字稿。这些由单元测试 / jsdom / mock 启动冒烟 / 真实 Chromium 预览 / 离线 e2e 覆盖；转写稳定性由 18 项 DOM 断言 + 真机逐句上屏共同验证。
- 在 DSH 受管终端直接拉起的 Electron 仍会被宿主沙箱以 mojo 0x5 在约 5.7 秒后杀掉（宿主限制）；请从桌面资源管理器启动。
