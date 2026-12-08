// Student practice: browse sets by subject, then practise one question at a time.
// No timer, nothing graded. Multiple choice gives instant feedback; written questions reveal the model answer.
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { emptyState } from './ui/components.js';
import { rich } from './ui/safe-html.js';

const L = 'ABCDEF';

export function createPractice({ supabase, say, go }) {
  const back = (label, route) => el('button', { class: 'back-link', type: 'button', onclick: () => go(route) }, icon('back'), label);

  async function countSets(batchId) {
    const { data } = await supabase.from('practice_sets').select('id').eq('batch_id', batchId);
    return data?.length || 0;
  }

  // The subject list with set cards.
  async function browse(batchId) {
    const { data, error } = await supabase.from('practice_sets').select('id,subject,title,description,question_count,created_at').eq('batch_id', batchId).order('created_at', { ascending: false });
    if (error) { say(error.message); return el('div'); }
    if (!data?.length) return false;
    const subjects = [...new Set(data.map(s => s.subject))].sort();
    const grid = el('div', { class: 'pz-grid' });
    let current = 'All';
    const chips = el('div', { class: 'pz-chips', role: 'tablist' });
    const draw = () => {
      chips.replaceChildren(...['All', ...subjects].map(s => el('button', { type: 'button', role: 'tab', 'aria-selected': String(s === current), class: 'pz-chip', onclick: () => { current = s; draw(); } },
        s, el('small', {}, String(s === 'All' ? data.length : data.filter(x => x.subject === s).length)))));
      grid.replaceChildren(...data.filter(s => current === 'All' || s.subject === current).map(s => el('button', { class: 'pz-set', type: 'button', onclick: () => go(`batch/${batchId}/practice/set/${s.id}`) },
        el('span', { class: 'pz-set-ico' }, icon('pencil')), el('span', { class: 'pz-set-body' }, el('span', { class: 'pill' }, s.subject), el('b', {}, s.title),
          s.description ? el('small', {}, s.description) : false, el('small', { class: 'num' }, `${s.question_count} question${s.question_count === 1 ? '' : 's'}`)), el('span', { class: 'pz-go' }, icon('arrowR')))));
    };
    draw();
    return el('div', { class: 'pz-browse' }, chips, grid);
  }

  // One set, one question at a time.
  async function run(batchId, setId) {
    const [{ data: set, error: e1 }, { data: qs, error: e2 }] = await Promise.all([
      supabase.from('practice_sets').select('id,title,subject').eq('id', setId).eq('batch_id', batchId).single(),
      supabase.from('practice_questions').select('id,position,kind,question_html,options_html,correct_index,answer_html,explanation_html,marks').eq('set_id', setId).order('position'),
    ]);
    if (e1 || e2 || !set) return emptyState('Practice set not found', 'It may have been removed by your teacher.', { label: 'Back to practice', run: () => go(`batch/${batchId}/practice/practice`) });
    const st = qs.map(() => ({ picked: null, shown: false }));   // picked: option index; shown: answer revealed (written)
    let i = 0, finished = false;
    const root = el('div', { class: 'pz' });
    const exit = `batch/${batchId}/practice/practice`;

    const status = k => { const q = qs[k], s = st[k]; if (q.kind === 'mcq') return s.picked == null ? 'todo' : s.picked === q.correct_index ? 'right' : 'wrong'; return s.shown ? 'seen' : 'todo'; };

    function paint() {
      root.replaceChildren();
      if (finished) return summary();
      const q = qs[i], s = st[i], done = Object.values(qs).filter((_, k) => status(k) !== 'todo').length;
      root.append(
        back(set.subject, exit),
        el('div', { class: 'pz-top' }, el('div', {}, el('span', { class: 'pill' }, set.subject), el('h1', {}, set.title)), el('span', { class: 'pz-count num' }, `${done}/${qs.length} done`)),
        el('div', { class: 'pz-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': qs.length, 'aria-valuenow': done }, el('i', { style: `width:${(done / qs.length) * 100}%` })),
        el('div', { class: 'pz-pal', role: 'tablist', 'aria-label': 'Questions' }, ...qs.map((_, k) => el('button', { type: 'button', class: 'pz-dot ' + status(k) + (k === i ? ' cur' : ''), 'aria-label': `Question ${k + 1}`, 'aria-current': String(k === i), onclick: () => { i = k; paint(); } }, String(k + 1)))));

      const card = el('section', { class: 'qx-card pz-card' }, el('div', { class: 'pz-qhead' }, el('span', { class: 'qx-qn' }, `Question ${i + 1}`), el('span', { class: 'pill' }, q.kind === 'mcq' ? 'Multiple choice' : 'Written'), q.marks ? el('span', { class: 'pill' }, q.marks + (q.marks === 1 ? ' mark' : ' marks')) : false),
        rich(q.question_html, 'qx-text pz-stem'));
      if (q.kind === 'mcq') {
        const locked = s.picked != null;
        card.append(el('ul', { class: 'qx-opts' }, ...q.options_html.map((o, k) => {
          const state = !locked ? '' : k === q.correct_index ? ' right' : k === s.picked ? ' wrong' : '';
          return el('li', {}, el('button', { type: 'button', class: 'qx-opt' + state, disabled: locked, 'aria-checked': String(s.picked === k), onclick: () => { st[i].picked = k; paint(); } },
            el('span', { class: 'qx-letter' }, L[k]), rich(o, 'qx-opt-text'),
            locked && k === q.correct_index ? el('span', { class: 'qz-tag' }, icon('check'), 'Correct answer') : locked && k === s.picked ? el('span', { class: 'qz-tag' }, icon('x'), 'Your answer') : false));
        })));
        if (locked) {
          card.append(el('p', { class: 'pz-verdict ' + (s.picked === q.correct_index ? 'ok' : 'bad') }, s.picked === q.correct_index ? 'Correct. Well done.' : `Not quite. The correct answer is ${L[q.correct_index]}.`));
          if (q.explanation_html) card.append(el('div', { class: 'qz-explain' }, el('b', {}, 'Explanation'), rich(q.explanation_html)));
          card.append(el('button', { class: 'pz-link', type: 'button', onclick: () => { st[i].picked = null; paint(); } }, 'Try again'));
        }
      } else {
        if (!s.shown) card.append(el('button', { class: 'ub-btn primary pz-reveal', type: 'button', onclick: () => { st[i].shown = true; paint(); } }, icon('bookmark'), 'Show answer'));
        else {
          card.append(q.answer_html ? el('div', { class: 'qz-explain pz-modelans' }, el('b', {}, 'Model answer'), rich(q.answer_html)) : el('p', { class: 'pz-verdict' }, 'No model answer was added for this question.'));
          if (q.explanation_html) card.append(el('div', { class: 'qz-explain' }, el('b', {}, 'Explanation'), rich(q.explanation_html)));
          card.append(el('button', { class: 'pz-link', type: 'button', onclick: () => { st[i].shown = false; paint(); } }, 'Hide answer'));
        }
      }
      root.append(card, el('div', { class: 'pz-nav' },
        el('button', { class: 'ub-btn', type: 'button', disabled: i === 0, onclick: () => { i--; paint(); window.scrollTo({ top: 0 }); } }, icon('arrowL'), 'Previous'),
        i < qs.length - 1 ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { i++; paint(); window.scrollTo({ top: 0 }); } }, 'Next', icon('arrowR'))
          : el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { finished = true; paint(); window.scrollTo({ top: 0 }); } }, 'Finish', icon('check'))));
    }

    function summary() {
      const mcq = qs.map((q, k) => [q, k]).filter(([q]) => q.kind === 'mcq');
      const right = mcq.filter(([, k]) => status(k) === 'right').length, wrong = mcq.filter(([, k]) => status(k) === 'wrong').length, skipped = mcq.length - right - wrong;
      const pct = mcq.length ? Math.round((right / mcq.length) * 100) : 0;
      root.append(back(set.subject, exit), el('section', { class: 'pz-done card' },
        el('span', { class: 'pz-trophy' }, icon('trophy')), el('h1', {}, 'Practice complete'), el('p', { class: 'lede' }, set.title),
        mcq.length ? el('div', { class: 'pz-score' }, el('b', { class: 'num' }, pct + '%'), el('span', {}, `${right} of ${mcq.length} multiple choice correct`)) : el('p', {}, 'All written questions reviewed.'),
        mcq.length ? el('div', { class: 'qz-stats pz-sum' }, ...[['Correct', right, 'ok'], ['Wrong', wrong, 'bad'], ['Not tried', skipped, '']].map(([l, n, c]) => el('div', { class: 'stat ' + c }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))) : false,
        el('div', { class: 'btn-row' },
          wrong + skipped ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { mcq.forEach(([, k]) => { if (status(k) !== 'right') st[k].picked = null; }); finished = false; i = Math.max(0, mcq.find(([, k]) => status(k) !== 'right')?.[1] ?? 0); paint(); } }, 'Practise the rest') : false,
          el('button', { class: 'ub-btn', type: 'button', onclick: () => { st.forEach(x => { x.picked = null; x.shown = false; }); i = 0; finished = false; paint(); } }, 'Start again'),
          el('button', { class: 'ub-btn', type: 'button', onclick: () => go(exit) }, 'All sets'))));
    }

    const onKey = e => {
      if (!root.isConnected) return document.removeEventListener('keydown', onKey);
      if (finished || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && i < qs.length - 1) { i++; paint(); }
      else if (e.key === 'ArrowLeft' && i > 0) { i--; paint(); }
      else if (qs[i].kind === 'mcq' && st[i].picked == null && /^[1-6a-fA-F]$/.test(e.key)) { const k = /\d/.test(e.key) ? +e.key - 1 : L.indexOf(e.key.toUpperCase()); if (k < qs[i].options_html.length) { st[i].picked = k; paint(); } }
    };
    document.addEventListener('keydown', onKey);
    paint();
    return root;
  }

  return { browse, run, countSets, back };
}
