// Admin / teacher quiz builder.
//   1. Quiz details (batch, title, time, open/close, marks, negative marks)
//   2. Questions: type them one by one, or upload an Excel / CSV file
//   3. "Create quiz" saves everything in one safe step (create_quiz in the database)
//
// Excel / CSV columns:  A Question | B Option A | C Option B | D Option C | E Option D | F Correct option | G Explanation
// Optional extra columns: H Question (Hindi) | I-L Options A-D (Hindi) | M Topic
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { emptyState } from './ui/components.js';
import { date } from './ui/format.js';

const LETTERS = 'ABCD';
const TEMPLATE_XLSX = '../assets/templates/unblurr-quiz-template.xlsx';
const TEMPLATE_CSV = '../assets/templates/unblurr-quiz-template.csv';
const num = n => (Number.isInteger(+n) ? String(+n) : (+n).toFixed(2).replace(/0$/, ''));
const iso = x => (x ? new Date(x).toISOString() : null);

// Reads one spreadsheet row into a question, or explains what is wrong with it.
export function parseRow(r, n) {
  const c = k => String(r[k] ?? '').trim();
  const question = c(0);
  if (!question) return { skip: true };                                   // a fully empty row is ignored
  const options = [1, 2, 3, 4].map(c);
  while (options.length > 2 && !options[options.length - 1]) options.pop();   // allow 2 or 3 option questions
  if (options.some(o => !o)) return { error: `Row ${n}: an option in the middle is empty.` };
  const raw = c(5).toUpperCase().replace(/^OPTION\s*/, '').replace(/[.)]$/, '');
  let correct = LETTERS.indexOf(raw);
  if (raw.length !== 1 || correct < 0) correct = '1234'.indexOf(raw) >= 0 && raw.length === 1 ? '1234'.indexOf(raw) : options.findIndex(o => o.toUpperCase() === raw);
  if (correct < 0 || correct >= options.length) return { error: `Row ${n}: the correct option "${c(5) || 'empty'}" must be A, B, C or D.` };
  const q = { question, options, correct_index: correct, explanation: c(6) || null, topic: c(12) || null };
  const hiQ = c(7), hiOpts = [8, 9, 10, 11].slice(0, options.length).map(c);
  if (hiQ && hiOpts.every(Boolean)) { q.question_hi = hiQ; q.options_hi = hiOpts; }
  return { q };
}


// A small picture of the sheet the admin should upload: columns A to G.
function sheetPreview() {
  const head = ['Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Explanation'];
  const row = ['What is the SI unit of force?', 'Joule', 'Newton', 'Watt', 'Pascal', 'B', 'Force is measured in newtons.'];
  return el('div', { class: 'qb-sheet', role: 'img', 'aria-label': 'Sheet layout: A question, B to E options, F correct option, G explanation' },
    el('table', {}, el('thead', {}, el('tr', {}, ...head.map((_, i) => el('th', {}, 'ABCDEFG'[i])))),
      el('tbody', {}, el('tr', {}, ...head.map(t => el('td', { class: 'hd' }, t))), el('tr', {}, ...row.map(t => el('td', {}, t))))));
}

async function readSheet(file) {
  const mod = await import('https://esm.sh/xlsx@0.18.5');
  const X = mod.default || mod;
  const wb = /\.csv$/i.test(file.name) ? X.read(await file.text(), { type: 'string' }) : X.read(await file.arrayBuffer(), { type: 'array' });
  return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
}


function dropZone(fileIn) {
  const z = el('label', { class: 'qb-drop' }, icon('file'), el('span', {}, 'Choose an Excel or CSV file'), el('small', { class: 'qb-hint' }, 'or drag and drop it here'), fileIn);
  ['dragenter', 'dragover'].forEach(t => z.addEventListener(t, e => { e.preventDefault(); z.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => z.addEventListener(t, e => { e.preventDefault(); z.classList.remove('over'); }));
  z.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) { fileIn.files = e.dataTransfer.files; fileIn.dispatchEvent(new Event('change')); } });
  return z;
}

export function createQuizBuilder({ supabase, say, batchOptions }) {
  const q = t => supabase.from(t);

  async function render() {
    const questions = [];
    let editing = null;
    const root = el('div', { class: 'qb' });

    /* ---- 1. details ---- */
    const batchSel = el('select', { name: 'batch', required: true });
    for (const [id, name] of await batchOptions()) batchSel.append(new Option(name, id));
    const f = {
      title: el('input', { name: 'title', required: true, maxlength: 120, placeholder: 'Weekly Science Quiz Class 10' }),
      instructions: el('textarea', { name: 'instructions', rows: 3, maxlength: 2000, placeholder: 'One instruction per line (optional)' }),
      duration: el('input', { name: 'duration', type: 'number', min: 1, max: 600, value: 30, required: true }),
      opens: el('input', { name: 'opens', type: 'datetime-local' }), closes: el('input', { name: 'closes', type: 'datetime-local' }),
      pos: el('input', { name: 'pos', type: 'number', min: 0.25, step: 0.25, value: 1, required: true }),
      neg: el('input', { name: 'neg', type: 'number', min: 0, step: 0.25, value: 0, required: true })
    };
    const L = (t, input, hint) => el('label', {}, t, input, hint ? el('small', { class: 'qb-hint' }, hint) : false);
    const details = el('section', { class: 'card qb-card' }, el('h2', {}, 'Quiz details'),
      el('div', { class: 'qb-grid' }, L('Batch', batchSel), L('Quiz title', f.title), L('Time allowed (minutes)', f.duration),
        L('Marks for a right answer', f.pos), L('Marks taken off for a wrong answer', f.neg, 'Use 0 for no negative marking. Example: 0.25'),
        L('Opens at', f.opens, 'Leave empty to open right away'), L('Closes at', f.closes, 'Leave empty for no closing time')),
      L('Instructions for students', f.instructions));

    /* ---- 2a. manual question ---- */
    const m = { question: el('textarea', { rows: 2, maxlength: 1000, placeholder: 'Type the question' }), correct: el('select', {}, ...LETTERS.split('').map(l => new Option('Option ' + l, l))),
      explanation: el('textarea', { rows: 2, maxlength: 3000, placeholder: 'Why is this the right answer? (optional)' }), topic: el('input', { maxlength: 60, placeholder: 'Topic (optional)' }),
      opts: LETTERS.split('').map(l => el('input', { maxlength: 300, placeholder: 'Option ' + l })), hiQ: el('textarea', { rows: 2, maxlength: 1000, lang: 'hi', placeholder: 'प्रश्न (हिंदी)' }),
      hiOpts: LETTERS.split('').map(l => el('input', { maxlength: 300, lang: 'hi', placeholder: 'विकल्प ' + l })) };
    const addBtn = el('button', { class: 'ub-btn primary', type: 'button' }, icon('check'), 'Add question');
    const manual = el('div', { class: 'qb-pane' }, L('Question', m.question), el('div', { class: 'qb-grid' }, ...m.opts.map((o, i) => L('Option ' + LETTERS[i], o))),
      el('div', { class: 'qb-grid' }, L('Correct option', m.correct), L('Topic', m.topic)), L('Explanation', m.explanation),
      el('details', { class: 'qb-hi' }, el('summary', {}, 'Add Hindi version (optional)'), L('Question in Hindi', m.hiQ), el('div', { class: 'qb-grid' }, ...m.hiOpts.map((o, i) => L('Option ' + LETTERS[i] + ' in Hindi', o)))),
      addBtn);
    const clearManual = () => { [m.question, m.explanation, m.topic, m.hiQ, ...m.opts, ...m.hiOpts].forEach(i => { i.value = ''; }); m.correct.value = 'A'; };
    addBtn.addEventListener('click', () => {
      const opts = m.opts.map(o => o.value.trim());
      while (opts.length > 2 && !opts[opts.length - 1]) opts.pop();
      const correct = LETTERS.indexOf(m.correct.value);
      if (!m.question.value.trim()) return say('Type the question.');
      if (opts.some(o => !o)) return say('Fill the options in order. At least two options are needed.');
      if (correct >= opts.length) return say('The correct option is empty.');
      const item = { question: m.question.value.trim(), options: opts, correct_index: correct, explanation: m.explanation.value.trim() || null, topic: m.topic.value.trim() || null };
      const hi = m.hiOpts.slice(0, opts.length).map(o => o.value.trim());
      if (m.hiQ.value.trim() && hi.every(Boolean)) { item.question_hi = m.hiQ.value.trim(); item.options_hi = hi; }
      say(''); questions.splice(editing ?? questions.length, 0, item); editing = null; addBtn.lastChild.textContent = 'Add question'; clearManual(); drawList();
    });

    /* ---- 2b. upload ---- */
    const problems = el('ul', { class: 'qb-errors' });
    const fileIn = el('input', { type: 'file', accept: '.xlsx,.xls,.csv', 'aria-label': 'Quiz file' });
    fileIn.addEventListener('change', async () => {
      const file = fileIn.files[0]; if (!file) return;
      problems.replaceChildren(); say('Reading your file\u2026');
      try {
        const sheet = await readSheet(file);
        const start = /question/i.test(String(sheet[0]?.[0] ?? '')) ? 1 : 0;
        let added = 0; const errs = [];
        for (let i = start; i < sheet.length; i++) {
          const r = parseRow(sheet[i], i + 1);
          if (r.skip) continue; if (r.error) { errs.push(r.error); continue; }
          if (questions.length >= 500) { errs.push('Only the first 500 questions were added.'); break; }
          questions.push(r.q); added++;
        }
        problems.replaceChildren(...errs.slice(0, 30).map(e => el('li', {}, e)), ...(errs.length > 30 ? [el('li', {}, `\u2026and ${errs.length - 30} more.`)] : []));
        say(added ? `${added} question${added === 1 ? '' : 's'} added from the file.${errs.length ? ` ${errs.length} row${errs.length === 1 ? '' : 's'} had a problem and ${errs.length === 1 ? 'was' : 'were'} skipped.` : ''}` : 'No questions were found in that file. Check the columns against the sample.');
        drawList();
      } catch (err) { say('Could not read that file: ' + (err.message || err)); }
      fileIn.value = '';
    });
    const upload = el('div', { class: 'qb-pane' },
      el('div', { class: 'qb-format' }, el('b', {}, 'File format'), el('p', {}, 'Use one row per question, with these columns:'),
        sheetPreview(),
        el('p', {}, 'Optional: H = question in Hindi, I to L = Hindi options A to D, M = topic. A heading row is fine. Up to 500 questions.'),
        el('div', { class: 'btn-row' }, el('a', { class: 'ub-btn', href: TEMPLATE_XLSX, download: '' }, icon('file'), 'Sample Excel file'), el('a', { class: 'ub-btn', href: TEMPLATE_CSV, download: '' }, 'Sample CSV'))),
      dropZone(fileIn), problems);

    /* ---- tabs ---- */
    let tab = 'manual';
    const body = el('div', {}), tabs = el('div', { class: 'tabs', role: 'tablist' });
    const drawTabs = () => { tabs.replaceChildren(...[['manual', 'Type questions'], ['upload', 'Upload Excel / CSV']].map(([k, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; drawTabs(); } }, t))); body.replaceChildren(tab === 'manual' ? manual : upload); };
    drawTabs();

    /* ---- 3. question list + create ---- */
    const listBox = el('div', { class: 'qb-list' }), summary = el('p', { class: 'qb-sum' });
    const create = el('button', { class: 'ub-btn primary qb-go', type: 'button' }, 'Continue and create quiz');
    function drawList() {
      listBox.replaceChildren(...(questions.length ? questions.map((x, i) => el('div', { class: 'qb-q' }, el('span', { class: 'qb-n num' }, String(i + 1)),
        el('div', { class: 'grow' }, el('b', {}, x.question), el('small', {}, x.options.map((o, k) => `${LETTERS[k]}. ${o}`).join('   ')), x.explanation ? el('small', { class: 'ok' }, 'Explanation added') : false, x.question_hi ? el('small', { class: 'ok' }, 'Hindi added') : false),
        el('span', { class: 'pill ok' }, 'Answer ' + LETTERS[x.correct_index]),
        el('button', { class: 'ub-btn', type: 'button', onclick: () => { const [it] = questions.splice(i, 1); editing = i; tab = 'manual'; drawTabs();
          m.question.value = it.question; it.options.forEach((o, k) => { m.opts[k].value = o; }); m.correct.value = LETTERS[it.correct_index]; m.explanation.value = it.explanation || ''; m.topic.value = it.topic || ''; m.hiQ.value = it.question_hi || ''; (it.options_hi || []).forEach((o, k) => { m.hiOpts[k].value = o; }); addBtn.lastChild.textContent = 'Save changes'; drawList(); scrollTo({ top: 0, behavior: 'smooth' }); } }, 'Edit'),
        el('button', { class: 'ub-btn', type: 'button', 'aria-label': 'Delete question ' + (i + 1), onclick: () => { questions.splice(i, 1); drawList(); } }, icon('x')))) : [emptyState('No questions yet', 'Type a question above, or upload an Excel / CSV file.')]));
      const total = questions.length * (+f.pos.value || 0);
      summary.textContent = questions.length ? `${questions.length} question${questions.length === 1 ? '' : 's'} \u00b7 ${num(total)} total marks \u00b7 ${f.duration.value || '?'} minutes${+f.neg.value ? ` \u00b7 \u2212${num(f.neg.value)} per wrong answer` : ''}` : '';
      create.disabled = !questions.length;
    }
    [f.pos, f.neg, f.duration].forEach(i => i.addEventListener('input', drawList));
    create.addEventListener('click', async () => {
      if (!batchSel.value) return say('Choose a batch.');
      if (!f.title.value.trim()) return say('Give the quiz a title.');
      if (!questions.length) return say('Add at least one question.');
      create.disabled = true; create.textContent = 'Creating\u2026';
      const { error } = await supabase.rpc('create_quiz', { p_batch: batchSel.value, p_title: f.title.value, p_duration: Math.round(+f.duration.value), p_opens: iso(f.opens.value), p_closes: iso(f.closes.value),
        p_marks: +f.pos.value, p_negative: +f.neg.value, p_instructions: f.instructions.value, p_questions: questions.map(x => ({ ...x })) });
      create.textContent = 'Continue and create quiz';
      if (error) { create.disabled = false; return say(error.message); }
      questions.length = 0; f.title.value = ''; f.instructions.value = ''; drawList(); drawExisting();
      say('Quiz created. Students of that batch can see it now.'); scrollTo({ top: 0, behavior: 'smooth' });
    });
    const questionsCard = el('section', { class: 'card qb-card' }, el('h2', {}, 'Questions'), tabs, body);
    const reviewCard = el('section', { class: 'card qb-card' }, el('h2', {}, 'Review and create'), summary, listBox, el('div', { class: 'btn-row' }, create,
      el('button', { class: 'ub-btn', type: 'button', onclick: () => { if (questions.length && confirm('Remove all questions from this list?')) { questions.length = 0; drawList(); } } }, 'Clear list')));

    /* ---- existing quizzes ---- */
    const existing = el('div', {});
    async function drawExisting() {
      const { data } = await q('quizzes').select('id,title,duration_min,total_marks,marks_correct,negative_marks,opens_at,closes_at,batches(name)').order('created_at', { ascending: false });
      existing.replaceChildren(el('h2', { class: 'qb-h2' }, 'Your quizzes'), ...(data?.length ? [el('div', { class: 'card' }, data.map(z => el('div', { class: 'row-item' },
        el('div', { class: 'grow' }, el('b', { class: 'tname' }, z.title), el('small', {}, `${z.batches?.name || ''} \u00b7 ${num(z.total_marks)} marks \u00b7 ${z.duration_min} min \u00b7 +${num(z.marks_correct)} / \u2212${num(z.negative_marks)}${z.opens_at ? ' \u00b7 opens ' + date(z.opens_at) : ''}`)),
        el('button', { class: 'ub-btn', type: 'button', onclick: async () => { if (!confirm(`Delete "${z.title}" and every student's result for it?`)) return; const { error } = await q('quizzes').delete().eq('id', z.id); if (error) return say(error.message); drawExisting(); } }, 'Delete'))))] : [el('p', { class: 'lede' }, 'No quizzes yet.')]));
    }
    drawList(); drawExisting();
    root.append(el('h1', {}, 'Quizzes'), el('p', { class: 'lede' }, 'Create a quiz in three steps. Students are scored automatically the moment they submit.'), details, questionsCard, reviewCard, existing);
    return root;
  }
  return { render };
}
