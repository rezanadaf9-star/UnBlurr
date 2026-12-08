// Reads a Word (.docx) file into practice questions.
//
// How to write the document (any of these styles work, and bold, tables, lists and pictures are kept):
//   1. Question text...                       (or Q1.  /  Q.1  /  Question 1:  /  Word's automatic numbering)
//   (A) option    (B) option    (C) option    (D) option      (A. / a) / a. also work)
//   Answer: B
//   Explanation: why B is right (optional)
//
//   2. A written question with no options. Add (Subjective) if you like.
//   Answer: the model answer, as long as you need, with tables and pictures.
//
// Optional marks: [2 marks] at the end of a question line.
import { sanitize } from './ui/safe-html.js';

const RE_Q = /^\s*(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.):\-]\s*/i;
const RE_OPT = /^\s*\(?([A-Fa-f])\s*[.)]\s+/;
const RE_ANS = /^\s*(?:Correct\s+)?Ans(?:wer)?\s*[:.\-]\s*/i;
const RE_ANS2 = /^\s*Correct\s+(?:option|choice)\s*[:.\-]\s*/i;
const RE_EXP = /^\s*(?:Explanation|Solution|Sol|Hint|Reason)\s*[:.\-]\s*/i;
const RE_SUBJ = /[\[(]\s*(?:subjective|written|descriptive|long answer|short answer)\s*[\])]/i;
const RE_MARKS = /[\[(]\s*(\d+(?:\.\d+)?)\s*(?:marks?|m)\s*[\])]/i;
const LET = 'ABCDEF';

const tmpl = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
const textOf = el => (el.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const hasImg = html => /<img\b/i.test(html);

// Mammoth is loaded only when a file is chosen.
let mammothP;
export async function readDocx(file) {
  mammothP ||= import('https://esm.sh/mammoth@1.8.0');
  const m = await mammothP; const mammoth = m.default || m;
  const buf = await file.arrayBuffer();
  const res = await mammoth.convertToHtml({ arrayBuffer: buf }, {
    styleMap: ['u => u', 'strike => s', "p[style-name='Title'] => h1:fresh", "p[style-name='Heading 1'] => h2:fresh"],
    convertImage: mammoth.images.imgElement(img => img.read('base64').then(d => ({ src: `data:${img.contentType};base64,${d}` }))),
  });
  return { html: res.value, notes: (res.messages || []).filter(x => x.type === 'warning').map(x => x.message) };
}

// Flattens the document into lines: paragraphs, list items (with their list position) and whole tables.
function flatten(root) {
  const out = []; let listSeq = 0;
  const walk = (parent, depth) => {
    for (const n of parent.children) {
      const t = n.tagName;
      if (t === 'OL' || t === 'UL') {
        const listId = ++listSeq;
        [...n.children].forEach((li, i) => {
          const nested = [...li.children].filter(c => c.tagName === 'OL' || c.tagName === 'UL');
          const copy = li.cloneNode(true); copy.querySelectorAll(':scope > ol, :scope > ul').forEach(x => x.remove());
          out.push({ html: copy.innerHTML, text: textOf(copy), list: { id: listId, ordered: t === 'OL', idx: i + 1, size: n.children.length, depth } });
          nested.forEach(x => walk({ children: [x] }, depth + 1));
        });
      } else if (t === 'TABLE') out.push({ html: n.outerHTML, text: textOf(n), block: true });
      else if (t === 'DIV') walk(n, depth);
      else out.push({ html: n.innerHTML, text: textOf(n), tag: t });
    }
  };
  walk(root, 0);
  return out.filter(l => l.text || hasImg(l.html));
}

const stripPrefix = (html, re) => html.replace(new RegExp('^((?:\\s|<[^>]+>)*?)(?:' + re.source.replace(/^\^/, '').replace(/^\\s\*/, '\\s*') + ')', 'i'), '$1').replace(/<(strong|b|em|i|u|span)>\s*<\/\1>/gi, '').replace(/^(\s|&nbsp;)+/, '');
const para = l => (l.block ? l.html : l.tag && /^H\d$/.test(l.tag) ? `<p><strong>${l.html}</strong></p>` : `<p>${l.html}</p>`);

export function parseHtml(html) {
  const lines = flatten(tmpl(html));
  const qs = []; const warnings = [];
  let cur = null, state = 'none', last = 0;

  const start = (stemHtml, n) => { finish(); cur = { n, stem: [stemHtml], opts: [], ans: [], exp: [] }; state = 'q'; if (n) last = n; };
  const finish = () => {
    if (!cur) return;
    const c = cur; cur = null;
    let stem = c.stem.join('');
    const stemText = textOf(tmpl(stem));
    let forced = RE_SUBJ.test(stemText);
    stem = stem.replace(RE_SUBJ, '');
    let marks = null; const mm = stem.match(RE_MARKS); if (mm) { marks = +mm[1]; stem = stem.replace(RE_MARKS, ''); }
    stem = stem.replace(/<p>\s*<\/p>/g, '');
    const ansHtml = c.ans.join(''), ansText = textOf(tmpl(ansHtml));
    const q = { n: c.n, marks, question_html: stem, explanation_html: c.exp.join('') || null, warn: [] };
    if (c.opts.length >= 2 && !forced) {
      q.kind = 'mcq'; q.options_html = c.opts.map(o => o.join('<br>'));
      let ci = -1; const a = ansText.replace(/^\(?\s*/, '');
      const m = a.match(/^([A-Fa-f])(?![A-Za-z])/) || a.match(/^option\s*([A-Fa-f])\b/i);
      if (m) ci = LET.indexOf(m[1].toUpperCase());
      else if (/^[1-6]\b/.test(a)) ci = +a[0] - 1;
      else { const key = a.toLowerCase(); ci = c.opts.findIndex(o => textOf(tmpl(o.join(' '))).toLowerCase() === key); }
      if (ci < 0 || ci >= c.opts.length) { ci = -1; q.warn.push(ansText ? `The answer "${ansText.slice(0, 30)}" is not one of the options.` : 'No answer line found. Add "Answer: B".'); }
      q.correct_index = ci; q.answer_html = null;
    } else {
      q.kind = 'subjective'; q.options_html = null; q.correct_index = null; q.answer_html = ansHtml || null;
      if (c.opts.length === 1) q.warn.push('Only one option was found, so this is saved as a written question.');
      if (!ansHtml) q.warn.push('No model answer found. Students will not see an answer for this question.');
    }
    if (!textOf(tmpl(stem)) && !hasImg(stem)) { q.warn.push('The question text is empty.'); }
    qs.push(q);
  };

  const inlineOpts = text => {
    const parts = text.split(/(?:^|\s)\(?([A-Fa-f])\s*[.)]\s+/).filter(Boolean);
    const found = []; for (let i = 0; i + 1 < parts.length; i += 2) found.push([parts[i].toUpperCase(), parts[i + 1].trim()]);
    return found.length >= 2 && found.every(([l], i) => l === LET[i]) ? found.map(f => f[1]) : null;
  };

  const isOptLine = t => RE_OPT.test(t) || !!inlineOpts(t);
  // Does a numbered line really start a question? It must be followed (soon) by options or an Answer line.
  const looksLikeQuestion = i => {
    for (let j = i; j < Math.min(lines.length, i + 9); j++) {
      const t = lines[j].text;
      if (j > i && (RE_ANS.test(t) || RE_ANS2.test(t) || isOptLine(t) || (lines[j].list && lines[j].list.ordered && lines[j].list.depth > 0))) return true;
      if (j === i && inlineOpts(t.replace(RE_Q, ''))) return true;
      if (j > i && RE_Q.test(t)) return false;
    }
    return false;
  };
  // "Pick the metal. (a) Iron (b) Wood (c) Glass (d) Rubber" on one line
  const splitStemAndOptions = text => {
    const m = text.match(/\s\(?[Aa]\s*[.)]\s+\S/);
    if (!m) return null;
    const opts = inlineOpts(text.slice(m.index + 1)); if (!opts) return null;
    return { stem: text.slice(0, m.index).trim(), opts };
  };
  const esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], text = l.text;
    // 1. answer / explanation lines
    if (cur && (RE_ANS.test(text) || RE_ANS2.test(text))) { state = 'ans'; const h = stripPrefix(l.html, RE_ANS.test(text) ? RE_ANS : RE_ANS2); if (textOf(tmpl(h)) || hasImg(h)) cur.ans.push(para({ ...l, html: h })); continue; }
    if (cur && RE_EXP.test(text) && state !== 'q') { state = 'exp'; const h = stripPrefix(l.html, RE_EXP); if (textOf(tmpl(h)) || hasImg(h)) cur.exp.push(para({ ...l, html: h })); continue; }
    // 2. a new question
    const qm = !l.block && text.match(RE_Q);
    if (qm && !(l.list && !l.list.ordered)) {
      const n = +qm[1];
      const ok = !cur || state === 'none' ? true : (n === last + 1 || (n > last && n <= last + 5)) && looksLikeQuestion(i);
      if (ok || (last === 0 && looksLikeQuestion(i))) {
        const plain = !/<(strong|em|img|sup|sub|u)\b/i.test(l.html);
        const sp = plain ? splitStemAndOptions(text.replace(RE_Q, '')) : null;
        if (sp) { start('<p>' + esc(sp.stem) + '</p>', n); state = 'opts'; sp.opts.forEach(o => cur.opts.push([esc(o)])); }
        else start(para({ ...l, html: stripPrefix(l.html, RE_Q) }), n);
        continue;
      }
    }
    if (l.list && l.list.ordered) {
      if (cur && state === 'opts' && cur.optList === l.list.id) { cur.opts.push([l.html]); continue; }
      if (l.list.depth > 0 && cur && (state === 'q' || state === 'opts')) { state = 'opts'; cur.optList = l.list.id; cur.opts.push([l.html]); continue; }
      if (l.list.depth === 0 && cur && state === 'q' && l.list.size >= 2 && l.list.size <= 6) { state = 'opts'; cur.optList = l.list.id; cur.opts.push([l.html]); continue; }
      if (l.list.depth === 0 && (!cur || state === 'ans' || state === 'exp' || state === 'opts' || state === 'none')) {
        if (cur && state === 'exp' && !looksLikeQuestion(i + 1) && !(lines[i + 1] && lines[i + 1].list && lines[i + 1].list.ordered && lines[i + 1].list.id !== l.list.id)) { cur.exp.push(para(l)); continue; }
        start(para({ ...l }), 0); continue;
      }
    }
    // 3. options
    if (cur && (state === 'q' || state === 'opts') && !l.block) {
      const om = text.match(RE_OPT);
      if (om) {
        const inl = inlineOpts(text);
        if (inl && inl.length >= 2 && !/<(strong|em|img|sup|sub)/i.test(l.html)) { state = 'opts'; inl.forEach(o => cur.opts.push([esc(o)])); continue; }
        state = 'opts'; cur.opts.push([stripPrefix(l.html, RE_OPT)]); continue;
      }
      if (l.list && !l.list.ordered && state === 'opts') { cur.opts.push([l.html]); continue; }
    }
    // 4. everything else continues the current part
    if (!cur) continue;
    if (state === 'q') cur.stem.push(para(l));
    else if (state === 'opts') cur.opts[cur.opts.length - 1].push(l.html);
    else if (state === 'ans') cur.ans.push(para(l));
    else if (state === 'exp') cur.exp.push(para(l));
  }
  finish();
  if (!qs.length) warnings.push('No questions were found. Number each question (1.  Q1.  Question 1:) and put each option on its own line as (A) (B) (C) (D).');
  qs.forEach(q => {
    q.question_html = sanitize(q.question_html);
    if (q.options_html) q.options_html = q.options_html.map(sanitize);
    if (q.answer_html) q.answer_html = sanitize(q.answer_html);
    if (q.explanation_html) q.explanation_html = sanitize(q.explanation_html);
  });
  return { questions: qs, warnings };
}
