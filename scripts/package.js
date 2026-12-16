'use strict';
// 言录 · 便携版打包脚本（不依赖 electron-builder / @electron/asar）
// 生成 release/言录-win-x64/：Electron 运行时 + resources/app（源码）+ resources/models（模型）
// 用法：npm run package   （可用 ELECTRON_PATH 指定 electron 运行时目录）
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'release');
const DEST = path.join(OUT, '言录-win-x64');

function findElectronDir() {
  const cands = [
    process.env.ELECTRON_PATH,
    path.join(ROOT, 'node_modules', 'electron', 'dist'),
    path.join(os.homedir(), '.dsh', 'electron'),
    path.join(os.homedir(), 'AppData', 'Local', 'electron', 'dist'),
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(path.join(c, 'electron.exe'))) return c;
  throw new Error('未找到 Electron 运行时目录，请设置 ELECTRON_PATH');
}

function copyDir(src, dst, filter) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (filter && !filter(s, e)) continue;
    if (e.isDirectory()) copyDir(s, d, filter); else fs.copyFileSync(s, d);
  }
}
function rmrf(p) { if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); }

function main() {
  console.log('言录 · 打包便携版');
  const ed = findElectronDir();
  console.log('Electron 运行时：' + ed);
  rmrf(DEST);
  fs.mkdirSync(DEST, { recursive: true });
  // 1) Electron 运行时（精简 locales，保留中英文）
  for (const e of fs.readdirSync(ed)) {
    if (e === 'resources' || e === 'locales') continue;
    fs.copyFileSync(path.join(ed, e), path.join(DEST, e));
  }
  fs.mkdirSync(path.join(DEST, 'locales'), { recursive: true });
  for (const l of ['zh-CN.pak', 'en-US.pak', 'zh-TW.pak']) {
    const p = path.join(ed, 'locales', l); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(DEST, 'locales', l));
  }
  // 重命名主程序
  fs.renameSync(path.join(DEST, 'electron.exe'), path.join(DEST, '言录-runtime.exe'));
  // 启动器：处理 ELECTRON_RUN_AS_NODE 污染、userData 回退、Chromium 沙箱失败自动重试（--no-sandbox）
  const launcherSrc = path.join(ROOT, 'scripts', 'yanlu-launcher.exe');
  if (!fs.existsSync(launcherSrc)) throw new Error('缺少启动器 scripts/yanlu-launcher.exe；请先运行 node scripts/build-launcher.js');
  fs.copyFileSync(launcherSrc, path.join(DEST, '言录.exe'));

  // 2) resources/app：应用源码（package.json 的 main 指向 src/main/main.js）
  const appDir = path.join(DEST, 'resources', 'app');
  fs.mkdirSync(appDir, { recursive: true });
  fs.mkdirSync(path.join(appDir, 'scripts'), { recursive: true });
  for (const f of ['launcher.cs', 'build-launcher.js', 'package.js', 'make-zip.py', 'start.js', 'setup.js']) { const q = path.join(ROOT, 'scripts', f); if (fs.existsSync(q)) fs.copyFileSync(q, path.join(appDir, 'scripts', f)); }
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(appDir, 'package.json'));
  copyDir(path.join(ROOT, 'src'), path.join(appDir, 'src'));
  copyDir(path.join(ROOT, 'assets'), path.join(appDir, 'assets'));
  fs.mkdirSync(path.join(appDir, 'test-fixtures'), { recursive: true });
  for (const f of ['demo-meeting.json', 'meeting-demo.wav', 'speaker-probe.json']) {
    const p = path.join(ROOT, 'test-fixtures', f); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(appDir, 'test-fixtures', f));
  }
  fs.mkdirSync(path.join(appDir, 'docs'), { recursive: true });
  for (const f of ['architecture.md', 'real-meeting-test.md', 'troubleshooting.md', 'RELEASE_NOTES.md']) { const p = path.join(ROOT, 'docs', f); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(appDir, 'docs', f)); }
  try { copyDir(path.join(ROOT, 'docs', 'screenshots'), path.join(appDir, 'docs', 'screenshots')); } catch (e) {}
  try { fs.mkdirSync(path.join(appDir, 'docs', 'evidence'), { recursive: true }); for (const f of fs.readdirSync(path.join(ROOT, 'docs', 'evidence'))) { if (/^sha256-.*\.txt$/.test(f)) continue; fs.copyFileSync(path.join(ROOT, 'docs', 'evidence', f), path.join(appDir, 'docs', 'evidence', f)); } } catch (e) {} // 校验和文件不随 zip 分发：zip 自身哈希无法包含在 zip 内
  try { copyDir(path.join(ROOT, 'tests'), path.join(appDir, 'tests'), (s, e) => !/^_|\.out\.txt$|\.err\.txt$|\.py$/.test(e.name)); } catch (e) {}
  try { copyDir(path.join(ROOT, 'test-fixtures', 'real'), path.join(appDir, 'test-fixtures', 'real'), (s, e) => !e.name.startsWith('_') && !e.name.endsWith('.flac')); } catch (e) {}
  try { copyDir(path.join(ROOT, 'test-fixtures', 'e2e-out'), path.join(appDir, 'test-fixtures', 'e2e-out')); } catch (e) {}
  if (fs.existsSync(path.join(ROOT, 'README.md'))) fs.copyFileSync(path.join(ROOT, 'README.md'), path.join(appDir, 'README.md'));

  // 3) node_modules：仅运行时依赖（跳过 jsdom / msedge-tts 等开发依赖）
  const skip = new Set(['jsdom', 'msedge-tts', '@exodus', '@types', 'agent-base', 'axios', 'asynckit', 'bcp-47', 'bcp-47-match', 'buffer', 'combined-stream', 'data-urls', 'debug', 'decimal.js', 'delayed-stream', 'dunder-proto', 'entities', 'es-define-property', 'es-errors', 'es-object-atoms', 'es-set-tostringtag', 'form-data', 'function-bind', 'get-intrinsic', 'get-proto', 'gopd', 'has-symbols', 'has-tostringtag', 'hasown', 'html-encoding-sniffer', 'https-proxy-agent', 'ieee754', 'is-alphabetical', 'is-alphanumerical', 'is-decimal', 'is-hexadecimal', 'is-potential-custom-element-name', 'isomorphic-ws', 'lru-cache', 'math-intrinsics', 'mime-db', 'mime-types', 'ms', 'parse5', 'parse5-parser-stream', 'process-nextick-args', 'punycode', 'saxes', 'setimmediate', 'stream-browserify', 'string_decoder', 'tldts', 'tldts-core', 'tough-cookie', 'tr46', 'undici', 'undici-types', 'w3c-xmlserializer', 'webidl-conversions', 'whatwg-encoding', 'whatwg-mimetype', 'whatwg-url', 'ws', 'xml-name-validator', 'xmlchars', 'symbol-tree', 'abab', 'acorn', 'acorn-globals', 'babel-plugin', 'cssstyle', 'cssom', 'css-tree', 'data-urls', 'domexception', 'escodegen', 'esprima', 'estraverse', 'esutils', 'form-data', 'glob', 'iconv-lite', 'jsdom', 'nwsapi', 'parse5', 'request', 'sax', 'saxes', 'source-map', 'symbol-tree', 'tough-cookie', 'w3c-xmlserializer', 'webidl-conversions', 'whatwg-encoding', 'whatwg-mimetype', 'whatwg-url', 'ws', 'xml-name-validator', 'xpath']);
  // 只保留运行时必需包及其依赖（保守起见，未在 skip 中且 npm ls --production 可达的都保留即可）
  const nm = path.join(ROOT, 'node_modules');
  const appNm = path.join(appDir, 'node_modules');
  fs.mkdirSync(appNm, { recursive: true });
  for (const name of fs.readdirSync(nm)) {
    if (name.startsWith('.')) continue;
    if (name === 'jsdom' || name === 'msedge-tts') continue;
    fs.cpSync(path.join(nm, name), path.join(appNm, name), { recursive: true });
  }

  // 精简 node_modules：删掉 .d.ts / .map / 包内 markdown（减小体积并规避 Windows MAX_PATH）
  (function prune(dir){ for (const e of fs.readdirSync(dir,{withFileTypes:true})) { const p=path.join(dir,e.name); if (e.isDirectory()) prune(p); else if (/\.(d\.ts|map)$/i.test(e.name) || /\.md$/i.test(e.name)) fs.unlinkSync(p); } })(appNm);

  // 4) resources/models
  console.log('复制模型（约 740MB）…');
  copyDir(path.join(ROOT, 'models'), path.join(DEST, 'resources', 'models'));

  // 5) 便携版启动脚本 + 说明
  fs.writeFileSync(path.join(DEST, '启动言录.bat'), '@echo off\r\ncd /d "%~dp0"\r\nstart "" "%~dp0言录.exe"\r\n');
  const pkgVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  fs.writeFileSync(path.join(DEST, '使用说明.txt'), [
    '言录 ' + pkgVersion + ' 便携版（Windows x64，免安装）', '',
    '【第一次运行请先看这里】若双击 言录.exe 后出现蓝色窗口：',
    '  ·「Windows 已保护你的电脑」→ 点「更多信息」→「仍要运行」；',
    '  ·「目前无法访问 Microsoft Defender SmartScreen」→ 点「运行」（不要点「不运行」）。',
    '  这是因为 exe 未做代码签名、且本机暂时连不上微软的 SmartScreen 服务；点「运行」后约 2 秒进入主界面。',
    '  截图与说明：resources\\app\\docs\\screenshots\\10-smartscreen.png、docs\\troubleshooting.md', '',
    '1. 双击「言录.exe」或「启动言录.bat」即可运行，无需安装。',
    '   言录.exe 是原生启动器（约 9 KB），言录-runtime.exe 才是 Electron 运行时（225 MB）；请保持整个目录完整。',
    '2. 也可双击「安装言录.bat」：复制到 %LOCALAPPDATA%\\Programs\\言录 并创建桌面快捷方式。',
    '3. 首次启动会加载本地语音模型（约 3-5 秒），之后可开始录音。',
    '   · 点「新建会议」→ 可选择麦克风（弹窗里可选具体输入设备）或「系统声音」（只采音频回环，不采屏幕画面）。',
    '   · 若提示没有录音权限：到 Windows「设置 → 隐私和安全性 → 麦克风」打开「允许桌面应用访问麦克风」；',
    '     若默认麦克风没有声音，在弹窗的「麦克风设备」里换一个设备（错误文案会说明具体原因）。',
    '   · 系统声音回环会录到整机正在播放的所有声音，测试时请避免同时播放无关音频。',
    '4. 会议数据保存在：%APPDATA%\\言录\\data（会议 json、可选音频 wav、导出文件）；若该位置不可写，会自动回退到程序目录的 user-data\\data。',
    '5. 云端纪要需在「设置」中填写 DeepSeek（或任意 OpenAI 兼容服务）API Key；不填则使用本地抽取式纪要。',
    '6. 模型与语音识别全部在本机运行。', '',
    '启动失败时：先看同目录 yanlu-launcher.log 与 user-data\\yanlu.log（或 %APPDATA%\\言录\\yanlu.log），',
    '并阅读 resources\\app\\docs\\troubleshooting.md（启动与录音故障排查）。', '',
    '详细说明见 RELEASE_NOTES.md；完整方案见 docs\\architecture.md 与 README.md。'
  ].join('\r\n'));
  // 6) 一键安装脚本（复制到 %LOCALAPPDATA%\Programs\言录 并创建桌面快捷方式）
  const inst = [
    '@echo off', 'chcp 65001 >nul', 'setlocal',
    'set "SRC=%~dp0"',
    'set "DEST=%LOCALAPPDATA%\\Programs\\言录"',
    'echo 正在安装言录到 %DEST% ...',
    'if not exist "%DEST%" mkdir "%DEST%"',
    'robocopy "%SRC%." "%DEST%" /E /NFL /NDL /NJH /NJS /NP >nul',
    'if errorlevel 8 (echo 复制文件失败。 & pause & exit /b 1)',
    'powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath(\'Desktop\')+\'\\言录.lnk\'); $s.TargetPath=\'%DEST%\\言录.exe\'; $s.WorkingDirectory=\'%DEST%\'; $s.Save()"',
    'echo 已创建桌面快捷方式。',
    'choice /C YN /M "现在启动言录吗"',
    'if errorlevel 2 exit /b 0',
    'start "" "%DEST%\\言录.exe"',
  ].join('\r\n');
  fs.writeFileSync(path.join(DEST, '安装言录.bat'), '\ufeff' + inst);

  console.log('完成：' + DEST);
  console.log('大小：' + (dirSize(DEST) / 1048576).toFixed(0) + ' MB');
}
function dirSize(p) { let s = 0; for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); s += e.isDirectory() ? dirSize(q) : fs.statSync(q).size; } return s; }
main();
