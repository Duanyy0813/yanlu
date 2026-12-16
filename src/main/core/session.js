'use strict';
// 实时会议会话：接收 16k 单声道 PCM 分片，做 VAD 切句 → 流式字幕 → 离线精修 + 标点 + 声纹 → 轮次归并。
// 结束时 flush VAD、收尾声纹、生成纪要并保存（具体保存/摘要由注入的 handlers 完成，方便单测）。
const EventEmitter = require('events');
const { SpeakerTracker } = require('./speaker-tracker.js');

const FRAME = 512;
const MERGE_GAP_MS = 2000;
const MERGE_MAX_MS = 45000;

class RealtimeSession extends EventEmitter {
  constructor({ engine, title, source = 'mic', settings = {}, handlers = {}, stageDelayMs = 0, llm = null, fetchImpl, startedAt = new Date() }) {
    super();
    this.engine = engine;
    this.settings = settings;
    this.handlers = handlers;
    this.stageDelayMs = stageDelayMs;
    this.llm = llm;
    this.fetchImpl = fetchImpl;
    this.source = source;
    this.meeting = {
      id: 'mtg_' + startedAt.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
      title: (title || '').trim() || defaultTitle(startedAt),
      startedAt: startedAt.toISOString(), endedAt: null, durationMs: 0,
      source, status: 'recording',
      speakers: [], turns: [], summary: null, summaryError: null,
      createdAt: startedAt.toISOString(), updatedAt: new Date().toISOString(),
    };
    this.tracker = new SpeakerTracker({ ...(settings.speaker || {}) });
    this.vad = engine.createVad(settings.vad || {});
    this.online = engine.getOnline();
    this.stream = this.online.createStream();
    this.audio = [];            // Float32Array 分片
    this.totalSamples = 0;
    this.segResults = [];       // 每个 VAD 段的离线结果
    this.segSeq = 0;
    this.queue = Promise.resolve();
    this.finalized = false;
    this.stopping = null;
    this.lastPartial = '';
    this.lastLevelAt = 0;
    this.lastPartialAt = 0;
    // 当前流式字幕所属的“句子代号”：每次 VAD 断句 +1。
    // 用于让渲染层判断某条 partial 是否属于刚完成的那一句（离线解码可能落后于下一句的 partial）。
    this.partialGen = 0;
    this.lastTurnsAt = 0;
    this._turnsTimer = null;
  }

  start() {
    this.meeting.status = 'recording';
    return this.meeting;
  }

  // 送入任意长度的 16k Float32 音频。不会抛错地中断录音。
  feed(samples) {
    if (this.finalized || this.stopping) return;
    if (!samples || !samples.length) return;
    if (!(samples instanceof Float32Array)) samples = new Float32Array(samples);
    this.audio.push(samples.slice());
    this.totalSamples += samples.length;
    const now = Date.now();
    let peak = 0;
    for (let i = 0; i < samples.length; i++) { const v = Math.abs(samples[i]); if (v > peak) peak = v; }
    if (now - this.lastLevelAt > 100) {
      this.lastLevelAt = now;
      this.emit('level', Math.min(1, peak * 1.6));
    }
    try {
      for (let i = 0; i < samples.length; i += FRAME) {
        const fr = samples.subarray(i, Math.min(i + FRAME, samples.length));
        this.vad.acceptWaveform(fr);
        this._drainVad();
        this.stream.acceptWaveform({ samples: fr, sampleRate: 16000 });
        while (this.online.isReady(this.stream)) this.online.decode(this.stream);
      }
      if (now - this.lastPartialAt > 120) {
        this.lastPartialAt = now;
        this._emitPartial();
      }
    } catch (e) {
      this.emit('error', e);
    }
  }

  _drainVad() {
    try {
      while (!this.vad.isEmpty()) {
        const seg = this.vad.front(false);
        this.vad.pop();
        const samples = new Float32Array(seg.samples);
        const startMs = Math.round(seg.start / 16);
        const id = ++this.segSeq;
        const gen = this.partialGen;      // 这一句的流式字幕代号
        this.partialGen += 1;              // 之后 reset 的流属于下一句
        // 当前句结束：重置流式流，后续是下一句的实时字幕
        try { this.online.reset(this.stream); } catch (e) {}
        this.lastPartial = '';
        this.queue = this.queue.then(() => this._processSegment({ id, startMs, durationMs: Math.round(samples.length / 16), samples, gen })).catch((e) => this.emit('error', e));
      }
    } catch (e) {
      this.emit('error', e);
    }
  }

  _emitPartial() {
    let text = '';
    try { text = (this.online.getResult(this.stream).text || '').trim(); } catch (e) {}
    if (text !== this.lastPartial) {
      this.lastPartial = text;
      this.emit('partial', { text, startMs: this.totalSamples / 16, gen: this.partialGen });
    }
  }

  async _processSegment(seg) {
    if (this.stopping) { /* 仍然要处理完才能收尾 */ }
    let text = '';
    let embedding = null;
    const t0 = Date.now();
    try { text = this.engine.recognize(seg.samples); } catch (e) { this.emit('error', e); }
    try { embedding = this.engine.embed(seg.samples); } catch (e) { this.emit('error', e); }
    seg.endMs = seg.startMs + seg.durationMs;
    seg.text = text;
    seg.embedding = embedding;
    seg.decodeMs = Date.now() - t0;
    this.segResults.push(seg);
    this.tracker.addSegment({ id: seg.id, embedding, duration: seg.durationMs / 1000 });
    this._rebuildTurns();
    this.emit('segment', seg);            // 调试/诊断
    this.emit('live', this._livePayload('segment', { gen: seg.gen }));
  }

  // 给渲染层用的稳定展示单元：每个 VAD 段一条（已完成的句子）。
  // 会议纪要 / 导出仍使用归并后的 turns；这里的 segments 只用于录制页逐句稳定上屏：
  // 灰色“正在识别”行完成后原位转为一条已完成发言，已上屏的句子不再被重排或改写。
  segmentsView() {
    const map = this._speakerMap();
    return this.segResults
      .filter((s) => s.text)
      .map((s) => ({ id: s.id, speakerId: map.get(s.id) ?? null, startMs: s.startMs, endMs: s.endMs, text: s.text }))
      .sort((a, b) => a.startMs - b.startMs);
  }

  _livePayload(reason, extra) {
    return { turns: this.meeting.turns, speakers: this.meeting.speakers, segments: this.segmentsView(), reason, ...(extra || {}) };
  }

  _speakerMap() {
    const map = new Map();
    for (const c of this.tracker.clusters) for (const sid of c.segmentIds) map.set(sid, c.id);
    return map;
  }

  _rebuildTurns() {
    const map = this._speakerMap();
    const segs = this.segResults.slice().sort((a, b) => a.startMs - b.startMs);
    const turns = [];
    let last = null;
    for (const s of segs) {
      if (!s.text) continue;
      const speakerId = map.get(s.id) ?? null;
      if (last && speakerId && last.speakerId === speakerId && s.startMs - last.endMs <= MERGE_GAP_MS && s.endMs - last.startMs <= MERGE_MAX_MS) {
        last.text = joinText(last.text, s.text);
        last.endMs = s.endMs;
        last.segIds.push(s.id);
      } else {
        last = { id: 'turn_' + s.id, speakerId, startMs: s.startMs, endMs: s.endMs, text: s.text, segIds: [s.id] };
        turns.push(last);
      }
    }
    this.meeting.turns = turns;
    this.meeting.durationMs = Math.round(this.totalSamples / 16);
    this.meeting.speakers = this.tracker.getClusters().map((c) => clusterToSpeaker(c, segs));
  }

  // UI 手动改名 / 合并
  renameSpeaker(id, name) {
    if (!this.tracker.renameSpeaker(id, name)) return null;
    this._rebuildTurns();
    this.emit('live', this._livePayload('rename'));
    return this.meeting.speakers;
  }

  mergeSpeakers(sourceId, targetId) {
    const res = this.tracker.mergeSpeakers(sourceId, targetId);
    if (!res) return null;
    this._rebuildTurns();
    this.emit('live', this._livePayload('merge'));
    return this.meeting.speakers;
  }

  async _stage(id, label, state, extra = {}) {
    this.emit('stage', { id, label, state, ...extra });
    if (this.stageDelayMs) await new Promise((r) => setTimeout(r, this.stageDelayMs));
  }

  // 结束录音并生成纪要。返回最终 meeting（含 summary）。
  stop() {
    if (this.stopping) return this.stopping;
    this.stopping = this._finalize();
    return this.stopping;
  }

  async _finalize() {
    try {
      this.finalized = true;
      this.emit('stage', { id: 'finalize', label: '转写收尾', state: 'active' });
      try { this.vad.flush(); this._drainVad(); } catch (e) { this.emit('error', e); }
      await this.queue;
      // 收尾：未确定声纹的短句归入最近簇（低置信度）
      this.tracker.finalize();
      this._rebuildTurns();
      this.meeting.durationMs = Math.round(this.totalSamples / 16);
      this.meeting.endedAt = new Date().toISOString();
      this.meeting.speakers = this.tracker.getClusters().map((c) => clusterToSpeaker(c, this.segResults));
      this.meeting.status = 'processing';
      if (this.meeting.speakers.length && !this.meeting.speakers.some((s) => s.weight > 0)) {
        for (const s of this.meeting.speakers) s.weight = 0;
      }
      await this._stage('finalize', '转写收尾', 'done', { turns: this.meeting.turns.length });

      await this._stage('diarize', '声纹校准', 'active');
      await this._stage('diarize', '声纹校准', 'done', { speakers: this.meeting.speakers.length });

      await this._stage('summarize', '生成纪要', 'active');
      let result;
      try {
        const { generateSummary } = require('./summary.js');
        result = await generateSummary(this.meeting, this.llm, { fetchImpl: this.fetchImpl, forceLocal: !!this.settings.forceLocalSummary, onStage: (st) => this.emit('summary-source', st) });
      } catch (e) {
        result = { summary: null, error: '纪要生成失败：' + e.message };
      }
      this.meeting.summary = result.summary;
      this.meeting.summaryError = result.error || null;
      await this._stage('summarize', '生成纪要', 'done', { source: result.summary ? result.summary.source : null });

      await this._stage('export', '整理文档', 'active');
      // 保存：由 handler 负责（主进程写盘，单测写临时目录）
      if (this.handlers.save) await this.handlers.save(this.meeting, this.audio);
      await this._stage('export', '整理文档', 'done');
      this.meeting.status = 'ready';
      this.meeting.updatedAt = new Date().toISOString();
      if (this.handlers.save) await this.handlers.save(this.meeting, this.audio);
      this.emit('done', this.meeting);
      return this.meeting;
    } catch (e) {
      this.meeting.status = 'error';
      this.meeting.error = e.message;
      try { if (this.handlers.save) await this.handlers.save(this.meeting, this.audio); } catch (e2) {}
      this.emit('error', e);
      throw e;
    }
  }
}

function joinText(a, b) {
  a = (a || '').trim(); b = (b || '').trim();
  if (!a) return b; if (!b) return a;
  return /[。！？!?…]$/.test(a) ? a + b : a + '，' + b;
}

function clusterToSpeaker(c, segs) {
  const byId = new Map(segs.map((s) => [s.id, s]));
  const members = c.segmentIds.map((id) => byId.get(id)).filter(Boolean);
  return {
    id: c.id, name: c.name, color: c.color, origin: c.origin, seed: c.seed,
    weightMs: Math.round(members.reduce((s, x) => s + x.durationMs, 0)),
    segmentCount: members.length,
    firstMs: members.length ? Math.min(...members.map((m) => m.startMs)) : 0,
    libraryId: c.libraryId || null,
    centroid: c.origin === 'library' ? undefined : Array.from(c.centroid).map((v) => Math.round(v * 1e5) / 1e5),
  };
}

function defaultTitle(d = new Date()) { return (d.getMonth() + 1) + '月' + d.getDate() + '日 会议'; }

module.exports = { RealtimeSession, joinText, defaultTitle, MERGE_GAP_MS, MERGE_MAX_MS };
