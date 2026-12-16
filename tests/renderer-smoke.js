'use strict';
// 渲染层冒烟测试：用 jsdom 载入 index.html + mock.js + app.js，验证各视图可渲染且无脚本错误。
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..', 'src', 'renderer');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace(/<link[^>]*>/g, '').replace(/<script src="[^"]+"><\/script>/g, '');

async function boot(query) {
  const errors = [];
  const dom = new JSDOM(html, { url: 'http://localhost/index.html' + (query || ''), runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.addEventListener('error', (e) => errors.push(String(e.message || e.error)));
  const origErr = w.console.error; w.console.error = (...a) => { errors.push(a.map(String).join(' ')); };
  w.eval(fs.readFileSync(path.join(ROOT, 'mock.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'));
  await new Promise((r) => setTimeout(r, 120));
  return { dom, w, errors };
}

(async () => {
  let failed = 0;
  const check = (name, cond, extra) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (extra ? ' — ' + extra : '')); if (!cond) failed++; };

  // 1. 首页
  let { dom, w, errors } = await boot('');
  await new Promise((r) => setTimeout(r, 150));
  check('home renders hero heading', /让每一次发言/.test(w.document.querySelector('#main').textContent));
  check('sidebar has history entries', w.document.querySelectorAll('.hist-item').length >= 1, 'count=' + w.document.querySelectorAll('.hist-item').length);
  check('home has three action cards', w.document.querySelectorAll('.act').length === 3);
  check('home has no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 2. 会议纪要
  ({ dom, w, errors } = await boot('?view=meeting'));
  await new Promise((r) => setTimeout(r, 250));
  const text = w.document.querySelector('#main').textContent;
  check('meeting title rendered', text.includes('智能会议助手'));
  check('meeting abstract rendered', text.includes('本次产品周会同步了'));
  check('action table rows', w.document.querySelectorAll('.act-table tbody tr').length === 4, 'rows=' + w.document.querySelectorAll('.act-table tbody tr').length);
  check('transcript turns rendered', w.document.querySelectorAll('.tx-turn').length === 14, 'turns=' + w.document.querySelectorAll('.tx-turn').length);
  check('rail members', w.document.querySelectorAll('.rail-member').length === 3);
  check('meeting has no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 2b. 点击状态切换
  const pill = w.document.querySelector('.status-pill');
  if (pill) { pill.click(); await new Promise((r) => setTimeout(r, 120)); check('status toggles', w.document.querySelector('.status-pill').textContent.includes('进行中'), w.document.querySelector('.status-pill').textContent.trim()); }
  check('meeting has no JS errors after click', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 3. 声纹库
  ({ dom, w, errors } = await boot('?view=voices'));
  await new Promise((r) => setTimeout(r, 250));
  check('voices rendered 3 cards', w.document.querySelectorAll('.voice-card').length === 3, 'n=' + w.document.querySelectorAll('.voice-card').length);
  check('voice names visible', /林知夏/.test(w.document.querySelector('#main').textContent));
  check('voices no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 4. 设置
  ({ dom, w, errors } = await boot('?view=settings'));
  await new Promise((r) => setTimeout(r, 250));
  check('settings inputs rendered', !!w.document.querySelector('#set-baseUrl') && !!w.document.querySelector('#set-apiKey') && !!w.document.querySelector('#set-seedThreshold'));
  check('settings shows model path', (w.document.querySelector('#main').textContent || '').includes('模型目录'));
  check('settings no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 5. 录音页（预览）
  ({ dom, w, errors } = await boot('?view=recording'));
  await new Promise((r) => setTimeout(r, 500));
  check('recording page rendered', !!w.document.querySelector('#rec-view'));
  check('recording has seed turns', w.document.querySelectorAll('.turn').length >= 3, 'n=' + w.document.querySelectorAll('.turn').length);
  check('recording speaker list', w.document.querySelectorAll('.spk-row').length === 3 || w.document.querySelectorAll('.spk-row').length === 2, 'n=' + w.document.querySelectorAll('.spk-row').length);
  check('recording no JS errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  // 6. 整理中
  ({ dom, w, errors } = await boot('?view=processing'));
  await new Promise((r) => setTimeout(r, 150));
  check('processing page rendered', !!w.document.querySelector('.proc-card'));
  check('processing has 4 steps', w.document.querySelectorAll('.step').length === 4);
  check('processing no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // 7. 示例会议 can be loaded from home via runDemo
  ({ dom, w, errors } = await boot(''));
  await new Promise((r) => setTimeout(r, 150));
  await w.__YANLU_APP__.runDemo();
  await new Promise((r) => setTimeout(r, 300));
  check('runDemo opens meeting view', w.document.querySelector('#meeting-view') !== null);
  check('runDemo no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));


  // 8. 新建会议弹窗（v1.0.3 回归）：单选框联动与开始按钮必须真正绑定
  ({ dom, w, errors } = await boot(''));
  await new Promise((r) => setTimeout(r, 150));
  w.__YANLU_APP__.promptNewMeeting();
  await new Promise((r) => setTimeout(r, 150));
  check('new meeting modal opened', !!w.document.querySelector('#modal-root .modal'));
  check('new meeting has device select', !!w.document.querySelector('#m-device'));
  check('new meeting mic radio selected by default', !!w.document.querySelector('#modal-root .radio-opt.selected[data-src="mic"]'));
  check('new meeting start button is bound', typeof w.document.querySelector('#m-ok').onclick === 'function');
  const sysRadio = w.document.querySelector('#modal-root .radio-opt[data-src="system"]');
  if (sysRadio) sysRadio.click();
  await new Promise((r) => setTimeout(r, 60));
  check('system radio selects and hides mic devices', !!w.document.querySelector('#modal-root .radio-opt.selected[data-src="system"]') && w.document.querySelector('#m-device-wrap').style.display === 'none');
  const micRadio = w.document.querySelector('#modal-root .radio-opt[data-src="mic"]');
  if (micRadio) micRadio.click();
  await new Promise((r) => setTimeout(r, 60));
  check('mic radio restores device select', w.document.querySelector('#m-device-wrap').style.display === '');
  check('new meeting modal no JS errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  // 9. 录制页转写稳定性（v1.0.4 防抖）：已完成行节点不重建；灰色正在识别原地转正；CSS 灰字与过渡
  ({ dom, w, errors } = await boot('?view=recording'));
  await new Promise((r) => setTimeout(r, 500));
  const doc = w.document;
  const APP = w.__YANLU_APP__;
  const rec = APP.S.rec;
  const tick = (ms) => new Promise((r) => setTimeout(r, ms || 20));
  const completed = () => Array.from(doc.querySelectorAll('#rec-transcript .turn[data-row]'));
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  check('stability: preview has 3 completed rows + grey partial', completed().length === 3 && !!doc.querySelector('#rec-partial.turn.partial'), 'rows=' + completed().length);
  check('stability: CSS pending text is grey and transition defined', /\.turn\.partial \.turn-text\{[^}]*color:#8A938C/.test(css) && /\.turn-text\{[^}]*transition:color/.test(css) && /\.turn\.settled \.turn-text/.test(css));
  check('stability: transcript smooth scrolling disabled', /\.transcript\{[^}]*scroll-behavior:auto/.test(css) && !/\.transcript\{[^}]*scroll-behavior:smooth/.test(css));
  const before = completed();
  const firstNode = before[0], secondNode = before[1], lastRowNode = before[2];
  const textsBefore = before.map((n) => n.querySelector('.turn-text').textContent);
  const timeBefore = before[0].querySelector('.turn-time').textContent;
  const p0 = doc.querySelector('#rec-partial');
  const p0Time = p0 ? p0.querySelector('.turn-time').textContent : '';
  // 连续多次 partial（模拟流式字幕不断变长）：已完成行的 DOM 节点、文本、时间都不变
  for (let i = 0; i < 6; i++) { APP.handleEvent({ type: 'partial', meetingId: rec.meetingId, gen: 0, text: '那纪要部分呢？我比较关心' + '是不是可以直接生成'.repeat(i + 1) }); await tick(15); }
  check('stability: partial updates never replace completed nodes', completed().length === 3 && completed()[0] === firstNode && completed()[1] === secondNode && completed()[2] === lastRowNode);
  check('stability: completed text and timestamp unchanged by partials', completed().map((n) => n.querySelector('.turn-text').textContent).join('|') === textsBefore.join('|') && completed()[0].querySelector('.turn-time').textContent === timeBefore);
  check('stability: partial text grows in place, keeps same grey node', doc.querySelector('#rec-partial') === p0 && p0.querySelector('.turn-text').textContent.includes('是不是可以直接生成') && p0.classList.contains('partial'));
  check('stability: partial time stays at start of utterance', p0.querySelector('.turn-time').textContent === p0Time);
  // 该句完成：灰色节点原地转正（同一 DOM 节点），已有行节点不变
  const baseTurns = rec.turns.map((t) => Object.assign({}, t));
  const baseSegs = rec.rows.map((t) => Object.assign({}, t));
  const seg4 = { id: 'seg_test_4', speakerId: 'voice_chen', startMs: 43000, endMs: 45000, text: '那我们就按这个方向推进。' };
  APP.handleEvent({ type: 'live', meetingId: rec.meetingId, reason: 'segment', gen: 0, durationMs: 45000, turns: baseTurns.concat([{ id: 'turn_test_4', speakerId: seg4.speakerId, startMs: seg4.startMs, endMs: seg4.endMs, text: seg4.text }]), speakers: rec.speakers, segments: baseSegs.concat([seg4]) });
  await tick(30);
  const after4 = completed();
  check('stability: newly completed sentence is the promoted grey node', after4.length === 4 && after4[3] === p0 && !p0.classList.contains('partial') && p0.classList.contains('settled'), 'rows=' + after4.length);
  check('stability: promoted row carries final text and row id', p0.dataset.row === 'seg_test_4' && p0.querySelector('.turn-text').textContent === seg4.text && !p0.id);
  check('stability: earlier rows untouched after settlement', after4[0] === firstNode && after4[1] === secondNode && after4[2] === lastRowNode && after4[0].querySelector('.turn-text').textContent === textsBefore[0]);
  check('stability: no partial row remains right after settlement', !doc.querySelector('#rec-partial'));
  // 下一句正在识别：灰色新节点追加在末尾，不影响已完成行
  APP.handleEvent({ type: 'partial', meetingId: rec.meetingId, gen: 1, text: '第二句正在识别中' });
  await tick(20);
  const p1 = doc.querySelector('#rec-partial');
  check('stability: new grey partial appended without touching completed rows', !!p1 && p1 !== p0 && p1.classList.contains('partial') && completed().length === 4 && completed()[0] === firstNode);
  // 离线解码落后：下一句的流式字幕（gen 2）已经上屏，gen 1 的完成事件才到 —— 不应清掉/覆盖当前灰字
  APP.handleEvent({ type: 'partial', meetingId: rec.meetingId, gen: 2, text: '第三句已经开始说了' });
  await tick(20);
  const seg5 = { id: 'seg_test_5', speakerId: 'voice_lin', startMs: 46000, endMs: 48000, text: '第二句完成了。' };
  const seg6 = { id: 'seg_test_6', speakerId: 'voice_zhou', startMs: 49000, endMs: 51000, text: '第三句也完成了。' };
  APP.handleEvent({ type: 'live', meetingId: rec.meetingId, reason: 'segment', gen: 1, durationMs: 48000, turns: [], speakers: rec.speakers, segments: baseSegs.concat([seg4, seg5]) });
  await tick(20);
  let after5 = completed();
  const p2 = doc.querySelector('#rec-partial');
  check('stability: late completion of previous sentence keeps newer grey partial', after5.length === 5 && p2 === p1 && p2.classList.contains('partial') && p2.querySelector('.turn-text').textContent === '第三句已经开始说了');
  check('stability: late completed row inserted before grey partial (chronological)', after5[4] === p2.previousElementSibling && after5[4].querySelector('.turn-text').textContent === '第二句完成了。' && after5[0] === firstNode && after5[3] === p0);
  APP.handleEvent({ type: 'live', meetingId: rec.meetingId, reason: 'segment', gen: 2, durationMs: 51000, turns: [], speakers: rec.speakers, segments: baseSegs.concat([seg4, seg5, seg6]) });
  await tick(20);
  const after6 = completed();
  check('stability: matching completion promotes the current grey partial in place', after6.length === 6 && after6[5] === p2 && !p2.classList.contains('partial') && p2.dataset.row === 'seg_test_6' && !doc.querySelector('#rec-partial'));
  check('stability: all earlier completed rows are still the same nodes', after6[0] === firstNode && after6[1] === secondNode && after6[2] === lastRowNode && after6[3] === p0 && after6[4] === after5[4]);
  // 改名：只更新发言人名，已完成的句子节点/文本完全不变，也不重建整页
  const spkRow0 = doc.querySelector('.spk-row');
  const renamed = rec.speakers.map((s) => s.id === 'voice_lin' ? Object.assign({}, s, { name: '林知夏（改名）' }) : Object.assign({}, s));
  APP.handleEvent({ type: 'live', meetingId: rec.meetingId, reason: 'rename', turns: rec.turns, speakers: renamed, segments: rec.rows.map((x) => Object.assign({}, x)) });
  await tick(30);
  check('stability: rename updates speaker name in place, keeps row nodes stable', doc.querySelector('.spk-row') === spkRow0 && doc.querySelector('.spk-row .spk-name').textContent.includes('林知夏（改名）') && completed().length === 6 && completed()[0] === firstNode && completed()[5] === p2);
  check('stability: recording has no JS errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  console.log(failed === 0 ? '\nALL RENDERER SMOKE TESTS PASSED' : '\n' + failed + ' FAILED');
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
