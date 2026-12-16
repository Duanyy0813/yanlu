'use strict';
// 言录 · 编译原生启动器（Windows）。需要 .NET Framework 4.x 自带的 csc.exe（Windows 10/11 默认存在）。
// 产物：scripts/yanlu-launcher.exe，打包时更名为 言录.exe，Electron 运行时更名为 言录-runtime.exe。
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const src = path.join(__dirname, 'launcher.cs');
const out = path.join(__dirname, 'yanlu-launcher.exe');
const csc = [path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')].find((p) => fs.existsSync(p));
if (!csc) { console.error('未找到 csc.exe（.NET Framework 4.x）。可跳过启动器：直接用 言录-runtime.exe 并以 --no-sandbox 启动。'); process.exit(1); }
const args = ['/nologo', '/target:winexe', '/optimize+', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/out:' + out, src];
try { execFileSync(csc, args, { stdio: 'inherit' }); } catch (e) { console.error('编译失败：' + e.message); process.exit(1); }
console.log('已生成 ' + out + ' (' + fs.statSync(out).size + ' 字节)');
