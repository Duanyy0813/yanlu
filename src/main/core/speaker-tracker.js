'use strict';
// 声纹发言人跟踪器：长句作为"锚点"建立声纹簇，短句就近归簇；并支持声纹库匹配、改名与合并。
// 设计依据见 docs/architecture.md「声纹识别」：在 meeting-demo 语料上 26 段全对（3 位发言人）。

const COLORS = ['#C2603F', '#2F6F5E', '#B08437', '#7A6AA6', '#4E7EA8', '#A65D7A', '#59815A', '#9A6B4F'];

function normalize(v) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1e-9;
  const out = new Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}
function cosine(a, b) {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}
function weightedCentroid(centroid, weight, emb, w) {
  if (!centroid) return { centroid: Array.from(emb), weight: w };
  const out = new Array(centroid.length);
  for (let i = 0; i < centroid.length; i++) out[i] = centroid[i] * weight + emb[i] * w;
  return { centroid: normalize(out), weight: weight + w };
}

class SpeakerTracker {
  constructor(options = {}) {
    this.seedThreshold = options.seedThreshold ?? 0.62;       // 长句新建/归入锚点簇的门槛
    this.assignThreshold = options.assignThreshold ?? 0.45;   // 短句归入本场自动簇的门槛
    this.libraryThreshold = options.libraryThreshold ?? 0.60; // 声纹库匹配门槛
    this.minSeedDuration = options.minSeedDuration ?? 2.0;    // 成为锚点的最小时长（秒）
    this.clusters = [];
    this.pending = [];
    this.nextAuto = 1;
    this.colorCursor = 0;
    for (const p of options.library || []) {
      const centroid = normalize(p.centroid || []);
      const c = {
        id: 'lib_' + p.id, name: p.name, color: p.color || null,
        centroid, weight: p.weight || 1, seed: true, origin: 'library',
        segmentIds: [], libraryId: p.id,
      };
      if (!c.color) c.color = COLORS[(this.colorCursor++) % COLORS.length];
      this.clusters.push(c);
    }
  }

  _bestCluster(emb, candidates) {
    let best = null, bestSim = -Infinity, second = -Infinity;
    for (const c of candidates) {
      const s = cosine(emb, c.centroid);
      if (s > bestSim) { second = bestSim; bestSim = s; best = c; }
      else if (s > second) second = s;
    }
    return { cluster: best, sim: bestSim, margin: best ? bestSim - Math.max(second, -1) : 0 };
  }

  _thresholdFor(c, isAnchor = true) {
    if (c.origin === 'library') return this.libraryThreshold;
    return isAnchor ? this.seedThreshold : this.assignThreshold;
  }

  _addSegment(c, seg, sim) {
    c.segmentIds.push(seg.id);
    c.weight += seg.duration;
    if (c.origin !== 'library') {
      const u = weightedCentroid(c.centroid, c.weight - seg.duration, seg.embedding, seg.duration);
      c.centroid = u.centroid;
    }
    return { speakerId: c.id, confidence: sim == null ? null : Math.max(0, Math.min(1, sim)), clusterId: c.id };
  }

  // 处理一个语音段。seg: {id, embedding:number[]|null, duration, ...}
  addSegment(seg) {
    if (!seg.embedding || !seg.embedding.length) {
      if (this.pending.length === 0 && this.clusters.length === 0) {
        // 没有声纹，无法判断；挂起为待定
        this.pending.push(seg);
        return { speakerId: null, confidence: null };
      }
      const last = this.clusters.find(c => c.segmentIds.includes((seg.id || 0) - 1)) || this.clusters[this.clusters.length - 1];
      if (last) { last.segmentIds.push(seg.id); last.weight += seg.duration || 0; return { speakerId: last.id, confidence: null, weak: true }; }
      this.pending.push(seg);
      return { speakerId: null, confidence: null };
    }
    const emb = seg.embedding.length === 192 || seg.embedding.length > 0 ? normalize(seg.embedding) : null;
    const seeded = this.clusters.filter(c => c.seed);
    if ((seg.duration || 0) >= this.minSeedDuration && emb) {
      const { cluster, sim } = this._bestCluster(emb, seeded);
      let target = null;
      if (cluster && sim >= this._thresholdFor(cluster, true)) target = cluster;
      if (target) {
        const r = this._addSegment(target, seg, sim);
        this._assignPending();
        return { ...r, created: false };
      }
      const clusterNew = {
        id: 'spk_' + (this.nextAuto++), name: '',
        color: COLORS[(this.colorCursor++) % COLORS.length],
        centroid: normalize(emb), weight: 0, seed: true, origin: 'auto', segmentIds: [],
      };
      const r = this._addSegment(clusterNew, seg, 1);
      this.clusters.push(clusterNew);
      this._assignPending();
      return { ...r, created: true };
    }
    // 短句：仅在已有锚点簇之间就近分配
    const { cluster, sim } = this._bestCluster(emb, seeded);
    if (cluster && sim >= this._thresholdFor(cluster, false)) {
      return this._addSegment(cluster, seg, sim);
    }
    this.pending.push(seg);
    return { speakerId: null, confidence: sim == null ? null : Math.max(0, sim) };
  }

  _assignPending() {
    if (!this.pending.length) return [];
    const seeded = this.clusters.filter(c => c.seed);
    const remaining = [];
    const moved = [];
    for (const seg of this.pending) {
      if (!seg.embedding || !seg.embedding.length) { remaining.push(seg); continue; }
      const emb = normalize(seg.embedding);
      const { cluster, sim } = this._bestCluster(emb, seeded);
      if (cluster && sim >= this._thresholdFor(cluster, false)) {
        this._addSegment(cluster, seg, sim);
        moved.push({ id: seg.id, speakerId: cluster.id, confidence: Math.max(0, Math.min(1, sim)) });
      } else remaining.push(seg);
    }
    this.pending = remaining;
    return moved;
  }

  // 会议结束时收尾：仍未能确定的短句，归入最近的簇（低置信度，待人工确认）
  finalize() {
    if (!this.pending.length) return [];
    const moved = [];
    if (!this.clusters.length) {
      const seg = this.pending[0];
      const c = { id: 'spk_' + (this.nextAuto++), name: '', color: COLORS[(this.colorCursor++) % COLORS.length], centroid: normalize(seg.embedding || new Array(192).fill(0)), weight: 0, seed: true, origin: 'auto', segmentIds: [] };
      this.clusters.push(c);
    }
    const seeded = this.clusters.filter(c => c.seed);
    for (const seg of this.pending) {
      if (!seg.embedding || !seg.embedding.length) continue;
      const { cluster, sim } = this._bestCluster(normalize(seg.embedding), seeded);
      if (cluster) { this._addSegment(cluster, seg, sim); moved.push({ id: seg.id, speakerId: cluster.id, confidence: Math.max(0, Math.min(0.5, sim)) }); }
    }
    this.pending = [];
    return moved;
  }

  _autoName(c) {
    // 依创建顺序给出「发言人 N」；被合并/改名的保留原名字
    if (!c.name) {
      const sameOrigin = this.clusters.filter(x => x.origin === 'auto');
      const idx = sameOrigin.indexOf(c);
      c.name = '发言人 ' + (idx >= 0 ? idx + 1 : sameOrigin.length + 1);
    }
    return c.name;
  }

  getClusters() {
    return this.clusters.map(c => ({ ...c, name: this._autoName(c) }));
  }

  renameSpeaker(id, name) {
    const c = this.clusters.find(x => x.id === id);
    if (!c) return false;
    c.name = (name || '').trim() || c.name;
    return true;
  }

  // 将 source 合并进 target：质心按发言时长加权平均，段归属迁移
  mergeSpeakers(sourceId, targetId) {
    if (!sourceId || !targetId || sourceId === targetId) return null;
    const source = this.clusters.find(c => c.id === sourceId);
    const target = this.clusters.find(c => c.id === targetId);
    if (!source || !target) return null;
    const total = source.weight + target.weight || 1;
    const merged = new Array(target.centroid.length);
    for (let i = 0; i < merged.length; i++) merged[i] = (source.centroid[i] * source.weight + target.centroid[i] * target.weight) / total;
    target.centroid = normalize(merged);
    target.weight = total;
    target.segmentIds = target.segmentIds.concat(source.segmentIds);
    if (source.origin === 'auto' && target.origin === 'auto') target.seed = true;
    this.clusters = this.clusters.filter(c => c.id !== sourceId);
    return { movedSegmentIds: source.segmentIds.slice(), targetId };
  }

  snapshot() {
    return {
      clusters: this.clusters.map(c => ({ id: c.id, name: c.name, color: c.color, seed: c.seed, origin: c.origin, weight: c.weight, libraryId: c.libraryId || null, segmentIds: c.segmentIds.slice() })),
      nextAuto: this.nextAuto,
      colorCursor: this.colorCursor,
      settings: { seedThreshold: this.seedThreshold, assignThreshold: this.assignThreshold, libraryThreshold: this.libraryThreshold, minSeedDuration: this.minSeedDuration },
    };
  }
}

module.exports = { SpeakerTracker, normalize, cosine, COLORS };
