// Student quizzes: list, start screen, the timed exam, and the result page.
// Scoring happens on the server (submit_quiz), so correct answers never reach the browser early.
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { percent } from './ui/format.js';
import { emptyState, skeleton, ring } from './ui/components.js';

const LETTERS = 'ABCDEF';
const when = d => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function createQuiz({ supabase, getUid, say, go }) {
  // Answers are also kept on this device so a refresh or a dropped connection never loses them.
  const key = id => `unblurr-quiz-${getUid()}-${id}`;
  const load = id => { try { return JSON.parse(localStorage.getItem(key(id))) || null; } catch (e) { return null; } };
  const keep = (id, v) => { try { localStorage.setItem(key(id), JSON.stringify(v)); } catch (e) {} };
  const wipe = id => { try { localStorage.removeItem(key(id)); } catch (e) {} };
  const quizzesOf = async batch => { const { data, error } = await supabase.rpc('my_quizzes', { b: batch }); if (error) say(error.message); return data || []; };

  /* ---------------------------------------------------------------- list */
  function stateOf(z) {
    const now = Date.now();
    if (z.submitted_at) return 'done';
    if (z.opens_at && new Date(z.opens_at) > now) return 'soon';
    if (z.closes_at && new Date(z.closes_at) < now) return 'closed';
    return load(z.id)?.started ? 'resume' : 'open';
  }

  async function list(batch) {
    const all = await quizzesOf(batch);
    if (!all.length) return emptyState('No quizzes yet', 'When your teacher adds a quiz it appears here. You are scored the moment you submit.');
    const done = all.filter(z => z.submitted_at);
    const avg = done.length ? Math.round(done.reduce((a, z) => a + percent(z.score, z.total), 0) / done.length) : null;
    const todo = all.filter(z => !z.submitted_at && stateOf(z) !== 'closed');
    const card = z => {
      const st = stateOf(z), pct = z.submitted_at ? percent(z.score, z.total) : 0;
      const action = st === 'done' ? el('button', { class: 'ub-btn', type: 'button', onclick: () => go('quiz', { id: z.id, batch, result: true }) }, 'View result')
        : st === 'soon' ? el('span', { class: 'pill' }, 'Opens ' + when(z.opens_at))
        : st === 'closed' ? el('span', { class: 'pill bad' }, 'Closed')
        : el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('quiz', { id: z.id, batch }) }, st === 'resume' ? 'Resume quiz' : 'Start quiz');
      return el('article', { class: 'qz-card' },
        st === 'done' ? el('div', { class: 'qz-score ' + grade(pct) }, el('b', { class: 'num' }, pct + '%'), el('small', { class: 'num' }, `${z.score}/${z.total}`)) : el('div', { class: 'qz-ico' }, icon('list')),
        el('div', { class: 'qz-card-body' },
          el('h3', {}, z.title),
          el('p', { class: 'qz-meta num' }, el('span', {}, plural(z.questions, 'question')), el('span', {}, `${z.total} marks`), el('span', {}, `${z.duration_min} min`)),
          st === 'done' ? el('p', { class: 'qz-note' }, 'Submitted ' + when(z.submitted_at))
            : st === 'resume' ? el('p', { class: 'qz-note warn' }, 'In progress: your timer is still running')
            : z.closes_at && st === 'open' ? el('p', { class: 'qz-note' }, 'Closes ' + when(z.closes_at)) : false),
        el('div', { class: 'qz-card-act' }, action));
    };
    return el('div', { class: 'qz-list' },
      el('div', { class: 'stats' },
        ...[[todo.length, 'To do'], [done.length, 'Completed'], [avg == null ? '-' : avg + '%', 'Average score']].map(([n, l]) => el('div', { class: 'stat' }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))),
      el('div', { class: 'stack qz-stack' }, ...all.map(card)));
  }
  const grade = pct => (pct >= 75 ? 'ok' : pct >= 50 ? 'warn' : 'bad');

  /* ----------------------------------------------------- start screen + exam */
  async function run({ id, batch, result }) {
    const back = () => go('batch', { id: batch, tab: 'quizzes' });
    if (result) return results(id, back);
    const z = (await quizzesOf(batch)).find(x => x.id === id);
    if (!z) return emptyState('Quiz not found', 'It may have been removed.', { label: 'Back to quizzes', run: back });
    if (z.submitted_at) return results(id, back);
    const st = stateOf(z);
    if (st === 'soon') return emptyState('This quiz has not opened yet', 'It opens on ' + when(z.opens_at) + '.', { label: 'Back to quizzes', run: back });
    if (st === 'closed') return emptyState('This quiz is closed', 'The time to attempt it has passed.', { label: 'Back to quizzes', run: back });

    const host = el('div', { class: 'qz-host' });
    const resuming = st === 'resume';
    const tile = (n, l) => el('div', { class: 'qz-tile' }, el('b', { class: 'num' }, String(n)), el('span', {}, l));
    host.append(el('div', { class: 'qz-intro card' },
      el('p', { class: 'qz-eyebrow' }, 'Quiz'),
      el('h1', {}, z.title),
      el('div', { class: 'qz-tiles' }, tile(z.questions, 'Questions'), tile(z.total, 'Total marks'), tile(z.duration_min + ' min', 'Time allowed')),
      el('h2', {}, 'Before you begin'),
      el('ul', { class: 'qz-rules' },
        el('li', {}, 'The timer starts when you press Start and cannot be paused.'),
        el('li', {}, 'Pick one option for each question. You can change it any time before you submit.'),
        el('li', {}, 'Use "Mark for review" on a question you want to come back to.'),
        el('li', {}, 'When time ends your answers are submitted automatically.'),
        el('li', {}, 'Your answers are saved on this device, so a refresh will not lose them.'),
        z.closes_at ? el('li', {}, 'This quiz closes on ' + when(z.closes_at) + '.') : false),
      resuming ? el('p', { class: 'qz-note warn' }, 'You already started this quiz. Your timer kept running.') : false,
      el('div', { class: 'btn-row' },
        el('button', { class: 'ub-btn primary', type: 'button', onclick: async e => { e.currentTarget.disabled = true; host.replaceChildren(skeleton(2)); host.replaceChildren(await exam(z, id, batch, back)); } }, icon('play'), resuming ? 'Resume quiz' : 'Start quiz'),
        el('button', { class: 'ub-btn', type: 'button', onclick: back }, 'Back'))));
    return host;
  }

  async function exam(z, id, batch, back) {
    const started = await supabase.rpc('start_quiz', { qz: id });
    if (started.error) return emptyState('You cannot start this quiz', started.error.message, { label: 'Back to quizzes', run: back });
    const { data: paper } = await supabase.rpc('quiz_paper', { qz: id });
    if (!paper?.length) return emptyState('This quiz has no questions yet', 'Please check again later.', { label: 'Back to quizzes', run: back });

    const saved = load(id) || {};
    const valid = new Set(paper.map(p => p.id));
    const picks = Object.fromEntries(Object.entries(saved.picks || {}).filter(([k]) => valid.has(k)));
    const marked = new Set((saved.marked || []).filter(k => valid.has(k)));
    const seen = new Set((saved.seen || []).filter(k => valid.has(k)));
    let i = Math.min(saved.i || 0, paper.length - 1), finished = false, tick = null, announced = 0;
    const deadline = new Date(started.data).getTime() + z.duration_min * 60000;
    const persist = () => keep(id, { started: true, picks, marked: [...marked], seen: [...seen], i });
    persist();
    document.body.classList.add('quiz-live');

    const timerText = el('b', { class: 'num' }, mmss(Math.max(0, Math.round((deadline - Date.now()) / 1000))));
    const timer = el('div', { class: 'qz-timer', role: 'timer' }, icon('clock'), timerText);
    const live = el('p', { class: 'sr-only', 'aria-live': 'assertive' });
    const bar = el('i', {}), count = el('span', { class: 'num' });
    const card = el('section', { class: 'qz-q card' });
    const pal = el('div', { class: 'qz-pal' });
    const legendCount = el('div', { class: 'qz-counts num' });
    const sheetBtn = el('button', { class: 'ub-btn qz-sheet-btn', type: 'button', onclick: () => side.classList.toggle('open') }, icon('grid'), '');
    const prev = el('button', { class: 'ub-btn', type: 'button', onclick: () => jump(i - 1) }, 'Previous');
    const next = el('button', { class: 'ub-btn primary', type: 'button', onclick: () => (i < paper.length - 1 ? jump(i + 1) : review()) }, '');
    const side = el('aside', { class: 'qz-side', 'aria-label': 'Question palette' },
      el('div', { class: 'qz-side-head' }, el('h3', {}, 'Questions'), el('button', { class: 'icon-btn qz-x', type: 'button', 'aria-label': 'Close', onclick: () => side.classList.remove('open') }, icon('x'))),
      pal, legendCount,
      el('ul', { class: 'qz-legend' }, el('li', { class: 'a' }, 'Answered'), el('li', { class: 'm' }, 'Marked'), el('li', { class: 'n' }, 'Not answered')),
      el('button', { class: 'ub-btn primary block', type: 'button', onclick: () => review() }, 'Review and submit'));
    const dlg = el('dialog', { class: 'qz-dialog' });
    const root = el('div', { class: 'qz-run' },
      el('header', { class: 'qz-bar' }, el('div', { class: 'qz-bar-title' }, el('b', {}, z.title), count), timer),
      el('div', { class: 'qz-progress' }, bar),
      el('div', { class: 'qz-grid' }, card, side),
      el('div', { class: 'qz-actions' }, sheetBtn, prev, next),
      el('div', { class: 'qz-scrim', onclick: () => side.classList.remove('open') }), dlg, live);

    function jump(k) { i = Math.max(0, Math.min(paper.length - 1, k)); side.classList.remove('open'); draw(); scrollTo(0, 0); }
    function draw() {
      const p = paper[i]; seen.add(p.id);
      const picked = picks[p.id];
      card.replaceChildren(
        el('div', { class: 'qz-q-head' }, el('span', { class: 'qz-qn num' }, 'Question ' + (i + 1)), el('span', { class: 'pill num' }, plural(p.marks, 'mark'))),
        el('h2', { class: 'qz-text' }, p.question),
        el('div', { class: 'qz-opts', role: 'radiogroup', 'aria-label': 'Options' }, ...p.options.map((o, k) =>
          el('button', { class: 'qz-opt', type: 'button', role: 'radio', 'aria-checked': String(picked === k), onclick: () => { picks[p.id] = k; draw(); } },
            el('span', { class: 'qz-letter' }, LETTERS[k]), el('span', { class: 'qz-opt-text' }, o), picked === k ? el('span', { class: 'qz-tick' }, icon('check')) : false))),
        el('div', { class: 'btn-row qz-tools' },
          el('button', { class: 'ub-btn' + (marked.has(p.id) ? ' on' : ''), type: 'button', 'aria-pressed': String(marked.has(p.id)), onclick: () => { marked.has(p.id) ? marked.delete(p.id) : marked.add(p.id); draw(); } }, icon('flag'), marked.has(p.id) ? 'Marked for review' : 'Mark for review'),
          el('button', { class: 'ub-btn', type: 'button', disabled: picked == null, onclick: () => { delete picks[p.id]; draw(); } }, 'Clear answer')));
      const answered = Object.keys(picks).length;
      count.textContent = `Question ${i + 1} of ${paper.length} · ${answered} answered`;
      bar.style.width = percent(answered, paper.length) + '%';
      pal.replaceChildren(...paper.map((q, k) => el('button', { type: 'button', class: (picks[q.id] != null ? 'a ' : '') + (marked.has(q.id) ? 'm ' : '') + (k === i ? 'c' : ''), 'aria-current': String(k === i), 'aria-label': `Question ${k + 1}${picks[q.id] != null ? ', answered' : ''}${marked.has(q.id) ? ', marked' : ''}`, onclick: () => jump(k) }, String(k + 1))));
      legendCount.textContent = `${answered} answered · ${paper.length - answered} left · ${marked.size} marked`;
      sheetBtn.lastChild.textContent = ` ${i + 1}/${paper.length}`;
      prev.disabled = i === 0;
      next.textContent = i < paper.length - 1 ? 'Next' : 'Review';
      persist();
    }

    function review() {
      const answered = Object.keys(picks).length, left = paper.length - answered;
      side.classList.remove('open');
      dlg.replaceChildren(el('h2', {}, 'Submit your quiz?'),
        el('div', { class: 'qz-tiles' }, ...[[answered, 'Answered'], [left, 'Not answered'], [marked.size, 'Marked']].map(([n, l]) => el('div', { class: 'qz-tile' }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))),
        left || marked.size ? el('p', { class: 'qz-note warn' }, [left ? plural(left, 'question') + ' not answered.' : '', marked.size ? plural(marked.size, 'question') + ' marked for review.' : ''].join(' ')) : el('p', { class: 'qz-note' }, 'You have answered every question.'),
        el('p', { class: 'qz-note' }, 'You cannot change your answers after submitting.'),
        el('div', { class: 'btn-row' }, el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { dlg.close?.(); submit(); } }, 'Submit now'), el('button', { class: 'ub-btn', type: 'button', onclick: () => dlg.close?.() }, 'Keep working')));
      dlg.showModal ? dlg.showModal() : (confirm(`Submit now? You answered ${answered} of ${paper.length}.`) && submit());
    }

    async function submit() {
      if (finished) return;
      finished = true; clearInterval(tick);
      next.disabled = prev.disabled = true;
      const { error } = await supabase.rpc('submit_quiz', { qz: id, picks });
      if (error && /already submitted/i.test(error.message)) { cleanup(); wipe(id); return go('quiz', { id, batch, result: true }); }
      if (error) {
        if (/time is over/i.test(error.message)) { cleanup(); return root.replaceChildren(emptyState('Time ran out', 'Your quiz could not be saved because the time was over. Please tell your teacher.', { label: 'Back to quizzes', run: back })); }
        finished = false; next.disabled = false; prev.disabled = i === 0; startTick();
        return say('Could not submit: ' + error.message + ' Check your internet and try again.');
      }
      cleanup(); wipe(id);
      go('quiz', { id, batch, result: true });
    }

    const guard = e => { if (!finished) { e.preventDefault(); e.returnValue = ''; } };
    const keys = e => {
      if (finished || dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const n = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
      if (n >= 0 && n < paper[i].options.length && !e.metaKey && !e.ctrlKey) { picks[paper[i].id] = n; draw(); }
      else if (e.key === 'ArrowRight') jump(i + 1);
      else if (e.key === 'ArrowLeft') jump(i - 1);
      else if (e.key.toLowerCase() === 'm') { const p = paper[i]; marked.has(p.id) ? marked.delete(p.id) : marked.add(p.id); draw(); }
    };
    function cleanup() { clearInterval(tick); removeEventListener('beforeunload', guard); removeEventListener('keydown', keys); document.body.classList.remove('quiz-live'); }
    function startTick() {
      clearInterval(tick);
      tick = setInterval(() => {
        if (!root.isConnected) return cleanup();           // student left this screen; answers stay saved on the device
        const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
        timerText.textContent = mmss(left);
        timer.classList.toggle('warn', left <= 300 && left > 60);
        timer.classList.toggle('bad', left <= 60);
        if (left <= 60 && announced < 2) { announced = 2; live.textContent = 'One minute left.'; }
        else if (left <= 300 && announced < 1) { announced = 1; live.textContent = 'Five minutes left.'; }
        if (left === 0) { dlg.close?.(); submit(); }
      }, 500);
    }
    addEventListener('beforeunload', guard);
    addEventListener('keydown', keys);
    draw(); startTick();
    return root;
  }

  /* -------------------------------------------------------------- result */
  async function results(id, back) {
    const { data, error } = await supabase.rpc('quiz_result', { qz: id });
    if (error || !data?.length) return emptyState('No result yet', error?.message || 'Submit the quiz to see your result.', { label: 'Back to quizzes', run: back });
    const state = r => (r.your_pick == null ? 'skip' : r.is_correct ? 'ok' : 'bad');
    const got = data.filter(r => r.is_correct).reduce((a, r) => a + r.marks, 0), total = data.reduce((a, r) => a + r.marks, 0), pct = percent(got, total);
    const n = { ok: 0, bad: 0, skip: 0 }; data.forEach(r => n[state(r)]++);
    const tried = n.ok + n.bad;
    const msg = pct >= 90 ? 'Outstanding work!' : pct >= 75 ? 'Great job!' : pct >= 50 ? 'Good effort. Keep going.' : 'Keep practising. Review the answers below.';
    const topics = {};
    data.forEach(r => { const t = r.topic || 'General'; topics[t] ||= [0, 0]; topics[t][1]++; if (r.is_correct) topics[t][0]++; });
    const sorted = Object.entries(topics).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);

    const reviewBox = el('div', { class: 'qz-review' });
    let filter = 'all';
    const chips = el('div', { class: 'qz-chips', role: 'group', 'aria-label': 'Filter answers' });
    const view = () => {
      const rows = data.map((r, k) => [r, k]).filter(([r]) => filter === 'all' || state(r) === filter);
      reviewBox.replaceChildren(...(rows.length ? rows.map(([r, k]) => reviewCard(r, k, state(r))) : [emptyState('Nothing here', 'No questions match this filter.')]));
      chips.replaceChildren(...[['all', 'All', data.length], ['bad', 'Wrong', n.bad], ['skip', 'Skipped', n.skip], ['ok', 'Correct', n.ok]].map(([k, l, c]) =>
        el('button', { type: 'button', class: 'qz-chip', 'aria-pressed': String(filter === k), onclick: () => { filter = k; view(); } }, `${l} `, el('span', { class: 'num' }, String(c)))));
    };
    view();
    return el('div', { class: 'qz-result' },
      el('section', { class: 'qz-hero card ' + grade(pct) },
        ring(pct),
        el('div', { class: 'grow' }, el('p', { class: 'qz-eyebrow' }, 'Your result'), el('h1', {}, msg), el('p', { class: 'qz-big num' }, `${got} / ${total} marks`))),
      el('div', { class: 'stats' }, ...[[n.ok, 'Correct', 'ok'], [n.bad, 'Wrong', 'bad'], [n.skip, 'Skipped', ''], [tried ? percent(n.ok, tried) + '%' : '-', 'Accuracy', '']].map(([v, l, c]) => el('div', { class: 'stat qz-stat ' + c }, el('b', { class: 'num' }, String(v)), el('span', {}, l)))),
      sorted.length > 1 || sorted[0]?.[0] !== 'General' ? el('div', {}, el('div', { class: 'sec-head' }, el('h2', {}, 'By topic')),
        el('div', { class: 'card' }, sorted.map(([t, [a, b]]) => { const p = percent(a, b); return el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', { class: 'wrap' }, t), el('div', { class: 'bar-track ' + grade(p) }, el('i', { progress: p }))), p < 50 ? el('span', { class: 'pill bad' }, 'Needs work') : false, el('span', { class: 'num' }, `${a}/${b}`)); }))) : false,
      el('div', { class: 'sec-head' }, el('h2', {}, 'Review your answers')), chips, reviewBox,
      el('p', {}, el('button', { class: 'ub-btn', type: 'button', onclick: back }, 'Back to quizzes')));
  }

  function reviewCard(r, k, st) {
    return el('article', { class: 'qz-rv card ' + st },
      el('div', { class: 'qz-q-head' }, el('span', { class: 'qz-qn num' }, 'Question ' + (k + 1)), el('span', { class: 'pill ' + (st === 'skip' ? '' : st) }, st === 'ok' ? 'Correct' : st === 'bad' ? 'Wrong' : 'Skipped'), r.topic ? el('span', { class: 'pill' }, r.topic) : false, el('span', { class: 'qz-marks num' }, st === 'ok' ? `+${r.marks}` : '0' + ` / ${r.marks}`)),
      el('h3', { class: 'qz-text' }, r.question),
      el('ul', { class: 'qz-opts ro' }, ...r.options.map((o, j) => {
        const right = j === r.correct_index, mine = j === r.your_pick;
        return el('li', { class: 'qz-opt ' + (right ? 'right' : mine ? 'wrong' : '') }, el('span', { class: 'qz-letter' }, LETTERS[j]), el('span', { class: 'qz-opt-text' }, o),
          right ? el('span', { class: 'qz-tag' }, icon('check'), mine ? 'Your answer' : 'Correct answer') : mine ? el('span', { class: 'qz-tag' }, icon('x'), 'Your answer') : false);
      })),
      st === 'skip' ? el('p', { class: 'qz-note' }, 'You did not answer this question.') : false);
  }

  return { list, run };
}
