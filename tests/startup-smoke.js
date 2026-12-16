'use strict';
// 启动冒烟：用假的 electron 模块在纯 Node 里加载主进程，验证 whenReady 后能做完全部初始化、创建窗口并加载存在的页面。
// 目的：捕获 main.js 的初始化错误（IPC 重复注册、菜单模板错误、页面路径错误等），不依赖真实 Electron GUI。
const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ROOT = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yanlu-startup-'));
// 打包布局检测：在 release/言录-win-x64/resources/app 下运行时，resources/models 是模型目录（app.isPackaged=true）
const PACKAGED = path.basename(path.dirname(ROOT)) === 'resources' && fs.existsSync(path.join(path.dirname(ROOT), 'models'));
if (PACKAGED) Object.defineProperty(process, 'resourcesPath', { value: path.dirname(ROOT), configurable: true });
const handlers = new Map();
const state = { windows: 0, loadedFile: null, quit: false, menuSet: false, protocolHandlers: 0 };
class FakeWebContents {
  constructor() { this._ev = {}; }
  on(ev, fn) { (this._ev[ev] = this._ev[ev] || []).push(fn); }
  once(ev, fn) { this.on(ev, fn); }
  send() {}
  setWindowOpenHandler() {}
  openDevTools() {}
}
class FakeBrowserWindow {
  constructor(opts) { state.windows++; this.opts = opts; this.webContents = new FakeWebContents(); this._ev = {}; FakeBrowserWindow.last = this; }
  once(ev, fn) { (this._ev[ev] = this._ev[ev] || []).push(fn); if (ev === 'ready-to-show') { this.shown = true; } }
  on(ev, fn) { (this._ev[ev] = this._ev[ev] || []).push(fn); }
  loadFile(f) { state.loadedFile = f; if (!fs.existsSync(f)) throw new Error('renderer 页面不存在: ' + f); return Promise.resolve(); }
  loadURL(u) { state.loadedUrl = u; return Promise.resolve(); }
  show() { this.visible = true; }
  isDestroyed() { return false; }
  isMinimized() { return false; }
  restore() {}
  focus() {}
  static getAllWindows() { return state.windows ? [FakeBrowserWindow.last] : []; }
}
const readyPromise = { then(fn) { Promise.resolve().then(fn); return readyPromise; }, catch() { return readyPromise; } };
const fakeElectron = {
  app: {
    whenReady: () => readyPromise,
    on() {}, once() {}, quit() { state.quit = true; }, exit(c) { state.exitCode = c; },
    isPackaged: PACKAGED, getVersion: () => '1.0.1',
    getPath: (n) => path.join(tmp, n), setPath() {},
    requestSingleInstanceLock: () => true,
    setName(n) { state.appName = n; },
  },
  BrowserWindow: FakeBrowserWindow,
  ipcMain: { handle(ch, fn) { handlers.set(ch, fn); },
    on(ch, fn) { handlers.set('on:' + ch, fn); } },
  dialog: { showSaveDialog: async () => ({ canceled: true }), showOpenDialog: async () => ({ canceled: true, filePaths: [] }), showMessageBox: async () => ({ response: 0 }), showErrorBox() {} },
  shell: { openPath: async () => '', openExternal: async () => '', showItemInFolder() {} },
  Menu: { setApplicationMenu(m) { state.menuSet = !!m; }, buildFromTemplate(t) { state.menuItems = t.map((x) => x.label); return { t }; } },
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() },
  session: { defaultSession: { setDisplayMediaRequestHandler() { state.protocolHandlers++; } } },
  desktopCapturer: { getSources: async () => [] },
  nativeTheme: { shouldUseDarkColors: false },
};
const origLoad = Module._load;
Module._load = function (request, parent, isMain) { if (request === 'electron') return fakeElectron; return origLoad.apply(this, arguments); };
let failures = 0; const ok = (c, name) => { console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) failures++; };
(async () => {
  try { require(path.join(ROOT, 'src/main/main.js')); } catch (e) { console.log('FAIL require main.js: ' + e.stack); process.exit(1); }
  await new Promise((r) => setTimeout(r, 1200));
  ok(state.windows === 1, 'whenReady 后创建了 1 个窗口 (' + state.windows + ')');
  ok(state.loadedFile && state.loadedFile.endsWith(path.join('renderer', 'index.html')), '加载 renderer/index.html');
  ok(!state.quit, '未在初始化阶段退出');
  ok(state.menuSet && state.menuItems.length >= 4, '已设置中文菜单: ' + (state.menuItems || []).join('/'));
  ok(state.protocolHandlers === 1, '已注册系统声音 capture 处理器');
  ok(state.appName === '言录', 'app 名称为 言录');
  const preload = FakeBrowserWindow.last.opts.webPreferences.preload;
  ok(fs.existsSync(preload), 'preload 文件存在: ' + path.basename(preload));
  ok(!!(handlers.get('app:info') && handlers.get('session:start') && handlers.get('meetings:export') && handlers.get('audio:import') && handlers.get('settings:save')), 'IPC handlers 已注册 (' + handlers.size + ' 个)');
  // 调用只读 IPC：app:info / settings:get / meetings:list / voices:list
  const info = await handlers.get('app:info')({});
  ok(info && info.version === '1.0.1', 'ipc app:info -> version ' + (info && info.version));
  ok(info && fs.existsSync(info.modelDir), 'modelDir 存在: ' + (info && info.modelDir));
  ok(info && info.modelsReady === true, 'modelsReady = true');
  const st = await handlers.get('settings:get')({});
  ok(st && st.llm && typeof st.llm.baseUrl === 'string', 'ipc settings:get 返回默认设置');
  const list = await handlers.get('meetings:list')({});
  ok(Array.isArray(list), 'ipc meetings:list 返回数组');
  const voices = await handlers.get('voices:list')({});
  ok(voices && Array.isArray(voices.speakers), 'ipc voices:list 返回 {speakers}');
  const demo = await handlers.get('demo:run')({});
  ok(demo && demo.turns && demo.turns.length === 14 && demo.speakers.length === 3, 'demo:run 载入示例会议（14 轮 3 人）');
  const list2 = await handlers.get('meetings:list')({});
  ok(list2.length >= 1 && list2[0].id === demo.id, '会议已入库 meetings:list');
  const md = await handlers.get('meetings:export')({}, demo.id, 'md', false);
  ok(md && md.path && fs.existsSync(md.path), '导出 Markdown: ' + (md && md.path));
  const docx = await handlers.get('meetings:export')({}, demo.id, 'docx', false);
  ok(docx && docx.path && fs.existsSync(docx.path) && fs.statSync(docx.path).size > 8000, '导出 Word: ' + (docx && docx.path));
  const got = await handlers.get('meetings:get')({}, demo.id);
  ok(got && got.id === demo.id && !('centroid' in (got.speakers[0] || {})), 'meetings:get 不泄漏声纹 centroid');
  console.log(failures === 0 ? '\nALL PASS' : '\nFAILURES: ' + failures);
  console.log('states=' + JSON.stringify({ windows: state.windows, loaded: state.loadedFile, menu: state.menuItems, handlers: handlers.size, tmp }));
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.log('FAIL uncaught ' + e.stack); process.exit(1); });
