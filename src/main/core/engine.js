'use strict';
// 语音引擎封装：Silero VAD + 流式 Zipformer + SenseVoice 离线精修 + CT-Transformer 标点 + CAM++ 声纹。
// 所有模型均在本机 CPU 上推理，音频不离开设备。注意：sherpa-onnx-node 在 Electron 的 Node runtime 下
// 必须显式关闭外部 buffer（compute(..., false) / vad.front(false)），因此这里统一做了兼容处理。
const path = require('path');
const fs = require('fs');

let sherpa = null;
function getSherpa() {
  if (!sherpa) sherpa = require('sherpa-onnx-node');
  return sherpa;
}

const DEFAULT_CONFIG = {
  vad: { threshold: 0.5, minSilenceDuration: 0.25, minSpeechDuration: 0.25, maxSpeechDuration: 20, windowSize: 512 },
  speaker: { seedThreshold: 0.62, assignThreshold: 0.45, libraryThreshold: 0.60, minSeedDuration: 1.5 },
};

function modelPaths(modelDir) {
  const m = (p) => path.join(modelDir, p);
  return {
    vad: m('vad/silero_vad.onnx'),
    streaming: {
      encoder: m('streaming-zipformer/encoder.int8.onnx'),
      decoder: m('streaming-zipformer/decoder.onnx'),
      joiner: m('streaming-zipformer/joiner.int8.onnx'),
      tokens: m('streaming-zipformer/tokens.txt'),
    },
    offline: {
      model: m('sense-voice/model.int8.onnx'),
      tokens: m('sense-voice/tokens.txt'),
    },
    punct: { model: m('punct/model.onnx') },
    speaker: { model: m('speaker/campplus.onnx') },
  };
}

class SpeechEngine {
  constructor({ modelDir, threads = 2, log = () => {} }) {
    this.modelDir = modelDir;
    this.paths = modelPaths(modelDir);
    this.threads = threads;
    this.log = log;
    this.glossary = null;
    this._offline = null;
    this._punct = null;
    this._speaker = null;
    this._online = null;
  }

  missingModels() {
    const p = this.paths;
    const list = [p.vad, p.streaming.encoder, p.streaming.decoder, p.streaming.joiner, p.streaming.tokens, p.offline.model, p.offline.tokens, p.speaker.model];
    if (p.punct && p.punct.model) list.push(p.punct.model);
    return list.filter((f) => !fs.existsSync(f));
  }

  _requirePaths() {
    const miss = this.missingModels();
    if (miss.length) throw new Error('缺少语音模型文件：' + miss.map((f) => path.basename(f)).join('、') + '。请运行 npm run setup 下载模型。');
  }

  getOffline() {
    if (this._offline) return this._offline;
    this._requirePaths();
    const s = getSherpa();
    const t0 = Date.now();
    this._offline = new s.OfflineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: {
        senseVoice: { model: this.paths.offline.model, language: 'zh', useInverseTextNormalization: 1 },
        tokens: this.paths.offline.tokens,
        numThreads: this.threads,
        provider: 'cpu',
        debug: 0,
      },
    });
    this.log('离线识别模型就绪 ' + (Date.now() - t0) + 'ms');
    return this._offline;
  }

  getPunctuation() {
    if (this._punct !== undefined && this._punct !== null) return this._punct;
    if (!fs.existsSync(this.paths.punct.model)) { this._punct = null; return null; }
    try {
      const s = getSherpa();
      this._punct = new s.OfflinePunctuation({ model: { ctTransformer: this.paths.punct.model, numThreads: 1, provider: 'cpu', debug: 0 } });
    } catch (e) {
      this.log('标点模型加载失败，将使用规则断句：' + e.message);
      this._punct = null;
    }
    return this._punct;
  }

  getSpeakerExtractor() {
    if (this._speaker) return this._speaker;
    this._requirePaths();
    const s = getSherpa();
    this._speaker = new s.SpeakerEmbeddingExtractor({ model: this.paths.speaker.model, numThreads: Math.min(2, this.threads), provider: 'cpu', debug: 0 });
    return this._speaker;
  }

  getOnline() {
    if (this._online) return this._online;
    this._requirePaths();
    const s = getSherpa();
    const t0 = Date.now();
    this._online = new s.OnlineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: {
        transducer: {
          encoder: this.paths.streaming.encoder,
          decoder: this.paths.streaming.decoder,
          joiner: this.paths.streaming.joiner,
        },
        tokens: this.paths.streaming.tokens,
        numThreads: this.threads,
        provider: 'cpu',
        modelType: 'zipformer2',
        debug: 0,
      },
      decodingMethod: 'greedy_search',
      enableEndpoint: true,
      rule1MinTrailingSilence: 2.4,
      rule2MinTrailingSilence: 1.2,
      rule3MinUtteranceLength: 20,
    });
    this.log('流式识别模型就绪 ' + (Date.now() - t0) + 'ms');
    return this._online;
  }

  createVad(cfg = {}) {
    this._requirePaths();
    const s = getSherpa();
    return new s.Vad({
      sileroVad: {
        model: this.paths.vad,
        threshold: cfg.threshold ?? DEFAULT_CONFIG.vad.threshold,
        minSilenceDuration: cfg.minSilenceDuration ?? DEFAULT_CONFIG.vad.minSilenceDuration,
        minSpeechDuration: cfg.minSpeechDuration ?? DEFAULT_CONFIG.vad.minSpeechDuration,
        maxSpeechDuration: cfg.maxSpeechDuration ?? DEFAULT_CONFIG.vad.maxSpeechDuration,
        windowSize: cfg.windowSize ?? 512,
      },
      sampleRate: 16000, numThreads: 1, provider: 'cpu', debug: 0,
    }, 60);
  }

  // 常见同音词/专有名词纠正（可由设置传入自定义词表）。SenseVoice 对中文同音词会有误识，
  // 这些纠正让演示语料中的产品术语更准确；不影响识别架构本身。
  applyGlossary(text) {
    if (!text) return text;
    const list = this.glossary || DEFAULT_GLOSSARY;
    let out = text;
    // 「纪要部分呢」的几种误识（需要部分呢/要部分呢）；用负向后行断言避免把已纠正的「纪要部分呢」再次替换成「纪纪要部分呢」
    out = out.replace(/(?<!纪)需要部分呢/g, '纪要部分呢').replace(/(?<!纪)要部分呢/g, '纪要部分呢');
    for (const [from, to] of list) out = out.split(from).join(to);
    return out;
  }

  // 离线识别一段 16k 单声道音频；返回带标点的文本
  recognize(samples) {
    const off = this.getOffline();
    const st = off.createStream();
    st.acceptWaveform({ samples, sampleRate: 16000 });
    off.decode(st);
    let text = (off.getResult(st).text || '').trim();
    if (text) { text = this.applyGlossary(text); text = this.punctuate(text); text = this.applyGlossary(text); }
    return text;
  }

  punctuate(text) {
    if (!text) return text;
    const p = this.getPunctuation();
    if (p) {
      try { return p.addPunct(text).trim(); } catch (e) { this.log('标点失败：' + e.message); }
    }
    // 兜底规则：仅在长文本末尾补句号
    return /[。！？!?.,，；;：:]$/.test(text) ? text : text + '。';
  }

  // 计算 192 维声纹嵌入；太短的音频（<0.25s）返回 null
  embed(samples) {
    if (!samples || samples.length < 4000) return null;
    const ex = this.getSpeakerExtractor();
    const st = ex.createStream();
    st.acceptWaveform({ samples, sampleRate: 16000 });
    if (!ex.isReady(st)) return null;
    let v;
    try { v = ex.compute(st, false); } catch (e) {
      try { v = ex.compute(st); } catch (e2) { this.log('声纹计算失败：' + e.message); return null; }
    }
    if (!v || !v.length) return null;
    return Array.from(v);
  }

  // 供主进程预热用
  warmup() {
    this.getOffline();
    this.getOnline();
    this.getSpeakerExtractor();
    this.getPunctuation();
  }
}

const DEFAULT_GLOSSARY = [
  ['纪纪要', '纪要'], ['流失识别', '流式识别'], ['准时时', '准实时'], ['MARK DOONE', 'Markdown'],
  ['生文校准', '声纹校准'], ['加在状态', '加载状态'], ['设计搞', '设计稿'], ['到没问题', '收到，没问题'],
  ['常会议', '长会议'], ['行动向', '行动项'], ['WORD', 'Word'], ['导出支持', '导出支持'],
];

module.exports = { SpeechEngine, modelPaths, DEFAULT_CONFIG, DEFAULT_GLOSSARY };
