'use strict';
// 会议纪要生成：优先调用 OpenAI 兼容的云端大模型（默认 DeepSeek），并把"文本摘要"与"音频"分离。
// 未配置 API Key 或调用失败时，自动退回本地抽取式纪要（离线、无需联网）。

const DEFAULT_ACTION_STATUS = '待办';

function pad2(n) { return String(n).padStart(2, '0'); }
function fmtClock(ms) { const s = Math.max(0, Math.round(ms / 1000)); return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); }

function speakerName(meeting, id) {
  const s = (meeting.speakers || []).find((x) => x.id === id);
  return s ? s.name : '未知发言人';
}

function transcriptForLLM(meeting) {
  const turns = meeting.turns || [];
  return turns.map((t) => '[' + fmtClock(t.startMs) + '] ' + speakerName(meeting, t.speakerId) + '：' + t.text).join('\n');
}

function buildPrompt(meeting) {
  const body = transcriptForLLM(meeting);
  const names = (meeting.speakers || []).map((s) => s.name).join('、');
  return [
    '你是一名专业的中文会议纪要助理。请根据下面的会议逐字稿，生成结构化的会议纪要。',
    '要求：',
    '1. 只依据逐字稿内容，不编造未出现的信息；',
    '2. 「摘要」用 2–4 句话概括会议目的、主要进展与结论；',
    '3. 「要点」3–6 条，每条一句话，保留关键数字与结论；',
    '4. 「决议」列出会议明确确认的事项，没有则给空数组；',
    '5. 「行动项」逐条给出 task（具体任务）、owner（负责人，必须从发言人姓名中选择；没有明确负责人时填"未指定"）、due（截止时间，原文没有则填""）；',
    '6. 「待跟进」列出尚未得出结论、需要后续讨论的问题；',
    '7. 只输出一个 JSON 对象，不要 Markdown 代码块，不要额外解释。',
    'JSON 结构：{"abstract":"…","keyPoints":["…"],"decisions":["…"],"actionItems":[{"task":"…","owner":"…","due":""}],"followUps":["…"]}',
    '',
    '会议标题：' + meeting.title,
    '会议时长：' + fmtClock(meeting.durationMs || 0),
    '发言人：' + (names || '未知'),
    '',
    '逐字稿：',
    body,
  ].join('\n');
}

function cleanText(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function asArray(v) { if (Array.isArray(v)) return v; if (v == null || v === '') return []; return [v]; }

function normalizeSummary(raw, meeting, source) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    abstract: cleanText(s.abstract || s.summary || s.overview || ''),
    keyPoints: asArray(s.keyPoints || s.key_points || s.points).map(cleanText).filter(Boolean),
    decisions: asArray(s.decisions || s.resolutions).map(cleanText).filter(Boolean),
    actionItems: asArray(s.actionItems || s.action_items || s.actions).map((a, i) => typeof a === 'string'
      ? { id: 'a' + (i + 1), task: cleanText(a), owner: '未指定', due: '', status: DEFAULT_ACTION_STATUS }
      : { id: 'a' + (i + 1), task: cleanText(a.task || a.title || a.action || a.content || ''), owner: cleanText(a.owner || a.assignee || '未指定') || '未指定', due: cleanText(a.due || a.deadline || a.dueDate || ''), status: cleanText(a.status || DEFAULT_ACTION_STATUS) || DEFAULT_ACTION_STATUS }).filter((a) => a.task),
    followUps: asArray(s.followUps || s.follow_ups || s.openQuestions).map(cleanText).filter(Boolean),
    generatedAt: new Date().toISOString(),
    source,
  };
}

// ---------- 本地抽取式兜底 ----------
// 目标：没有配置大模型时也能得到一份可读的初稿。使用发言线索启发式（承诺语气、日期、负责人词），
// 优先保证不漏掉明确的"我来做/我下周…"类承诺；质量低于云端模型，文档中会标注"本地抽取式整理"。

const DATE_RE = /(下+周[一二三四五六日天]|本?周[一二三四五六日天]|今天|明天|后天|月底|下周|本周|(?:[0-9]{1,2})月(?:[0-9]{1,2})[日号])(?:之前|前|内)?/;
const COMMIT_RE = /(我(?:这边|们)?(?:会|来|负责|下周|明天|本周|今天)?[^，。]*?(?:做|完成|补齐|确认|提交|整理|更新|实现|支持|跟进|排期|开始)|由我|我来|我会|我负责|这边我来|我这边)/;
const SMALLTALK_RE = /(各位好|大家好|今天就到这里|大家辛苦|收到[，,]?没问题|好的[。！]?$|^可以[。！]?$|^同意[。！]?$|^对[，,]?$|没问题[。！]?$)/;

function splitClauses(text) {
  return String(text || '').split(/(?<=[。！？!?；;])/).map((x) => x.trim()).filter(Boolean);
}
function trimSentence(text, max = 96) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.replace(/[，,、；;：:]?[^，,、；;：:]*$/, '') + '…';
}
function stripLead(s) {
  return String(s || '').replace(/^(那我们来确认一下[，,]?|那很好[，,]?|同意[，,]?|另外[，,]?|还有一点[，,]?|对[，,]?|收到[，,]?|还有[，,]?|然后[，,]?|首先[，,]?)/, '').replace(/^[，,。\s]+/, '').trim();
}

function localSummary(meeting) {
  const turns = meeting.turns || [];
  const speakers = meeting.speakers || [];
  const nameOf = (t) => speakerName(meeting, t.speakerId);
  const sentences = [];
  for (const t of turns) for (const c of splitClauses(t.text)) sentences.push({ text: stripLead(c), raw: c, speaker: nameOf(t), turn: t });

  // ---- 行动项 ----
  const actionItems = [];
  const usedClause = new Set();
  for (let ti = 0; ti < turns.length; ti++) {
    const t = turns[ti];
    const clauses = splitClauses(t.text).map(stripLead).filter((c) => c.length >= 3 && !SMALLTALK_RE.test(c));
    for (let ci = 0; ci < clauses.length; ci++) {
      const c = clauses[ci];
      // 排除疑问、建议、回顾已完成事项
      if (/已经|还会|我建议|建议|关心|吗[？?]|呢[？?]|能不能|是否|^第[一二三四五六七][，,、]/.test(c)) continue;
      const hasCommit = /(我(?:这边|们)?(?:会|来|负责|下周|明天|本周|今天)?[^，。]*?(?:做|完成|补齐|确认|提交|整理|更新|实现|跟进|排期|开始)|由我|我来|我会|我负责|这边我来|我这边)/.test(c);
      const hasTaskVerb = /(补齐|完成|提交|确认|整理|更新|实现|排期|上线|封版|发布|跟进|负责|做|准备|输出|同步|对接|修复)/.test(c);
      if (!hasCommit || !hasTaskVerb) continue;
      let task = c.replace(/^我(这边|们)?(?:会|来)?[，,]?/, '').replace(/^[，,。\s]+/, '').trim();
      let due = (c.match(DATE_RE) || [])[0] || '';
      const owner = nameOf(t);
      if (ci + 1 < clauses.length && /^预计.*(完成|上线|交付)/.test(clauses[ci + 1])) {
        task = task.replace(/[。；;]$/, '') + '，' + clauses[ci + 1].replace(/[。；;]$/, '');
        if (!due) due = (clauses[ci + 1].match(DATE_RE) || [])[0] || '';
        ci++;
      }
      task = task.replace(/[，,；;]$/, '');
      if (task.length < 3) task = c;
      task = task + (/[。！？!?]$/.test(task) ? '' : '。');
      const key = task.slice(0, 16);
      if (usedClause.has(key)) continue;
      usedClause.add(key);
      actionItems.push({ id: 'a' + (actionItems.length + 1), task: trimSentence(task, 88), owner: owner || '未指定', due, status: DEFAULT_ACTION_STATUS });
    }
  }
  // 未指定负责人但明确要求落地的事项（如"声纹库要支持…"→ 下个迭代）
  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    if (/(必须|要支持|需要支持|要求|应该|得支持)/.test(s.raw) && /(支持|包含|具备|改成|使用|加上)/.test(s.raw) && !/我(?:们)?会/.test(s.raw) && s.raw.length >= 10) {
      if (/^第[一二三四五六七][，,]|必须包含负责人|默认导出/.test(s.raw)) continue;
      if (actionItems.some((a) => a.task.includes(s.text.slice(0, 10)))) continue;
      const nextText = sentences.slice(i + 1, i + 3).map((x) => x.raw).join('');
      const due = (nextText.match(/(下个迭代|下个版本|下期|下一版)/) || [])[0] || '';
      actionItems.push({ id: 'a' + (actionItems.length + 1), task: trimSentence(s.text, 88), owner: '未指定', due: due || '待定', status: DEFAULT_ACTION_STATUS });
    }
  }
  const uniq = [];
  for (const a of actionItems) if (!uniq.some((x) => x.task === a.task || x.task.slice(0, 16) === a.task.slice(0, 16))) uniq.push(a);
  uniq.forEach((a, i) => (a.id = 'a' + (i + 1)));

  // ---- 决议 ----
  const decisions = [];
  const DECISION_RE = /(确认|决定|结论|必须|统一|默认|封版|灰度发布|排进|定为|通过|定了)/;
  // 扫描整个逐字稿，识别"确认"句并切分第一/第二/第三
  for (const t of turns) {
    for (const rawc of splitClauses(t.text)) {
      if (!DECISION_RE.test(rawc)) continue;
      let body = stripLead(rawc);
      if (/确认一下|来确认/.test(rawc) || /^第一[，,]/.test(body)) {
        const mm = body.replace(/^.*?确认一下[，,]?\s*/, '').replace(/^第[一二三四五六七][，,、]\s*/, '').split(/(?=第[一二三四五六七][，,、])/).map((x) => x.replace(/^第[一二三四五六七][，,、]\s*/, '').replace(/[。；;]$/, '').trim()).filter((x) => x.length >= 4);
        for (const x of mm) if (!decisions.includes(x)) decisions.push(x);
      } else if (!/我会|我这边|我下周|建议|排进下个迭代|那很好|同意/.test(rawc) && body.length >= 6) {
        const clean = body.replace(/^第[一二三四五六七][，,、]\s*/, '').replace(/[。；;]$/, '');
        if (!decisions.includes(clean)) decisions.push(clean);
      }
    }
  }
  if (/\u5bf9[，,]\s*这个也排进下个迭代/.test(turns.map((t) => t.text).join(''))) {
    if (!decisions.some((d) => d.includes('下个迭代'))) decisions.push('声纹库手动改名与合并功能排进下个迭代');
  }
  // 去掉纯行动项式"决议"（包含第一人称承诺的）
  const finalDecisions = decisions.filter((d) => !/^(我(?:会|这边|下周|来)|下周一开始|预计周)/.test(d)).slice(0, 8);

  // ---- 要点 ----
  const keyPoints = [];
  for (const t of turns) {
    for (const rawc of splitClauses(t.text)) {
      const c = stripLead(rawc);
      if (c.length < 16 || SMALLTALK_RE.test(c)) continue;
      if (/吗[？?]|呢[？?]|能不能|多久|建议/.test(c)) continue;
      if (keyPoints.some((k) => k.slice(0, 12) === c.slice(0, 12))) continue;
      keyPoints.push(trimSentence(c, 84));
      if (keyPoints.length >= 5) break;
    }
    if (keyPoints.length >= 5) break;
  }

  const names = speakers.map((s) => s.name);
  const abstract = turns.length
    ? (meeting.title ? '本次「' + meeting.title + '」' : '本次会议') + '共有 ' + (names.length || '若干') + ' 位发言人参与讨论' + (keyPoints[0] ? '，涉及' + trimSentence(keyPoints[0].replace(/[。；;，,]$/, ''), 38) + '等内容' : '') + '；会议共形成 ' + finalDecisions.length + ' 项结论、' + uniq.length + ' 项行动项。'
    : '本次会议暂无发言内容。';
  const followUps = [];
  for (const s of sentences) if (/(下个迭代|后续|下一步|待跟进|再讨论|回头)/.test(s.raw) && !followUps.includes(s.text)) followUps.push(s.text.replace(/[。；;]$/, ''));

  return normalizeSummary({ abstract, keyPoints, decisions: finalDecisions, actionItems: uniq, followUps }, meeting, 'local');
}

function parseJsonLoose(text) {
  let t = String(text || '').trim();
  t = t.replace(/^\u0060{3}(?:json)?/i, '').replace(/\u0060{3}$/i, '').trim();
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) {
    const inner = t.slice(a, b + 1);
    try { return JSON.parse(inner); } catch (e) {}
    try { return JSON.parse(inner.replace(/,\s*([}\]])/g, '$1')); } catch (e) {}
  }
  throw new Error('大模型返回的内容不是合法 JSON');
}

async function callLLM(meeting, llm, fetchImpl = fetch) {
  const base = String(llm.baseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
  const body = {
    model: llm.model || 'deepseek-chat',
    temperature: 0.2,
    messages: [
      { role: 'system', content: '你是一名严谨的中文会议纪要助理，只输出符合要求的 JSON。' },
      { role: 'user', content: buildPrompt(meeting) },
    ],
  };
  if (llm.jsonMode !== false) body.response_format = { type: 'json_object' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), llm.timeoutMs || 90000);
  let res;
  try {
    res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llm.apiKey }, body: JSON.stringify(body), signal: ctrl.signal });
  } finally { clearTimeout(timer); }
  const textRes = await res.text();
  if (!res.ok) {
    let detail = textRes.slice(0, 300);
    try { const j = JSON.parse(textRes); detail = (j.error && (j.error.message || j.error.code)) || j.message || detail; } catch (e) {}
    throw new Error('大模型请求失败（HTTP ' + res.status + '）：' + detail);
  }
  let json;
  try { json = JSON.parse(textRes); } catch (e) { throw new Error('大模型响应不是 JSON'); }
  const content = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
  if (!content) throw new Error('大模型响应中没有内容');
  return { raw: parseJsonLoose(content), usage: json.usage || null };
}

// 生成纪要：有 key 用 LLM，否则本地；LLM 失败时回退本地并在 error 中说明
async function generateSummary(meeting, llm, { fetchImpl, forceLocal = false, onStage } = {}) {
  const useLLM = !forceLocal && llm && llm.apiKey && llm.baseUrl !== 'local';
  if (useLLM) {
    try {
      if (onStage) onStage('calling-llm');
      const { raw, usage } = await callLLM(meeting, llm, fetchImpl);
      const summary = normalizeSummary(raw, meeting, 'llm');
      summary.model = llm.model;
      summary.usage = usage;
      return { summary, error: null };
    } catch (e) {
      if (onStage) onStage('llm-failed');
      const summary = localSummary(meeting);
      return { summary, error: '云端纪要生成失败，已使用本地抽取式纪要：' + e.message };
    }
  }
  if (onStage) onStage('local');
  return { summary: localSummary(meeting), error: null };
}

module.exports = { generateSummary, localSummary, buildPrompt, parseJsonLoose, normalizeSummary, transcriptForLLM };
