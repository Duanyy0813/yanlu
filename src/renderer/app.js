/* 言录 · 渲染层：无框架的轻量单页应用。所有音频/识别在主进程，本层只做交互与呈现。 */
(function () {
  'use strict';
  const Y = window.yanlu;
  const isMock = !Y.isElectron;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  // ---------- 小工具 ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad2 = (n) => String(n).padStart(2, '0');
  const clock = (ms) => { const s = Math.max(0, Math.round((ms || 0) / 1000)); return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); };
  const durText = (ms) => { const s = Math.max(0, Math.round((ms || 0) / 1000)); const m = Math.floor(s / 60); return m ? m + ' 分 ' + pad2(s % 60) + ' 秒' : s + ' 秒'; };
  const dateCN = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const wd = '日一二三四五六'[d.getDay()]; return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + wd + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
  const hm = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
  const shortDate = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(iso); };
  const initial = (name) => { const s = String(name || '?').trim(); return s ? s[0] : '?'; };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const hexToRgba = (hex, a) => { const h = (hex || '#2F6F5E').replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };

  // ---------- 图标（内联 stroke SVG） ----------
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    logo: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="2.5" y="12" width="4" height="7" rx="2"/><rect x="17.5" y="12" width="4" height="7" rx="2"/><path d="M20 19a4 4 0 0 1-4 3h-2"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4M8 21h8"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
    doc: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/><path d="M9 13h7M9 17h7"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>',
    play: '<path d="M7 4l14 8-14 8z"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    x: '<path d="M5 5l14 14M19 5 5 19"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    merge: '<path d="M7 3v6c0 3 3 4 5 4s5 1 5 4v4"/><path d="M3 7l4 4 4-4"/><path d="M13 17l4 4 4-4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06A2 2 0 1 1 7.08 4.14l.06.06a1.7 1.7 0 0 0 1.87.34H9.1a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03z"/>',
    wave: '<path d="M3 12h2M7 8v8M11 4v16M15 7v10M19 10v4M21 12h0"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-3L4 10"/><path d="M4 4v6h6"/><path d="M4 13a8 8 0 0 0 14.5 3l1.5-2"/><path d="M20 20v-6h-6"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c0-3.3 2.9-5.4 6.5-5.4s6.5 2.1 6.5 5.4"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.8c2.2.7 3.5 2.5 3.5 5.2"/>',
    trashSmall: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    folder: '<path d="M3 7h6l2 2h10v11H3z"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9 3 3-3 3-2-2-2 2 2 2-3 3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
    file: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/>',
  };
  const ic = (name, size) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' + (size ? ' width="' + size + '" height="' + size + '"' : '') + ' aria-hidden="true">' + (ICONS[name] || '') + '</svg>';

  // ---------- 状态 ----------
  const STAGES = [
    { id: 'finalize', label: '转写收尾', desc: '收尾最后一句，生成完整逐字稿' },
    { id: 'diarize', label: '声纹校准', desc: '核对发言人归属，合并同一人的发言轮次' },
    { id: 'summarize', label: '生成纪要', desc: '提炼摘要、要点、决议与行动项' },
    { id: 'export', label: '整理文档', desc: '排版会议纪要，准备好 Word / Markdown 文档' },
  ];
  const S = { view: 'home', settings: null, info: null, mediaStatus: null, meetings: [], meeting: null, voices: [], rec: null, proc: null, transcriptOpen: true, busy: {} };

  function setBusy(key, on) { S.busy[key] = !!on; }
  const isBusy = (key) => !!S.busy[key];

  // ---------- Toast ----------
  function toast(msg, opts) {
    if (typeof opts === 'string') opts = { type: opts };
    opts = opts || {};
    const root = $('#toast-root');
    const el = document.createElement('div');
    el.className = 'toast' + (opts.type === 'error' ? ' err' : '');
    el.innerHTML = '<span class="t-ico">' + ic(opts.type === 'error' ? 'x' : 'check', 15) + '</span><div class="t-body"><div>' + esc(msg) + '</div>' + (opts.actions ? '<div class="t-actions">' + opts.actions.map((a, i) => '<button class="t-btn" data-tact="' + i + '">' + esc(a.label) + '</button>').join('') + '</div>' : '') + '</div><button class="t-close" aria-label="关闭">×</button>';
    root.appendChild(el);
    const close = () => { try { el.remove(); } catch (e) {} };
    el.querySelector('.t-close').onclick = close;
    (opts.actions || []).forEach((a, i) => { const b = el.querySelector('[data-tact="' + i + '"]'); if (b) b.onclick = () => { close(); try { a.onClick && a.onClick(); } catch (e) { console.error(e); } }; });
    const ttl = opts.duration || (opts.actions ? 9000 : 3600);
    setTimeout(close, ttl);
  }

  // ---------- 模态框 ----------
  let modalOnClose = null;
  function openModal(html, onClose) {
    const root = $('#modal-root');
    modalOnClose = onClose || null;
    root.innerHTML = '<div class="modal-back" data-mclose="1"></div><div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    root.classList.add('open');
    const first = root.querySelector('input, textarea, select');
    if (first) setTimeout(() => { try { first.focus(); if (first.select) first.select(); } catch (e) {} }, 60);
  }
  function closeModal() {
    const root = $('#modal-root');
    if (!root.classList.contains('open')) return;
    root.classList.remove('open'); root.innerHTML = '';
    if (modalOnClose) { const fn = modalOnClose; modalOnClose = null; fn(); }
  }

  // ---------- 侧边栏 ----------
  function renderSidebar() {
    const m = S.meetings;
    let hist = '';
    if (!m.length) hist = '<div class="history-empty">还没有会议记录。<br>点击上方「新建会议」，或导入一段音频。</div>';
    else hist = m.map((x) => {
      const active = S.meeting && S.meeting.id === x.id && (S.view === 'meeting' || S.view === 'processing');
      const dots = (x.speakers || []).slice(0, 4).map((sp) => '<i style="background:' + esc(sp.color || '#888') + '"></i>').join('');
      const st = x.status === 'ready' ? (x.summary && x.summary.source === 'local' ? '本地初稿' : '已整理') : (x.status === 'processing' ? '整理中' : '记录中');
      return '<div class="hist-item' + (active ? ' active' : '') + '" data-act="open-meeting" data-id="' + esc(x.id) + '" title="' + esc(x.title) + '"><div class="hist-title">' + esc(x.title) + '</div><div class="hist-meta"><span>' + shortDate(x.startedAt) + '</span><span>·</span><span>' + st + '</span><span class="hist-dots">' + dots + '</span></div></div>';
    }).join('');
    $('#sidebar').innerHTML =
      '<div class="brand"><div class="seal">言</div><div><div class="brand-name">言录</div><div class="brand-sub">YANLU · 会议发言记录</div></div></div>' +
      '<button class="btn-new" data-act="new-meeting">' + ic('plus') + '新建会议</button>' +
      '<nav class="nav">' +
        '<button class="nav-item' + (S.view === 'home' ? ' active' : '') + '" data-act="nav-home">' + ic('home') + '首页</button>' +
        '<button class="nav-item' + (S.view === 'voices' ? ' active' : '') + '" data-act="nav-voices">' + ic('wave') + '声纹库<span class="nav-count">' + (S.voices.speakers || []).length + '</span></button>' +
        '<button class="nav-item' + (S.view === 'settings' ? ' active' : '') + '" data-act="nav-settings">' + ic('settings') + '设置</button>' +
      '</nav>' +
      '<div class="side-label"><span>会议记录</span><span>' + m.length + '</span></div>' +
      '<div class="history">' + hist + '</div>' +
      '<div class="side-foot"><span>本地转写 · 声纹识别</span><span>v' + esc((S.info && S.info.version) || '0.1.0') + '</span></div>';
  }

  // ---------- 视图：首页 ----------
  function heroOrnament() {
    return '<svg class="hero-ornament" viewBox="0 0 330 250" fill="none" aria-hidden="true">' +
      '<circle cx="238" cy="126" r="108" stroke="#D9CDB8" stroke-width="1"/>' +
      '<circle cx="238" cy="126" r="84" stroke="#DED3BF" stroke-width="1" stroke-dasharray="3 6"/>' +
      '<circle cx="238" cy="126" r="60" stroke="#CFC2AB" stroke-width="1"/>' +
      '<circle cx="238" cy="126" r="36" fill="#F1E8D7" stroke="#D8CBB4" stroke-width="1"/>' +
      '<g stroke="#2F6F5E" stroke-width="2.2" stroke-linecap="round" opacity=".82">' +
        '<path d="M210 126v-3M218 126v-10M226 126v-20M234 126v-27M242 126v-18M250 126v-8M258 126v-2"/>' +
      '</g>' +
      '<g stroke="#C2603F" stroke-width="2" stroke-linecap="round" opacity=".78">' +
        '<path d="M208 154v0M216 154v-8M224 154v-14M232 154v-6M240 154v-12M248 154v-5M256 154v-9"/>' +
      '</g>' +
      '<circle cx="296" cy="58" r="4" fill="#C2603F" opacity=".75"/>' +
      '<circle cx="142" cy="190" r="3" fill="#B08437" opacity=".7"/>' +
      '<circle cx="316" cy="180" r="2.2" fill="#2F6F5E" opacity=".55"/>' +
      '<path d="M118 62c14-14 32-8 45-21" stroke="#C2603F" stroke-width="1" stroke-dasharray="2 5" opacity=".5"/>' +
    '</svg>';
  }

  function homeView() {
    const hasModel = S.info && S.info.modelsReady;
    return '<div class="view home"><div class="wrap">' +
      '<div class="home-hero">' + heroOrnament() +
        '<div class="eyebrow">本地语音转文字 · 声纹发言人识别</div>' +
        '<h1>让每一次发言，<br>都被<em>认真记下</em>。</h1>' +
        '<p class="home-lead">言录在会议中实时转录每一句话，自动按声纹区分是谁在说；会议结束后，把散落的讨论整理成一份结构清晰、可直接分享的会议纪要。</p>' +
      '</div>' +
      '<div class="home-actions">' +
        '<button class="act primary" data-act="act-record"><div class="act-icon">' + ic('mic') + '</div><div class="act-title">开始录音</div><div class="act-desc">用麦克风或系统声音，记录这场会议。<br>实时字幕 · 自动区分发言人</div><div class="act-foot">Start a meeting <span class="arr">' + ic('arrowRight', 13) + '</span></div></button>' +
        '<button class="act" data-act="act-import"><div class="act-icon">' + ic('upload') + '</div><div class="act-title">导入音频</div><div class="act-desc">把已有的 WAV 录音交给言录，<br>补记一场已经结束的会议。</div><div class="act-foot">Import audio <span class="arr">' + ic('arrowRight', 13) + '</span></div></button>' +
        '<button class="act" data-act="act-demo"><div class="act-icon">' + ic('spark') + '</div><div class="act-title">查看示例会议</div><div class="act-desc">没有现成的录音？<br>先看看一份整理好的会议纪要。</div><div class="act-foot">Sample meeting <span class="arr">' + ic('arrowRight', 13) + '</span></div></button>' +
      '</div>' +
      '<div class="home-flow">' +
        '<div class="flow-step"><div class="flow-no">01</div><div><div class="flow-t">实时转写</div><div class="flow-d">本地流式识别，字幕几乎与声音同步上屏；每句结束后再离线精修与补标点。</div></div></div>' +
        '<div class="flow-step"><div class="flow-no">02</div><div><div class="flow-t">分辨发言人</div><div class="flow-d">声纹模型为每段发言提取特征，自动聚类；可为发言人改名、合并，或复用声纹库。</div></div></div>' +
        '<div class="flow-step"><div class="flow-no">03</div><div><div class="flow-t">生成纪要</div><div class="flow-d">调用云端大模型提炼摘要、要点、决议与行动项；未配置密钥时用本地规则给出初稿。</div></div></div>' +
        '<div class="flow-step"><div class="flow-no">04</div><div><div class="flow-t">导出文档</div><div class="flow-d">一份排版完成的会议纪要，导出为 Word 或 Markdown，可直接发送给与会者。</div></div></div>' +
      '</div>' +
      '<div class="home-bottom">' +
        '<div class="priv-note">' + ic('shield') + (hasModel ? '语音与声纹模型均在本机运行，音频不会上传；只有生成纪要的文字会发往你配置的大模型' : '尚未找到语音模型，请运行 npm run setup 或在设置中检查模型目录') + '</div>' +
        '<span class="sample-link">想先体验完整流程？<b data-act="act-demo" style="cursor:pointer">载入示例会议</b></span>' +
      '</div>' +
    '</div></div>';
  }

  window.__YANLU_APP__ = { S, esc, clock, durText, dateCN, ic };

  // ============================================================
  // 视图：实时录音
  // ============================================================
  class Downsampler {
    constructor(from, to) { this.ratio = from / to; this.pos = 0; }
    process(input) {
      const ratio = this.ratio, out = [];
      let i = this.pos;
      while (i < input.length) {
        const i0 = Math.floor(i), frac = i - i0;
        const a = input[i0], b = i0 + 1 < input.length ? input[i0 + 1] : a;
        out.push(a + (b - a) * frac);
        i += ratio;
      }
      this.pos = i - input.length;
      return new Float32Array(out);
    }
  }

  function spkById(id) { const r = S.rec; if (!r) return null; return (r.speakers || []).find((s) => s.id === id) || null; }
  function meetingSpeakerName(m, id) { const sp = (m.speakers || []).find((s) => s.id === id); return sp ? sp.name : '未知发言人'; }
  function speakerColor(m, id) { const sp = (m.speakers || []).find((s) => s.id === id); return sp ? sp.color : '#8A938C'; }

  function rowSpeaker(r, speakerId) { return (r.speakers || []).find((s) => s.id === speakerId) || { name: '识别中的发言人', color: '#8A938C' }; }

  // 一句已完成发言的稳定 DOM 结构：录制页的“已完成文字”只创建一次，之后只更新发言人名/颜色（改名/合并时）。
  function turnRowHTML(t, r) {
    const sp = rowSpeaker(r, t.speakerId);
    return '<div class="turn" data-row="' + esc(String(t.id)) + '"><div class="turn-avatar" style="background:' + esc(sp.color) + '">' + esc(initial(sp.name)) + '</div>' +
      '<div><div class="turn-head"><span class="turn-name" style="color:' + esc(sp.color) + '">' + esc(sp.name) + '</span><span class="turn-time">' + clock(t.startMs || 0) + '</span></div>' +
      '<div class="turn-text">' + esc(t.text || '') + '</div></div></div>';
  }
  function partialRowHTML(r) {
    return '<div class="turn partial" id="rec-partial"><div class="turn-avatar" style="background:#D8D0C0;color:#7C837A">…</div><div><div class="turn-head"><span class="turn-name">正在识别</span><span class="turn-time">' + clock(r.partialStartMs != null ? r.partialStartMs : (r.durationMs || 0)) + '</span></div><div class="turn-text">' + esc(r.partial || '') + '</div></div></div>';
  }
  // 录制页用“逐段稳定行”：r.rows 是后端每个已完成 VAD 段（不随合并改写）；纪要/导出仍用 r.turns。
  function turnsHTML(r, compact) {
    const rows = r.rows || [];
    let html = '';
    for (const t of rows) html += turnRowHTML(t, r);
    if (r.partial) html += partialRowHTML(r);
    return html;
  }

  function speakerRowHTML(sp, total) {
    const pct = Math.round(((sp.weightMs || 0) / total) * 100);
    return '<div class="spk-row" data-spk="' + esc(sp.id) + '">' +
      '<div class="spk-avatar" style="background:' + esc(sp.color) + '">' + esc(initial(sp.name)) + '</div>' +
      '<div class="spk-info"><div class="spk-name-line"><span class="spk-name">' + esc(sp.name) + '</span>' + (sp.seed ? '' : '') + '</div>' +
      '<div class="spk-share"><i style="width:' + Math.max(3, pct) + '%;background:' + esc(sp.color) + '"></i></div>' +
      '<div class="spk-dur">' + durText(sp.weightMs || 0) + ' · ' + pct + '%</div></div>' +
      '<div class="spk-actions"><button class="icon-btn" data-act="rename-speaker" data-id="' + esc(sp.id) + '" title="重命名发言人">' + ic('edit') + '</button>' +
      '<button class="icon-btn" data-act="merge-speaker" data-id="' + esc(sp.id) + '" title="把这位发言人的发言合并到其他人">' + ic('merge') + '</button></div></div>';
  }
  function speakerBarsHTML(r) {
    const total = Math.max(1, (r.speakers || []).reduce((a, s) => a + (s.weightMs || 0), 0));
    return (r.speakers || []).map((sp) => speakerRowHTML(sp, total)).join('');
  }

  function recordingView() {
    const r = S.rec;
    if (!r) return homeView();
    const importPct = r.importProgress != null ? Math.round(r.importProgress * 100) : null;
    let importBanner = '';
    if (r.importing) {
      importBanner = '<div style="display:flex;align-items:center;gap:10px;font-size:11.5px;color:var(--ink-2);padding:9px 24px;border-bottom:1px solid var(--line-soft);background:rgba(176,132,55,.06)">' + ic('upload', 14) + '<span>正在导入音频' + (importPct != null ? ' · ' + importPct + '%' : '') + '</span><span style="flex:1;height:2px;background:var(--line-soft);border-radius:2px;overflow:hidden;max-width:180px"><i style="display:block;height:100%;width:' + (importPct || 0) + '%;background:var(--gold)"></i></span><span style="color:var(--muted)">比实时略快 · 转写与声纹同步进行</span></div>';
    }
    const hasTurns = (r.rows || []).length > 0 || r.partial;
    const body = hasTurns ? turnsHTML(r) : '<div class="listen-empty"><div class="rings">' + ic('mic', 26) + '</div><b>正在聆听这场会议</b><span>开始说话吧，文字会实时出现在这里。</span><span style="margin-top:8px;font-size:11px;color:var(--faint)">语音只在本机识别，音频与声纹不会上传</span></div>';
    const speakers = (r.speakers || []);
    return '<div class="view" id="rec-view"><div class="wrap-wide">' +
      '<div class="rec-top"><div>' +
        '<span class="live-pill"><i class="live-dot"></i>' + (r.importing ? '正在导入音频' : '正在录音') + '</span>' +
        '<h1 class="rec-title">' + esc(r.title || '新会议') + '</h1>' +
        '<div class="rec-sub"><span>' + (r.source === 'system' ? '系统声音' : r.source === 'file' ? '音频文件' : '麦克风') + '</span><span>·</span><span>' + esc(dateCN(new Date(r.startedAt || Date.now()).toISOString())) + ' 开始</span><span>·</span><span>声纹自动区分发言人</span></div>' +
      '</div><div class="rec-clock-wrap"><div class="rec-clock" id="rec-clock">' + clock(r.durationMs || 0) + '<small>已记录</small></div></div></div>' +
      '<div class="rec-body">' +
        '<div class="card transcript-card">' +
          '<div class="wave-strip"><span class="wave-label">实时波形</span><div class="wave' + (r.importing ? ' idle' : '') + '" id="rec-wave">' + new Array(46).fill(0).map(() => '<i></i>').join('') + '</div><span class="wave-label">' + (r.importing ? '回放中' : 'LIVE') + '</span></div>' + importBanner +
          '<div class="transcript" id="rec-transcript">' + body + '</div>' +
        '</div>' +
        '<div class="rec-side">' +
          '<div class="card side-card"><h4><span>发言人与时长</span><span id="rec-spk-count">' + speakers.length + ' 位</span></h4>' +
            (speakers.length ? '<div class="spk-list" id="rec-spk-list">' + speakerBarsHTML(r) + '</div>' : '<div class="spk-empty">第一位发言人开口后，这里会根据声纹自动建立档案并开始计时。</div>') +
            '<div class="rec-tip" style="margin-top:16px">自动区分可能有误：点击名字可<b>改名</b>，或把两位发言人的发言<b>合并</b>。</div>' +
          '</div>' +
          '<div class="card side-card"><h4><span>本场记录</span></h4>' +
            '<div class="info-list" style="margin-top:12px">' +
              '<div class="info-row"><dt>已经识别</dt><dd id="rec-turn-count">' + (r.rows || []).length + ' 句</dd></div>' +
              '<div class="info-row"><dt>发言人</dt><dd id="rec-spk-info">' + speakers.length + ' 位</dd></div>' +
              '<div class="info-row"><dt>转写方式</dt><dd>本地流式 + 离线精修</dd></div>' +
            '</div>' +
            '<div style="margin-top:14px;display:flex;align-items:center;gap:6px;font-size:11px;color:var(--green)">' + ic('shield', 13) + '音频仅保存在本机</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="rec-foot"><div class="rec-foot-hint">' + ic('shield', 14) + '本地转写 · 录音与逐字稿自动保存在本机' + (isMock ? ' · 当前为浏览器预览（示例数据）' : '') + '</div>' +
        '<div style="display:flex;gap:8px;align-items:center"><button class="btn btn-ghost" data-act="discard-recording">放弃本次记录</button>' +
        '<button class="btn btn-terra" data-act="stop-recording" id="stop-btn">' + ic('stop') + '结束会议，生成纪要</button></div></div>' +
    '</div></div>';
  }

  // 录制页的核心：增量 DOM 更新（v1.0.4 防抖）。
  // 1) 已完成行按 data-row 复用，绝不整段 innerHTML 重建；
  // 2) partial 事件只改 #rec-partial 的文本；
  // 3) 新句完成时，把灰字 #rec-partial 节点原地“转正”（改 class/style/文本），行高不变、已有内容不移动。
  function setRecClock(ms) {
    const clk = $('#rec-clock'); if (!clk) return;
    const s = clock(ms || 0);
    const first = clk.firstChild;
    if (first && first.nodeType === 3) { if (first.nodeValue !== s) first.nodeValue = s; }
    else clk.innerHTML = s + '<small>已记录</small>';
  }

  function applyTurnRow(el, t, r) {
    const sp = rowSpeaker(r, t.speakerId);
    const av = el.querySelector('.turn-avatar');
    if (av) { const ini = initial(sp.name); if (av.textContent !== ini) av.textContent = ini; av.style.background = sp.color; av.style.color = ''; }
    const nm = el.querySelector('.turn-name');
    if (nm) { if (nm.textContent !== sp.name) nm.textContent = sp.name; nm.style.color = sp.color; }
    const tm = el.querySelector('.turn-time'); if (tm) { const s = clock(t.startMs || 0); if (tm.textContent !== s) tm.textContent = s; }
    const tx = el.querySelector('.turn-text'); if (tx && tx.textContent !== (t.text || '')) tx.textContent = (t.text || '');
    if (t.id != null) el.dataset.row = String(t.id);
  }

  function createTurnRow(t, r) {
    const box = document.createElement('div');
    box.innerHTML = turnRowHTML(t, r).trim();
    return box.firstChild;
  }

  function paintTranscript(tr, r) {
    const rows = r.rows || [];
    const partial = r.partial || '';
    if (!rows.length && !partial) {
      if (!tr.querySelector('.listen-empty')) tr.innerHTML = recordingEmptyHTML();
      return;
    }
    const empty = tr.querySelector('.listen-empty'); if (empty) empty.remove();
    const oldNodes = Array.from(tr.children).filter((el) => el.classList && el.classList.contains('turn') && el.dataset.row);
    const byId = new Map(oldNodes.map((el) => [el.dataset.row, el]));
    const keys = new Set(rows.map((x) => String(x.id)));
    for (const el of oldNodes) if (!keys.has(el.dataset.row)) el.remove();
    const newRows = [];
    for (const t of rows) {
      const el = byId.get(String(t.id));
      if (el) applyTurnRow(el, t, r);
      else newRows.push(t);
    }
    let p = tr.querySelector('#rec-partial');
    let appendRows = newRows;
    if (p && newRows.length && !partial) {
      // 刚刚完成的那句话：把灰色的“正在识别”行原地转正，延续同一个 DOM 节点（颜色过渡，位置不变）。
      const promo = newRows[newRows.length - 1];
      appendRows = newRows.slice(0, -1);
      p.classList.remove('partial');
      p.removeAttribute('id');
      p.classList.add('settled');
      applyTurnRow(p, promo, r);
      byId.set(String(promo.id), p);
      p = null;
    }
    for (const t of appendRows) {
      const el = createTurnRow(t, r);
      if (p) tr.insertBefore(el, p); else tr.appendChild(el);
    }
    p = tr.querySelector('#rec-partial');
    if (partial) {
      if (!p) {
        const box = document.createElement('div');
        box.innerHTML = partialRowHTML(r).trim();
        p = box.firstChild;
        tr.appendChild(p);
      } else {
        const tx = p.querySelector('.turn-text'); if (tx && tx.textContent !== partial) tx.textContent = partial;
        const tm = p.querySelector('.turn-time'); const s = clock(r.partialStartMs != null ? r.partialStartMs : (r.durationMs || 0)); if (tm && tm.textContent !== s) tm.textContent = s;
      }
    } else if (p) p.remove();
  }

  function paintSpeakerSidebar(r) {
    const speakers = r.speakers || [];
    if (!speakers.length) return;
    const total = Math.max(1, speakers.reduce((a, s) => a + (s.weightMs || 0), 0));
    let sl = $('#rec-spk-list');
    if (!sl) {
      const empty = document.querySelector('#rec-view .spk-empty');
      if (empty) { const box = document.createElement('div'); box.innerHTML = '<div class="spk-list" id="rec-spk-list">' + speakerBarsHTML(r) + '</div>'; empty.parentNode.replaceChild(box.firstChild, empty); }
      return;
    }
    for (const sp of speakers) {
      let row = null;
      for (const el of sl.querySelectorAll('.spk-row')) if (el.getAttribute('data-spk') === String(sp.id)) { row = el; break; }
      if (!row) {
        const box = document.createElement('div'); box.innerHTML = speakerRowHTML(sp, total).trim(); sl.appendChild(box.firstChild);
        continue;
      }
      const pct = Math.round(((sp.weightMs || 0) / total) * 100);
      const av = row.querySelector('.spk-avatar'); if (av) { const ini = initial(sp.name); if (av.textContent !== ini) av.textContent = ini; av.style.background = sp.color; }
      const nm = row.querySelector('.spk-name'); if (nm && nm.textContent !== sp.name) nm.textContent = sp.name;
      const bar = row.querySelector('.spk-share i'); if (bar) { bar.style.width = Math.max(3, pct) + '%'; bar.style.background = sp.color; }
      const dur = row.querySelector('.spk-dur'); const ds = durText(sp.weightMs || 0) + ' · ' + pct + '%'; if (dur && dur.textContent !== ds) dur.textContent = ds;
    }
    const ids = new Set(speakers.map((s) => String(s.id)));
    for (const row of Array.from(sl.querySelectorAll('.spk-row'))) if (!ids.has(row.getAttribute('data-spk'))) row.remove();
  }

  function paintRecordingCounts(r) {
    const sn = (r.speakers || []).length, tn = (r.rows || []).length;
    const a = $('#rec-spk-count'); if (a) a.textContent = sn + ' 位';
    const b = $('#rec-spk-info'); if (b) b.textContent = sn + ' 位';
    const c = $('#rec-turn-count'); if (c) c.textContent = tn + ' 句';
  }

  // light=true：仅正在识别的灰字变化（partial 事件），不触碰侧栏与计数，也不重建任何已完成行。
  function paintRecording(light) {
    if (S.view !== 'recording' || !S.rec) return;
    const tr = $('#rec-transcript'); if (!tr) return;
    const nearBottom = tr.scrollHeight - tr.scrollTop - tr.clientHeight < 140;
    paintTranscript(tr, S.rec);
    if (!light) { paintSpeakerSidebar(S.rec); paintRecordingCounts(S.rec); }
    setRecClock(S.rec.durationMs || 0);
    if (nearBottom) tr.scrollTop = tr.scrollHeight;
  }
  function recordingEmptyHTML() { return '<div class="listen-empty"><div class="rings">' + ic('mic', 26) + '</div><b>正在聆听这场会议</b><span>开始说话吧，文字会实时出现在这里。</span><span style="margin-top:8px;font-size:11px;color:var(--faint)">语音只在本机识别，音频与声纹不会上传</span></div>'; }

  function waveTick(level) {
    const w = $('#rec-wave'); if (!w) return;
    const bars = w.children;
    const lv = Math.max(0.05, Math.min(1, level || 0));
    for (let i = 0; i < bars.length; i++) {
      const fall = Math.abs(i - bars.length / 2) / (bars.length / 2);
      const h = 3 + (lv * (1 - fall * 0.55)) * 30 * (0.65 + Math.random() * 0.35);
      bars[i].style.height = Math.max(3, h) + 'px';
    }
  }
  function waveIdle() { const w = $('#rec-wave'); if (!w) return; for (const b of w.children) b.style.height = '4px'; }

  // ---------- 启动/停止录音 ----------
  let clockTimer = null;
  function startClock() {
    stopClock();
    clockTimer = setInterval(() => {
      if (S.view === 'recording' && S.rec) {
        S.rec.durationMs = Math.max(0, Date.now() - (S.rec.startedAt || Date.now()));
        setRecClock(S.rec.durationMs);
      }
    }, 500);
  }
  function stopClock() { if (clockTimer) clearInterval(clockTimer); clockTimer = null; }

  // ---------- 录音采集：麦克风 / 系统声音（v1.0.3） ----------
  // 系统声音走 Chromium display-capture → 主进程 setDisplayMediaRequestHandler 只回传 { audio: 'loopback' }。
  // 必须不请求视频，并在渲染层主世界直接调 getDisplayMedia：preload 隔离世界返回的 MediaStream
  // 经 contextBridge 会变成普通对象；之前请求视频在部分机器上会直接 NotReadableError("Could not start video source")。
  // 错误按 DOMException.name 分类提示，不再把所有失败都归为「没有录音权限」。
  function mediaErrInfo(e) {
    const name = (e && e.name) || '';
    const msg = String((e && e.message) || e || '未知错误');
    return { name, message: msg };
  }
  function mediaErrorText(e, source) {
    const { name, message } = mediaErrInfo(e);
    const perm = /^(NotAllowedError|PermissionDeniedError|SecurityError)$/.test(name) || /permission|not allowed|denied by system/i.test(message);
    if (perm) {
      return source === 'system'
        ? '系统没有允许言录采集电脑声音。请打开 Windows「设置 → 隐私和安全性 → 麦克风」，确认「允许桌面应用访问麦克风」已打开，然后重试；也可以改用麦克风或导入音频。'
        : '没有获得麦克风权限。请打开 Windows「设置 → 隐私和安全性 → 麦克风」，确认「允许桌面应用访问麦克风」和「允许应用访问麦克风」已打开，然后重试。';
    }
    if (/^(NotFoundError|DevicesNotFoundError)$/.test(name)) {
      return source === 'system' ? '没有找到可用的音频输出设备。请确认扬声器 / 耳机已连接，或改用麦克风 / 导入音频。' : '没有找到可用的麦克风。请连接麦克风后重试，或在「新建会议」里换一个麦克风设备。';
    }
    if (/^(NotReadableError|TrackStartError)$/.test(name)) {
      return source === 'system' ? '系统声音采集没能启动：音频输出设备可能正被独占或驱动异常。请稍后重试，或在「新建会议」里改用麦克风 / 导入音频。' : '麦克风没能启动：它可能被其他程序占用，或设备 / 驱动异常。请关闭占用麦克风的程序后重试，或在「新建会议」里换一个麦克风设备。';
    }
    if (/^(AbortError)$/.test(name)) return '采集被中断了，请重试。';
    if (/^(OverconstrainedError|ConstraintNotSatisfiedError)$/.test(name)) return '当前麦克风不支持所请求的录音参数，请换一个设备，或在「新建会议」里选择系统默认麦克风。';
    if (/^(NotSupportedError)$/.test(name)) return '当前环境不支持这种音频采集，请改用「导入音频」。';
    return '录音设备启动失败：' + (name ? name + ' — ' : '') + message;
  }
  function logMedia(kind, obj) { try { console.log('[yanlu] ' + kind + ' ' + JSON.stringify(obj)); } catch (e) {} }

  async function openMicStream(deviceId) {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { const e = new Error('navigator.mediaDevices.getUserMedia 不可用'); e.name = 'NotSupportedError'; throw e; }
    const base = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const pinned = deviceId && deviceId !== 'default';
    try {
      return await md.getUserMedia({ audio: pinned ? Object.assign({ deviceId: { exact: deviceId } }, base) : base });
    } catch (e) {
      const n = (e && e.name) || '';
      // 指定设备不可用 / 约束不满足 → 退回默认设备；权限拒绝绝不重试，避免二次弹窗
      if (pinned && /^(OverconstrainedError|ConstraintNotSatisfiedError|NotFoundError|DevicesNotFoundError|TypeError|NotReadableError|TrackStartError)$/.test(n)) {
        logMedia('mic-fallback', { from: deviceId, reason: n });
        return await md.getUserMedia({ audio: base });
      }
      if (!pinned && /^(OverconstrainedError|ConstraintNotSatisfiedError|TypeError|NotReadableError|TrackStartError)$/.test(n)) {
        logMedia('mic-fallback', { from: 'default', reason: n });
        return await md.getUserMedia({ audio: true });
      }
      throw e;
    }
  }

  async function startCapture(source, deviceId) {
    let stream;
    if (source === 'system') {
      // 在主世界调用；主进程 handler 只回传音频 loopback，不请求屏幕视频
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { const e = new Error('当前环境不支持系统声音采集'); e.name = 'NotSupportedError'; throw e; }
      stream = await navigator.mediaDevices.getDisplayMedia({ video: false, audio: true });
    } else {
      stream = await openMicStream(deviceId);
    }
    const audioTracks = stream.getAudioTracks();
    for (const vt of stream.getVideoTracks()) vt.stop();
    if (!audioTracks.length) { for (const t of stream.getTracks()) t.stop(); const e = new Error('没有可用的音频轨道'); e.name = 'NotFoundError'; throw e; }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') await ctx.resume();
    const at = audioTracks[0];
    let trk = {}; try { trk = (at.getSettings && at.getSettings()) || {}; } catch (e) {}
    logMedia('capture-started', { source, label: at.label || '', deviceId: trk.deviceId || deviceId || 'default', channelCount: trk.channelCount || null, sampleRate: ctx.sampleRate, tracks: audioTracks.length });
    const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const down = new Downsampler(ctx.sampleRate, 16000);
    proc.onaudioprocess = (ev) => {
      if (!S.rec) return;
      const inp = ev.inputBuffer.getChannelData(0);
      let peak = 0; for (let i = 0; i < inp.length; i += 16) { const v = Math.abs(inp[i]); if (v > peak) peak = v; }
      waveTick(Math.min(1, peak * 1.7));
      const out = down.process(inp);
      if (out.length) { try { Y.sendAudio(out); } catch (e) { console.error(e); } }
    };
    src.connect(proc); proc.connect(ctx.destination);
    S.rec.capture = { stream, ctx, src, proc, audioTracks };
  }

  async function beginRecording(source, title, deviceId) {
    if (S.rec) { toast('当前已有会议在进行', 'error'); return; }
    let meta;
    try { meta = await Y.startSession({ title: title || '', source }); }
    catch (e) { toast('无法开始录音：' + (e.message || e), 'error'); return; }
    S.rec = { meetingId: meta.meetingId, title: title || '', source, deviceId: deviceId || 'default', startedAt: Date.now(), durationMs: 0, speakers: [], turns: [], rows: [], partial: '', partialGen: null, partialStartMs: null, importing: false, importProgress: null, capture: null };
    setView('recording');
    startClock();
    try { await startCapture(source, deviceId); }
    catch (e) {
      const info = mediaErrInfo(e);
      logMedia('capture-failed', { source, deviceId: deviceId || 'default', name: info.name, message: info.message });
      try { await Y.cancelSession(); } catch (e2) {}
      stopClock(); S.rec = null; setView('home');
      const opts = { type: 'error', duration: 14000 };
      if (Y.openMicSettings) opts.actions = [{ label: '打开 Windows 麦克风设置', onClick: () => { try { Y.openMicSettings(); } catch (e3) {} } }];
      toast('无法开始录音：' + mediaErrorText(e, source), opts);
    }
  }

  function stopCapture() {
    if (!S.rec || !S.rec.capture) return;
    try { const c = S.rec.capture; c.proc.disconnect(); c.src.disconnect(); for (const t of c.stream.getTracks()) t.stop(); c.ctx.close(); } catch (e) {}
    S.rec.capture = null;
  }

  async function endRecording() {
    if (!S.rec || isBusy('stop')) return;
    stopCapture(); stopClock(); waveIdle();
    const r = S.rec;
    setBusy('stop', true);
    const btn = $('#stop-btn'); if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-inline"></span>正在收尾…'; }
    // 立即切到整理页，stage 事件会逐步点亮步骤
    S.proc = { meetingId: r.meetingId, title: r.title || '本次会议', stages: STAGES.map((s) => ({ ...s, state: 'pending' })), error: null };
    setView('processing');
    try { await Y.stopSession(); }
    catch (e) { S.proc.error = e.message || String(e); setBusy('stop', false); render(); toast('收尾失败：' + (e.message || e), 'error'); return; }
    setBusy('stop', false);
  }

  async function discardRecording() {
    if (!S.rec) return;
    openModal('<h3>放弃本次记录？</h3><p>这段录音与已经识别的内容将被删除，无法恢复。</p><div class="modal-actions"><button class="btn btn-outline" data-mclose="1">继续录音</button><button class="btn btn-terra" id="m-discard-yes">放弃记录</button></div>');
    $('#m-discard-yes').onclick = async () => {
      closeModal(); stopCapture(); stopClock(); stopClock(); waveIdle();
      try { await Y.cancelSession(); } catch (e) {}
      const id = S.rec.meetingId; S.rec = null; S.meetings = S.meetings.filter((m) => m.id !== id);
      setView('home'); toast('已放弃本次记录');
    };
  }

  // ============================================================
  // 视图：整理中
  // ============================================================
  function processingView() {
    const p = S.proc;
    if (!p) return homeView();
    const done = p.stages.filter((s) => s.state === 'done').length;
    const pct = Math.round((done / p.stages.length) * 100);
    const steps = p.stages.map((st, i) => {
      const state = st.state || 'pending';
      const mark = state === 'done' ? ic('check') : state === 'active' ? '<span class="spinner"></span>' : String(i + 1).padStart(2, '0');
      return '<div class="step ' + state + '"><div class="step-mark">' + mark + '</div><div class="step-body"><div class="step-title">' + esc(st.label) + '</div><div class="step-desc">' + esc(st.desc || '') + '</div></div>' + (st.detail ? '<div class="step-meta">' + esc(st.detail) + '</div>' : '') + '</div>';
    }).join('');
    return '<div class="view"><div class="processing"><div class="proc-card">' +
      '<div class="proc-eyebrow">会 议 已 结 束</div>' +
      '<h1 class="proc-title">正在把这场讨论，<br>整理成一份会议纪要。</h1>' +
      '<div class="proc-sub">' + esc(p.title || '本次会议') + ' · 请稍候，通常只需片刻</div>' +
      '<div class="steps">' + steps + '</div>' +
      (p.error ? '<div class="abstract-note" style="margin-top:16px">整理过程中出现问题：' + esc(p.error) + '。录音与逐字稿已保存在本机，可稍后在会议页重新生成纪要。</div>' : '') +
      '<div class="proc-foot"><span class="saving"><i></i>录音与逐字稿已保存到本机</span><span>' + pct + '%</span></div>' +
      '<div style="height:3px;border-radius:3px;background:var(--line-soft);margin-top:10px;overflow:hidden"><i style="display:block;height:100%;width:' + pct + '%;background:linear-gradient(90deg,#2F6F5E,#B08437);transition:width .4s ease"></i></div>' +
    '</div></div></div>';
  }

  function ensureProc(meetingId, title) {
    if (!S.proc || S.proc.meetingId !== meetingId) S.proc = { meetingId, title: title || S.rec && S.rec.title || '本次会议', stages: STAGES.map((s) => ({ ...s, state: 'pending' })), error: null };
  }

  // ============================================================
  // 视图：会议纪要
  // ============================================================
  function speakerDurationByTurn(m, sp) {
    if (sp.weightMs) return sp.weightMs;
    return (m.turns || []).filter((t) => t.speakerId === sp.id).reduce((a, t) => a + (t.endMs - t.startMs), 0);
  }
  function voiceFor(sp, m) {
    return (S.voices.speakers || []).find((v) => v.id === sp.libraryId || (v.meetingId === m.id && v.speakerId === sp.id) || (v.name === sp.name && v.speakerId === sp.id));
  }

  function statusClass(st) { if (/完成|已办|done/i.test(st || '')) return 'done'; if (/进行|doing/i.test(st || '')) return 'doing'; return ''; }

  function meetingView() {
    const m = S.meeting;
    if (!m) return homeView();
    const sm = m.summary || { abstract: '', keyPoints: [], decisions: [], actionItems: [], followUps: [], source: 'local' };
    const isLocal = sm.source === 'local';
    const srcLabel = sm.source === 'llm' ? '云端大模型' : sm.source === 'curated' ? '示例数据' : '本地抽取式整理';
    const speakers = m.speakers || [];
    const turns = m.turns || [];

    // 摘要
    let abstractBlock = '';
    if (sm.abstract) {
      abstractBlock = '<section class="sec abstract"><div class="sec-head"><span class="sec-num">01</span><span class="sec-title">会议摘要</span><span class="sec-line"></span><span class="sec-badge ' + (isLocal ? 'local' : '') + '">' + esc(srcLabel) + '</span></div>' +
        '<p>' + esc(sm.abstract) + '</p>' +
        (m.summaryError ? '<div class="abstract-note">' + esc(m.summaryError) + '</div>' : '') +
        (isLocal ? '<div class="abstract-note">当前为本地规则抽取的初稿。在「设置」中配置云端大模型 API Key 后，点击「重新生成」可获得更完整的纪要。</div>' : '') +
        '</section>';
    }

    // 要点
    const kp = (sm.keyPoints || []).length ? '<section class="sec"><div class="sec-head"><span class="sec-num">02</span><span class="sec-title">讨论要点</span><span class="sec-line"></span><span class="muted" style="font-size:11px">' + sm.keyPoints.length + ' 条</span></div><ol class="kp-list">' + sm.keyPoints.map((k, i) => '<li><span class="kp-no">' + pad2(i + 1) + '</span><span>' + esc(k) + '</span></li>').join('') + '</ol></section>' : '';

    // 决议
    const dec = (sm.decisions || []).length ? '<section class="sec"><div class="sec-head"><span class="sec-num">03</span><span class="sec-title">已达成决议</span><span class="sec-line"></span><span class="muted" style="font-size:11px">' + sm.decisions.length + ' 项</span></div><ul class="dec-list">' + sm.decisions.map((d) => '<li><span class="check">' + ic('check', 10) + '</span><span>' + esc(d) + '</span></li>').join('') + '</ul></section>' : '';

    // 行动项
    let act = '';
    if ((sm.actionItems || []).length) {
      const rows = sm.actionItems.map((a, i) => {
        const ownerSp = speakers.find((s) => s.name === a.owner);
        const ownerHtml = a.owner && a.owner !== '未指定' ? '<span class="owner">' + (ownerSp ? '<span class="owner-dot" style="background:' + esc(ownerSp.color) + '">' + esc(initial(a.owner)) + '</span>' : '') + esc(a.owner) + '</span>' : '<span class="owner unassigned">未指定</span>';
        return '<tr><td><div class="act-task"><span class="act-id">' + esc(a.id || ('a' + (i + 1))) + '</span>' + esc(a.task) + '</div></td><td>' + ownerHtml + '</td><td class="due">' + esc(a.due || '—') + '</td><td><button class="status-pill ' + statusClass(a.status) + '" data-act="cycle-status" data-i="' + i + '" title="点击切换状态"><i></i>' + esc(a.status || '待办') + '</button></td></tr>';
      }).join('');
      act = '<section class="sec"><div class="sec-head"><span class="sec-num">04</span><span class="sec-title">行动项</span><span class="sec-line"></span><span class="muted" style="font-size:11px">' + sm.actionItems.length + ' 项 · 点击状态可切换</span></div>' +
        '<div style="overflow-x:auto"><table class="act-table"><thead><tr><th style="width:52%">任务</th><th>负责人</th><th>截止</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
    }

    // 待跟进
    const fu = (sm.followUps || []).length ? '<section class="sec"><div class="sec-head"><span class="sec-num">05</span><span class="sec-title">待跟进</span><span class="sec-line"></span></div><ul class="follow-list">' + sm.followUps.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul></section>' : '';

    // 逐字稿
    const tx = '<section class="sec plain" id="transcript-sec"><div class="sec-head"><span class="sec-num" style="color:var(--ink-2)">' + ic('doc', 15) + '</span><span class="sec-title" style="font-size:22px">会议逐字稿</span><span class="sec-line"></span><button class="btn btn-ghost btn-sm" data-act="toggle-transcript">' + (S.transcriptOpen ? '收起' : '展开') + '</button></div>' +
      (S.transcriptOpen ? '<div class="sec" style="margin-top:8px"><div class="transcript-full">' + turns.map((t) => {
        const sp = speakers.find((s) => s.id === t.speakerId) || { name: '未知发言人', color: '#8A938C' };
        return '<div class="tx-turn"><div class="tx-time">' + clock(t.startMs) + '</div><div class="tx-body"><div class="tx-head"><span class="tx-dot" style="background:' + esc(sp.color) + '"></span><span class="tx-name" style="color:' + esc(sp.color) + '">' + esc(sp.name) + '</span></div><div class="tx-text">' + esc(t.text) + '</div></div></div>';
      }).join('') + '</div></div>' : '') + '</section>';

    // 右栏：成员
    const totalMs = Math.max(1, speakers.reduce((a, s) => a + speakerDurationByTurn(m, s), 0));
    const members = speakers.map((sp) => {
      const ms = speakerDurationByTurn(m, sp);
      const v = voiceFor(sp, m);
      const role = sp.role || (sp.origin === 'library' ? '声纹库匹配' : '自动聚类');
      return '<div class="rail-member"><div class="rm-avatar" style="background:' + esc(sp.color) + '">' + esc(initial(sp.name)) + '</div><div class="rm-body"><div class="rm-name">' + esc(sp.name) + '</div><div class="rm-role">' + esc(role) + ' · ' + Math.round((ms / totalMs) * 100) + '% 发言</div>' +
        (v ? '<span class="voice-btn on">' + ic('check', 9) + '已在声纹库</span>' : '<button class="voice-btn" data-act="register-voice" data-id="' + esc(sp.id) + '">+ 登记到声纹库</button>') +
        '</div><span class="rm-meta">' + clock(ms) + '</span></div>';
    }).join('');

    const can = m.id && !m.id.startsWith('demo_') || !isMock; // 示例会议也允许登记（有 centroid 才行）
    const year = new Date(m.startedAt).getFullYear();
    const dateStr = dateCN(m.startedAt);

    return '<div class="view"><div class="meeting" id="meeting-view">' +
      '<div class="mt-top"><div style="min-width:0">' +
        '<div class="mt-crumb"><span>会议纪要</span><span class="sep">/</span><span>' + esc(dateStr.split(' · ')[0]) + '</span>' + (m.isSample ? '<span class="sep">/</span><span>示例</span>' : '') + '</div>' +
        '<div class="mt-title-row"><h1 class="mt-title">' + esc(m.title) + '</h1><button class="icon-btn" data-act="rename-meeting" title="重命名会议">' + ic('edit') + '</button></div>' +
        '<div class="mt-meta"><span>' + esc(dateStr) + '</span><span class="sep">●</span><span>' + esc(durText(m.durationMs)) + '</span><span class="sep">●</span><span>' + speakers.length + ' 位发言人</span><span class="sep">●</span><span>' + turns.length + ' 轮发言</span><span class="status-chip"><i></i>' + (m.status === 'ready' ? '已整理' : '草稿') + '</span></div>' +
      '</div>' +
      '<div class="mt-actions">' +
        '<button class="btn btn-ghost btn-sm" data-act="regen-summary"' + (isBusy('regen') ? ' disabled' : '') + '>' + (isBusy('regen') ? '<span class="spinner-inline" style="border-color:rgba(47,111,94,.25);border-top-color:var(--green)"></span>生成中…' : ic('refresh') + (m.summary ? '重新生成' : '生成纪要')) + '</button>' +
        '<div class="dropdown"><button class="btn btn-outline" data-act="export-menu">' + ic('download') + '导出<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" width="12" height="12" style="margin-left:2px"><path d="M6 9l6 6 6-6"/></svg></button>' +
          '<div class="drop-menu" id="export-menu">' +
            '<button data-act="export-word">' + ic('doc') + '导出 Word（.docx）</button>' +
            '<button data-act="export-md">' + ic('file') + '导出 Markdown（.md）</button>' +
            '<button data-act="export-word-as">' + ic('folder') + 'Word 另存为…</button>' +
            '<button data-act="export-md-as">' + ic('folder') + 'Markdown 另存为…</button>' +
          '</div></div>' +
      '</div></div>' +
      '<div class="mt-grid"><div class="mt-main">' + abstractBlock + kp + dec + act + fu + tx + '</div>' +
      '<aside class="mt-rail">' +
        '<div class="rail-card"><div class="rail-title"><span>参会成员</span><span>' + speakers.length + ' 位</span></div><div class="rail-members">' + members + '</div></div>' +
        '<div class="rail-card"><div class="rail-title"><span>会议信息</span></div><div class="info-list">' +
          '<div class="info-row"><dt>日期</dt><dd>' + year + ' · ' + esc(dateStr.split(' · ')[0]) + '</dd></div>' +
          '<div class="info-row"><dt>开始时间</dt><dd>' + hm(m.startedAt) + '</dd></div>' +
          '<div class="info-row"><dt>会议时长</dt><dd>' + esc(durText(m.durationMs)) + '</dd></div>' +
          '<div class="info-row"><dt>发言轮次</dt><dd>' + turns.length + ' 轮</dd></div>' +
          '<div class="info-row"><dt>来源</dt><dd>' + (m.source === 'mic' ? '麦克风录音' : m.source === 'system' ? '系统声音' : m.source === 'file' ? '导入音频' : '现场录音') + '</dd></div>' +
          '<div class="info-row"><dt>纪要来源</dt><dd>' + esc(srcLabel) + '</dd></div>' +
        '</div></div>' +
        '<div class="rail-card"><div class="rail-title"><span>导出这份纪要</span></div><div class="rail-export">' +
          '<button class="btn btn-primary" data-act="export-word">' + ic('doc') + 'Word 文档（.docx）</button>' +
          '<button class="btn btn-outline" data-act="export-md">' + ic('file') + 'Markdown 文本（.md）</button>' +
        '</div><div class="rail-priv" style="margin-top:10px">' + ic('shield') + '<span>导出文件默认保存到本机数据目录的 exports 文件夹，不会上传。</span></div></div>' +
      '</aside></div>' +
    '</div></div>';
  }

  // ---------- 会议操作 ----------
  let exportMenuHandler = null;
  function toggleExportMenu() {
    const el = $('#export-menu'); if (!el) return;
    el.classList.toggle('open');
    if (!exportMenuHandler) {
      exportMenuHandler = (ev) => { const m = $('#export-menu'); if (m && !ev.target.closest('.dropdown')) m.classList.remove('open'); };
      document.addEventListener('click', exportMenuHandler);
    }
  }

  async function doExport(format, saveAs) {
    const m = S.meeting; if (!m) return;
    try {
      const res = await Y.exportMeeting(m.id, format, !!saveAs);
      if (!res) return; // 取消保存框
      const name = res.path.split(/[\\/]/).pop();
      toast('已导出「' + name + '」', { duration: 8000, actions: [{ label: '打开文件', onClick: () => Y.openPath(res.path) }, { label: '在文件夹中显示', onClick: () => Y.showInFolder(res.path) }] });
    } catch (e) { toast('导出失败：' + (e.message || e), 'error'); }
  }

  async function regenerateSummary() {
    const m = S.meeting; if (!m || isBusy('regen')) return;
    setBusy('regen', true); render();
    try {
      const res = await Y.regenerateSummary(m.id);
      S.meeting = res.meeting; S.transcriptOpen = S.transcriptOpen;
      await reloadMeetings();
      if (res.error) toast(res.error, { type: 'error', duration: 8000 });
      else toast('已生成新版会议纪要');
    } catch (e) { toast('生成纪要失败：' + (e.message || e), 'error'); }
    setBusy('regen', false); render();
  }

  async function cycleStatus(i) {
    const m = S.meeting; if (!m || !m.summary) return;
    const a = m.summary.actionItems[i]; if (!a) return;
    const order = ['待办', '进行中', '已完成'];
    a.status = order[(order.indexOf(a.status || '待办') + 1) % order.length];
    try { const next = await Y.patchMeeting(m.id, { summary: m.summary }); if (next) S.meeting.summary = next.summary || m.summary; render(); } catch (e) { toast('更新失败：' + (e.message || e), 'error'); }
  }

  // ---------- 重新命名 / 合并 发言人（录音页） ----------
  function promptRenameSpeaker(id) {
    const r = S.rec; if (!r) return;
    const sp = spkById(id); if (!sp) return;
    openModal('<h3>修改发言人姓名</h3><p>为这位发言人起一个名字，之后本场所有发言都会同步更新。</p><input class="input" id="m-name" maxlength="24" value="' + esc(sp.name) + '" placeholder="例如：林知夏" /><div class="modal-actions"><button class="btn btn-outline" data-mclose="1">取消</button><button class="btn btn-primary" id="m-ok">保存</button></div>');
    const ok = async () => { const v = $('#m-name').value.trim(); if (!v) return; closeModal(); try { const res = await Y.renameSpeaker(id, v); if (res) { r.speakers = res.speakers; r.turns = res.turns; if (res.segments) r.rows = res.segments; } if (S.view === 'recording') paintRecording(); else render(); } catch (e) { toast('改名失败：' + (e.message || e), 'error'); } };
    $('#m-ok').onclick = ok;
    $('#m-name').onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  }
  function promptMergeSpeaker(id) {
    const r = S.rec; if (!r) return;
    const sp = spkById(id); if (!sp) return;
    const others = (r.speakers || []).filter((s) => s.id !== id);
    if (!others.length) { toast('目前只有一位发言人，无需合并'); return; }
    openModal('<h3>合并发言人</h3><p>把 <b>' + esc(sp.name) + '</b> 的发言合并到另一位发言人。合并后两位的发言会归到一起，时长也会相加。</p><div class="merge-list">' + others.map((o) => '<button class="merge-opt" data-merge="' + esc(o.id) + '"><span class="owner-dot" style="' + 'background:' + esc(o.color) + '">' + esc(initial(o.name)) + '</span><span>' + esc(o.name) + '</span></button>').join('') + '</div><div class="modal-actions"><button class="btn btn-outline" data-mclose="1">取消</button></div>');
    $$('#modal-root [data-merge]').forEach((b) => { b.onclick = async () => { const target = b.getAttribute('data-merge'); closeModal(); try { const res = await Y.mergeSpeakers(id, target); if (res) { r.speakers = res.speakers; r.turns = res.turns; if (res.segments) r.rows = res.segments; } if (S.view === 'recording') paintRecording(); else render(); toast('已合并到 ' + (spkById(target) || {}).name); } catch (e) { toast('合并失败：' + (e.message || e), 'error'); } }; });
  }

  // 会议纪要页：登记声纹
  async function registerVoiceFor(spId) {
    const m = S.meeting; if (!m) return;
    const sp = (m.speakers || []).find((s) => s.id === spId); if (!sp) return;
    try {
      const rec = await Y.registerVoice(m.id, sp.id, sp.name);
      if (!rec) { toast('这场会议没有保存声纹特征，无法登记（示例会议除外）', 'error'); return; }
      S.voices = await Y.listVoices();
      render(); toast('已把「' + sp.name + '」登记到声纹库，下次会议将自动识别');
    } catch (e) { toast('登记失败：' + (e.message || e), 'error'); }
  }

  // ============================================================
  // 视图：声纹库
  // ============================================================
  function voicesView() {
    const vs = S.voices.speakers || [];
    const cards = vs.map((v) => {
      const tint = hexToRgba(v.color || '#2F6F5E', 0.12);
      const created = v.createdAt ? new Date(v.createdAt).toLocaleDateString('zh-CN') : '';
      return '<div class="voice-card" style="--tint:' + tint + '"><div class="vc-top"><div class="vc-avatar" style="background:' + esc(v.color || '#2F6F5E') + '">' + esc(initial(v.name)) + '</div><div><div class="vc-name">' + esc(v.name) + '</div><div class="vc-role">' + esc(v.role || (v.samples ? '已登记声纹' : '声纹档案')) + '</div></div></div>' +
        '<div class="vc-stats"><div class="vc-stat"><b>' + (v.samples || 1) + '</b>段发言样本</div><div class="vc-stat"><b>' + durText(v.weightMs || 0).replace(' ', '') + '</b>累计时长</div></div>' +
        '<div class="vc-foot"><span class="vc-date">' + (created ? '登记于 ' + created : '') + '</span><div class="vc-actions"><button class="icon-btn" data-act="voice-rename" data-id="' + esc(v.id) + '" title="重命名">' + ic('edit') + '</button><button class="icon-btn" data-act="voice-remove" data-id="' + esc(v.id) + '" title="从声纹库移除">' + ic('trash') + '</button></div></div></div>';
    }).join('');
    return '<div class="view"><div class="wrap">' +
      '<div class="voices-head"><div><div class="eyebrow">Voice Library</div><h1 class="page-title" style="margin-top:10px">声纹库</h1><p class="page-lead">为每位常一起开会的同事保存一份声纹。新会议里，言录会先认出他们，再为陌生声音建立新的发言人。</p></div>' +
      '<button class="btn btn-outline" data-act="goto-meeting-for-voice">从会议登记声纹 ' + ic('arrowRight', 14) + '</button></div>' +
      (vs.length ? '<div class="voice-grid">' + cards + '</div>' : '<div class="empty-hero"><div class="big-seal">' + ic('wave') + '</div><h2>声纹库还是空的</h2><p>在任意一场会议的纪要页右栏，点「+ 登记到声纹库」，就能把一位发言人的声音留在这里。下次会议识别到同一声音时，会自动叫出 TA 的名字。</p><button class="btn btn-primary" data-act="goto-meeting-for-voice">去看一份会议纪要 ' + ic('arrowRight', 14) + '</button></div>') +
      '<div class="howto"><span class="num">?</span><div><b>声纹库如何工作　</b>每段发言由本机的 CAM++ 声纹模型提取 192 维特征；登记时按发言时长加权生成该发言人的声纹质心。新会议中，某段话与库里某位的相似度超过阈值（默认 0.60）就沿用其姓名，否则作为新发言人自动聚类。姓名与声纹只保存在本机。</div></div>' +
    '</div></div>';
  }

  function promptVoiceRename(id) {
    const v = (S.voices.speakers || []).find((x) => x.id === id); if (!v) return;
    openModal('<h3>修改声纹姓名</h3><input class="input" id="m-name" maxlength="24" value="' + esc(v.name) + '" /><div class="modal-actions"><button class="btn btn-outline" data-mclose="1">取消</button><button class="btn btn-primary" id="m-ok">保存</button></div>');
    $('#m-ok').onclick = async () => { const n = $('#m-name').value.trim(); if (!n) return; closeModal(); try { await Y.renameVoice(id, n); S.voices = await Y.listVoices(); render(); } catch (e) { toast('修改失败：' + (e.message || e), 'error'); } };
  }
  function confirmVoiceRemove(id) {
    const v = (S.voices.speakers || []).find((x) => x.id === id); if (!v) return;
    openModal('<h3>移除「' + esc(v.name) + '」的声纹？</h3><p>移除后，已保存的会议纪不会受影响；只是以后的会议不再自动沿用这个名字。</p><div class="modal-actions"><button class="btn btn-outline" data-mclose="1">取消</button><button class="btn btn-terra" id="m-ok">移除声纹</button></div>');
    $('#m-ok').onclick = async () => { closeModal(); try { await Y.removeVoice(id); S.voices = await Y.listVoices(); render(); toast('已从声纹库移除'); } catch (e) { toast('移除失败：' + (e.message || e), 'error'); } };
  }

  // ============================================================
  // 视图：设置
  // ============================================================
  function micPermLabel(st) {
    const v = st && st.mic;
    const map = { granted: '已允许（系统设置）', denied: '已禁止（系统设置）', restricted: '受系统限制', 'not-determined': '尚未询问', unknown: '由系统管理' };
    return map[v] || (v || '未知');
  }

  function settingsView() {
    const s = S.settings; if (!s) return '<div class="view"><div class="wrap"><div class="empty-hero"><p>正在加载设置…</p></div></div></div>';
    const info = S.info || {};
    const llm = s.llm || {};
    const spk = s.speaker || {};
    const vad = s.vad || {};
    return '<div class="view"><div class="wrap settings">' +
      '<div class="set-lead"><div class="eyebrow">Preferences</div><h1 class="page-title" style="margin-top:10px">设置</h1><p class="page-lead">选择用哪个大模型来写会议纪要，调整声纹与静音判定的灵敏度。所有设置只保存在这台电脑上。</p></div>' +
      '<div class="set-grid">' +
        // LLM
        '<div class="set-card"><div class="set-card-head"><div class="set-ico">' + ic('spark') + '</div><div><h3>云端会议纪要</h3><div class="set-desc">OpenAI 兼容的 Chat Completions 接口，默认使用 DeepSeek。只发送会议逐字稿文本，不上传音频。留空 API Key 将自动使用本地抽取式初稿。</div></div></div>' +
          '<div class="form-row"><label>接口地址<div class="hint">Base URL，不带 /chat/completions</div></label><input class="input" id="set-baseUrl" value="' + esc(llm.baseUrl || '') + '" placeholder="https://api.deepseek.com/v1" /></div>' +
          '<div class="form-row"><label>模型名称</label><input class="input" id="set-model" value="' + esc(llm.model || '') + '" placeholder="deepseek-chat" /></div>' +
          '<div class="form-row"><label>API Key<div class="hint">保存在本机设置文件中，仅通过 IPC 传给主进程</div></label><div class="input-wrap"><input class="input" id="set-apiKey" type="password" value="' + esc(llm.apiKey || '') + '" placeholder="sk-…（没有可留空）" autocomplete="off" /><button class="btn btn-outline btn-sm" id="btn-eye" type="button">显示</button></div></div>' +
          '<div class="form-row"><label>总结模式</label><div><label class="switch"><input type="checkbox" id="set-forceLocal"' + (s.forceLocalSummary ? ' checked' : '') + ' /><span class="track"></span><span>强制使用本地抽取式纪要（不调用云端，即使已配置 Key）</span></label></div></div>' +
          '<div class="form-actions"><button class="btn btn-outline" id="btn-test-llm">测试连接</button><button class="btn btn-primary" id="btn-save-llm">保存设置</button><span class="save-note" id="save-note"></span></div>' +
          '<div class="test-result" id="test-result"></div>' +
        '</div>' +
        // 声纹
        '<div class="set-card"><div class="set-card-head"><div class="set-ico">' + ic('wave') + '</div><div><h3>声纹识别</h3><div class="set-desc">声纹特征由本机 CAM++ 模型提取，相似度为余弦相似度（-1 ~ 1）。数值越高，越不容易把两个人认成同一位；太高则可能把同一人拆成两位。</div></div></div>' +
          '<div class="cfg-grid">' +
            '<div class="cfg-field"><label>新发言人门槛</label><input class="input" id="set-seedThreshold" type="number" step="0.01" min="0.3" max="0.95" value="' + esc(spk.seedThreshold) + '" /><div class="hint">长句与已有锚点簇低于此值则新建一位发言人。默认 0.62</div></div>' +
            '<div class="cfg-field"><label>短句归簇门槛</label><input class="input" id="set-assignThreshold" type="number" step="0.01" min="0.2" max="0.9" value="' + esc(spk.assignThreshold) + '" /><div class="hint">短句（如「好的」）归入最近发言人的最低相似度。默认 0.45</div></div>' +
            '<div class="cfg-field"><label>声纹库匹配门槛</label><input class="input" id="set-libraryThreshold" type="number" step="0.01" min="0.3" max="0.95" value="' + esc(spk.libraryThreshold) + '" /><div class="hint">与声纹库中已登记声纹的相似度达到此值即沿用该姓名。默认 0.60</div></div>' +
            '<div class="cfg-field"><label>锚点最短时长（秒）</label><input class="input" id="set-minSeedDuration" type="number" step="0.5" min="0.5" max="10" value="' + esc(spk.minSeedDuration) + '" /><div class="hint">只有达到这个时长的句子才能建立或更新声纹质心。默认 1.5（长句更稳，短句只做就近归簇）</div></div>' +
            '<div class="cfg-field"><label>VAD 语音阈值</label><input class="input" id="set-vad-threshold" type="number" step="0.05" min="0.1" max="0.9" value="' + esc(vad.threshold) + '" /><div class="hint">Silero VAD 判定为语音的概率门槛。默认 0.50</div></div>' +
            '<div class="cfg-field"><label>静音切句时长（秒）</label><input class="input" id="set-minSilence" type="number" step="0.05" min="0.2" max="2" value="' + esc(vad.minSilenceDuration) + '" /><div class="hint">停顿超过该时长即视为一句话结束。默认 0.25；真实会议室录音建议 0.25（可把同一人的长句切得更细，声纹更稳）</div></div>' +
          '</div>' +
          '<div class="form-actions"><button class="btn btn-primary" id="btn-save-speaker">保存声纹与切句设置</button><span class="save-note">修改将在下一场会议生效</span></div>' +
        '</div>' +
        // 环境
        '<div class="set-card"><div class="set-card-head"><div class="set-ico">' + ic('shield') + '</div><div><h3>本地引擎与数据</h3><div class="set-desc">语音模型随应用一起放在 models 目录；会议数据、声纹库与设置保存在本机用户数据目录。</div></div></div>' +
          '<div class="info-list" style="font-size:12.5px">' +
            '<div class="info-row"><dt>语音模型</dt><dd>' + (info.modelsReady ? '<span class="model-status"><i></i>已就绪</span>' : '<span class="model-status warn"><i></i>缺失</span>') + '</dd></div>' +
            '<div class="info-row"><dt>流式转写</dt><dd>sherpa-onnx Zipformer（int8，CPU）</dd></div>' +
            '<div class="info-row"><dt>离线精修 / 标点</dt><dd>SenseVoice Small int8 · CT-Transformer</dd></div>' +
            '<div class="info-row"><dt>声纹模型</dt><dd>3D-Speaker CAM++（192 维）</dd></div>' +
            '<div class="info-row"><dt>语音活动检测</dt><dd>Silero VAD</dd></div>' +
            '<div class="info-row"><dt>麦克风权限</dt><dd><span id="mic-perm-text">' + esc(micPermLabel(S.mediaStatus)) + '</span> <button class="btn btn-ghost btn-sm" id="btn-open-mic-settings" type="button" style="padding:1px 8px;margin-left:4px">打开系统设置</button></dd></div>' +
          '</div>' +
          '<div style="margin-top:14px"><div class="hint" style="font-size:10.5px;color:var(--muted);margin-bottom:5px">模型目录</div><div class="kv-path">' + esc(info.modelDir || 'models/') + '</div></div>' +
          '<div style="margin-top:10px"><div class="hint" style="font-size:10.5px;color:var(--muted);margin-bottom:5px">数据目录（会议、声纹库、导出文件）</div><div class="kv-path">' + esc(info.dataDir || '') + '</div></div>' +
          '<div class="form-actions"><button class="btn btn-outline" id="btn-open-data">打开数据目录</button><button class="btn btn-ghost" id="btn-run-demo">载入示例会议</button><button class="btn btn-ghost" id="btn-reset-demo">清除示例</button></div>' +
        '</div>' +
      '</div>' +
    '</div></div>';
  }

  function bindSettings() {
    const s = S.settings;
    const eye = $('#btn-eye'); if (eye) eye.onclick = () => { const el = $('#set-apiKey'); const show = el.type === 'password'; el.type = show ? 'text' : 'password'; eye.textContent = show ? '隐藏' : '显示'; };
    const saveLLM = async () => {
      const patch = { llm: { baseUrl: $('#set-baseUrl').value.trim(), model: $('#set-model').value.trim(), apiKey: $('#set-apiKey').value.trim() }, forceLocalSummary: $('#set-forceLocal').checked };
      try { S.settings = await Y.saveSettings(patch); toast('设置已保存'); } catch (e) { toast('保存失败：' + (e.message || e), 'error'); }
    };
    const b1 = $('#btn-save-llm'); if (b1) b1.onclick = saveLLM;
    const test = $('#btn-test-llm'); if (test) test.onclick = async () => {
      const box = $('#test-result'); box.className = 'test-result show'; box.textContent = '正在测试连接…';
      try { const r = await Y.testLLM({ baseUrl: $('#set-baseUrl').value.trim(), model: $('#set-model').value.trim(), apiKey: $('#set-apiKey').value.trim() }); box.className = 'test-result show ' + (r.ok ? 'ok' : 'fail'); box.textContent = r.message; } catch (e) { box.className = 'test-result show fail'; box.textContent = e.message || String(e); }
    };
    const b2 = $('#btn-save-speaker'); if (b2) b2.onclick = async () => {
      const num = (id, d) => { const v = parseFloat($(id).value); return isFinite(v) ? v : d; };
      const patch = { speaker: { seedThreshold: num('#set-seedThreshold', 0.62), assignThreshold: num('#set-assignThreshold', 0.45), libraryThreshold: num('#set-libraryThreshold', 0.60), minSeedDuration: num('#set-minSeedDuration', 1.5) }, vad: { threshold: num('#set-vad-threshold', 0.5), minSilenceDuration: num('#set-minSilence', 0.25) } };
      try { S.settings = await Y.saveSettings(patch); toast('声纹与切句设置已保存，下一场会议生效'); } catch (e) { toast('保存失败：' + (e.message || e), 'error'); }
    };
    const b3 = $('#btn-open-data'); if (b3) b3.onclick = () => { if (isMock) return toast('浏览器预览模式下没有本地数据目录'); Y.openPath(S.info.dataDir); };
    const bm = $('#btn-open-mic-settings'); if (bm) bm.onclick = async () => { try { if (Y.openMicSettings) await Y.openMicSettings(); } catch (e) { toast('打开系统设置失败：' + (e.message || e), 'error'); } };
    const b4 = $('#btn-run-demo'); if (b4) b4.onclick = () => runDemo();
    const b5 = $('#btn-reset-demo'); if (b5) b5.onclick = async () => { try { await Y.resetDemo(); S.meetings = S.meetings.filter((m) => !m.id.startsWith('demo_')); setView('home'); toast('已清除示例会议'); } catch (e) { toast('清除失败', 'error'); } };
  }

  // ============================================================
  // 路由、渲染与事件
  // ============================================================
  function setView(v) {
    S.view = v;
    render();
    const main = $('#main'); if (main) main.scrollTop = 0;
  }

  function render() {
    renderSidebar();
    let html = '';
    if (S.view === 'home') html = homeView();
    else if (S.view === 'recording') html = recordingView();
    else if (S.view === 'processing') html = processingView();
    else if (S.view === 'meeting') html = meetingView();
    else if (S.view === 'voices') html = voicesView();
    else if (S.view === 'settings') html = settingsView();
    $('#main').innerHTML = html;
    if (S.view === 'settings') bindSettings();
    if (S.view === 'recording') { requestAnimationFrame(() => { const tr = $('#rec-transcript'); if (tr) tr.scrollTop = tr.scrollHeight; }); }
  }

  let renderScheduled = false;
  function scheduleRender() { if (renderScheduled) return; renderScheduled = true; requestAnimationFrame(() => { renderScheduled = false; render(); }); }

  async function reloadMeetings() {
    try { S.meetings = await Y.listMeetings(); } catch (e) { console.warn(e); }
  }
  async function reloadVoices() {
    try { S.voices = await Y.listVoices(); } catch (e) { console.warn(e); }
  }

  async function openMeeting(id) {
    try {
      const m = await Y.getMeeting(id);
      if (!m) { toast('找不到这场会议', 'error'); return; }
      S.meeting = m; S.transcriptOpen = true; S.proc = null;
      setView('meeting');
    } catch (e) { toast('打开失败：' + (e.message || e), 'error'); }
  }

  async function runDemo() {
    try {
      const m = await Y.runDemo();
      await reloadMeetings(); await reloadVoices();
      if (m) { S.meeting = m; S.proc = null; S.transcriptOpen = true; setView('meeting'); toast('已载入示例会议，可在左侧看到它'); }
    } catch (e) { toast('载入示例失败：' + (e.message || e), 'error'); }
  }

  // ---------- 新建会议弹窗 ----------
  function loadMicDevices() {
    const sel = $('#m-device'); const hint = $('#m-device-hint');
    if (!sel || !hint) return;
    if (isMock || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      hint.textContent = isMock ? '预览模式：使用系统默认麦克风' : '当前环境不支持设备列表，将使用系统默认麦克风';
      return;
    }
    (async () => {
      try {
        let all = await navigator.mediaDevices.enumerateDevices();
        let inputs = all.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
        let probeErr = null;
        // 首次（尚未授权）时 label 为空：短暂打开一次默认麦克风以取得权限与设备名；失败不打断，点开始录音时再报具体错误
        if (!inputs.length || inputs.every((d) => !d.label)) {
          try {
            const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
            tmp.getTracks().forEach((t) => t.stop());
            await new Promise((r) => setTimeout(r, 150));
            all = await navigator.mediaDevices.enumerateDevices();
            inputs = all.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
          } catch (e) { probeErr = e; }
        }
        if (!sel.isConnected) return;
        if (inputs.length) {
          sel.innerHTML = '<option value="default">系统默认麦克风</option>' + inputs.map((d, i) => '<option value="' + esc(d.deviceId) + '">' + esc(d.label || ('麦克风 ' + (i + 1))) + '</option>').join('');
          hint.textContent = '找到 ' + inputs.length + ' 个麦克风；若默认设备没有声音，可换一个设备再试。';
        } else if (probeErr) {
          hint.textContent = '未能获取麦克风：' + mediaErrorText(probeErr, 'mic');
        } else {
          hint.textContent = '没有检测到可用的麦克风，将尝试使用系统默认设备。';
        }
        logMedia('audio-inputs', { count: inputs.length, devices: inputs.map((d, i) => ({ id: d.deviceId.slice(0, 8), label: d.label || ('麦克风 ' + (i + 1)) })), probeError: probeErr ? (probeErr.name || String(probeErr)) : null });
      } catch (e) {
        hint.textContent = '读取麦克风列表失败：' + (e.message || e);
        logMedia('audio-inputs-failed', { name: e && e.name, message: e && e.message });
      }
    })();
  }

  function promptNewMeeting() {
    if (S.rec) { toast('当前有一场会议正在进行，请先结束或放弃它', 'error'); return; }
    openModal('<h3>新建会议</h3><p>给这场会议起个名字，选择用什么声音来记录。</p>' +
      '<input class="input" id="m-title" maxlength="60" placeholder="例如：产品周会 · 12 月" />' +
      '<div class="m-field" id="m-device-wrap"><label class="m-label" for="m-device">麦克风设备</label><select class="input" id="m-device"><option value="default">系统默认麦克风</option></select><div class="m-hint" id="m-device-hint">正在读取本机麦克风…</div></div>' +
      '<div class="radio-list">' +
        '<label class="radio-opt selected" data-src="mic"><input type="radio" name="msrc" value="mic" checked /><span><b>麦克风</b><span class="ro-sub">记录房间里的说话声（默认）</span></span></label>' +
        '<label class="radio-opt" data-src="system"><input type="radio" name="msrc" value="system" /><span><b>系统声音</b><span class="ro-sub">记录电脑正在播放的会议音频（如线上会议）</span></span></label>' +
      '</div>' +
      '<div class="m-hint" style="margin-top:12px">提示没有权限？请到 Windows「设置 → 隐私和安全性 → 麦克风」打开「允许桌面应用访问麦克风」。系统声音只采集音频回环，不采集屏幕画面。</div>' +
      '<div class="modal-actions"><button class="btn btn-outline" data-mclose="1">取消</button><button class="btn btn-primary" id="m-ok">' + ic('mic') + '开始录音</button></div>');
    $$('#modal-root .radio-opt').forEach((el) => { el.onclick = () => { $$('#modal-root .radio-opt').forEach((x) => x.classList.remove('selected')); el.classList.add('selected'); el.querySelector('input').checked = true; const dw = $('#m-device-wrap'); if (dw) dw.style.display = el.getAttribute('data-src') === 'system' ? 'none' : ''; }; });
    const go = () => { const title = $('#m-title').value.trim(); const src = ($$('#modal-root input[name="msrc"]').find((x) => x.checked) || {}).value || 'mic'; const dv = $('#m-device'); const dev = dv ? dv.value : 'default'; closeModal(); beginRecording(src, title, dev); };
    $('#m-ok').onclick = go;
    $('#m-title').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    loadMicDevices();
  }

  function promptRenameMeeting() {
    const m = S.meeting; if (!m) return;
    openModal('<h3>重命名会议</h3><input class="input" id="m-title" maxlength="60" value="' + esc(m.title) + '" /><div class="modal-actions"><button class="btn btn-outline" data-mclose="1">取消</button><button class="btn btn-primary" id="m-ok">保存</button></div>');
    const ok = async () => { const v = $('#m-title').value.trim(); if (!v) return; closeModal(); try { const next = await Y.patchMeeting(m.id, { title: v }); if (next) S.meeting = next; await reloadMeetings(); render(); } catch (e) { toast('重命名失败：' + (e.message || e), 'error'); } };
    $('#m-ok').onclick = ok;
    $('#m-title').onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  }

  function openRecordingFlow() {
    // 已有一场未结束的录音？继续它
    if (S.rec) { setView('recording'); return; }
    promptNewMeeting();
  }

  // ---------- 事件处理 ----------
  function handleEvent(ev) {
    if (!ev || !ev.type) return;
    switch (ev.type) {
      case 'partial':
        if (S.rec && S.rec.meetingId === ev.meetingId) {
          const prevGen = S.rec.partialGen;
          S.rec.partial = ev.text || '';
          if (ev.gen != null) S.rec.partialGen = ev.gen;
          // 灰字行的时间固定为这句话开口的时间（不随当前录音时长跳动）；新一句开始才换时间。
          if (ev.startMs != null) S.rec.partialStartMs = ev.startMs;
          else if (ev.gen != null && prevGen != null && ev.gen !== prevGen) S.rec.partialStartMs = null;
          paintRecording(true);
        }
        break;
      case 'live':
        if (S.rec && S.rec.meetingId === ev.meetingId) {
          S.rec.turns = ev.turns || []; S.rec.speakers = ev.speakers || [];
          // 录制页的稳定展示单元：后端逐 VAD 段给出 segments；已上屏的行不会因后续结果而改写。
          if (Array.isArray(ev.segments)) S.rec.rows = ev.segments.filter((x) => x && x.text).map((x) => ({ id: x.id, speakerId: x.speakerId, startMs: x.startMs, endMs: x.endMs, text: x.text }));
          else if (!S.rec.rows || !S.rec.rows.length) S.rec.rows = (S.rec.turns || []).map((t) => ({ id: t.id, speakerId: t.speakerId, startMs: t.startMs, endMs: t.endMs, text: t.text }));
          // 仅当屏幕上这条灰字就是刚完成的这句时，才清掉它并让该节点原地转正；
          // 若离线解码期间下一句的流式字幕已经上屏（代号不同），保留它，新完成的行插在它前面。
          const samePartial = ev.gen == null || S.rec.partialGen == null || ev.gen === S.rec.partialGen;
          if (ev.reason !== 'rename' && ev.reason !== 'merge' && samePartial) { S.rec.partial = ''; S.rec.partialGen = null; S.rec.partialStartMs = null; }
          if (ev.durationMs) S.rec.durationMs = ev.durationMs;
          if (S.view === 'recording') paintRecording();
        }
        break;
      case 'level':
        if (S.view === 'recording') waveTick(ev.level || 0);
        break;
      case 'stage': {
        if (!S.proc || S.proc.meetingId !== ev.meetingId) ensureProc(ev.meetingId, (S.rec && S.rec.title) || '');
        const st = S.proc.stages.find((x) => x.id === ev.id);
        if (st) {
          st.state = ev.state || st.state;
          if (ev.state === 'done') { if (ev.turns != null) st.detail = (ev.turns || 0) + ' 轮发言'; if (ev.speakers != null) st.detail = (ev.speakers || 0) + ' 位发言人'; if (ev.source) st.detail = ev.source === 'local' ? '本地初稿' : ev.source === 'llm' ? '云端大模型' : '示例数据'; }
        }
        if (S.view === 'processing') { const main = $('#main'); if (main) { const top = main.scrollTop; const html = processingView(); main.innerHTML = html; main.scrollTop = top; } } else if (S.view !== 'recording') scheduleRender();
        break;
      }
      case 'done': {
        (async () => {
          await reloadMeetings();
          S.rec = null; S.proc = null; stopClock();
          if (ev.meeting) { S.meeting = ev.meeting; S.transcriptOpen = true; }
          else { try { S.meeting = await Y.getMeeting(ev.meetingId); } catch (e) {} }
          setView('meeting');
          toast('会议纪要已生成，可以导出 Word 或 Markdown 了', { duration: 5000 });
        })();
        break;
      }
      case 'error':
        toast('处理出错：' + (ev.message || '未知错误'), { type: 'error', duration: 7000 });
        break;
      case 'import-started':
        if (!S.rec || S.rec.meetingId !== ev.meetingId) { /* 导入由 importAudio 返回后建立 S.rec；若先到则这里补建 */ }
        if (S.rec) { S.rec.importing = true; S.rec.durationMs = ev.durationMs || 0; }
        break;
      case 'import-progress':
        if (S.rec && S.rec.meetingId === ev.meetingId) { S.rec.importing = true; S.rec.importProgress = ev.progress; if (S.view === 'recording') { const main = $('#main'); const top = main ? main.scrollTop : 0; render(); if (main) main.scrollTop = top; } }
        break;
      case 'import-error':
        S.rec = null; stopClock(); setView('home'); toast('导入失败：' + (ev.message || ''), { type: 'error', duration: 8000 });
        break;
      case 'menu':
        if (ev.action === 'record') openRecordingFlow();
        break;
      default: break;
    }
  }

  async function importAudioFlow() {
    if (S.rec) { toast('当前有一场会议正在进行，请先结束它', 'error'); return; }
    try {
      const res = await Y.importAudio();
      if (!res || !res.started) return;
      // 主进程已开始导入：本地建立录音态以接收 live/partial 事件。meetingId 从未知开始，用任意匹配策略：
      if (res.meetingId) S.rec = { meetingId: res.meetingId, title: (res.file || '').split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), source: 'file', startedAt: Date.now(), durationMs: 0, speakers: [], turns: [], rows: [], partial: '', partialGen: null, partialStartMs: null, importing: true, importProgress: 0, capture: null };
    } catch (e) { toast('导入失败：' + (e.message || e), 'error'); }
  }

  // 导入时主进程的 session 事件没有先给出 meetingId —— 通过 live/partial 事件的首个 meetingId 跟踪
  let importTracker = null;
  function initImportTracker() {
    // mock.importAudio 直接驱动事件且会用同一个 meetingId；真机由主进程 active.meta 提供。
    importTracker = true;
  }

  // ---------- 委托点击 ----------
  document.addEventListener('click', (ev) => {
    const modalClose = ev.target.closest('[data-mclose]');
    if (modalClose && ev.target === modalClose) { closeModal(); return; }
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    const act = t.getAttribute('data-act');
    const id = t.getAttribute('data-id');
    switch (act) {
      case 'new-meeting': promptNewMeeting(); break;
      case 'nav-home': if (S.rec && S.view !== 'recording') { S.view = 'recording'; render(); } else setView('home'); break;
      case 'nav-voices': reloadVoices().then(() => setView('voices')); break;
      case 'nav-settings': setView('settings'); break;
      case 'act-record': promptNewMeeting(); break;
      case 'act-demo': runDemo(); break;
      case 'act-import': (async () => { await importAudioFlow(); })(); break;
      case 'open-meeting': if (S.view === 'recording') { toast('请先结束当前录音', 'error'); break; } openMeeting(id); break;
      case 'rename-speaker': promptRenameSpeaker(id); break;
      case 'merge-speaker': promptMergeSpeaker(id); break;
      case 'stop-recording': endRecording(); break;
      case 'discard-recording': discardRecording(); break;
      case 'export-menu': toggleExportMenu(); break;
      case 'export-word': doExport('docx', false); break;
      case 'export-md': doExport('md', false); break;
      case 'export-word-as': doExport('docx', true); break;
      case 'export-md-as': doExport('md', true); break;
      case 'regen-summary': regenerateSummary(); break;
      case 'cycle-status': cycleStatus(Number(t.getAttribute('data-i'))); break;
      case 'toggle-transcript': S.transcriptOpen = !S.transcriptOpen; render(); break;
      case 'rename-meeting': promptRenameMeeting(); break;
      case 'register-voice': registerVoiceFor(spIdValue(t)); break;
      case 'voice-rename': promptVoiceRename(id); break;
      case 'voice-remove': confirmVoiceRemove(id); break;
      case 'goto-meeting-for-voice': {
        if (S.meeting) { setView('meeting'); break; }
        reloadMeetings().then(() => { const first = S.meetings[0]; if (first) openMeeting(first.id); else { toast('还没有会议记录，先开始一场会议吧'); setView('home'); } });
        break;
      }
      default: break;
    }
  });
  function spIdValue(t) { return t.getAttribute('data-id'); }

  // Escape 关闭弹窗/下拉
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { closeModal(); const em = $('#export-menu'); if (em) em.classList.remove('open'); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'n') { ev.preventDefault(); if (!S.rec && S.view !== 'processing') promptNewMeeting(); }
  });

  // ---------- 初始化 ----------
  async function init() {
    try {
      S.info = await Y.getAppInfo();
      S.settings = await Y.getSettings();
      try { if (Y.getMediaStatus) S.mediaStatus = await Y.getMediaStatus(); } catch (e) { console.warn('getMediaStatus', e); }
      S.voices = await Y.listVoices();
      S.meetings = await Y.listMeetings();
      // 若 URL 带 ?view=...，自动预览对应界面（浏览器预览/演示用）
      const q = new URLSearchParams(location.search);
      const v = q.get('view');
      if (v === 'recording') {
        const seed = (await Y.getMeeting((S.meetings[0] || {}).id)) || null;
        const meta = await Y.startSession({ title: (seed && seed.title) || '产品周会 · 实时录音', source: 'mic' });
        S.rec = { meetingId: meta.meetingId, title: (seed && seed.title) || '产品周会 · 实时录音', source: 'mic', startedAt: Date.now(), durationMs: 42800, speakers: [], turns: [], rows: [], partial: '', partialGen: 0, partialStartMs: 42800, importing: false, importProgress: null, capture: null };
        setView('recording');
        if (isMock && window.__YANLU_MOCK__) {
          const d = window.__YANLU_MOCK__.DEMO;
          S.rec.turns = clone(d.turns.slice(0, 3)); S.rec.speakers = clone(d.speakers).map((sp) => ({ ...sp, weightMs: sp.weightMs || 0 }));
          S.rec.rows = clone(d.turns.slice(0, 3)).map((t) => ({ id: t.id, speakerId: t.speakerId, startMs: t.startMs, endMs: t.endMs, text: t.text }));
          S.rec.partial = '那纪要部分呢？我比较关心会后能不能直接';
          S.rec.durationMs = 42800;
          render();
        } else { await startCapture('mic').catch((e) => toast('预览需要麦克风：' + e.message, 'error')); }
        startClock();
      } else if (v === 'meeting') {
        const m = await Y.getMeeting((S.meetings[0] || {}).id);
        if (m) { S.meeting = m; setView('meeting'); } else setView('home');
      } else if (v === 'processing') {
        S.proc = { meetingId: 'preview', title: '产品周会 · 实时录音', stages: STAGES.map((s) => ({ ...s, state: 'pending' })), error: null };
        setView('processing');
        const fixed = q.get('step');
        if (isMock) {
          if (fixed !== null) { const n = Number(fixed); S.proc.stages.forEach((s, i) => { s.state = i < n ? 'done' : (i === n ? 'active' : 'pending'); }); render(); }
          else { STAGES.forEach((s, i) => setTimeout(() => { if (S.proc) { S.proc.stages[i].state = 'done'; if (S.view === 'processing') render(); } }, 500 * (i + 1))); }
        }
      } else if (v === 'voices') { setView('voices'); }
      else if (v === 'settings') { setView('settings'); }
      else if (v === 'home') { setView('home'); }
      else { setView('home'); }
    } catch (e) {
      console.error(e);
      document.getElementById('main').innerHTML = '<div class="view"><div class="wrap"><div class="empty-hero"><h2>言录启动遇到问题</h2><p>' + esc(e.message || String(e)) + '</p></div></div></div>';
    }
  }

  // 监听主进程事件
  try { Y.onEvent(handleEvent); } catch (e) { console.warn('onEvent', e); }

  // 暴露给调试/截图
  window.__YANLU_APP__ = { S, setView, openMeeting, runDemo, promptNewMeeting, render, handleEvent, paintRecording };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
