'use strict';
// 言录启动器：定位 Electron 运行时并以正确环境启动。
// 说明：部分终端（如 DSH 沙箱）会设置 ELECTRON_RUN_AS_NODE=1，此时 electron.exe 会退化为 Node，
// 必须从子进程环境里删除该变量；另外允许通过 ELECTRON_PATH 指定自定义 Electron 可执行文件。
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.resolve(__dirname, '..');
const candidates = [];
if (process.env.ELECTRON_PATH) candidates.push(process.env.ELECTRON_PATH);
candidates.push(path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'));
if (process.platform === 'win32') {
  const home = os.homedir();
  candidates.push(path.join(home, '.dsh', 'electron', 'electron.exe'));
  candidates.push(path.join(home, 'AppData', 'Local', 'electron', 'electron.exe'));
}
candidates.push(path.join(root, 'release', '言录-win-x64', 'electron.exe'));

const exe = candidates.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
if (!exe) {
  console.error('未找到 Electron 运行时。请任选其一：');
  console.error('  1) npm install --save-dev electron@43（首次会下载约 110MB）');
  console.error('  2) 设置环境变量 ELECTRON_PATH 指向 electron.exe');
  console.error('  3) 直接运行已打包的便携版 release/言录-win-x64/言录.exe');
  process.exit(1);
}
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const args = [root, ...process.argv.slice(2)];
console.log('[言录] Electron: ' + exe);
const child = spawn(exe, args, { env, stdio: 'inherit', cwd: root, windowsHide: false });
child.on('exit', (code, signal) => process.exit(code == null ? 1 : code));
child.on('error', (e) => { console.error('启动失败：' + e.message); process.exit(1); });
