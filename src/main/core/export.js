'use strict';
// 导出：Markdown 与 Word（docx）。全部在本地生成，包含会议信息、摘要、要点、决议、行动项表、
// 待跟进与完整逐字稿（含时间戳与发言人），可直接发送给参会人。
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, BorderStyle, ShadingType, Footer, PageNumber, Header, VerticalAlign,
} = require('docx');

const BRAND = '2F6F5E';
const INK = '1F2A2A';
const MUTED = '6E7B78';

function pad2(n) { return String(n).padStart(2, '0'); }
function clock(ms) { const s = Math.max(0, Math.round((ms || 0) / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? h + ':' + pad2(m) + ':' + pad2(r) : pad2(m) + ':' + pad2(r); }
function dateCN(iso) { const d = iso ? new Date(iso) : new Date(); return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function speaker(meeting, id) { return (meeting.speakers || []).find((s) => s.id === id) || { name: '未知发言人', color: '#888888' }; }
function escapeMd(s) { return String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' '); }

function toMarkdown(meeting) {
  const m = meeting, sum = m.summary || {};
  const L = [];
  L.push('# ' + (m.title || '会议纪要'));
  L.push('');
  L.push('> **会议时间**：' + dateCN(m.startedAt) + '　|　**时长**：' + clock(m.durationMs) + '　|　**参会发言人**：' + (m.speakers || []).map((s) => s.name).join('、') + '　|　**记录工具**：言录');
  L.push('');
  L.push('## 摘要');
  L.push('');
  L.push(sum.abstract || '（暂无摘要）');
  L.push('');
  if ((sum.keyPoints || []).length) { L.push('## 要点'); L.push(''); for (const k of sum.keyPoints) L.push('- ' + k); L.push(''); }
  if ((sum.decisions || []).length) { L.push('## 决议'); L.push(''); for (const d of sum.decisions) L.push('- ' + d); L.push(''); }
  L.push('## 行动项');
  L.push('');
  if ((sum.actionItems || []).length) {
    L.push('| # | 行动项 | 负责人 | 截止时间 | 状态 |');
    L.push('|---|---|---|---|---|');
    sum.actionItems.forEach((a, i) => L.push('| ' + (i + 1) + ' | ' + escapeMd(a.task) + ' | ' + escapeMd(a.owner) + ' | ' + escapeMd(a.due || '—') + ' | ' + escapeMd(a.status || '待办') + ' |'));
  } else L.push('本次会议未提取到明确行动项。');
  L.push('');
  if ((sum.followUps || []).length) { L.push('## 待跟进'); L.push(''); for (const f of sum.followUps) L.push('- ' + f); L.push(''); }
  L.push('## 逐字稿');
  L.push('');
  let lastSpeaker = null;
  for (const t of m.turns || []) {
    const sp = speaker(m, t.speakerId);
    if (t.speakerId !== lastSpeaker) { L.push(''); L.push('**' + sp.name + '**'); L.push(''); lastSpeaker = t.speakerId; }
    L.push('\`' + clock(t.startMs) + '\` ' + (t.text || ''));
    L.push('');
  }
  L.push('---');
  L.push('');
  L.push('_本纪要由「言录」根据现场语音在本地转写与识别发言人后整理生成' + (sum.source === 'llm' ? '（云端大模型润色，仅发送文本）' : '（本地抽取式生成）') + '。_');
  L.push('');
  return L.join('\n');
}

// ---------- Word ----------
function run(text, opts = {}) { return new TextRun({ text: String(text == null ? '' : text), font: 'Microsoft YaHei', size: opts.size || 21, bold: opts.bold, color: opts.color || INK, italics: opts.italics }); }
function p(text, opts = {}) { return new Paragraph({ alignment: opts.align, spacing: { before: opts.before ?? 60, after: opts.after ?? 120, line: opts.line ?? 320 }, indent: opts.indent, border: opts.border, shading: opts.shading ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shading } : undefined, children: Array.isArray(text) ? text : [run(text, opts)] }); }
function heading(text, level) { return new Paragraph({ heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, spacing: { before: level === 1 ? 320 : 260, after: 140 }, children: [new TextRun({ text, font: 'Microsoft YaHei', bold: true, color: level === 1 ? BRAND : INK, size: level === 1 ? 30 : 25 })] }); }
function bullet(text) { return new Paragraph({ bullet: { level: 0 }, spacing: { after: 100, line: 300 }, children: [run(text, { color: INK })] }); }
function cell(text, opts = {}) { return new TableCell({ width: { size: opts.width || 1100, type: WidthType.DXA }, shading: opts.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill } : undefined, verticalAlign: VerticalAlign.CENTER, margins: { top: 90, bottom: 90, left: 130, right: 130 }, children: (Array.isArray(text) ? text : [text]).map((t) => new Paragraph({ spacing: { after: 0, line: 260 }, children: [run(t, { size: opts.size || 19, bold: opts.bold, color: opts.color || INK })] })) }); }
const thin = { style: BorderStyle.SINGLE, size: 2, color: 'D9D3C6' };
function border() { return { top: thin, bottom: thin, left: thin, right: thin, insideHorizontal: thin, insideVertical: thin }; }
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

async function buildDocx(meeting) {
  const m = meeting, sum = m.summary || {};
  const children = [];
  children.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: '言 录  ·  会 议 纪 要', font: 'Microsoft YaHei', size: 18, color: BRAND, characterSpacing: 60, bold: true })] }));
  children.push(new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: m.title || '会议纪要', font: 'Microsoft YaHei', size: 43, bold: true, color: INK })] }));
  children.push(new Paragraph({ spacing: { after: 30 }, children: [run(dateCN(m.startedAt) + '　·　' + clock(m.durationMs) + '　·　' + (m.speakers || []).length + ' 位发言人', { size: 18, color: MUTED })] }));
  children.push(p([], { after: 120, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: BRAND, space: 6 } } }));
  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER },
    rows: [new TableRow({ children: [cell('参会发言人', { width: 1300, bold: true, color: MUTED, size: 18 }), cell((m.speakers || []).map((s) => s.name).join('、'), { width: 5200, size: 19 }), cell('整理方式', { width: 1100, bold: true, color: MUTED, size: 18 }), cell(sum.source === 'llm' ? '云端大模型润色（仅发送文本）' : '本地抽取式整理', { width: 3600, size: 18, color: MUTED })] })] });
  children.push(metaTable);
  children.push(p([], { after: 60 }));
  children.push(heading('一、会议摘要', 1));
  children.push(p(sum.abstract || '（暂无摘要）', { size: 21, line: 340 }));
  if ((sum.keyPoints || []).length) { children.push(heading('二、要点', 1)); sum.keyPoints.forEach((k) => children.push(bullet(k))); }
  if ((sum.decisions || []).length) { children.push(heading('三、会议决议', 1)); sum.decisions.forEach((d) => children.push(bullet(d))); }
  children.push(heading('四、行动项', 1));
  if ((sum.actionItems || []).length) {
    const rows = [new TableRow({ tableHeader: true, children: [cell('#', { width: 520, bold: true, color: 'FFFFFF', fill: BRAND }), cell('行动项', { width: 5350, bold: true, color: 'FFFFFF', fill: BRAND }), cell('负责人', { width: 1350, bold: true, color: 'FFFFFF', fill: BRAND }), cell('截止时间', { width: 1300, bold: true, color: 'FFFFFF', fill: BRAND }), cell('状态', { width: 970, bold: true, color: 'FFFFFF', fill: BRAND })] })];
    sum.actionItems.forEach((a, i) => rows.push(new TableRow({ children: [cell(String(i + 1), { width: 520, color: MUTED }), cell(a.task, { width: 5350 }), cell(a.owner, { width: 1350, bold: true }), cell(a.due || '—', { width: 1300 }), cell(a.status || '待办', { width: 970, color: BRAND })] })));
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, columnWidths: [520, 5350, 1350, 1300, 970], borders: border(), rows }));
  } else children.push(p('本次会议未提取到明确行动项。', { color: MUTED }));
  if ((sum.followUps || []).length) { children.push(heading('五、待跟进', 1)); sum.followUps.forEach((f) => children.push(bullet(f))); }
  children.push(heading('六、会议逐字稿', 1));
  let last = null;
  for (const t of m.turns || []) {
    const sp = speaker(m, t.speakerId);
    if (t.speakerId !== last) {
      children.push(new Paragraph({ spacing: { before: 180, after: 60 }, children: [new TextRun({ text: '● ', font: 'Microsoft YaHei', size: 18, color: (sp.color || '#888888').replace('#', '') }), new TextRun({ text: sp.name, font: 'Microsoft YaHei', size: 21, bold: true, color: INK }), new TextRun({ text: '　' + clock(t.startMs), font: 'Consolas', size: 17, color: MUTED })] }));
      last = t.speakerId;
    }
    children.push(new Paragraph({ spacing: { after: 80, line: 310 }, indent: { left: 280 }, children: [new TextRun({ text: t.text || '', font: 'Microsoft YaHei', size: 20, color: INK })] }));
  }
  children.push(p([], { after: 60, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D9D3C6', space: 10 } } }));
  children.push(p('本纪要由「言录」根据现场语音在本地完成转写与声纹识别后整理生成；' + (sum.source === 'llm' ? '仅文本内容发送至所选大模型服务生成摘要，音频未上传。' : '摘要由本地规则抽取生成，未发送任何内容。'), { size: 16, color: MUTED }));

  const doc = new Document({
    creator: '言录 Yanlu', title: (m.title || '会议纪要'), description: '由言录生成的会议纪要',
    styles: { default: { document: { run: { font: 'Microsoft YaHei', size: 21, color: INK } } } },
    sections: [{
      properties: { page: { margin: { top: 1000, bottom: 1000, left: 1050, right: 1050 } } },
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: (m.title || '会议纪要') + '　·　言录', font: 'Microsoft YaHei', size: 16, color: MUTED })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '言录 · 本地转写，安全纪要　　', font: 'Microsoft YaHei', size: 15, color: MUTED }), new TextRun({ children: [PageNumber.CURRENT], font: 'Microsoft YaHei', size: 15, color: MUTED }), new TextRun({ text: ' / ', font: 'Microsoft YaHei', size: 15, color: MUTED }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Microsoft YaHei', size: 15, color: MUTED })] })] }) },
      children,
    }],
  });
  return await Packer.toBuffer(doc);
}

function safeFileName(s) { return String(s || '会议纪要').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '会议纪要'; }

module.exports = { toMarkdown, buildDocx, safeFileName, clock, dateCN };
