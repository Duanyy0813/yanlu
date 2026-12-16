'use strict';
// 无 GUI 端到端验证：meeting-demo.wav（14 句、3 位发言人）→ 实时流入 → 转写/声纹/纪要/导出。
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { parseWav } = require('../src/main/core/wav.js');
const { SpeechEngine } = require('../src/main/core/engine.js');
const { RealtimeSession } = require('../src/main/core/session.js');
const { toMarkdown, buildDocx } = require('../src/main/core/export.js');

const outDir = path.join(ROOT, 'test-fixtures', 'e2e-out');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const wav = parseWav(fs.readFileSync(path.join(ROOT, 'test-fixtures', 'meeting-demo.wav')));
  const engine = new SpeechEngine({ modelDir: path.join(ROOT, 'models'), threads: 2 });
  let stageLog = [];
  let partialCount = 0;
  let saveCount = 0;
  const session = new RealtimeSession({
    engine, title: '智能会议助手 · 产品周会',
    settings: { speaker: { seedThreshold: 0.62, assignThreshold: 0.45, libraryThreshold: 0.60, minSeedDuration: 1.5 }, forceLocalSummary: true },
    handlers: { async save(meeting) { saveCount++; fs.writeFileSync(path.join(outDir, 'meeting.json'), JSON.stringify(meeting, null, 2)); } },
  });
  session.on('stage', (s) => { stageLog.push(s); });
  session.on('partial', () => partialCount++);
  session.on('error', (e) => console.error('SESSION_ERR', e));
  session.start();
  // 模拟实时音频流：100ms 一块
  const CHUNK = 1600;
  const t0 = Date.now();
  for (let i = 0; i < wav.samples.length; i += CHUNK) {
    session.feed(wav.samples.subarray(i, i + CHUNK));
    await new Promise((r) => setImmediate(r));
  }
  const feedMs = Date.now() - t0;
  const meeting = await session.stop();
  const wall = Date.now() - t0;
  console.log('feed ms', feedMs, 'total ms', wall, 'partial events', partialCount);
  console.log('stages', stageLog.map((s) => s.id + ':' + s.state).join(' > '));
  console.log('speakers', meeting.speakers.map((s) => s.name + '(' + s.origin + ', ' + s.segmentCount + ' segs, ' + Math.round(s.weightMs / 1000) + 's)').join(' | '));
  console.log('turns', meeting.turns.length);
  for (const t of meeting.turns) {
    const sp = meeting.speakers.find((s) => s.id === t.speakerId);
    console.log('[' + String(Math.round(t.startMs / 1000)).padStart(3) + 's] ' + (sp ? sp.name : '?') + '：' + t.text);
  }
  console.log('SUMMARY SOURCE', meeting.summary && meeting.summary.source, 'ERR', meeting.summaryError);
  console.log(JSON.stringify(meeting.summary, null, 2));
  fs.writeFileSync(path.join(outDir, 'meeting.md'), toMarkdown(meeting));
  fs.writeFileSync(path.join(outDir, '会议纪要.docx'), await buildDocx(meeting));
  console.log('out files:', fs.readdirSync(outDir).join(', '));
})().catch((e) => { console.error('E2E_FATAL', e); process.exit(1); });
