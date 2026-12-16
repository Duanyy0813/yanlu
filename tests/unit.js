'use strict';
// 单元测试：不加载神经网络模型，只验证纯逻辑（WAV、声纹聚类、离线纪要、导出、存储）。
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { parseWav, writeWav } = require('../src/main/core/wav.js');
const { SpeakerTracker, cosine, normalize } = require('../src/main/core/speaker-tracker.js');
const { localSummary } = require('../src/main/core/summary.js');
const { toMarkdown, buildDocx, safeFileName } = require('../src/main/core/export.js');
const { Storage } = require('../src/main/core/storage.js');

(async () => {
  let pass = 0;
  const ok = (name, cond, extra) => { assert.ok(cond, name + (extra ? ' — ' + extra : '')); pass++; console.log('  ✓ ' + name); };

  // ---------- WAV ----------
  console.log('WAV 读写与重采样');
  const wavBuf = fs.readFileSync(path.join(ROOT, 'test-fixtures', 'meeting-demo.wav'));
  const w = parseWav(wavBuf);
  ok('meeting-demo.wav 解析为 16k 单声道', w.sampleRate === 16000 && w.samples.length > 16000 * 120, w.samples.length + ' samples');
  ok('WAV 头为 RIFF/WAVE', wavBuf.toString('ascii', 0, 4) === 'RIFF' && wavBuf.toString('ascii', 8, 12) === 'WAVE');
  const tone = new Float32Array(1600); for (let i = 0; i < tone.length; i++) tone[i] = Math.sin(i / 10) * 0.4;
  const round = parseWav(writeWav(tone, 16000));
  ok('writeWav → parseWav 往返（PCM16）', round.samples.length === 1600 && Math.abs(round.samples[15] - tone[15]) < 1e-4);
  const hi = new Float32Array(32000); for (let i = 0; i < hi.length; i++) hi[i] = Math.sin(i / 20) * 0.3;
  const w44 = parseWav(writeWav(hi, 32000));
  ok('writeWav 输出固定 16k', w44.sampleRate === 16000 && w44.samples.length === 16000);

  // ---------- 声纹聚类（真实 embedding，见 test-fixtures/speaker-probe.json） ----------
  console.log('声纹在线聚类（26 段真实 embeddings）');
  const probe = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-fixtures', 'speaker-probe.json'), 'utf8'));
  const segs = probe.segments;
  const tracker = new SpeakerTracker({ seedThreshold: 0.62, assignThreshold: 0.45, minSeedDuration: 2.0 });
  for (const s of segs) tracker.addSegment({ id: s.start, embedding: s.embedding, duration: s.duration });
  tracker.finalize();
  const clusters = tracker.getClusters();
  const assign = new Array(segs.length).fill(null);
  for (const c of clusters) for (const id of c.segmentIds) { const i = segs.findIndex((x) => x.start === id); if (i >= 0) assign[i] = c.id; }
  ok('聚出 3 个发言人簇', clusters.length === 3, 'got ' + clusters.length);
  // 标签一致性：相同 label 必须同一簇，不同 label 必须不同簇
  const map = new Map();
  let pure = true;
  for (let i = 0; i < segs.length; i++) {
    if (!map.has(segs[i].label)) map.set(segs[i].label, assign[i]);
    else if (map.get(segs[i].label) !== assign[i]) pure = false;
  }
  ok('26/26 段发言人归属全部正确', pure && new Set(map.values()).size === 3, 'mapping=' + JSON.stringify([...map]));
  ok('簇时长之和约等于语音总时长', Math.abs(clusters.reduce((s, c) => s + c.weight * 1000, 0) - segs.reduce((s, x) => s + x.duration * 1000, 0)) < 50);
  // 重命名 + 合并
  const c0 = clusters[0].id, c1 = clusters[1].id;
  tracker.renameSpeaker(c0, '张三');
  ok('可重命名发言人', tracker.getClusters().find((c) => c.id === c0).name === '张三');
  const before = tracker.getClusters().length;
  tracker.mergeSpeakers(c1, c0);
  ok('可合并两个簇', tracker.getClusters().length === before - 1 && tracker.getClusters().find((c) => c.id === c0).name === '张三');
  ok('cosine/normalize 基础函数正确', Math.abs(cosine(normalize([1, 0]), normalize([1, 0])) - 1) < 1e-9);

  // 声纹库：已知 centroid 时应直接沿用姓名
  const byLabel = new Map();
  for (let i = 0; i < segs.length; i++) { if (!byLabel.has(segs[i].label)) byLabel.set(segs[i].label, []); byLabel.get(segs[i].label).push(segs[i].embedding); }
  const lib = [...byLabel.entries()].map(([label, embs]) => {
    const c = new Array(embs[0].length).fill(0);
    for (const e of embs) for (let k = 0; k < c.length; k++) c[k] += e[k] / embs.length;
    return { id: 'v_' + label, name: '库-' + label, centroid: c, weight: 1 };
  });
  const t2 = new SpeakerTracker({ seedThreshold: 0.62, assignThreshold: 0.45, libraryThreshold: 0.60, minSeedDuration: 2.0, library: lib });
  for (let i = 0; i < segs.length; i++) t2.addSegment({ id: i, embedding: segs[i].embedding, duration: segs[i].duration });
  t2.finalize();
  const assign2 = new Array(segs.length).fill(null);
  for (const c of t2.getClusters()) for (const id of c.segmentIds) assign2[id] = c.name;
  ok('已登记声纹的发言人可直接按库匹配姓名', assign2.every((n, i) => n === '库-' + segs[i].label), JSON.stringify(assign2));

  // ---------- 离线纪要 ----------
  console.log('离线抽取式纪要');
  const demo = JSON.parse(fs.readFileSync(path.join(ROOT, 'test-fixtures', 'demo-meeting.json'), 'utf8'));
  const sm = localSummary(demo);
  ok('摘要非空', !!sm.abstract && sm.abstract.length > 20);
  ok('要点 3–5 条', sm.keyPoints.length >= 3 && sm.keyPoints.length <= 5, 'n=' + sm.keyPoints.length);
  ok('决议包含“本周五封版”', sm.decisions.some((d) => d.includes('本周五封版')));
  ok('行动项含负责人', sm.actionItems.length >= 3 && sm.actionItems.every((a) => a.owner));
  ok('行动项包含“声纹库…合并”且截止时间=下个迭代', sm.actionItems.some((a) => a.task.includes('声纹库') && a.due.includes('下个迭代')));
  ok('本地生成标记 source=local', sm.source === 'local');
  const sm2 = localSummary({ title: '空会议', turns: [], speakers: [] });
  ok('空会议不会崩溃', Array.isArray(sm2.actionItems) && sm2.actionItems.length === 0);

  // ---------- 导出 ----------
  console.log('Markdown / Word 导出');
  const md = toMarkdown(demo);
  for (const h of ['## 摘要', '## 要点', '## 决议', '## 行动项', '## 逐字稿']) ok('Markdown 含「' + h + '」', md.includes(h));
  ok('Markdown 含 3 位发言人', ['林知夏', '陈亦舟', '周予安'].every((n) => md.includes(n)));
  ok('Markdown 含表格', md.split('\n').some((l) => l.startsWith('|') && l.includes('负责人')));
  const docx = await buildDocx(demo);
  ok('docx 是 ZIP 容器', docx.length > 8000 && docx[0] === 0x50 && docx[1] === 0x4b);
  fs.writeFileSync(path.join(os.tmpdir(), 'yanlu-unit.docx'), docx);
  ok('safeFileName 去除非法字符', !/[\\/:*?"<>|]/.test(safeFileName('a/b:c*?"<>|')) && safeFileName('a/b:c*?"<>|').includes('a'));

  // ---------- 存储 ----------
  console.log('存储');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yanlu-unit-'));
  const st = new Storage(tmp);
  st.saveMeeting(demo, null);
  const list = st.listMeetings();
  ok('保存后可列出会议', list.length === 1 && list[0].title.includes('产品周会'));
  ok('列表项不带 centroid（只返回摘要字段）', !JSON.stringify(list[0]).includes('centroid'));
  const saved = st.getMeeting(demo.id);
  ok('读取完整会议含逐字稿与发言人', !!saved && saved.turns.length === 14 && saved.speakers.length === 3);
  const set = st.saveSettings({ speaker: { seedThreshold: 0.7 } });
  ok('设置深合并并持久化', st.getSettings().speaker.seedThreshold === 0.7 && st.getSettings().speaker.assignThreshold === 0.45);
  ok('设置返回对象含新阈值', set.speaker.seedThreshold === 0.7);
  st.deleteMeeting(demo.id);
  ok('可删除会议', st.getMeeting(demo.id) === null && st.listMeetings().length === 0);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}

  console.log('\nALL ' + pass + ' UNIT ASSERTIONS PASSED');
})().catch((e) => { console.error('UNIT FAIL', e && e.stack || e); process.exit(1); });
