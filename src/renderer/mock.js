/* 言录 · 浏览器预览用的 Mock 层（仅在 window.yanlu 不存在时由 index.html 加载）。
   它模拟 Electron preload 暴露的 window.yanlu 接口，数据来自真实的 meeting-demo 语料与示例会议。
   用途：不启动 Electron 也能在普通浏览器里检视各界面与交互（截图、演示）。 */
(function () {
  'use strict';
  if (window.yanlu) return; // 在 Electron 中由 preload 提供真实 API，不启用 mock
  const DEMO = {"id":"sample_meeting","title":"智能会议助手 · 产品周会","startedAt":"2026-12-16T06:00:00.000Z","endedAt":"2026-12-16T06:02:08.000Z","durationMs":127836,"source":"sample","status":"ready","speakers":[{"id":"voice_lin","name":"林知夏","color":"#C2603F","role":"产品","origin":"library","seed":true,"libraryId":"voice_lin","weightMs":40928,"segmentCount":11,"firstMs":862},{"id":"voice_chen","name":"陈亦舟","color":"#2F6F5E","role":"研发","origin":"library","seed":true,"libraryId":"voice_chen","weightMs":36768,"segmentCount":12,"firstMs":8062},{"id":"voice_zhou","name":"周予安","color":"#B08437","role":"设计","origin":"library","seed":true,"libraryId":"voice_zhou","weightMs":21152,"segmentCount":3,"firstMs":17726}],"turns":[{"id":"turn_1","speakerId":"voice_lin","startMs":862,"endMs":6558,"text":"各位好，今天我们开一个产品周会主要同步一下智能会议助手的进展。","segIds":[1]},{"id":"turn_2","speakerId":"voice_chen","startMs":8062,"endMs":15998,"text":"好的。研发这边实时转写和声纹区分已经跑通了。本周主要在处理长会议下的稳定性问题。","segIds":[2,3]},{"id":"turn_4","speakerId":"voice_zhou","startMs":17726,"endMs":25950,"text":"设计稿我已经更新了一版新的录音页面，会把实时字幕放在中间，右边，显示每位发言人的时长占比。","segIds":[4]},{"id":"turn_5","speakerId":"voice_lin","startMs":27582,"endMs":33758,"text":"我比较关心响应速度。从开始说话到文字上屏，现在大概需要多久？","segIds":[5,6]},{"id":"turn_7","speakerId":"voice_chen","startMs":35102,"endMs":44446,"text":"本地的流式识别基本是准实时的延迟在一秒以内。每句话结束后，我们还会再做一次离线精修，加上标点。","segIds":[7,8]},{"id":"turn_9","speakerId":"voice_lin","startMs":46110,"endMs":53694,"text":"那很好。纪纪要部分呢？会议结束之后，能不能直接生成一份可以发给所有人的文档。","segIds":[9,10,11]},{"id":"turn_12","speakerId":"voice_chen","startMs":55198,"endMs":64926,"text":"可以。总结调用云端大模型导出支持Word和Markdown。需要提醒的是，音频不会上传，只发送文本内容。","segIds":[12,13,14]},{"id":"turn_15","speakerId":"voice_zhou","startMs":66590,"endMs":75294,"text":"我建议在结束页加一个整理中的过程，提示分步骤，展示转写收尾声纹校准生成纪要和导出文档。","segIds":[15]},{"id":"turn_16","speakerId":"voice_lin","startMs":76958,"endMs":84574,"text":"同意。另外，会后能不能自动把行动项整理成表格写清楚，负责人和截止时间。","segIds":[16,17]},{"id":"turn_18","speakerId":"voice_chen","startMs":86014,"endMs":92222,"text":"我下周一开始做。预计周三完成。接口这边我会先跟模型组确认字段。","segIds":[18,19,20]},{"id":"turn_21","speakerId":"voice_zhou","startMs":93918,"endMs":98142,"text":"我这边周二之前把空状态和加载状态的设计稿补齐。","segIds":[21]},{"id":"turn_22","speakerId":"voice_lin","startMs":99742,"endMs":110974,"text":"那我们来确认一下第一，本周五封版，下周一灰度发布。第二，会议纪要默认导出Word文档。第三，行动项必须包含负责人。","segIds":[22]},{"id":"turn_23","speakerId":"voice_chen","startMs":112414,"endMs":119870,"text":"收到，没问题。还有一点声纹库要支持用户手动改名和合并，避免自动聚类出错。","segIds":[23,24]},{"id":"turn_25","speakerId":"voice_lin","startMs":121470,"endMs":126686,"text":"对，这个也排进下个迭代。今天就到这里，大家辛苦了。","segIds":[25,26]}],"summary":{"abstract":"本次产品周会同步了智能会议助手「言录」的研发与设计进展，确认核心链路已跑通，并围绕响应速度、纪要生成与导出、行动项规范达成一致。团队决定本周五封版、下周一灰度发布，会议纪要默认导出 Word 文档。","keyPoints":["研发进展：实时转写与声纹区分已跑通，本周重点解决长会议下的稳定性问题。","体验标准：本地流式识别延迟控制在 1 秒以内，每句结束后做离线精修并补标点。","纪要能力：会后调用云端大模型总结，支持 Word 与 Markdown 导出；仅发送文本，音频不上传。","结束体验：结束页分步骤展示转写收尾、声纹校准、生成纪要与导出文档的「整理中」过程。","声纹库：支持手动改名与合并，降低自动聚类出错的影响，已排进下个迭代。"],"decisions":["本周五封版，下周一灰度发布。","会议纪要默认导出 Word 文档。","行动项必须包含负责人，会后自动整理为表格。","声纹库手动改名与合并排进下个迭代。"],"actionItems":[{"id":"a1","task":"行动项整理功能开发（含负责人字段）","owner":"陈亦舟","due":"下周三","status":"待办"},{"id":"a2","task":"与模型组确认接口字段","owner":"陈亦舟","due":"下周一","status":"待办"},{"id":"a3","task":"补齐空状态与加载状态设计稿","owner":"周予安","due":"周二之前","status":"待办"},{"id":"a4","task":"声纹库支持手动改名与合并","owner":"未指定","due":"下个迭代","status":"待办"}],"followUps":["声纹库手动改名与合并的具体排期，留待下个迭代确认。"],"generatedAt":"2026-12-16T06:02:08.000Z","source":"curated"},"summaryError":null,"createdAt":"2026-12-16T06:00:00.000Z","updatedAt":"2026-12-16T06:02:08.000Z","isSample":true};
  const DEMO_VOICES = {"note":"示例声纹库：由 meeting-demo 的 26 个语音段 embedding 按发言人聚合而来，仅用于展示与测试。","speakers":[{"id":"voice_lin","name":"林知夏","role":"产品","color":"#C2603F","centroid":[-0.026143,0.042885,0.097143,0.123201,-0.089123,0.012172,-0.002128,0.038022,0.193887,0.086471,0.053478,-0.068947,-0.067649,-0.091051,0.025364,0.090202,0.19352,0.053743,-0.074851,-0.064447,0.003413,-0.004684,0.068696,0.014924,0.022371,-0.075083,-0.065504,-0.035628,-0.076322,-0.143092,0.00493,-0.052029,-0.036171,-0.069832,0.013083,-0.197698,0.00576,-0.004951,-0.076193,0.076844,-0.018306,0.035367,-0.02579,0.074998,0.000815,0.159465,0.053636,0.09064,0.061135,-0.014377,0.010434,-0.123226,0.050771,0.124942,0.072979,-0.048226,0.11996,-0.010378,-0.052935,-0.029185,-0.071425,-0.159372,0.024055,0.0411,0.106345,-0.151041,-0.117909,0.0662,-0.050438,-0.099678,-0.025227,0.081401,0.10442,0.033915,0.019067,0.031754,0.035777,0.135879,-0.008673,-0.102122,0.122263,-0.018604,-0.031571,0.007765,0.024841,0.082869,-0.119532,-0.056917,0.04483,0.044091,0.089229,0.041519,0.063983,0.066856,0.022682,0.012291,0.021545,-0.031235,0.058548,-0.020657,-0.048115,0.010592,-0.042321,0.025254,0.045524,-0.053662,0.020786,-0.002904,0.00074,-0.02427,0.005316,-0.044936,-0.047162,0.138889,-0.025344,0.065379,0.079163,0.041765,-0.008293,-0.054849,-0.014183,0.021398,0.044139,0.032666,-0.084509,-0.050551,-0.109021,0.045204,0.020089,-0.057828,0.05799,0.011982,0.072235,0.062368,0.020363,-0.039324,-0.116769,0.013565,-0.028286,0.025234,0.037566,-0.021033,-0.045085,0.042946,-0.051049,0.135209,-0.108255,-0.098335,-0.028966,-0.050746,0.029612,-0.038026,0.014671,0.051987,-0.166415,0.058085,-0.113291,0.009655,0.017401,-0.072608,0.085033,0.108171,0.01038,-0.026488,0.024995,-0.069714,0.085662,-0.067324,-0.043966,-0.034121,0.240557,0.0019,0.043755,-0.024027,0.022375,-0.007998,-0.037748,-0.056506,-0.07919,0.174057,-0.045275,-0.013117,-0.119564,0.029743,-0.055168,0.042722,0.123181,-0.026243,-0.050405,0.007611,-0.089537,-0.040821],"weight":40.919999999999995,"samples":11,"createdAt":"2026-12-16T06:45:01.580Z","updatedAt":"2026-12-16T06:45:01.580Z","weightMs":40920},{"id":"voice_chen","name":"陈亦舟","role":"研发","color":"#2F6F5E","centroid":[-0.051596,0.030238,0.121265,0.11779,-0.071184,-0.014096,0.011122,0.080807,0.012387,0.129797,0.007754,-0.057935,-0.110731,0.020207,0.074686,-0.100471,-0.00216,0.053399,-0.043987,-0.003615,-0.065438,-0.014769,0.038022,0.01376,-0.005657,0.00145,-0.014436,0.06801,0.03824,-0.086821,0.063491,-0.00036,0.010062,0.0738,-0.14641,-0.166557,-0.149303,-0.003646,0.050758,0.00922,-0.073895,-0.020916,-0.016135,0.101765,-0.093257,-0.037291,0.141469,0.060258,-0.02065,-0.025558,0.042322,-0.020381,0.07792,0.060408,0.096887,-0.031133,0.076527,-0.040632,-0.06354,-0.135613,0.027256,-0.056666,0.029724,0.062352,0.044872,-0.158177,0.029003,0.028959,-0.039925,-0.031867,-0.097823,0.200874,0.022315,0.024181,-0.055068,0.10819,-0.017261,0.085679,0.063855,-0.036591,-0.132446,-0.011005,0.0956,-0.08531,-0.079909,0.146416,-0.075663,0.009867,-0.048563,0.014094,0.010289,0.153795,0.008174,0.067906,0.071634,0.052933,-0.029937,0.031494,-0.065985,0.022777,0.028387,-0.006375,-0.088878,-0.02649,-0.12529,-0.074139,0.121585,-0.075946,-0.038624,-0.122468,-0.0617,-0.08899,0.038115,0.058212,0.014171,0.00675,-0.080859,0.075511,-0.017252,-0.057136,0.020876,-0.118025,0.063818,0.002949,-0.007589,0.155351,0.027371,0.056085,-0.047256,-0.013937,-0.018829,0.034742,0.028656,-0.033275,0.108924,-0.007467,0.08157,-0.037183,-0.035335,0.205142,0.001794,-0.01494,-0.035912,0.027899,-0.044899,0.068286,-0.08824,0.04158,-0.044336,0.000521,-0.145381,-0.135992,0.108215,0.194721,0.00214,0.034852,-0.046529,-0.019666,0.031362,0.020359,-0.005891,0.052117,-0.022412,-0.060436,-0.066688,0.006004,0.10459,0.057297,0.071863,-0.089442,0.072654,-0.006102,0.060189,0.007817,0.048091,-0.027702,0.135526,-0.058821,-0.010763,0.09648,-0.089282,-0.026256,-0.070291,0.026199,0.066168,-0.092709,0.062684,-0.04063,-0.081522,0.045831,-0.020038,0.088437],"weight":36.78,"samples":12,"createdAt":"2026-12-16T06:45:01.580Z","updatedAt":"2026-12-16T06:45:01.580Z","weightMs":36780},{"id":"voice_zhou","name":"周予安","role":"设计","color":"#B08437","centroid":[-0.01551,0.172967,0.044114,0.108575,-0.037256,0.042061,-0.103918,0.062251,0.062292,-0.031428,0.066016,-0.060494,-0.028917,-0.125912,0.17996,0.024032,0.108943,0.046861,-0.004066,-0.038846,-0.057273,0.047631,0.044209,0.039328,-0.041411,-0.098493,-0.087695,-0.059617,-0.02008,-0.038723,0.006757,-0.031089,0.017776,-0.041556,-0.087209,-0.23129,0.057111,-0.006267,-0.034919,0.10192,-0.096924,0.005311,-0.205361,0.019749,-0.038151,-0.022546,0.079445,0.068524,0.027648,0.023764,-0.073004,0.005839,0.039666,0.124176,-0.008425,-0.029009,0.018568,-0.05338,-0.022384,-0.004036,0.032143,-0.127708,0.014864,0.032253,0.038372,-0.109728,-0.016256,0.10169,-0.081528,-0.028836,-0.099621,-0.00881,-0.02501,-0.030521,-0.011622,0.104364,-0.033984,0.094255,0.000935,-0.089959,0.093852,0.068693,0.007601,-0.058424,0.000954,0.065985,0.045137,0.019994,-0.020295,0.013155,0.027941,0.027176,0.055522,0.031397,0.112393,0.032046,0.03519,-0.064477,-0.008165,-0.082985,0.059588,-0.029413,-0.050238,0.037423,-0.049229,-0.03027,0.042563,0.047279,0.033038,-0.043671,-0.012867,-0.117419,0.017173,0.090962,-0.043464,-0.066444,0.03448,0.101989,-0.036522,-0.059897,0.0033,0.087948,0.02238,0.157649,-0.032662,-0.042984,-0.029262,0.064867,0.150981,-0.082507,0.019123,-0.010475,0.077318,0.061191,0.035848,-0.025192,-0.101887,-0.01924,-0.123763,-0.042998,0.090222,0.055315,-0.057462,0.007037,0.001799,0.144203,0.016325,-0.064894,0.00106,-0.186273,0.124205,0.074483,-0.042171,0.117731,-0.118052,0.012091,-0.051152,-0.065335,0.03951,-0.053063,0.009153,0.083603,0.06496,-0.020996,0.004708,-0.058113,0.127765,-0.047867,0.005114,0.048841,0.054701,-0.058474,0.078245,-0.095772,0.061606,-0.007191,-0.016994,-0.03263,-0.080185,0.156627,-0.124518,-0.009808,0.072145,-0.06152,-0.185345,0.045211,0.133177,-0.012257,-0.031613,0.128976,-0.066162,-0.033753],"weight":21.14,"samples":3,"createdAt":"2026-12-16T06:45:01.580Z","updatedAt":"2026-12-16T06:45:01.580Z","weightMs":21140}]};
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const listeners = new Set();
  const emit = (ev) => { for (const fn of listeners) { try { fn(clone(ev)); } catch (e) { console.error(e); } } };
  const nowISO = () => new Date().toISOString();
  let meetings = [{ ...clone(DEMO), id: 'demo_preview_1' }];
  let voices = clone(DEMO_VOICES);
  let settings = {
    llm: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '', jsonMode: true },
    recording: { source: 'mic', saveAudio: true, inputDeviceId: 'default' },
    speaker: { seedThreshold: 0.62, assignThreshold: 0.45, libraryThreshold: 0.60, minSeedDuration: 1.5 },
    vad: { threshold: 0.5, minSilenceDuration: 0.25, minSpeechDuration: 0.25, maxSpeechDuration: 20 },
    forceLocalSummary: false,
    ui: { theme: 'paper', lastMeetingId: null },
  };
  let session = null; // { id, timers, turns, speakers, t }
  const summaryListItem = (m) => ({ id: m.id, title: m.title, startedAt: m.startedAt, endedAt: m.endedAt, durationMs: m.durationMs, status: m.status, speakers: (m.speakers || []).map((s) => ({ id: s.id, name: s.name, color: s.color })), turnCount: (m.turns || []).length, summary: m.summary ? { abstract: m.summary.abstract, source: m.summary.source, actionCount: (m.summary.actionItems || []).length } : null, hasAudio: false });

  const STAGES = [ { id: 'finalize', label: '转写收尾', state: 'done' }, { id: 'diarize', label: '声纹校准', state: 'done' }, { id: 'summarize', label: '生成纪要', state: 'done' }, { id: 'export', label: '整理文档', state: 'done' } ];

  const segOf = (t) => ({ id: t.id, speakerId: t.speakerId, startMs: t.startMs, endMs: t.endMs, text: t.text });
  function beginScriptedSession(opts = {}) {
    const id = 'mock_' + Date.now().toString(36);
    session = { id, opts, turns: [], segments: [], speakers: clone(DEMO.speakers).map((s) => ({ ...s, weightMs: 0, segmentCount: 0 })), step: 0, timers: [] };
    // 预置前两轮，方便预览录音页已有内容
    const seedTurns = opts.seedTurns || [];
    for (const t of seedTurns) { session.turns.push({ ...t }); session.segments.push(segOf(t)); }
    return id;
  }
  function schedule(fn, ms) { const t = setTimeout(fn, ms); if (session) session.timers.push(t); return t; }
  function stopScriptTimers() { if (!session) return; for (const t of session.timers) clearTimeout(t); session.timers = []; }

  function scriptedPlay() { // 把 demo 的 14 轮按时间逐步播完，再进入整理阶段
    if (!session) return;
    const turns = DEMO.turns;
    let i = session.turns.length;
    const step = () => {
      if (!session) return;
      if (i >= turns.length) { finish(session); return; }
      const t = turns[i];
      session.turns.push({ ...t });
      session.segments.push(segOf(t));
      // 更新发言人时长
      const sp = session.speakers.find((s) => s.id === t.speakerId);
      if (sp) { sp.weightMs = (sp.weightMs || 0) + (t.endMs - t.startMs); sp.segmentCount = (sp.segmentCount || 0) + 1; }
      emit({ type: 'live', meetingId: session.id, reason: 'segment', turns: clone(session.turns), segments: clone(session.segments), speakers: clone(session.speakers), durationMs: t.endMs });
      // 下一句之前先给一条 partial 字幕
      if (i + 1 < turns.length) {
        const nxt = turns[i + 1];
        const partialText = nxt.text.slice(0, Math.min(14, Math.ceil(nxt.text.length / 2)));
        schedule(() => { if (session) emit({ type: 'partial', meetingId: session.id, text: partialText, startMs: nxt.startMs }); }, 380);
      }
      i += 1;
      schedule(step, i === 1 ? 2600 : 1500);
    };
    step();
  }

  function finish(sess) {
    if (!session || session.id !== sess.id) return;
    stopScriptTimers();
    const mid = sess.id;
    const stages = STAGES.map((s) => ({ ...s, state: 'pending' }));
    let k = 0;
    const tick = () => {
      if (k > 0) { stages[k - 1].state = 'done'; emit({ type: 'stage', meetingId: mid, ...stages[k - 1] }); }
      if (k >= stages.length) { done(); return; }
      stages[k].state = 'active'; emit({ type: 'stage', meetingId: mid, ...stages[k] });
      k += 1;
      schedule(tick, k === 1 ? 700 : 1300);
    };
    tick();
    function done() {
      const base = clone(DEMO);
      base.id = mid; base.title = sess.opts.title || '产品周会 · 实时录音'; base.startedAt = new Date(Date.now() - 128000).toISOString(); base.endedAt = nowISO(); base.durationMs = 128000; base.status = 'ready'; base.source = sess.opts.source || 'mic'; base.isSample = true;
      base.speakers = clone(DEMO.speakers); base.turns = clone(session.turns); base.summary = { ...clone(DEMO.summary), generatedAt: nowISO() };
      meetings = [base, ...meetings.filter((m) => m.id !== mid)];
      session = null;
      emit({ type: 'done', meetingId: mid, meeting: clone(base) });
    }
  }

  const api = {
    isElectron: false, platform: 'mock',
    async getAppInfo() { return { version: '0.1.0', platform: 'browser-mock', electron: null, dataDir: '（浏览器预览模式）', modelDir: 'models/', modelsReady: true, isPackaged: false, sampleAudio: 'test-fixtures/meeting-demo.wav' }; },
    async getSettings() { return clone(settings); },
    async saveSettings(patch) { settings = { ...settings, ...patch, llm: { ...settings.llm, ...(patch.llm || {}) }, speaker: { ...settings.speaker, ...(patch.speaker || {}) }, vad: { ...settings.vad, ...(patch.vad || {}) } }; return clone(settings); },
    async testLLM(llm) { await new Promise((r) => setTimeout(r, 600)); if (!llm.apiKey) return { ok: false, message: '预览模式：请填写 API Key 后再测试（不会真实联网）' }; return { ok: true, message: '预览模式：连接成功（模拟）' }; },
    async listMeetings() { return meetings.map(summaryListItem).sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt)); },
    async getMeeting(id) { return clone(meetings.find((m) => m.id === id) || null); },
    async deleteMeeting(id) { meetings = meetings.filter((m) => m.id !== id); return true; },
    async patchMeeting(id, patch) { const m = meetings.find((x) => x.id === id); if (!m) return null; if (patch.title !== undefined) m.title = patch.title; if (patch.summary) m.summary = patch.summary; return clone(m); },
    async renameMeetingSpeaker(id, speakerId, name) { const m = meetings.find((x) => x.id === id); const sp = m && m.speakers.find((s) => s.id === speakerId); if (sp) sp.name = name; return clone(m); },
    async regenerateSummary(id) { const m = meetings.find((x) => x.id === id); return { meeting: clone(m), error: null }; },
    async exportMeeting(id, format, saveAs) { await new Promise((r) => setTimeout(r, 500)); const m = meetings.find((x) => x.id === id); return { path: (saveAs ? '下载文件夹/' : 'exports/' + id + '/') + (m ? m.title : '会议纪要') + (format === 'docx' ? '.docx' : '.md'), format, mock: true }; },
    async showInFolder() { return undefined; }, async openPath() { return ''; },
    async listVoices() { return clone(voices); },
    async registerVoice(meetingId, speakerId, name) { const m = meetings.find((x) => x.id === meetingId); const sp = m && m.speakers.find((s) => s.id === speakerId); if (!sp) return null; const rec = { id: 'voice_' + Date.now().toString(36), name: name || sp.name, meetingId, speakerId, weightMs: sp.weightMs || 1000, color: sp.color, samples: sp.segmentCount || 1, createdAt: nowISO(), updatedAt: nowISO() }; voices.speakers.push(rec); return rec; },
    async removeVoice(id) { voices.speakers = voices.speakers.filter((v) => v.id !== id); return clone(voices.speakers); },
    async renameVoice(id, name) { const v = voices.speakers.find((x) => x.id === id); if (v) v.name = name; return v; },
    async startSession(opts) { const id = beginScriptedSession(opts || {}); return { meetingId: id }; },
    async stopSession() { if (session) { finish(session); } return null; },
    async cancelSession() { if (session) { stopScriptTimers(); const s = session; session = null; meetings = meetings.filter((m) => m.id !== s.id); } return true; },
    async renameSpeaker(id, name) { if (session) { const sp = session.speakers.find((s) => s.id === id); if (sp) sp.name = name; for (const t of session.turns) if (t.speakerId === id) t.speakerName = name; emit({ type: 'live', meetingId: session.id, reason: 'rename', turns: clone(session.turns), segments: clone(session.segments), speakers: clone(session.speakers) }); return { speakers: session.speakers, turns: session.turns, segments: clone(session.segments) }; } return null; },
    async mergeSpeakers(src, tgt) { if (session) { for (const t of session.turns) if (t.speakerId === src) t.speakerId = tgt; for (const sg of session.segments) if (sg.speakerId === src) sg.speakerId = tgt; session.speakers = session.speakers.filter((s) => s.id !== src); emit({ type: 'live', meetingId: session.id, reason: 'merge', turns: clone(session.turns), segments: clone(session.segments), speakers: clone(session.speakers) }); return { speakers: session.speakers, turns: session.turns, segments: clone(session.segments) }; } return null; },
    sendAudio() { /* mock 中音频由脚本驱动 */ },
    async importAudio() { // 预览模式直接载入示例会议的逐字稿做一次“导入”
      const id = beginScriptedSession({ title: DEMO.title, source: 'file' });
      const mid = id;
      await new Promise((r) => setTimeout(r, 60));
      emit({ type: 'import-started', meetingId: mid, durationMs: 128000 });
      let i = 0; let n = 0;
      const iv = setInterval(() => { if (!session || session.id !== mid) { clearInterval(iv); return; } n += 1; emit({ type: 'import-progress', meetingId: mid, progress: Math.min(1, n / 20) }); if (n <= 7) { session.turns.push({ ...DEMO.turns[i] }); session.segments.push(segOf(DEMO.turns[i])); emit({ type: 'live', meetingId: mid, reason: 'segment', turns: clone(session.turns), segments: clone(session.segments), speakers: clone(session.speakers), durationMs: DEMO.turns[i].endMs }); i++; } if (n === 7) { clearInterval(iv); finish(session); } }, 220);
      return { started: true, file: 'meeting-demo.wav' };
    },
    async runDemo() { const m = clone(meetings[0]); return clone(DEMO); },
    async resetDemo() { return true; },
    onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async getMediaStatus() { return { mic: 'granted', screen: 'granted' }; },
    async openMicSettings() { return true; },
  };
  window.yanlu = api;
  window.__YANLU_MOCK__ = { DEMO, DEMO_VOICES };
})();