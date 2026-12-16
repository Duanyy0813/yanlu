# 启动与故障排查（v1.0.2）

> 适用于 `言录-win-x64-v1.0.2.zip` 解压后的 `言录-win-x64\` 目录。v1.0.0 / v1.0.1 请直接换用 v1.0.2。

## 0. 请先看这里：最常见的「双击没反应」其实是 SmartScreen 提示

在本次真实桌面实测中，双击 `言录.exe` 后**第一道拦截不是闪退，而是 Windows Defender SmartScreen 的蓝色窗口**（屏幕中央 667×624）。本机在 2026-12-16 20:04 与 20:09 两次复现，截图见 `docs/screenshots/10-smartscreen.png`。

因为 exe 未做代码签名，且本机暂时连不上微软的 SmartScreen 服务，提示文案是：

> **目前无法访问 Microsoft Defender SmartScreen**
> 检查你的 Internet 连接。无法访问 Microsoft Defender SmartScreen，因此无法帮助你确定是否可以运行此应用。
> 发布者：发布者未知　应用：言录.exe
> 按钮：**运行** / 不运行

**点「运行」**（不要点「不运行」或直接关掉窗口）——约 1 秒后主界面就会出现。若出现的是经典蓝框「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」。

这一步点了以后，启动器才会真正运行：本机日志显示启动器尝试 2 加 `--no-sandbox` 后 0.9 秒到 `ready`，约 2 秒内看到主窗口「言录 · 会议发言记录」。

## 1. v1.0.2 的启动链路

```text
言录.exe                  ← 原生启动器（C# WinForms，scripts/launcher.cs 编译，9.0 KB）
   │  1) 挑选可写的 userData 目录
   │  2) 删除 ELECTRON_RUN_AS_NODE 环境变量
   │  3) 依次尝试：普通启动 → --no-sandbox → 兼容模式
   │  4) 每次尝试前先删除上一次残留的 .yanlu-ready；只认本次尝试新写出的标记
   │  5) 8 秒内进程仍在 / 出现本次的新鲜 .yanlu-ready → 成功；否则弹窗并给出日志路径
   ▼
言录-runtime.exe          ← Electron 43.3.0 运行时（原 electron.exe 改名，225 MB）
   └─ resources/app/src/main/main.js  主进程（启动自检 + 可写 userData 回退 + 日志）
```

启动器写日志到 `言录-win-x64\yanlu-launcher.log`（exe 目录不可写时退到 `%TEMP%\yanlu-launcher.log`）；主进程写日志到 `<userData>\yanlu.log`。`userData` 的挑选顺序（启动器与主进程各自探测）：

1. 环境变量 `YANLU_USER_DATA_DIR`（显式指定，优先级最高）；
2. `%APPDATA%\言录`（**数据目录 = `%APPDATA%\言录\data`**，与 v1.0.0 文档一致）；
3. `言录-win-x64\user-data`（便携目录内，适合受限环境 / U 盘）；
4. `%TEMP%\yanlu-user-data`。

> 主进程 `main.js` 在 `app.whenReady()` 之前独立再做一次可写探测，任何一处不可写都会自行回退，并把原因写进 `yanlu.log` 的 `boot ... notes=[...]` 行。所以即使不经过启动器直接运行 `言录-runtime.exe`，也能自愈。

## 2. 本机真实桌面实测（v1.0.2，2026-12-16 20:09–20:10）

测试机就是用户这台 Windows：直接从资源管理器的 `release\言录-win-x64` 窗口双击 / 打开 `言录.exe`（Windows UI Automation 的 ListItem Invoke），看到 SmartScreen → 点「运行」→ 窗口出现。

**证据**

| 截图 | 内容 |
|---|---|
| `docs/screenshots/10-smartscreen.png` | 双击后真正的第一道拦截：蓝色 SmartScreen 窗口（有「运行」按钮） |
| `docs/screenshots/11-v1.0.2-running.png` | 点「运行」后进入主界面（侧边栏显示 v1.0.2，首页三张卡片） |
| `docs/screenshots/12-v1.0.2-relaunch.png` | **第二次启动**（残留 `.yanlu-ready` 仍存在）后重新进入主界面，证明旧标记 bug 已修 |
| `docs/screenshots/08-app-running.png` / `09-app-meeting.png` | v1.0.1 首启成功与点击「查看示例会议」后的纪要页（同一台机器 20:04） |

本轮两次启动的原始日志副本：`docs/evidence/yanlu-launcher.log`（启动器）与 `docs/evidence/yanlu.log`（主进程）。

第一次启动日志（摘录）：

```text
2026-12-16 20:09:21 attempt 1 started pid=16488 args=--user-data-dir=...\user-data
2026-12-16 20:09:21 attempt 1 exited code=-2147483645 after 250ms
2026-12-16 20:09:21 attempt 2 started pid=11932 args=--user-data-dir=...\user-data --no-sandbox
2026-12-16 20:09:30 attempt 2 alive after 8000ms - treating as success
2026-12-16T12:09:21.969Z boot electron=43.3.0 packaged=true ...
2026-12-16T12:09:22.003Z ready userData=...\user-data dataDir=...\user-data\data
```

第二次启动（关闭窗口后 `.yanlu-ready` 仍在，旧版会因此误判成功直接退出）：

```text
2026-12-16 20:10:13 cleared stale ready marker before attempt 1
2026-12-16 20:10:13 attempt 1 started pid=34772 ...
2026-12-16 20:10:14 attempt 1 exited code=-2147483645 after 250ms
2026-12-16 20:10:14 attempt 2 started pid=15732 ... --no-sandbox
2026-12-16 20:10:22 attempt 2 alive after 8000ms - treating as success
2026-12-16T12:10:14.554Z ready ...
```

主界面验证：窗口标题 `言录 · 会议发言记录`，1860×1192；首页显示「让每一次发言，都被认真记下。」。在 v1.0.1 同一路径上还通过 UIA 点击「查看示例会议」进入了示例会议纪要页（摘要 / 要点 / 决议 / 行动项 / 逐字稿），说明 preload、IPC、渲染层在真实 Electron 窗口中工作。关闭窗口后日志为 `process exit 0` / `quit`（干净退出）。

## 3. 现象 → 原因 → 处置

| 现象 | 常见原因 | 处置 |
|---|---|---|
| 双击后出现蓝色「目前无法访问 Microsoft Defender SmartScreen」或「Windows 已保护你的电脑」 | exe 未做代码签名；本机暂时连不上 SmartScreen 服务 | **点「运行」**（或「更多信息 → 仍要运行」）。这是本机实测的首要原因；截图 10 |
| 第一次能打开，之后再次双击「没反应」/闪退 | v1.0.1 的启动器不会清掉上次留下的 `.yanlu-ready`，第一次尝试失败后误判成功直接退出 | **v1.0.2 已修**：每次尝试前删旧标记，仅认本次尝试写入的新鲜标记；若仍在 v1.0.1，可手动删除 `user-data\.yanlu-ready` 后重试 |
| 双击没反应，日志里 attempt 1 / 2 / 3 都以 `-2147483645`（0x80000003）退出 | Chromium 子进程沙箱初始化失败（受限环境、权限策略、安全软件） | v1.0.2 会自动带 `--no-sandbox` 重试（尝试 2 / 3）。若三次都失败，请到普通 Windows 桌面运行（不要在自动化/受限终端里直接拉 exe），或反馈日志 |
| 日志里有 `拒绝访问 (0x5)` / `platform_channel.cc` / mojo | 宿主沙箱拦截 Chromium 子进程命名管道 | 在普通资源管理器里双击启动，不要从受管终端启动；启动器本身会尝试 `--no-sandbox`。在 DSH 构建终端里直接拉起的进程仍会被宿主在约 5.7 秒后杀掉，但从桌面启动（本次实测）可以常驻 |
| 主进程 `boot` 之前出现 `ENOENT` / `EACCES` / userData 回退 | `%APPDATA%` 不可写 | 自动回退到 `言录-win-x64\user-data` 或 `%TEMP%\yanlu-user-data`；也可手动设置 `YANLU_USER_DATA_DIR` |
| 弹窗「未找到运行时文件：言录-runtime.exe」 | 只复制了 `言录.exe`，或解压不完整 | 必须**整个目录**一起解压/复制：`言录.exe`、`言录-runtime.exe`、`resources\`、`locales\`、`*.dll`、`*.pak` 缺一不可。重新解压 zip |
| 弹窗「请把下面这个日志文件发给开发者」 | 启动尝试都在 8 秒内退出 | 把 `yanlu-launcher.log` 与 `user-data\yanlu.log`（或 `%APPDATA%\言录\yanlu.log`）一起反馈 |
| 杀毒软件报毒/隔离 | 未签名 Electron 应用 + 打包内的 `onnxruntime.dll` | 添加信任/排除后重新解压；校验 SHA-256 确认 zip 未被篡改 |
| 窗口能开，但录音/转写没反应 | 没有麦克风权限、默认输入设备不对；或模型目录缺失 | 设置页确认「模型」状态；`resources\models` 应含 10 个文件（`node scripts\setup.js --check`，需要 Node） |
| 第一次出字要等 20–30 秒 | 首次使用需加载 SenseVoice / CAM++ / 标点模型 | 正常现象；之后每段 <1–2 秒 |

## 4. 手动启动（高级）

```powershell
cd 言录-win-x64
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:YANLU_USER_DATA_DIR = "$PWD\user-data"
.\言录-runtime.exe --no-sandbox --user-data-dir="$env:YANLU_USER_DATA_DIR"
```

通常直接运行 `言录.exe`（启动器）即可——它会做同样的清理并把输出留在 `yanlu-launcher.log`。

## 5. 日志与反馈

| 文件 | 位置 | 看什么 |
|---|---|---|
| 启动器日志 | `言录-win-x64\yanlu-launcher.log`（或 `%TEMP%\yanlu-launcher.log`） | `launcher start`、`cleared stale ready marker`、`userData=...`、`attempt N ... exited code=... after ...ms`、`attempt N alive after 8000ms` |
| 主进程日志 | `<userData>\yanlu.log`（通常 `%APPDATA%\言录\yanlu.log`，回退时在 `言录-win-x64\user-data\yanlu.log`） | `boot ... notes=[...]`、`ready userData=... dataDir=...`、`uncaughtException`、`render-process-gone`、`did-fail-load`、`process exit N` |
| 数据目录 | `<userData>\data\meetings\<id>\meeting.json`、`exports\` | 会议是否成功落盘 |

如果 `%TEMP%\yanlu-run-as-node.log` 出现：说明 `言录-runtime.exe` 是在 `ELECTRON_RUN_AS_NODE=1` 的环境里被拉起的（主进程会写这份日志并以退出码 78 退出）——请改用 `言录.exe` 启动器。

反馈问题时请附上：`yanlu-launcher.log`、`yanlu.log`、Windows 版本（`winver`）、zip 的 SHA-256 与解压路径。

## 6. 修复历史（v1.0.0 → v1.0.1 → v1.0.2）

| 缺陷 | v1.0.0 | v1.0.1 | v1.0.2 |
|---|---|---|---|
| `言录.exe` 就是 electron.exe；父进程若带 `ELECTRON_RUN_AS_NODE=1`，会被当作 Node 跑 | 无处理 | 新增原生启动器并删除该环境变量；若仍被当 Node 拉起，写 `%TEMP%\yanlu-run-as-node.log` 并退出 78 | 同左 |
| `%APPDATA%\言录` 在受限环境不可写 → profile 初始化失败 | 无探测、无回退 | 启动器 + 主进程双重可写探测，回退 `user-data` → `%TEMP%\yanlu-user-data`；支持 `YANLU_USER_DATA_DIR` | 同左 |
| Chromium 沙箱初始化失败（0x80000003 / 0x5） | 无重试 | 自动重试 `--no-sandbox` → 兼容模式 | 同左 |
| 崩溃无线索 | 无日志 | `yanlu-launcher.log` + `<userData>\yanlu.log` | 同左 |
| 二次启动 | Electron 默认 | 单实例锁，第二实例退出码 42 | 同左 |
| **残留 `.yanlu-ready` 让启动器误判成功** | — | **有 bug**：第一次成功后 marker 残留；下一次 attempt 1 失败 250ms 后看到旧 marker 直接 return 0，不再尝试 `--no-sandbox` → 双击没反应 | **已修**：每次 attempt 启动前删除 marker；退出后只有 marker 的 `LastWriteTimeUtc` 晚于本次 attempt 开始（-1 秒容差）才认成功；`main.js` 启动时也清理旧 marker |
| **SmartScreen 提示未被识别为拦截原因** | 文档说「更多信息 → 仍要运行」 | 未在真实桌面确认这一层 | 已在真实桌面复现：蓝色「无法访问 SmartScreen」窗口，点「运行」即可进入主页；文档 / 使用说明 / 发布说明 / README 均补充了指引 |

## 7. 验证状态（诚实说明）

- `tests/startup-smoke.js`（mock Electron，纯 Node）：用真实 `src/main/main.js` 走完 `whenReady` → 建窗口 → 25 个 IPC handler + `session:audio` 监听 → demo 会议 → MD/docx 导出，**19 项全过**。
- `tests/unit.js` 33 项、`tests/renderer-smoke.js` 27 项通过；e2e-demo / e2e-real 仍通过（未受启动修复影响）。
- **真实桌面（本次）**：已用 Windows UI Automation 从资源管理器启动 `言录.exe` → SmartScreen 点「运行」→ 主窗口出现 → 第二次启动（残留 marker）也正常 → 关闭时 `process exit 0`。这是 v1.0.2 发版所依据的直接证据（截图 10/11/12、日志摘录见上）。
- 仍未在真实窗口里实测：麦克风实采、系统声音 loopback、保存对话框、完整导出点击。这些路径由单元测试、jsdom 冒烟、mock 启动冒烟与真实窗口中的「示例会议」加载间接覆盖。
- 在 DSH 的受管终端（pwsh / 自动化）里直接拉起的 Electron 进程仍会被宿主沙箱以 mojo 0x5 在约 5.7 秒后杀掉（宿主限制，不是应用问题）；请从桌面资源管理器启动。
