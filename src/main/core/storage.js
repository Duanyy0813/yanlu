'use strict';
// 本地数据目录管理：meetings/<id>/meeting.json + audio.wav（可选）+ 导出产物；settings.json；voices.json 声纹库。
const fs = require('fs');
const path = require('path');

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); return p; }

class Storage {
  constructor(rootDir) {
    this.root = rootDir;
    this.meetingsDir = path.join(rootDir, 'meetings');
    this.exportsDir = path.join(rootDir, 'exports');
    this.settingsFile = path.join(rootDir, 'settings.json');
    this.voicesFile = path.join(rootDir, 'voices.json');
    ensureDir(this.meetingsDir);
    ensureDir(this.exportsDir);
  }

  defaultSettings() {
    return {
      llm: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '', jsonMode: true },
      recording: { source: 'mic', saveAudio: true, inputDeviceId: 'default' },
      speaker: { seedThreshold: 0.62, assignThreshold: 0.45, libraryThreshold: 0.60, minSeedDuration: 1.5 },
      vad: { threshold: 0.5, minSilenceDuration: 0.25, minSpeechDuration: 0.25, maxSpeechDuration: 20 },
      forceLocalSummary: false,
      ui: { theme: 'paper', lastMeetingId: null },
    };
  }

  getSettings() {
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.settingsFile, 'utf8')); } catch (e) {}
    const d = this.defaultSettings();
    return { ...d, ...saved, llm: { ...d.llm, ...(saved.llm || {}) }, recording: { ...d.recording, ...(saved.recording || {}) }, speaker: { ...d.speaker, ...(saved.speaker || {}) }, vad: { ...d.vad, ...(saved.vad || {}) }, ui: { ...d.ui, ...(saved.ui || {}) } };
  }

  saveSettings(patch) {
    const cur = this.getSettings();
    const next = { ...cur, ...patch, llm: { ...cur.llm, ...(patch.llm || {}) }, recording: { ...cur.recording, ...(patch.recording || {}) }, speaker: { ...cur.speaker, ...(patch.speaker || {}) }, vad: { ...cur.vad, ...(patch.vad || {}) }, ui: { ...cur.ui, ...(patch.ui || {}) } };
    fs.writeFileSync(this.settingsFile, JSON.stringify(next, null, 2));
    return next;
  }

  meetingDir(id) { return path.join(this.meetingsDir, id); }
  meetingFile(id) { return path.join(this.meetingDir(id), 'meeting.json'); }

  saveMeeting(meeting, audioChunks) {
    const dir = ensureDir(this.meetingDir(meeting.id));
    const tmp = path.join(dir, 'meeting.json.tmp');
    fs.writeFileSync(tmp, JSON.stringify(meeting, null, 2));
    fs.renameSync(tmp, path.join(dir, 'meeting.json'));
    if (audioChunks && audioChunks.length) {
      const { writeWav } = require('./wav.js');
      const total = audioChunks.reduce((s, a) => s + a.length, 0);
      const all = new Float32Array(total);
      let off = 0;
      for (const a of audioChunks) { all.set(a, off); off += a.length; }
      const wavPath = path.join(dir, 'audio.wav');
      fs.writeFileSync(wavPath, writeWav(all, 16000));
    }
    return meeting;
  }

  listMeetings() {
    const out = [];
    let ids = [];
    try { ids = fs.readdirSync(this.meetingsDir); } catch (e) {}
    for (const id of ids) {
      try {
        const m = JSON.parse(fs.readFileSync(path.join(this.meetingsDir, id, 'meeting.json'), 'utf8'));
        out.push({ id: m.id, title: m.title, startedAt: m.startedAt, endedAt: m.endedAt, durationMs: m.durationMs, status: m.status, speakers: (m.speakers || []).map((s) => ({ id: s.id, name: s.name, color: s.color })), turnCount: (m.turns || []).length, summary: m.summary ? { abstract: m.summary.abstract, source: m.summary.source, actionCount: (m.summary.actionItems || []).length } : null, hasAudio: fs.existsSync(path.join(this.meetingsDir, id, 'audio.wav')) });
      } catch (e) { /* 跳过损坏条目 */ }
    }
    out.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
    return out;
  }

  getMeeting(id) {
    try { return JSON.parse(fs.readFileSync(this.meetingFile(id), 'utf8')); } catch (e) { return null; }
  }
  deleteMeeting(id) {
    const dir = this.meetingDir(id);
    const rootResolved = path.resolve(this.meetingsDir);
    if (!path.resolve(dir).startsWith(rootResolved + path.sep)) throw new Error('非法会议 id');
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }

  // ---------- 声纹库 ----------
  getVoices() {
    try { return JSON.parse(fs.readFileSync(this.voicesFile, 'utf8')); } catch (e) { return { speakers: [] }; }
  }
  saveVoices(data) { fs.writeFileSync(this.voicesFile, JSON.stringify(data, null, 2)); return data; }

  // 将某场会议的发言人登记到声纹库（重新计算质心：从会议 speakers 的成员段的 embedding 平均）
  registerVoice(meetingId, speakerId, name) {
    const m = this.getMeeting(meetingId);
    if (!m) return null;
    const sp = (m.speakers || []).find((s) => s.id === speakerId);
    if (!sp) return null;
    const db = this.getVoices();
    if (!sp.centroid) { return null; }
    const existing = db.speakers.find((x) => x.meetingId === meetingId && x.speakerId === speakerId);
    const rec = { id: existing ? existing.id : 'voice_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: (name || sp.name || '未命名').trim(), meetingId, speakerId, centroid: sp.centroid, weightMs: sp.weightMs || 1, color: sp.color, samples: (sp.segmentCount || sp.samples || 1), createdAt: existing ? existing.createdAt : new Date().toISOString(), updatedAt: new Date().toISOString() };
    if (existing) Object.assign(existing, rec); else db.speakers.push(rec);
    this.saveVoices(db);
    return rec;
  }
  removeVoice(id) {
    const db = this.getVoices();
    db.speakers = db.speakers.filter((v) => v.id !== id);
    this.saveVoices(db);
    return db.speakers;
  }
  renameVoice(id, name) {
    const db = this.getVoices();
    const v = db.speakers.find((x) => x.id === id);
    if (v) { v.name = (name || '').trim() || v.name; v.updatedAt = new Date().toISOString(); this.saveVoices(db); }
    return v;
  }
}

module.exports = { Storage, ensureDir };
