// Admin / teacher: build a practice set from a Word (.docx) file.
//   1. Choose batch, subject and title
//   2. Upload the .docx. Questions are read with their formatting (bold, tables, lists, pictures)
//   3. Check the preview, fix any answer with one tap, then publish
// Students open it under Practice > Practice Questions. No timer, nothing is graded.
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { emptyState } from './ui/components.js';
import { date } from './ui/format.js';
import { rich } from './ui/safe-html.js';
import { readDocx, parseHtml } from './practice-parse.js';

const TEMPLATE = '../assets/templates/unblurr-practice-template.docx';
const SUBJECTS = ['Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology', 'English', 'Hindi', 'Social Science', 'Sanskrit', 'Computer'];
const L = 'ABCDEF';

export function createPracticeBuilder({ supabase, say, batchOptions }) {
  return {
    async render() {
      const root = el('div', { class: 'qb pb' });
      let questions = [];
      const batches = await batchOptions();

      const batch = el('select', { name: 'batch', 'aria-label': 'Batch' }, ...batches.map(([id, name]) => el('option', { value: id }, name)));
      const subject = el('input', { name: 'subject', list: 'pb-subjects', placeholder: 'For example Mathematics', maxlength: 60, autocomplete: 'off' });
      const subjectList = el('datalist', { id: 'pb-subjects' }, ...SUBJECTS.map(s => el('option', { value: s })));
      const title = el('input', { name: 'title', placeholder: 'Chapter 3: Electricity, practice set 1', maxlength: 160 });
      const about = el('input', { name: 'about', placeholder: 'Optional short note for students', maxlength: 500 });
      const field = (label, input, hint) => el('label', { class: 'qb-f' }, el('span', {}, label), input, hint ? el('small', { class: 'qb-hint' }, hint) : false);

      const details = el('section', { class: 'card qb-card' }, el('h2', {}, 'Practice set details'),
        el('div', { class: 'qb-grid' }, field('Batch', batch), field('Subject', subject, 'Students see sets grouped by subject.'), field('Set title', title), field('Short note', about)), subjectList);

      // ---- upload ----
      const status = el('div', { class: 'pb-status', 'aria-live': 'polite' });
      const fileIn = el('input', { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      const zone = el('label', { class: 'qb-drop' }, icon('file'), el('span', {}, 'Choose a Word file (.docx)'), el('small', { class: 'qb-hint' }, 'or drag and drop it here'), fileIn);
      ['dragenter', 'dragover'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.remove('over'); }));
      zone.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) { fileIn.files = e.dataTransfer.files; fileIn.dispatchEvent(new Event('change')); } });

      const format = el('div', { class: 'qb-format' },
        el('b', {}, 'How to write the Word file'),
        el('pre', { class: 'pb-sample' }, `1. What is the SI unit of force?   [1 mark]\n(A) Joule   (B) Newton   (C) Watt   (D) Pascal\nAnswer: B\nExplanation: Force is measured in newtons.\n\n2. State Ohm's law. (Subjective)\nAnswer: Current is proportional to voltage. V = IR`),
        el('ul', { class: 'pb-tips' },
          el('li', {}, 'Number each question (1.  Q1.  Question 1:). Word\u2019s automatic numbering also works.'),
          el('li', {}, 'Options go on their own lines as (A) (B) (C) (D), or all on one line.'),
          el('li', {}, 'No options means a written question. Put the model answer after "Answer:".'),
          el('li', {}, 'Bold, italic, tables, lists and pictures are kept exactly as you wrote them.')),
        el('a', { class: 'ub-btn', href: TEMPLATE, download: 'unblurr-practice-template.docx' }, icon('file'), 'Download sample Word file'));

      const preview = el('div', { class: 'pb-list' });
      const summary = el('div', { class: 'qb-sum', hidden: true });
      const create = el('button', { class: 'ub-btn primary qb-go', type: 'button', disabled: true }, 'Publish practice set');
      const clear = el('button', { class: 'ub-btn', type: 'button', hidden: true }, 'Clear');

      const upload = el('section', { class: 'card qb-card' }, el('h2', {}, 'Upload questions'), format, zone, status);
      const review = el('section', { class: 'card qb-card' }, el('h2', {}, 'Check and publish'), summary, preview, el('div', { class: 'btn-row' }, create, clear));
      const existing = el('div', { class: 'pb-existing' });
      root.append(el('h1', {}, 'Practice sets'), el('p', { class: 'lede' }, 'Upload a Word file and students get a calm practice screen with instant feedback.'), details, upload, review, existing);

      const problems = () => questions.filter(q => q.kind === 'mcq' && q.correct_index < 0).length;
      function paint() {
        preview.replaceChildren();
        if (!questions.length) { preview.append(emptyState('No questions yet', 'Upload a Word file above and the questions appear here.')); summary.hidden = true; create.disabled = true; clear.hidden = true; return; }
        const mcq = questions.filter(q => q.kind === 'mcq').length, bad = problems();
        summary.hidden = false; clear.hidden = false;
        summary.textContent = `${questions.length} questions \u00b7 ${mcq} multiple choice \u00b7 ${questions.length - mcq} written` + (bad ? ` \u00b7 ${bad} need an answer` : '');
        summary.classList.toggle('bad', !!bad);
        create.disabled = !!bad;
        questions.forEach((q, i) => preview.append(card(q, i)));
      }
      function card(q, i) {
        const head = el('div', { class: 'pb-qhead' }, el('span', { class: 'qb-n' }, i + 1), el('span', { class: 'pill' }, q.kind === 'mcq' ? 'Multiple choice' : 'Written'), q.marks ? el('span', { class: 'pill' }, q.marks + (q.marks === 1 ? ' mark' : ' marks')) : false,
          el('button', { class: 'pb-x', type: 'button', 'aria-label': `Remove question ${i + 1}`, onclick: () => { questions.splice(i, 1); paint(); } }, icon('x')));
        const body = [head, rich(q.question_html, 'pb-stem')];
        if (q.kind === 'mcq') {
          body.push(el('div', { class: 'pb-opts' }, ...q.options_html.map((o, k) => el('button', { type: 'button', class: 'pb-opt' + (q.correct_index === k ? ' right' : ''), title: 'Mark as the correct answer', onclick: () => { q.correct_index = k; q.warn = []; paint(); } },
            el('span', { class: 'pb-l' }, L[k]), rich(o), q.correct_index === k ? el('span', { class: 'pb-tick' }, icon('check')) : false))));
        } else if (q.answer_html) body.push(el('div', { class: 'pb-ans' }, el('b', {}, 'Model answer'), rich(q.answer_html)));
        if (q.explanation_html) body.push(el('div', { class: 'pb-ans' }, el('b', {}, 'Explanation'), rich(q.explanation_html)));
        (q.warn || []).forEach(w => body.push(el('p', { class: 'pb-warn' }, w)));
        return el('article', { class: 'pb-q' + ((q.kind === 'mcq' && q.correct_index < 0) ? ' needs' : '') }, ...body);
      }

      async function load(file) {
        if (!file) return;
        if (!/\.docx$/i.test(file.name)) { status.textContent = 'Please choose a Word file that ends in .docx (not .doc).'; status.className = 'pb-status bad'; return; }
        if (file.size > 15 * 1024 * 1024) { status.textContent = 'This file is over 15 MB. Compress the pictures and try again.'; status.className = 'pb-status bad'; return; }
        status.className = 'pb-status'; status.textContent = 'Reading your file\u2026';
        try {
          const { html, notes } = await readDocx(file);
          const r = parseHtml(html);
          questions = r.questions.slice(0, 300);
          status.className = 'pb-status ' + (questions.length ? 'ok' : 'bad');
          status.textContent = questions.length ? `Found ${questions.length} question${questions.length === 1 ? '' : 's'} in ${file.name}.` + (r.questions.length > 300 ? ' Only the first 300 were kept.' : '') : r.warnings[0] || 'No questions found.';
          if (questions.length && notes.length) status.textContent += ' Some formatting could not be kept (for example equations written in Word\u2019s equation editor; paste them as pictures).';
          if (questions.length && !title.value.trim()) title.value = file.name.replace(/\.docx$/i, '').replace(/[_-]+/g, ' ');
        } catch (err) {
          questions = []; status.className = 'pb-status bad';
          status.textContent = /import|fetch|network/i.test(String(err?.message)) ? 'The Word reader could not load. Check your internet connection and try again.' : 'This file could not be read. Save it again as .docx and retry.';
        }
        paint();
      }
      fileIn.addEventListener('change', () => load(fileIn.files[0]));
      clear.addEventListener('click', () => { questions = []; fileIn.value = ''; status.textContent = ''; paint(); });

      create.addEventListener('click', async () => {
        if (!batch.value) return say('Choose a batch first.');
        if (!subject.value.trim()) return say('Enter the subject.');
        if (title.value.trim().length < 2) return say('Give the set a title.');
        if (!questions.length || problems()) return say('Every multiple choice question needs a correct answer.');
        create.disabled = true; create.textContent = 'Publishing\u2026';
        const payload = questions.map(q => ({ kind: q.kind, question_html: q.question_html, options_html: q.options_html, correct_index: q.correct_index, answer_html: q.answer_html, explanation_html: q.explanation_html, marks: q.marks }));
        const { error } = await supabase.rpc('create_practice_set', { p_batch: batch.value, p_subject: subject.value.trim(), p_title: title.value.trim(), p_description: about.value.trim() || null, p_questions: payload });
        create.textContent = 'Publish practice set';
        if (error) { create.disabled = false; return say(error.message); }
        say('Practice set published. Students can open it now.');
        questions = []; fileIn.value = ''; status.textContent = ''; title.value = ''; about.value = ''; paint(); list();
      });

      async function list() {
        const { data, error } = await supabase.from('practice_sets').select('id,subject,title,question_count,created_at,batches(name)').order('created_at', { ascending: false }).limit(60);
        if (error) { existing.replaceChildren(); return say(error.message); }
        existing.replaceChildren(el('h2', { class: 'qb-h2' }, 'Published sets'), data?.length ? el('div', { class: 'card' }, data.map(s => el('div', { class: 'row-item' },
          el('div', { class: 'grow' }, el('b', { class: 'tname' }, s.title), el('small', {}, `${s.subject} \u00b7 ${s.batches?.name || ''} \u00b7 ${s.question_count} questions \u00b7 ${date(s.created_at)}`)),
          el('button', { class: 'ub-btn', type: 'button', onclick: async e => { if (!confirm('Delete this practice set for everyone?')) return; e.target.disabled = true; const r = await supabase.from('practice_sets').delete().eq('id', s.id); if (r.error) { e.target.disabled = false; return say(r.error.message); } list(); } }, 'Delete')))) : emptyState('Nothing published yet', 'Your first practice set will appear here.'));
      }
      paint(); list();
      return root;
    }
  };
}
