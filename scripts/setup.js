'use strict';
// 言录 · 模型准备脚本：校验 models 目录，缺什么下载什么（默认走 hf-mirror.com 镜像）。
// 用法：node scripts/setup.js [--check|--force]
// 也可手动下载后放到 models/ 下的对应相对路径（见 MODELS 列表）。
const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MODELS = path.join(ROOT, 'models');
const HF = 'https://hf-mirror.com/';
const ITEMS = [
  { file: 'vad/silero_vad.onnx', size: 639383, url: HF + 'onnx-community/silero-vad/resolve/main/onnx/model_int8.onnx', note: 'Silero VAD（语音活动检测）' },
  { file: 'streaming-zipformer/encoder.int8.onnx', size: 161141793, url: HF + 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/resolve/main/encoder.int8.onnx', note: '流式 Zipformer encoder' },
  { file: 'streaming-zipformer/decoder.onnx', size: 5165083, url: HF + 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/resolve/main/decoder.onnx', note: '流式 Zipformer decoder' },
  { file: 'streaming-zipformer/joiner.int8.onnx', size: 1033416, url: HF + 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/resolve/main/joiner.int8.onnx', note: '流式 Zipformer joiner' },
  { file: 'streaming-zipformer/tokens.txt', size: 20628, url: HF + 'csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/resolve/main/tokens.txt', note: '流式 Zipformer 词表' },
  { file: 'sense-voice/model.int8.onnx', size: 237115547, url: HF + 'csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09/resolve/main/model.int8.onnx', note: 'SenseVoice 离线精修模型' },
  { file: 'sense-voice/tokens.txt', size: 315894, url: HF + 'csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09/resolve/main/tokens.txt', note: 'SenseVoice 词表' },
  { file: 'speaker/campplus.onnx', size: 28281165, url: HF + 'csukuangfj/speaker-embedding-models/resolve/main/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx', note: 'CAM++ 声纹模型' },
  { file: 'punct/model.onnx', size: 294372519, url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/punctuation-models/sherpa-onnx-punct-ct-transformer-zh-en-vocab272727-2024-04-12-int8.tar.bz2', note: 'CT-Transformer 标点模型（tar.bz2 内）', tar: true },
  { file: 'punct/tokens.json', size: 4207480, url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/punctuation-models/sherpa-onnx-punct-ct-transformer-zh-en-vocab272727-2024-04-12-int8.tar.bz2', note: '标点模型词表（tar.bz2 内）', tar: true },
];

function existsNonEmpty(p) { try { return fs.statSync(p).size > 0; } catch (e) { return false; } }
function missing() { return ITEMS.filter((it) => !existsNonEmpty(path.join(MODELS, it.file))); }

function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 30000, headers: { 'user-agent': 'Mozilla/5.0 yanlu-setup' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 8) {
        res.resume(); return resolve(download(new URL(res.headers.location, url).toString(), dest, redirects + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' ' + url)); }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const tmp = dest + '.part';
      const ws = fs.createWriteStream(tmp);
      let got = 0, last = Date.now();
      res.on('data', (c) => { got += c.length; if (Date.now() - last > 8000) { last = Date.now(); console.log('  ' + path.basename(dest) + ' ' + (got / 1048576).toFixed(1) + '/' + (total / 1048576).toFixed(1) + ' MB'); } });
      res.pipe(ws);
      ws.on('finish', () => ws.close(() => {
        if (total && got !== total) return reject(new Error('文件不完整 ' + got + '/' + total));
        fs.renameSync(tmp, dest); resolve(dest);
      }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('下载超时')));
    req.on('error', reject);
  });
}

async function main() {
  const args = process.argv.slice(2);
  const miss = missing();
  console.log('言录 · 模型检查：' + (ITEMS.length - miss.length) + '/' + ITEMS.length + ' 文件就绪（目录：' + MODELS + '）');
  if (args.includes('--check') || !miss.length) { if (args.includes('--check') && miss.length) process.exitCode = 1; return; }
  console.log('缺少 ' + miss.length + ' 个文件：' + miss.map((m) => m.file).join('、'));
  console.log('将使用 hf-mirror.com 镜像 / GitHub Releases 下载，总量约 740 MB。');
  for (const it of miss) {
    console.log('↓ ' + it.note + ' → models/' + it.file);
    const dest = path.join(MODELS, it.file);
    if (it.tar) {
      // 标点模型与词表在同一个 tar.bz2 里：下载到临时文件后由系统 tar 解压
      const tgz = path.join(MODELS, 'punct', '_punct.tar.bz2');
      if (!existsNonEmpty(tgz)) await download(it.url, tgz);
      const { spawnSync } = require('child_process');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const r = spawnSync('tar', ['-xjf', tgz, '-C', path.join(MODELS, 'punct'), '--strip-components=2'], { stdio: 'inherit' });
      if (r.status !== 0) { console.error('解压失败，请手动解压 ' + tgz); process.exitCode = 1; return; }
    } else {
      await download(it.url, dest);
    }
    console.log('✓ ' + it.file);
  }
  const left = missing();
  console.log(left.length ? '仍有缺失：' + left.map((x) => x.file).join('、') : '全部模型就绪。运行 npm start 启动言录。');
  if (left.length) process.exitCode = 1;
}
main().catch((e) => { console.error('setup 失败：' + e.message); process.exitCode = 1; });
