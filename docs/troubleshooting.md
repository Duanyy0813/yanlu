# 启动与故障排查（v1.0.1）

> 适用于 `言录-win-x64-v1.0.1.zip` 解压后的 `言录-win-x64\` 目录。v1.0.0 用户请直接换用 v1.0.1。

## 1. v1.0.1 的启动链路

```text
言录.exe                  ← 原生启动器（C# WinForms，scripts/launcher.cs 编译，8.7 KB）
   │  1) 挑选可写的 userData 目录
   │  2) 删除 ELECTRON_RUN_AS_NODE 环境变量
   │  3) 依次尝试：普通启动 → --no-sandbox → --no-sandbox --disable-gpu --disable-features=NetworkServiceSandbox
   │  4) 8 秒内进程仍在 / 出现 .yanlu-ready 标记 → 成功；否则弹窗并给出日志路径
   ▼
言录-runtime.exe          ← Electron 43.3.0 运行时（原 electron.exe 改名，225 MB）
   └─ resources/app/src/main/main.js  主进程（启动自检 + 可写 userData 回退 + 日志）
```

启动器写日志到 `言录-win-x64\yanlu-launcher.log`（exe 目录不可写时退到 `%TEMP%\yanlu-launcher.log`）；主进程写日志到 `<userData>\yanlu.log`。`userData` 的挑选顺序：

1. 环境变量 `YANLU_USER_DATA_DIR`（显式指定，优先级最高）；
2. `%APPDATA%\言录`（**数据目录 = `%APPDATA%\言录\data`**，与 v1.0.0 文档一致）；
3. `言录-win-x64\user-data`（便携目录内，适合受限环境 / U 盘）；
4. `%TEMP%\yanlu-user-data`。

> 主进程 `main.js` 在 `app.whenReady()` 之前独立再做一次可写探测，任何一处不可写都会自行回退，并把原因写进 `yanlu.log` 的 `boot ... notes=[...]` 行，所以即使不经过启动器直接运行 `言录-runtime.exe` 也能自愈。

## 2. 现象 → 原因 → 处置

| 现象 | 常见原因 | 处置 |
|---|---|---|
| 双击没反应 / 窗口闪一下就不见 | `ELECTRON_RUN_AS_NODE=1` 被父进程（某些 IDE、受管终端、自动化会话）注入，Electron 被当成 Node 跑 | v1.0.1 启动器已删除该变量；若你是手动跑 `言录-runtime.exe`，先在 cmd 执行 `set ELECTRON_RUN_AS_NODE=` 再启动 |
| 同上，且日志里有 `拒绝访问 (0x5)` / `platform_channel.cc` / `sandbox` | Chromium 子进程沙箱初始化失败（受限环境、权限策略、安全软件拦截命名管道） | 启动器会自动带 `--no-sandbox` 重试（尝试 2 / 3）。若日志显示三次都失败，说明宿主环境连无沙箱模式也拦截，建议换到普通桌面用户目录运行，或反馈日志 |
| 日志 `notes=[]` 之前出现 `ENOENT` / `EACCES` / userData 回退 | `%APPDATA%` 不可写（受控账户、漫游配置异常） | 自动回退到 `言录-win-x64\user-data` 或 `%TEMP%\yanlu-user-data`；也可手动设置 `set YANLU_USER_DATA_DIR=D:\yanlu-data` |
| 弹窗「未找到运行时文件：言录-runtime.exe」 | 只复制了 `言录.exe`，或解压不完整 | 必须**整个目录**一起解压/复制：`言录.exe`、`言录-runtime.exe`、`resources\`、`locales\`、`*.dll`、`*.pak` 缺一不可。重新解压 zip |
| 弹窗「请把下面这个日志文件发给开发者」 | 三次启动尝试都在 8 秒内退出 | 把 `yanlu-launcher.log` 与 `user-data\yanlu.log`（或 `%APPDATA%\言录\yanlu.log`）一起反馈 |
| SmartScreen「Windows 已保护你的电脑」 | exe 未做代码签名 | 「更多信息 → 仍要运行」；或对 zip 右键属性勾选「解除锁定」后再解压 |
| 杀毒软件报毒/隔离 | 未签名 Electron 应用 + 打包内的 `onnxruntime.dll` | 添加信任/排除后重新解压；校验 SHA-256 确认 zip 未被篡改 |
| 窗口能开，但录音/转写没反应 | 没有麦克风权限、默认输入设备不对；或模型目录缺失 | 设置页确认「模型」状态；`resources\models` 应含 10 个文件（运行 `node scripts\setup.js --check` 需要 Node，可改用 `使用说明.txt` 的文件清单核对） |
| 第一次出字要等 20–30 秒 | 首次使用需加载 SenseVoice / CAM++ / 标点模型 | 正常现象；之后每段 <1–2 秒 |

## 3. 手动启动（高级）

```powershell
cd 言录-win-x64
$env:ELECTRON_RUN_AS_NODE = $null
.$env:YANLU_USER_DATA_DIR = "$PWD\user-data"
.\言录-runtime.exe --no-sandbox --user-data-dir="$env:YANLU_USER_DATA_DIR"
```

也可以直接运行 `言录.exe`（启动器）——它会做同样的清理并把输出留在 `yanlu-launcher.log`。想强制走兼容模式，先设置 `YANLU_USER_DATA_DIR` 指向一个确定可写的目录即可。

## 4. 日志与反馈

| 文件 | 位置 | 看什么 |
|---|---|---|
| 启动器日志 | `言录-win-x64\yanlu-launcher.log`（或 `%TEMP%\yanlu-launcher.log`） | `launcher start`、`userData=...`、`attempt N ... exited code=... after ...ms`、`ready marker present` |
| 主进程日志 | `<userData>\yanlu.log`（通常 `%APPDATA%\言录\yanlu.log`，回退时在 `言录-win-x64\user-data\yanlu.log`） | `boot ... notes=[...]`、`ready userData=... dataDir=...`、`uncaughtException`、`render-process-gone`、`did-fail-load`、`process exit N` |
| 数据目录 | `<userData>\data\meetings\<id>\meeting.json`、`exports\` | 会议是否成功落盘 |

如果 `%TEMP%\yanlu-run-as-node.log` 出现：说明 `言录-runtime.exe` 是在 `ELECTRON_RUN_AS_NODE=1` 的环境里被拉起的（主进程会以退出码 78 退出并写这份日志）——请改用 `言录.exe` 启动器。

反馈问题时请附上：`yanlu-launcher.log`、`yanlu.log`、Windows 版本（`winver`）、zip 的 SHA-256 与解压路径。

## 5. v1.0.1 改了什么（对应「无法启动」）

| 缺陷 | v1.0.0 | v1.0.1 |
|---|---|---|
| `言录.exe` 就是 electron.exe；父进程若带 `ELECTRON_RUN_AS_NODE=1` 会被当作 Node 脚本运行并立即报错退出 | 无处理 | 新增原生启动器 `言录.exe`，启动前删除 `ELECTRON_RUN_AS_NODE`；若仍被当作 Node 拉起，主进程写 `%TEMP%\yanlu-run-as-node.log` 并以 78 退出 |
| Chromium 用户数据目录默认 `%APPDATA%\言录` 在受限环境不可写 → profile 初始化失败直接退出 | 无探测、无回退 | 启动器 + 主进程双重可写探测，依次回退 `言录-win-x64\user-data` → `%TEMP%\yanlu-user-data`；支持 `YANLU_USER_DATA_DIR` |
| Chromium 沙箱初始化失败（退出码 2147483651 / `0x80000003`，或 `0x5 拒绝访问`） | 无重试 | 启动器自动重试 `--no-sandbox`，再试 `--no-sandbox --disable-gpu --disable-features=NetworkServiceSandbox` |
| 崩溃无任何线索 | 无日志文件 | `yanlu-launcher.log` + `<userData>\yanlu.log`，失败弹窗给出日志路径 |
| 二次启动 | Electron 默认行为 | 单实例锁：第二实例写 `.yanlu-already-running` 并以 42 退出，启动器据此视为「已在运行，成功」 |

### 验证状态（诚实说明）

- `tests/startup-smoke.js`（mock Electron，纯 Node）：用真实 `src/main/main.js` 走完 `whenReady` → 建窗口 → 26 个 IPC → demo 会议 → MD/docx 导出，**20 项全过**。
- 真实 Electron 43.3.0 运行时：在本构建环境（DSH 沙箱）下，`言录.exe` 启动器 → 主进程成功 `require` → `ready` → `data/{meetings,exports}` 已创建 → `yanlu.log` 出现 `ready ...`，但进程约 5.7 秒后被宿主沙箱的 mojo 命名管道限制以 `FATAL platform_channel.cc:108 Check failed ... 拒绝访问 (0x5)` 杀死，**本环境仍无法看到常驻窗口**。这是宿主的「部分沙箱」限制（连 explorer 拉起的子进程也继承），不是应用代码问题；在普通 Windows 桌面应可正常常驻。
- 因此「正常桌面双击能否看到窗口」仍需你在本机确认一次；若仍失败，请把上述两份日志发来，可据此精确定位。
