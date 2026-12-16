'use strict';
// 真实公开会议音频端到端测试：AISHELL-4 test / L_R004S03C01 前 180 秒（8 声道麦克风阵列 → 单声道 16 kHz）。
// 音频来源：https://hf-mirror.com/datasets/ggfox00000/dia-aishell4-test （AISHELL-4 test，Apache-2.0）
// 真值：test-fixtures/real/L_R004S03C01-0-180.rttm（从同一数据集 RTTM 截取 0–180 s）
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { parseWav } = require('../src/main/core/wav.js');
const { SpeechEngine } = require('../src/main/core/engine.js');
const { RealtimeSession } = require('../src/main/core/session.js');
const { toMarkdown, buildDocx } = require('../src/main/core/export.js');

const realDir = path.join(ROOT, 'test-fixtures', 'real');
const outDir = path.join(realDir, 'out-real');
fs.mkdirSync(outDir, { recursive: true });

function readRttm(file, maxSec) {
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const a = line.trim().split(/\s+/);
    if (a[0] !== 'SPEAKER') continue;
    const s = parseFloat(a[3]), d = parseFloat(a[4]);
    if (s >= maxSec) continue;
    rows.push({ start: s, end: Math.min(s + d, maxSec), spk: a[7] });
  }
  return rows;
}

// 按时间重叠把「我们输出的 turn」与 RTTM 真值段落对齐，用匈牙利/贪心取最大重叠做最优映射
function score(turns, gt) {
  const bySpk = {};
  for (const t of turns) {
    bySpk[t.speakerId] = bySpk[t.speakerId] || { total: 0, hit: {} };
  }
  for (const t of turns) {
    const s = t.startMs / 1000, e = t.endMs / 1000;
    const overlap = {};
    for (const g of gt) {
      const o = Math.min(e, g.end) - Math.max(s, g.start);
      if (o > 0) overlap[g.spk] = (overlap[g.spk] || 0) + o;
    }
    const dur = Math.max(0.001, e - s);
    bySpk[t.speakerId].total += dur;
    for (const [spk, o] of Object.entries(overlap)) bySpk[t.speakerId].hit[spk] = (bySpk[t.speakerId].hit[spk] || 0) + o;
  }
  const pred = Object.keys(bySpk);
  const used = new Set();
  let correct = 0;
  const mapping = {};
  for (const p of pred.sort((a, b) => bySpk[b].total - bySpk[a].total)) {
    let best = null, bestV = 0;
    for (const [spk, o] of Object.entries(bySpk[p].hit)) if (!used.has(spk) && o > bestV) { best = spk; bestV = o; }
    if (best) { used.add(best); mapping[p] = best; correct += bestV; }
  }
  const total = turns.reduce((a, t) => a + (t.endMs - t.startMs) / 1000, 0);
  return { predSpeakers: pred.length, gtSpeakers: new Set(gt.map(g => g.spk)).size, correctSec: +correct.toFixed(1), totalSec: +total.toFixed(1), coverage: +(correct / total * 100).toFixed(1), mapping, bySpk };
}

(async () => {
  const wavPath = path.join(realDir, 'raw-16k.wav');
  const wav = parseWav(fs.readFileSync(wavPath));
  console.log('audio', wavPath, 'samples', wav.samples.length, 'dur', (wav.samples.length / 16000).toFixed(1) + 's');
  const gt = readRttm(path.join(realDir, 'L_R004S03C01-0-180.rttm'), 180);
  console.log('GT segments', gt.length, 'GT speakers', [...new Set(gt.map(g => g.spk))].join(', '));

  const engine = new SpeechEngine({ modelDir: path.join(ROOT, 'models'), threads: 2 });
  let partialCount = 0, partialChars = 0;
  const stageLog = [];
  const session = new RealtimeSession({
    engine, title: '真实会议测试 · AISHELL-4 test L_R004S03C01（0–180 s）',
    source: 'import',
    settings: { speaker: { seedThreshold: 0.62, assignThreshold: 0.45, libraryThreshold: 0.60, minSeedDuration: 1.5 }, forceLocalSummary: true },
    handlers: { async save(meeting) { fs.writeFileSync(path.join(outDir, 'meeting.json'), JSON.stringify(meeting, null, 2)); } },
  });
  session.on('stage', (s) => stageLog.push(s.id + ':' + s.state));
  session.on('partial', (p) => { partialCount++; partialChars += (p.text || '').length; });
  session.on('error', (e) => console.error('SESSION_ERR', e && e.message || e));
  session.start();
  const CHUNK = 1600;
  const t0 = Date.now();
  for (let i = 0; i < wav.samples.length; i += CHUNK) {
    session.feed(wav.samples.subarray(i, i + CHUNK));
    await new Promise((r) => setImmediate(r));
  }
  const feedMs = Date.now() - t0;
  const meeting = await session.stop();
  const wall = Date.now() - t0;
  console.log('TIMING feed ' + (feedMs / 1000).toFixed(1) + 's, total ' + (wall / 1000).toFixed(1) + 's, partial events ' + partialCount);
  console.log('STAGES', stageLog.join(' > '));
  console.log('SPEAKERS', meeting.speakers.map(s => s.name + '(' + s.origin + ', ' + s.segmentCount + ' segs, ' + Math.round(s.weightMs / 1000) + 's)').join(' | '));
  console.log('TURNS', meeting.turns.length, 'SEGMENTS', session.segResults.length);
  for (const t of meeting.turns) {
    const sp = meeting.speakers.find(s => s.id === t.speakerId);
    console.log('[' + String(Math.round(t.startMs / 1000)).padStart(3) + 's-' + String(Math.round(t.endMs / 1000)).padStart(3) + 's] ' + (sp ? sp.name : '?') + '：' + t.text);
  }
  const sc = score(meeting.turns.map(t => ({ speakerId: t.speakerId, startMs: t.startMs, endMs: t.endMs })), gt);
  console.log('DIARIZATION', JSON.stringify(sc));
  // also evaluate using VAD segments directly (finer)
  console.log('SUMMARY_SOURCE', meeting.summary && meeting.summary.source, 'ERR', meeting.summaryError);
  console.log(JSON.stringify(meeting.summary, null, 2));
  fs.writeFileSync(path.join(outDir, 'meeting.md'), toMarkdown(meeting));
  fs.writeFileSync(path.join(outDir, '会议纪要.docx'), await buildDocx(meeting));
  // metrics file
  fs.writeFileSync(path.join(outDir, 'metrics.json'), JSON.stringify({ audioSeconds: 180, feedMs, wallMs: wall, partialEvents: partialCount, gtSegments: gtsafe(gt), speakers: meeting.speakers.length, turns: meeting.turns.length, segments: session.segResults.length, diarization: sc, summarySource: meeting.summary && meeting.summary.source, summaryError: meeting.summaryError }, (k, v) => k === 'hit' || k === 'bySpk' ? undefined : v, 2));
  console.log('out files:', fs.readdirSync(outDir).join(', '));
  function gtsafe(g) { return g.length; }
})().catch((e) => { console.error('E2E_REAL_FATAL', e); process.exit(1); });
