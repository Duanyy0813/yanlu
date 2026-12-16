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
  console.log(failed === 0 ? '\nALL RENDERER SMOKE TESTS PASSED' : '\n' + failed + ' FAILED');
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
