'use strict';
// 轻量 WAV 读写与重采样：避免依赖 sherpa-node 的 readWave（在 Electron runtime 下会受外部 buffer 限制）。

function parseWav(buffer) {
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('不是有效的 WAV 文件（缺少 RIFF/WAVE 头）');
  }
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= buffer.length) {
    const id = buffer.toString('ascii', pos, pos + 4);
    const size = buffer.readUInt32LE(pos + 4);
    const body = buffer.subarray(pos + 8, Math.min(buffer.length, pos + 8 + size));
    if (id === 'fmt ') {
      fmt = {
        format: body.readUInt16LE(0),
        channels: body.readUInt16LE(2),
        sampleRate: body.readUInt32LE(4),
        bitsPerSample: body.readUInt16LE(14),
      };
    } else if (id === 'data') {
      data = body;
    }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('WAV 文件缺少 fmt 或 data 块');
  let samples;
  const ch = fmt.channels;
  if (fmt.format === 1 && fmt.bitsPerSample === 16) {
    const frames = Math.floor(data.length / (2 * ch));
    samples = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      let s = 0;
      for (let c = 0; c < ch; c++) s += data.readInt16LE((i * ch + c) * 2);
      samples[i] = s / ch / 32768;
    }
  } else if (fmt.format === 1 && fmt.bitsPerSample === 8) {
    const frames = Math.floor(data.length / ch);
    samples = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      let s = 0;
      for (let c = 0; c < ch; c++) s += (data[i * ch + c] - 128) / 128;
      samples[i] = s / ch;
    }
  } else if (fmt.format === 3 && fmt.bitsPerSample === 32) {
    const frames = Math.floor(data.length / (4 * ch));
    samples = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      let s = 0;
      for (let c = 0; c < ch; c++) s += data.readFloatLE((i * ch + c) * 4);
      samples[i] = s / ch;
    }
  } else {
    throw new Error('暂不支持该 WAV 编码（format=' + fmt.format + ', bits=' + fmt.bitsPerSample + '）。请导入 16-bit PCM WAV，或使用系统已安装的 ffmpeg 转换为 WAV。');
  }
  let sr = fmt.sampleRate;
  if (sr !== 16000) {
    samples = resample(samples, sr, 16000);
    sr = 16000;
  }
  return { samples, sampleRate: sr, channels: fmt.channels, sourceSampleRate: fmt.sampleRate };
}

function resample(samples, fromRate, toRate) {
  if (fromRate === toRate) return Float32Array.from(samples);
  const ratio = fromRate / toRate;
  const outLen = Math.round(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = x - i0;
    out[i] = (samples[i0] || 0) * (1 - frac) + (samples[i1] || 0) * frac;
  }
  return out;
}

function writeWav(samples, sampleRate = 16000) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

module.exports = { parseWav, writeWav, resample };
