'use strict';
// 言录 · Electron 主进程：窗口、菜单、IPC、录音会话调度、存储、导出。
const __electron = require('electron');
if (typeof __electron === 'string' || !__electron.app) {
  // 被以纯 Node 模式拉起（ELECTRON_RUN_AS_NODE=1）：Electron 没有初始化。写日志后退出；请用 言录.exe 启动器。
  try { require('fs').appendFileSync(require('path').join(require('os').tmpdir(), 'yanlu-run-as-node.log'), new Date().toISOString() + ' started in ELECTRON_RUN_AS_NODE mode (exit 78)\n'); } catch (e) {}
  process.exit(78);
}
// 渲染进程只负责界面与麦克风采集；语音识别、声纹、纪要、导出全部在主进程完成。
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, safeStorage, systemPreferences, session: electronSession } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Storage } = require('./core/storage.js');
const { SpeechEngine } = require('./core/engine.js');
const { RealtimeSession } = require('./core/session.js');
const { toMarkdown, buildDocx, safeFileName, clock } = require('./core/export.js');
const { generateSummary } = require('./core/summary.js');
const { parseWav } = require('./core/wav.js');

try { app.setName('言录'); } catch (e) {}
const APP_ROOT = path.join(__dirname, '..', '..');
const isDev = !app.isPackaged;

// ---------- 启动自检（v1.0.1）：userData 可写性 / 启动日志 ----------
// 受限环境（如 DSH 沙箱、受限令牌、只读介质）里默认的 %APPDATA%\言录 可能无法写入，
// Chromium 的 profile 初始化会直接失败、whenReady 永远不会 resolve。
// 这里必须在 whenReady 之前实测一次写探测；不可写就按顺序换到可写目录。
function isWritableDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, '.yanlu-write-probe-' + process.pid);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch (e) { return false; }
}
const startupInfo = { notes: [], fallbackUserData: null };
(function resolveUserData() {
  try {
    const pref = process.env.YANLU_USER_DATA_DIR;
    if (pref) {
      if (isWritableDir(pref)) { app.setPath('userData', pref); return; }
      startupInfo.notes.push('YANLU_USER_DATA_DIR 不可写：' + pref);
    }
    const cur = app.getPath('userData');
    if (isWritableDir(cur)) return;
    startupInfo.notes.push('默认 userData 不可写：' + cur);
    const candidates = [
      path.join(path.dirname(process.execPath), 'user-data'),
      path.join(os.tmpdir(), 'yanlu-user-data'),
      path.join(os.homedir(), '.yanlu', 'user-data'),
    ];
    for (const c of candidates) {
      if (isWritableDir(c)) { app.setPath('userData', c); startupInfo.fallbackUserData = c; return; }
    }
    startupInfo.notes.push('所有候选 userData 目录都不可写');
  } catch (e) { startupInfo.notes.push('userData 自检异常：' + (e && e.message)); }
})();

// 启动日志：写到 userData\yanlu.log（若不可写则退到临时目录）。排查「无法启动」时先看它。
function startupLogPath() {
  try { const d = app.getPath('userData'); fs.mkdirSync(d, { recursive: true }); return path.join(d, 'yanlu.log'); } catch (e) { return path.join(os.tmpdir(), 'yanlu.log'); }
}
function startupLog(msg) {
  try { fs.appendFileSync(startupLogPath(), new Date().toISOString() + ' ' + msg + '\n'); } catch (e) {}
}
// ---------- 录音权限（v1.0.3）：只允许本应用自己的页面使用麦克风 / 系统声音 ----------
function getMediaStatus() {
  const out = { mic: 'unknown', screen: 'unknown' };
  try { out.mic = systemPreferences.getMediaAccessStatus('microphone'); } catch (e) { out.mic = 'unknown: ' + (e && e.message); }
  try { out.screen = systemPreferences.getMediaAccessStatus('screen'); } catch (e) { out.screen = 'unknown'; }
  return out;
}
function setupMediaPermissions() {
  try {
    const ses = electronSession.defaultSession;
    const allowed = new Set(['media', 'audioCapture', 'display-capture', 'speaker-selection']);
    const own = (wc) => !!wc && !!mainWindow && wc === mainWindow.webContents;
    // 明确放行自身页面的 microphone / loopback 请求，拒绝第三方页面或不认识的权限。
    ses.setPermissionRequestHandler((wc, permission, callback, details) => {
      const ok = allowed.has(permission) && own(wc);
      try { startupLog('permission-request ' + permission + ' own=' + own(wc) + ' allowed=' + ok + ' mediaTypes=' + JSON.stringify((details && details.mediaTypes) || null)); } catch (e) {}
      callback(ok);
    });
    ses.setPermissionCheckHandler((wc, permission, requestingOrigin) => {
      const ok = allowed.has(permission) && (own(wc) || (!wc && /^file:/.test(requestingOrigin || '')));
      if (!ok) { try { startupLog('permission-check denied ' + permission + ' origin=' + requestingOrigin + ' own=' + own(wc)); } catch (e) {} }
      return ok;
    });
  } catch (e) { startupLog('setupMediaPermissions failed: ' + (e && e.stack || e)); }
}

// v1.0.2: 清理上一次运行残留的就绪标记（避免启动器把旧标记误判为本次启动成功）。
try { fs.unlinkSync(path.join(app.getPath('userData'), '.yanlu-ready')); } catch (e) {}
startupLog('boot electron=' + process.versions.electron + ' packaged=' + app.isPackaged + ' execPath=' + process.execPath + ' userData=' + app.getPath('userData') + (startupInfo.fallbackUserData ? ' (fallback)' : '') + ' notes=' + JSON.stringify(startupInfo.notes));
process.on('uncaughtException', (e) => { startupLog('uncaughtException ' + (e && e.stack || e)); });
process.on('unhandledRejection', (e) => { startupLog('unhandledRejection ' + (e && e.stack || e)); });

let mainWindow = null;
let storage = null;
let engine = null;
let active = null; // { session, meetingId, source }
const jobs = new Map(); // 音频导入等后台任务（不阻塞 UI）

function dataDir() {
  if (process.env.YANLU_DATA_DIR) return process.env.YANLU_DATA_DIR;
  return path.join(app.getPath('userData'), 'data');
}
function modelDir() {
  if (process.env.YANLU_MODEL_DIR) return process.env.YANLU_MODEL_DIR;
  // 打包后 models 位于 resources/models（见 package.json extraResources）；开发时为项目根 models
  return app.isPackaged ? path.join(process.resourcesPath, 'models') : path.join(APP_ROOT, 'models');
}
function send(type, payload = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('session:event', { type, ...payload });
}
// API Key 落盘时用 Electron safeStorage 加密（DPAPI / Keychain）；settings.json 里只存密文。
// 取不到加密能力（部分 Linux 环境）时退回明文，避免阻断使用。
function encKey(plain) {
  if (!plain) return '';
  try { if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(plain).toString('base64'); } catch (e) {}
  return plain;
}
function decKey(stored) {
  if (!stored) return '';
  try { if (stored.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64')); } catch (e) { return ''; }
  return stored;
}
function settingsForEngine() {
  const s = storage.getSettings();
  return { ...s, llm: { ...s.llm, apiKey: decKey(s.llm.apiKey) } };
}

function publicMeeting(m) {
  if (!m) return null;
  // 不把 192 维 centroid 传到渲染层，界面用不到
  const copy = JSON.parse(JSON.stringify(m));
  for (const sp of copy.speakers || []) delete sp.centroid;
  return copy;
}

async function testLLM(llm) {
  if (!llm || !llm.baseUrl) return { ok: false, message: '请填写接口地址' };
  if (!llm.apiKey) return { ok: false, message: '请填写 API Key' };
  const base = String(llm.baseUrl).replace(/\/+$/, '');
  const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llm.apiKey }, body: JSON.stringify({ model: llm.model || 'deepseek-chat', max_tokens: 8, messages: [{ role: 'user', content: '只回复：连接成功' }] }) });
    const txt = await res.text();
    if (!res.ok) {
      let detail = txt.slice(0, 180);
      try { const j = JSON.parse(txt); detail = j.error?.message || j.message || detail; } catch (e) {}
      return { ok: false, message: 'HTTP ' + res.status + '：' + detail };
    }
    return { ok: true, message: '连接成功，云端纪要可用' };
  } catch (e) {
    return { ok: false, message: '连接失败：' + (e.name === 'AbortError' ? '请求超时' : e.message) };
  } finally { clearTimeout(timer); }
}

function buildMenu() {
  const template = [
    { label: '文件', submenu: [
      { label: '开始录音', accelerator: 'CmdOrCtrl+N', click: () => send('menu', { action: 'record' }) },
      { label: '导入音频…', click: () => { importAudioFlow(); } },
      { type: 'separator' },
      { label: '打开数据目录', click: () => shell.openPath(dataDir()) },
      { type: 'separator' },
      { role: 'quit', label: '退出言录' },
    ] },
    { label: '编辑', submenu: [{ role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' }, { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }] },
    { label: '视图', submenu: [{ role: 'reload', label: '重新加载' }, { role: 'toggleDevTools', label: '开发者工具' }, { type: 'separator' }, { role: 'resetZoom', label: '实际大小' }, { role: 'zoomIn', label: '放大' }, { role: 'zoomOut', label: '缩小' }, { type: 'separator' }, { role: 'togglefullscreen', label: '全屏' }] },
    { label: '帮助', submenu: [{ label: '使用说明 / 方案文档', click: () => shell.openPath(path.join(APP_ROOT, 'README.md')) }, { label: '关于言录', click: () => dialog.showMessageBox(mainWindow, { type: 'info', title: '关于言录', message: '言录 Yanlu ' + app.getVersion(), detail: '本地转写 · 声纹发言人识别 · 会议纪要\n\n语音与声纹模型均在本机运行，音频不会离开设备；仅当您配置并启用云端纪要时，文本才会发送至您指定的大模型服务。' }) }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500, height: 960, minWidth: 1120, minHeight: 720,
    backgroundColor: '#F4EFE6', title: '言录',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      backgroundThrottling: false,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  // 记录渲染层的 console 错误，便于排查麦克风/系统声音采集失败（写入 userData\yanlu.log）。
  mainWindow.webContents.on('console-message', (...args) => {
    try {
      const d = args[1];
      let level, message;
      if (d && typeof d === 'object' && 'message' in d) { level = d.level; message = d.message; }
      else { level = args[1]; message = args[2]; }
      if (message) startupLog('renderer[' + level + '] ' + String(message).slice(0, 3000));
    } catch (e) {}
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
  // 外部链接用系统浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

// ---------- 会话管理 ----------
function attachSession(session, meta) {
  session.on('partial', (p) => send('partial', { meetingId: meta.meetingId, ...p }));
  session.on('live', (l) => send('live', { meetingId: meta.meetingId, speakers: (l.speakers || []).map((s) => { const c = { ...s }; delete c.centroid; return c; }), turns: l.turns, segments: l.segments || [], reason: l.reason || 'segment', gen: l.gen, durationMs: session.meeting.durationMs }));
  session.on('level', (level) => send('level', { level }));
  session.on('stage', (s) => send('stage', { meetingId: meta.meetingId, ...s }));
  session.on('error', (e) => send('error', { meetingId: meta.meetingId, message: e.message || String(e) }));
  session.on('done', (meeting) => {
    send('done', { meetingId: meta.meetingId, meeting: publicMeeting(meeting) });
    if (active && active.meta.meetingId === meta.meetingId) active = null;
  });
}

function startSession(opts = {}) {
  if (active) throw new Error('当前已有会议正在进行');
  if (!engine) engine = new SpeechEngine({ modelDir: modelDir(), threads: Math.max(1, Math.min(4, os.cpus().length - 2)) });
  const missing = engine.missingModels();
  if (missing.length) throw new Error('缺少语音模型：' + missing.map((f) => path.basename(f)).join('、') + '。请先运行 npm run setup 下载模型，或确认 models 目录完整。');
  const settings = storage.getSettings();
  // 声纹库：把已登记的发言人声纹作为初始锚点，让新会议能直接叫出名字
  const voiceLib = (storage.getVoices().speakers || []).filter((v) => Array.isArray(v.centroid) && v.centroid.length).map((v) => ({ id: v.id, name: v.name, color: v.color, centroid: v.centroid, weight: v.weight || 1 }));
  const session = new RealtimeSession({
    engine, title: opts.title || '', source: opts.source || 'mic',
    settings: { ...settings, speaker: { ...settings.speaker, library: voiceLib }, vad: settings.vad }, llm: { ...settings.llm, apiKey: decKey(settings.llm.apiKey) },
    handlers: { async save(meeting) { storage.saveMeeting(meeting, session.audio); } },
  });
  const meta = { meetingId: session.meeting.id, source: opts.source || 'mic' };
  attachSession(session, meta);
  session.start();
  active = { session, meta };
  // 首次启动预热在后台进行，不阻塞
  return meta;
}

async function stopSession() {
  if (!active) throw new Error('没有正在进行的会议');
  const { session, meta } = active;
  const meeting = await session.stop();
  active = null;
  if (meeting.speakers) {
    // 去掉 centroid 再返回（内部保存时仍保留）
  }
  return publicMeeting(meeting);
}

// 以 2 倍速将 WAV 音频送入管线，用于"导入音频"体验
async function runImportedAudio(filePath, providedTitle) {
  const wav = parseWav(fs.readFileSync(filePath));
  const title = providedTitle || path.basename(filePath).replace(/\.[^.]+$/, '');
  const meta = startSession({ title, source: 'file' });
  const { session } = active;
  send('import-started', { meetingId: meta.meetingId, durationMs: Math.round(wav.samples.length / 16) });
  const CHUNK = 3200; // 200ms
  const delay = 55;   // ≈3.6x 实时，保证 UI 能看到实时字幕
  for (let i = 0; i < wav.samples.length; i += CHUNK) {
    if (!active || active.session !== session) break;
    session.feed(wav.samples.subarray(i, i + CHUNK));
    send('import-progress', { meetingId: meta.meetingId, progress: Math.min(1, (i + CHUNK) / wav.samples.length) });
    await new Promise((r) => setTimeout(r, delay));
  }
  await stopSession();
}

async function importAudioFlow() {
  const res = await dialog.showOpenDialog(mainWindow, { title: '导入会议音频', properties: ['openFile'], filters: [{ name: '音频文件', extensions: ['wav'] }, { name: '所有文件', extensions: ['*'] }] });
  if (res.canceled || !res.filePaths.length) return null;
  const file = res.filePaths[0];
  try {
    // 后台执行，UI 会通过 session:event 收到进度与完成
    runImportedAudio(file).catch((e) => send('import-error', { message: e.message }));
    return { started: true, file };
  } catch (e) { dialog.showErrorBox('导入失败', e.message); return { started: false, error: e.message }; }
}

// ---------- IPC ----------
function registerIpc() {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(), platform: process.platform, electron: process.versions.electron,
    dataDir: dataDir(), modelDir: modelDir(), modelsReady: fs.existsSync(path.join(modelDir(), 'sense-voice', 'model.int8.onnx')),
    isPackaged: app.isPackaged, sampleAudio: path.join(APP_ROOT, 'test-fixtures', 'meeting-demo.wav'),
  }));
  function settingsForUi() {
    const s = storage.getSettings();
    const apiKey = decKey(s.llm.apiKey);
    return { ...s, llm: { ...s.llm, apiKey, hasKey: !!apiKey } };
  }
  ipcMain.handle('settings:get', () => settingsForUi());
  ipcMain.handle('settings:save', (_e, patch) => {
    const p = patch || {};
    if (p.llm && p.llm.apiKey !== undefined) p.llm = { ...p.llm, apiKey: encKey(String(p.llm.apiKey || '').trim()) };
    storage.saveSettings(p);
    return settingsForUi();
  });
  ipcMain.handle('settings:testLLM', (_e, llm) => testLLM(llm));

  // 录音权限状态（给设置页展示）与打开 Windows 麦克风隐私设置
  ipcMain.handle('media:status', () => { const st = getMediaStatus(); startupLog('media status ' + JSON.stringify(st)); return st; });
  ipcMain.handle('app:openMicSettings', async () => { try { await shell.openExternal('ms-settings:privacy-microphone'); return true; } catch (e) { startupLog('openMicSettings failed: ' + (e && e.message || e)); return false; } });

  ipcMain.handle('meetings:list', () => storage.listMeetings());
  ipcMain.handle('meetings:get', (_e, id) => publicMeeting(storage.getMeeting(id)));
  ipcMain.handle('meetings:delete', (_e, id) => { storage.deleteMeeting(id); return true; });
  ipcMain.handle('meetings:patch', (_e, id, patch) => {
    const m = storage.getMeeting(id);
    if (!m) throw new Error('会议不存在');
    if (patch.title !== undefined) m.title = String(patch.title).trim() || m.title;
    if (patch.summary) m.summary = patch.summary;
    m.updatedAt = new Date().toISOString();
    storage.saveMeeting(m, null);
    return publicMeeting(m);
  });
  ipcMain.handle('meetings:renameSpeaker', (_e, id, speakerId, name) => {
    const m = storage.getMeeting(id);
    if (!m) throw new Error('会议不存在');
    const sp = (m.speakers || []).find((s) => s.id === speakerId);
    if (!sp) throw new Error('发言人不存在');
    sp.name = (name || '').trim() || sp.name;
    m.updatedAt = new Date().toISOString();
    storage.saveMeeting(m, null);
    return publicMeeting(m);
  });
  ipcMain.handle('meetings:regenerateSummary', async (_e, id) => {
    const m = storage.getMeeting(id);
    if (!m) throw new Error('会议不存在');
    const s = settingsForEngine();
    const result = await generateSummary(m, s.llm, { forceLocal: !!s.forceLocalSummary });
    m.summary = result.summary; m.summaryError = result.error || null; m.updatedAt = new Date().toISOString();
    storage.saveMeeting(m, null);
    return { meeting: publicMeeting(m), error: result.error || null };
  });
  ipcMain.handle('meetings:export', async (_e, id, format, saveAs) => {
    const m = storage.getMeeting(id);
    if (!m) throw new Error('会议不存在');
    let outPath;
    if (saveAs) {
      const ext = format === 'docx' ? 'docx' : 'md';
      const d = await dialog.showSaveDialog(mainWindow, { title: '导出会议纪要', defaultPath: path.join(app.getPath('documents'), safeFileName(m.title) + '.' + ext), filters: [{ name: ext === 'docx' ? 'Word 文档' : 'Markdown', extensions: [ext] }] });
      if (d.canceled || !d.filePath) return null;
      outPath = d.filePath;
    } else {
      const dir = path.join(storage.exportsDir, m.id);
      fs.mkdirSync(dir, { recursive: true });
      outPath = path.join(dir, safeFileName(m.title) + '.' + (format === 'docx' ? 'docx' : 'md'));
    }
    if (format === 'docx') fs.writeFileSync(outPath, await buildDocx(m));
    else fs.writeFileSync(outPath, toMarkdown(m), 'utf8');
    return { path: outPath, format };
  });
  ipcMain.handle('meetings:showInFolder', (_e, p) => shell.showItemInFolder(p));
  ipcMain.handle('app:openPath', (_e, p) => shell.openPath(p));

  ipcMain.handle('voices:list', () => storage.getVoices());
  ipcMain.handle('voices:register', (_e, meetingId, speakerId, name) => storage.registerVoice(meetingId, speakerId, name));
  ipcMain.handle('voices:remove', (_e, id) => { storage.removeVoice(id); return storage.getVoices(); });
  ipcMain.handle('voices:rename', (_e, id, name) => storage.renameVoice(id, name));

  ipcMain.handle('session:start', (_e, opts) => startSession(opts));
  ipcMain.on('session:audio', (_e, buf) => {
    if (!active) return;
    try {
      let arr;
      if (buf instanceof ArrayBuffer) arr = new Float32Array(buf);
      else if (ArrayBuffer.isView(buf)) arr = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
      else if (typeof buf === 'string') { const b = Buffer.from(buf, 'base64'); arr = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); }
      else return;
      active.session.feed(arr);
    } catch (e) { send('error', { message: e.message }); }
  });
  ipcMain.handle('session:stop', () => stopSession());
  ipcMain.handle('session:cancel', () => {
    if (!active) return true;
    const { session } = active;
    active = null;
    try { session.finalized = true; session.stopping = true; } catch (e) {}
    try { storage.deleteMeeting(session.meeting.id); } catch (e) {}
    return true;
  });
  ipcMain.handle('session:rename', (_e, id, name) => {
    if (!active) return null;
    active.session.renameSpeaker(id, name);
    return { speakers: active.session.meeting.speakers, turns: active.session.meeting.turns, segments: active.session.segmentsView() };
  });
  ipcMain.handle('session:merge', (_e, sourceId, targetId) => {
    if (!active) return null;
    active.session.mergeSpeakers(sourceId, targetId);
    return { speakers: active.session.meeting.speakers, turns: active.session.meeting.turns, segments: active.session.segmentsView() };
  });
  ipcMain.handle('audio:import', () => importAudioFlow());

  // 示例会议：直接载入预置的 demo 会议与示例声纹库（真实流程结果经人工校订姓名后保存）
  ipcMain.handle('demo:run', () => {
    const demoFile = path.join(APP_ROOT, 'test-fixtures', 'demo-meeting.json');
    const demo = JSON.parse(fs.readFileSync(demoFile, 'utf8'));
    demo.id = 'demo_' + Date.now().toString(36);
    demo.startedAt = new Date(Date.now() - 128000).toISOString();
    demo.endedAt = new Date().toISOString(); demo.createdAt = demo.startedAt; demo.updatedAt = demo.endedAt;
    demo.isSample = true; demo.summary = { ...demo.summary, generatedAt: demo.endedAt };
    storage.saveMeeting(demo, null);
    // 示例声纹库：仅首次写入
    const vf = path.join(APP_ROOT, 'assets', 'demo-voices.json');
    if (fs.existsSync(vf)) {
      const db = storage.getVoices();
      const demoV = JSON.parse(fs.readFileSync(vf, 'utf8'));
      for (const v of demoV.speakers || []) if (!db.speakers.some((x) => x.id === v.id)) db.speakers.push(v);
      storage.saveVoices(db);
    }
    return publicMeeting(demo);
  });
  ipcMain.handle('demo:reset', () => {
    try { storage.deleteMeeting('demo'); } catch (e) {}
    // 新 id 的 demo 由 demo:run 创建；此处清掉全部 isSample 会议
    for (const m of storage.listMeetings()) if (m.id.startsWith('demo_')) storage.deleteMeeting(m.id);
    return true;
  });

  // 系统声音采集：display-media 请求只提供音频回环（Windows loopback），不提供屏幕视频。
  // 渲染层用 getDisplayMedia({ video: false, audio: true })，避免部分机器上视频源启动失败
  // 连带整个请求报 NotReadableError("Could not start video source")。
  try {
    electronSession.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
      try {
        const wantVideo = !!(request && request.videoRequested);
        const wantAudio = !!(request && request.audioRequested);
        startupLog('display-media request origin=' + (request && request.securityOrigin) + ' video=' + wantVideo + ' audio=' + wantAudio + ' userGesture=' + !!(request && request.userGesture));
        if (!wantAudio) { startupLog('display-media denied: audio not requested'); callback({}); return; }
        let videoSource = null;
        if (wantVideo) {
          const { desktopCapturer } = require('electron');
          const sources = await desktopCapturer.getSources({ types: ['screen'] });
          startupLog('display-media sources=' + sources.length + (sources[0] ? ' first=' + sources[0].id + ' / ' + sources[0].name : ''));
          if (!sources.length) { startupLog('display-media aborted: no screen sources'); callback({}); return; }
          videoSource = sources[0];
        }
        callback(videoSource ? { video: videoSource, audio: 'loopback' } : { audio: 'loopback' });
        startupLog('display-media callback done (' + (videoSource ? 'video + ' : 'audio only, ') + 'loopback)');
      } catch (e) { startupLog('display-media handler error ' + (e && e.stack || e)); callback({}); }
    }, { useSystemPicker: false });
  } catch (e) { startupLog('setDisplayMediaRequestHandler failed: ' + (e && e.stack || e)); }
}

// ---------- 生命周期 ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  startupLog('second instance: another 言录 instance is already running');
  try { fs.writeFileSync(path.join(app.getPath('userData'), '.yanlu-already-running'), String(Date.now())); } catch (e) {}
  app.exit(42); // 42：已有实例在运行；启动器据此直接退出，不再重试
} else {
  app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); } });
  app.whenReady().then(() => {
    startupLog('ready userData=' + app.getPath('userData') + ' dataDir=' + dataDir());
    startupLog('media access ' + JSON.stringify(getMediaStatus()));
    setupMediaPermissions();
    try { fs.writeFileSync(path.join(app.getPath('userData'), '.yanlu-ready'), String(Date.now())); } catch (e) {}
    storage = new Storage(dataDir());
    registerIpc();
    buildMenu();
    createWindow();
    if (!app.isPackaged && process.env.YANLU_DEVTOOLS === '1') mainWindow.webContents.openDevTools({ mode: 'detach' });
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
    app.on('render-process-gone', (_e, wc, details) => startupLog('render-process-gone ' + JSON.stringify(details)));
    app.on('child-process-gone', (_e, details) => startupLog('child-process-gone ' + JSON.stringify(details)));
    if (mainWindow) mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => startupLog('did-fail-load ' + code + ' ' + desc + ' ' + url));
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('quit', () => startupLog('quit'));
  process.on('exit', (code) => startupLog('process exit ' + code));
  app.on('before-quit', () => { try { if (active) active.session.finalized = true; } catch (e) {} });
}
