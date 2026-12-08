// Student quizzes: the quizzes page, start screen, timed exam, and result.
// Scoring happens on the server (submit_quiz), so correct answers never reach the browser before submitting.
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { percent } from './ui/format.js';
import { emptyState, skeleton, ring } from './ui/components.js';

const LETTERS = 'ABCDEF';
const when = d => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const num = n => (Number.isInteger(+n) ? String(+n) : (+n).toFixed(2).replace(/0$/, ''));
const grade = pct => (pct >= 75 ? 'ok' : pct >= 50 ? 'warn' : 'bad');
const until = ts => { const m = Math.round((new Date(ts) - Date.now()) / 60000); if (m < 1) return 'any moment'; if (m < 60) return `in ${m} min`; if (m < 1440) return `in ${Math.floor(m / 60)}h ${m % 60}m`; return `in ${Math.floor(m / 1440)} day${m >= 2880 ? 's' : ''}`; };
const logo = () => [el('img', { class: 'logo-light', src: '../assets/images/logo/unblurr-mark-light-mode.png', alt: '' }), el('img', { class: 'logo-dark', src: '../assets/images/logo/unblurr-mark-dark-mode.png', alt: '' })];
const marksText = z => el('span', { class: 'qx-marks num', title: 'Marks for a right answer, and taken off for a wrong one' }, el('b', { class: 'pos' }, '+' + num(z.marks_correct)), el('i', {}), el('b', { class: 'neg' }, '\u2212' + num(z.negative_marks)));

export function createQuiz({ supabase, getUid, say, go }) {
  // Answers are also kept on this device, so a refresh or a dropped connection never loses them.
  const key = id => `unblurr-quiz-${getUid()}-${id}`;
  const load = id => { try { return JSON.parse(localStorage.getItem(key(id))) || null; } catch (e) { return null; } };
  const keep = (id, v) => { try { localStorage.setItem(key(id), JSON.stringify(v)); } catch (e) {} };
  const wipe = id => { try { localStorage.removeItem(key(id)); } catch (e) {} };
  const lang = { get: () => { try { return localStorage.getItem('unblurr-quiz-lang') || 'en'; } catch (e) { return 'en'; } }, set: v => { try { localStorage.setItem('unblurr-quiz-lang', v); } catch (e) {} } };
  const quizzesOf = async batch => { const { data, error } = await supabase.rpc('my_quizzes', { b: batch }); if (error) say(error.message); return data || []; };

  function stateOf(z) {
    const now = Date.now();
    if (z.submitted_at) return 'done';
    if (z.opens_at && new Date(z.opens_at) > now) return 'soon';
    if (z.closes_at && new Date(z.closes_at) < now) return 'closed';
    return load(z.id)?.started ? 'resume' : 'open';
  }

  /* ------------------------------------------------------------ quizzes page */
  async function page({ batches }) {
    const wrap = el('div', { class: 'qz-page' }, skeleton(3));
    (async () => {
      const lists = await Promise.all(batches.map(async b => (await quizzesOf(b.id)).map(z => ({ ...z, batch_id: b.id, batch_name: b.name }))));
      const all = lists.flat();
      const multi = batches.length > 1;
      const live = all.filter(z => ['open', 'resume'].includes(stateOf(z)));
      const soon = all.filter(z => stateOf(z) === 'soon').sort((a, b) => new Date(a.opens_at) - new Date(b.opens_at));
      const done = all.filter(z => z.submitted_at).sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));
      const missed = all.filter(z => stateOf(z) === 'closed');
      const out = [el('h1', {}, 'Quizzes'), el('p', { class: 'lede' }, 'Live quizzes, your results and where you rank.')];
      if (!all.length) { wrap.replaceChildren(...out, emptyState('No quizzes yet', 'When your teacher adds a quiz it appears here. You are scored the moment you submit.')); return; }

      const meta = z => el('p', { class: 'qz-meta num' }, el('span', {}, plural(z.questions, 'question')), el('span', {}, `${num(z.total)} marks`), el('span', {}, `${z.duration_min} min`), +z.negative_marks ? el('span', {}, `\u2212${num(z.negative_marks)} per wrong answer`) : false);
      const hero = z => {
        const st = stateOf(z);
        return el('article', { class: 'qz-live' },
          el('div', { class: 'qz-live-main' }, el('span', { class: 'qz-badge live' }, el('i'), 'Live now'),
            el('h2', {}, z.title), multi ? el('p', { class: 'qz-sub' }, z.batch_name) : false, meta(z),
            z.closes_at ? el('p', { class: 'qz-sub warn' }, `Closes ${when(z.closes_at)} (${until(z.closes_at)})`) : false,
            st === 'resume' ? el('p', { class: 'qz-sub warn' }, 'In progress: your timer is still running') : false),
          el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go(`quiz/${z.batch_id}/${z.id}`) }, icon('play'), st === 'resume' ? 'Resume quiz' : 'Start quiz'));
      };
      out.push(el('div', { class: 'stats qz-stats' }, ...[[live.length, 'Live now'], [done.length, 'Completed'],
        [done.length ? Math.round(done.reduce((a, z) => a + Math.max(0, percent(z.score, z.total)), 0) / done.length) + '%' : '-', 'Average score']]
        .map(([n, l]) => el('div', { class: 'stat' }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))));
      if (live.length) out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Live quizzes')), el('div', { class: 'stack' }, ...live.map(hero)));
      if (soon.length) out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Upcoming')), el('div', { class: 'stack' }, ...soon.map(z => el('article', { class: 'qz-card' },
        el('div', { class: 'qz-ico' }, icon('clock')), el('div', { class: 'qz-card-body' }, el('h3', {}, z.title), meta(z), el('p', { class: 'qz-note' }, `Opens ${when(z.opens_at)} (${until(z.opens_at)})`)),
        el('span', { class: 'pill' }, 'Not open yet')))));
      if (!live.length && !soon.length) out.push(el('div', { class: 'qz-none' }, icon('list'), el('p', {}, 'No live or upcoming quizzes right now. Your past results are below.')));

      const boardHost = el('div', {});
      out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Leaderboard')), boardHost);
      (async () => {
        const boards = await Promise.all(batches.map(async b => ({ b, rows: (await supabase.rpc('batch_leaderboard', { b: b.id, lim: 10 })).data || [] })));
        const shown = boards.filter(x => x.rows.length);
        boardHost.replaceChildren(...(shown.length ? shown.map(({ b, rows }) => el('div', { class: 'card qz-board' }, multi ? el('h3', {}, b.name) : false, ...board(rows))) : [emptyState('No rankings yet', 'Ranks appear after the first quiz is submitted.')]));
      })();

      if (done.length) out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Your results')), el('div', { class: 'stack' }, ...done.map(z => {
        const pct = Math.max(0, percent(z.score, z.total));
        return el('article', { class: 'qz-card' }, el('div', { class: 'qz-score ' + grade(pct) }, el('b', { class: 'num' }, pct + '%'), el('small', { class: 'num' }, `${num(z.score)}/${num(z.total)}`)),
          el('div', { class: 'qz-card-body' }, el('h3', {}, z.title), meta(z), el('p', { class: 'qz-note' }, 'Submitted ' + when(z.submitted_at))),
          el('div', { class: 'qz-card-act' }, el('button', { class: 'ub-btn', type: 'button', onclick: () => go(`quizresult/${z.batch_id}/${z.id}`) }, 'View result')));
      })));
      if (missed.length) out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Missed')), el('div', { class: 'stack' }, ...missed.map(z => el('article', { class: 'qz-card' },
        el('div', { class: 'qz-ico' }, icon('x')), el('div', { class: 'qz-card-body' }, el('h3', {}, z.title), meta(z), el('p', { class: 'qz-note' }, 'Closed ' + when(z.closes_at))), el('span', { class: 'pill bad' }, 'Not attempted')))));
      wrap.replaceChildren(...out);
    })();
    return wrap;
  }

  function board(list) {
    const top = list.filter(r => r.rank <= 3), me = list.find(r => r.is_me);
    return [el('div', { class: 'podium' }, ...top.map(r => el('div', { class: 'p' + r.rank }, el('span', { class: 'medal' }, icon('medal')), el('span', { class: 'pn' }, r.display_name), el('small', { class: 'num' }, `${num(r.score)} marks`), el('b', { class: 'num' }, '#' + r.rank)))),
      me ? el('div', { class: 'me-row' }, el('span', {}, 'Your rank'), el('b', { class: 'num' }, '#' + me.rank + ' \u00b7 ' + num(me.score) + ' marks')) : false];
  }

  /* ----------------------------------------------------- start screen + exam */
  async function run({ id, batch, result }) {
    const back = () => go('quizzes');
    if (result) return results(id, batch, back);
    const z = (await quizzesOf(batch)).find(x => x.id === id);
    if (!z) return emptyState('Quiz not found', 'It may have been removed.', { label: 'Back to quizzes', run: back });
    if (z.submitted_at) return results(id, batch, back);
    const st = stateOf(z);
    if (st === 'soon') return emptyState('This quiz has not opened yet', 'It opens on ' + when(z.opens_at) + '.', { label: 'Back to quizzes', run: back });
    if (st === 'closed') return emptyState('This quiz is closed', 'The time to attempt it has passed.', { label: 'Back to quizzes', run: back });

    const host = el('div', { class: 'qz-host' });
    const resuming = st === 'resume';
    const tile = (n, l) => el('div', { class: 'qz-tile' }, el('b', { class: 'num' }, String(n)), el('span', {}, l));
    host.append(el('div', { class: 'qz-intro card' },
      el('p', { class: 'qz-eyebrow' }, 'Quiz'),
      el('h1', {}, z.title),
      el('div', { class: 'qz-tiles' }, tile(z.questions, 'Questions'), tile(num(z.total), 'Total marks'), tile(z.duration_min + ' min', 'Time allowed'), tile(`+${num(z.marks_correct)} / \u2212${num(z.negative_marks)}`, 'Right / wrong')),
      el('h2', {}, 'Before you begin'),
      el('ul', { class: 'qz-rules' },
        z.instructions ? z.instructions.split('\n').filter(Boolean).map(t => el('li', {}, t)) : false,
        el('li', {}, 'The timer starts when you press Start and cannot be paused.'),
        +z.negative_marks ? el('li', {}, `Each wrong answer takes off ${num(z.negative_marks)} mark${+z.negative_marks === 1 ? '' : 's'}. Skipping a question costs nothing.`) : el('li', {}, 'There is no negative marking.'),
        el('li', {}, 'Pick one option per question. You can change it any time before you submit.'),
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

    const hindi = paper.some(p => p.question_hi);
    const saved = load(id) || {};
    const valid = new Set(paper.map(p => p.id));
    const picks = Object.fromEntries(Object.entries(saved.picks || {}).filter(([k]) => valid.has(k)));
    const seen = new Set((saved.seen || []).filter(k => valid.has(k)));
    let i = Math.min(saved.i || 0, paper.length - 1), finished = false, tick = null, announced = 0, lg = hindi ? lang.get() : 'en';
    const deadline = new Date(started.data).getTime() + z.duration_min * 60000;
    const persist = () => keep(id, { started: true, picks, seen: [...seen], i });
    persist();
    document.body.classList.add('quiz-live');

    const timerText = el('b', { class: 'num' }, clock(Math.max(0, Math.round((deadline - Date.now()) / 1000))));
    const timer = el('div', { class: 'qx-chip qx-timer', role: 'timer' }, icon('clock'), el('div', {}, timerText, el('small', {}, 'Time')));
    const live = el('p', { class: 'sr-only', 'aria-live': 'assertive' });
    const bar = el('i', {});
    const qhead = el('div', { class: 'qx-qhead' }), card = el('section', { class: 'qx-card' });
    const pal = el('div', { class: 'qx-pal' }), tally = el('span', { class: 'qx-tally num' });
    const sheetBtn = el('button', { class: 'ub-btn qx-sheet-btn', type: 'button', 'aria-label': 'Open question list', onclick: () => side.classList.toggle('open') }, icon('grid'), el('span', { class: 'num' }, ''));
    const prev = el('button', { class: 'ub-btn qx-prev', type: 'button', onclick: () => jump(i - 1) }, icon('arrowL'), 'Previous');
    const next = el('button', { class: 'ub-btn primary qx-next', type: 'button', onclick: () => (i < paper.length - 1 ? jump(i + 1) : review()) });
    const side = el('aside', { class: 'qx-side', 'aria-label': 'Question list' },
      el('div', { class: 'qx-side-head' }, el('h2', {}, 'Questions'), tally, el('button', { class: 'icon-btn qx-x', type: 'button', 'aria-label': 'Close', onclick: () => side.classList.remove('open') }, icon('x'))),
      pal,
      el('ul', { class: 'qx-legend' }, el('li', { class: 'n' }, 'Not Visited'), el('li', { class: 'v' }, 'Visited'), el('li', { class: 'a' }, 'Attempted')),
      el('button', { class: 'ub-btn primary qx-submit', type: 'button', onclick: () => review() }, 'Submit Quiz'));
    const dlg = el('dialog', { class: 'qz-dialog' });
    const root = el('div', { class: 'qx' },
      el('header', { class: 'qx-top' },
        el('div', { class: 'qx-brand' }, ...logo(), el('div', { class: 'qx-brand-text' }, el('span', {}, 'UnBlurr'), el('h1', { title: z.title }, z.title))),
        el('div', { class: 'qx-chips' }, timer, el('div', { class: 'qx-chip qx-count' }, el('b', { class: 'num' }, String(paper.length)), el('small', {}, 'Questions')))),
      el('div', { class: 'qx-progress' }, bar),
      el('div', { class: 'qx-body' },
        el('main', { class: 'qx-main' }, qhead, card, el('div', { class: 'qx-nav' }, prev, next)),
        side),
      el('div', { class: 'qx-bar' }, sheetBtn, prev.cloneNode(false), next.cloneNode(false)),
      el('div', { class: 'qz-scrim', onclick: () => side.classList.remove('open') }), dlg, live);
    // the bottom bar (phones) holds its own buttons that mirror the two above
    const [bPrev, bNext] = [root.querySelector('.qx-bar .qx-prev'), root.querySelector('.qx-bar .qx-next')];
    bPrev.append(icon('arrowL'), 'Back'); bPrev.addEventListener('click', () => jump(i - 1));
    bNext.addEventListener('click', () => (i < paper.length - 1 ? jump(i + 1) : review()));

    const txt = (p, k) => (lg === 'hi' && p.question_hi ? p.question_hi : p.question);
    const opts = p => (lg === 'hi' && Array.isArray(p.options_hi) && p.options_hi.length === p.options.length ? p.options_hi : p.options);
    function jump(k) { i = Math.max(0, Math.min(paper.length - 1, k)); side.classList.remove('open'); draw(); root.querySelector('.qx-main').scrollTo?.(0, 0); scrollTo(0, 0); }
    function draw() {
      const p = paper[i]; seen.add(p.id);
      const picked = picks[p.id];
      qhead.replaceChildren(el('span', { class: 'qx-qn' }, 'Question ' + (i + 1)),
        el('div', { class: 'qx-tools' },
          hindi ? el('div', { class: 'qx-lang', role: 'group', 'aria-label': 'Language' },
            el('button', { type: 'button', 'aria-pressed': String(lg === 'en'), onclick: () => { lg = 'en'; lang.set('en'); draw(); } }, 'English'),
            el('button', { type: 'button', class: 'hi', 'aria-pressed': String(lg === 'hi'), onclick: () => { lg = 'hi'; lang.set('hi'); draw(); } }, 'हिंदी')) : false,
          marksText(z)));
      card.replaceChildren(
        el('h2', { class: 'qx-text', lang: lg === 'hi' ? 'hi' : false }, txt(p)),
        el('div', { class: 'qx-opts', role: 'radiogroup', 'aria-label': 'Options', lang: lg === 'hi' ? 'hi' : false }, ...opts(p).map((o, k) =>
          el('button', { class: 'qx-opt', type: 'button', role: 'radio', 'aria-checked': String(picked === k), onclick: () => { picks[p.id] = picked === k ? undefined : k; if (picks[p.id] === undefined) delete picks[p.id]; draw(); } },
            el('span', { class: 'qx-letter' }, LETTERS[k]), el('span', { class: 'qx-opt-text' }, o)))),
        ...(picked != null ? [el('button', { class: 'qx-clear', type: 'button', onclick: () => { delete picks[p.id]; draw(); } }, 'Clear answer')] : []));
      const answered = Object.keys(picks).length;
      tally.textContent = `${answered} / ${paper.length}`;
      bar.style.width = percent(answered, paper.length) + '%';
      pal.replaceChildren(...paper.map((q, k) => el('button', { type: 'button', class: (picks[q.id] != null ? 'a ' : seen.has(q.id) ? 'v ' : '') + (k === i ? 'c' : ''), 'aria-current': String(k === i), 'aria-label': `Question ${k + 1}${picks[q.id] != null ? ', attempted' : seen.has(q.id) ? ', visited' : ''}`, onclick: () => jump(k) }, String(k + 1))));
      sheetBtn.lastChild.textContent = ` ${i + 1}/${paper.length}`;
      [prev, bPrev].forEach(b => { b.disabled = i === 0; });
      const last = i === paper.length - 1;
      next.replaceChildren(last ? 'Finish' : 'Next', icon(last ? 'check' : 'arrowR'));
      bNext.replaceChildren(last ? 'Finish' : 'Next', icon(last ? 'check' : 'arrowR'));
      persist();
    }

    function review() {
      const answered = Object.keys(picks).length, left = paper.length - answered;
      side.classList.remove('open');
      dlg.replaceChildren(el('h2', {}, 'Submit your quiz?'),
        el('div', { class: 'qz-tiles' }, ...[[answered, 'Attempted'], [left, 'Not answered']].map(([n, l]) => el('div', { class: 'qz-tile' }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))),
        left ? el('p', { class: 'qz-note warn' }, plural(left, 'question') + ' not answered yet.') : el('p', { class: 'qz-note' }, 'You have answered every question.'),
        el('p', { class: 'qz-note' }, 'You cannot change your answers after submitting.'),
        el('div', { class: 'btn-row' }, el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { dlg.close?.(); submit(); } }, 'Submit now'), el('button', { class: 'ub-btn', type: 'button', onclick: () => dlg.close?.() }, 'Keep working')));
      dlg.showModal ? dlg.showModal() : (confirm(`Submit now? You answered ${answered} of ${paper.length}.`) && submit());
    }

    async function submit() {
      if (finished) return;
      finished = true; clearInterval(tick);
      [next, prev, bNext, bPrev].forEach(b => { b.disabled = true; });
      const { error } = await supabase.rpc('submit_quiz', { qz: id, picks });
      if (error && /already submitted/i.test(error.message)) { cleanup(); wipe(id); return go(`quizresult/${batch}/${id}`); }
      if (error) {
        if (/time is over/i.test(error.message)) { cleanup(); return root.replaceChildren(emptyState('Time ran out', 'Your quiz could not be saved because the time was over. Please tell your teacher.', { label: 'Back to quizzes', run: back })); }
        finished = false; [next, bNext].forEach(b => { b.disabled = false; }); [prev, bPrev].forEach(b => { b.disabled = i === 0; }); startTick();
        return say('Could not submit: ' + error.message + ' Check your internet and try again.');
      }
      cleanup(); wipe(id);
      go(`quizresult/${batch}/${id}`);
    }

    const guard = e => { if (!finished) { e.preventDefault(); e.returnValue = ''; } };
    const keys = e => {
      if (finished || dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const n = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
      if (n >= 0 && n < paper[i].options.length && !e.metaKey && !e.ctrlKey) { picks[paper[i].id] = n; draw(); }
      else if (e.key === 'ArrowRight') jump(i + 1);
      else if (e.key === 'ArrowLeft') jump(i - 1);
    };
    function cleanup() { clearInterval(tick); removeEventListener('beforeunload', guard); removeEventListener('keydown', keys); document.body.classList.remove('quiz-live'); }
    function startTick() {
      clearInterval(tick);
      tick = setInterval(() => {
        if (!root.isConnected) return cleanup();           // the student left this screen; answers stay saved on the device
        const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
        timerText.textContent = clock(left);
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
  async function results(id, batch, back) {
    const [{ data, error }, lb] = await Promise.all([supabase.rpc('quiz_result', { qz: id }), supabase.rpc('quiz_leaderboard', { qz: id, lim: 5 })]);
    if (error || !data?.length) return emptyState('No result yet', error?.message || 'Submit the quiz to see your result.', { label: 'Back to quizzes', run: back });
    const state = r => (r.your_pick == null ? 'skip' : r.is_correct ? 'ok' : 'bad');
    const neg = +data[0].negative_marks || 0;
    const n = { ok: 0, bad: 0, skip: 0 }; data.forEach(r => n[state(r)]++);
    const total = data.reduce((a, r) => a + +r.marks, 0);
    const got = data.filter(r => r.is_correct).reduce((a, r) => a + +r.marks, 0) - n.bad * neg;
    const pct = Math.max(0, percent(got, total)), tried = n.ok + n.bad;
    const hindi = data.some(r => r.question_hi);
    let lg = hindi ? lang.get() : 'en';
    const msg = pct >= 90 ? 'Outstanding work!' : pct >= 75 ? 'Great job!' : pct >= 50 ? 'Good effort. Keep going.' : 'Keep practising. Review the answers below.';
    const topics = {};
    data.forEach(r => { const t = r.topic || ''; if (!t) return; topics[t] ||= [0, 0]; topics[t][1]++; if (r.is_correct) topics[t][0]++; });
    const sorted = Object.entries(topics).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
    const mine = (lb.data || []).find(r => r.is_me);

    const reviewBox = el('div', { class: 'qz-review' });
    let filter = 'all';
    const chips = el('div', { class: 'qz-chips', role: 'group', 'aria-label': 'Filter answers' });
    const view = () => {
      const rows = data.map((r, k) => [r, k]).filter(([r]) => filter === 'all' || state(r) === filter);
      reviewBox.replaceChildren(...(rows.length ? rows.map(([r, k]) => reviewCard(r, k, state(r), lg)) : [emptyState('Nothing here', 'No questions match this filter.')]));
      chips.replaceChildren(...[['all', 'All', data.length], ['bad', 'Wrong', n.bad], ['skip', 'Skipped', n.skip], ['ok', 'Correct', n.ok]].map(([k, l, c]) =>
        el('button', { type: 'button', class: 'qz-chip', 'aria-pressed': String(filter === k), onclick: () => { filter = k; view(); } }, `${l} `, el('span', { class: 'num' }, String(c)))),
        ...(hindi ? [el('button', { type: 'button', class: 'qz-chip hi', onclick: () => { lg = lg === 'hi' ? 'en' : 'hi'; lang.set(lg); view(); } }, lg === 'hi' ? 'English' : 'हिंदी')] : []));
    };
    view();
    return el('div', { class: 'qz-result' },
      el('section', { class: 'qz-hero card ' + grade(pct) }, ring(pct),
        el('div', { class: 'grow' }, el('p', { class: 'qz-eyebrow' }, 'Your result'), el('h1', {}, msg), el('p', { class: 'qz-big num' }, `${num(got)} / ${num(total)} marks`),
          mine ? el('p', { class: 'qz-rank' }, icon('trophy'), el('b', { class: 'num' }, `Rank #${mine.rank}`), ` of ${mine.participants}`) : false)),
      el('div', { class: 'stats' }, ...[[n.ok, 'Correct', 'ok'], [n.bad, 'Wrong', 'bad'], [n.skip, 'Skipped', ''], [tried ? percent(n.ok, tried) + '%' : '-', 'Accuracy', '']].map(([v, l, c]) => el('div', { class: 'stat qz-stat ' + c }, el('b', { class: 'num' }, String(v)), el('span', {}, l)))),
      neg && n.bad ? el('p', { class: 'qz-note' }, `${num(n.bad * neg)} marks were taken off for ${plural(n.bad, 'wrong answer')}.`) : false,
      lb.data?.length > 1 ? el('div', {}, el('div', { class: 'sec-head' }, el('h2', {}, 'Top of this quiz')), el('div', { class: 'card' }, lb.data.map(r => el('div', { class: 'row-item' + (r.is_me ? ' me' : '') }, el('b', { class: 'num rk' }, '#' + r.rank), el('div', { class: 'grow' }, el('b', {}, r.display_name + (r.is_me ? ' (you)' : ''))), el('span', { class: 'num' }, num(r.score) + ' marks'))))) : false,
      sorted.length ? el('div', {}, el('div', { class: 'sec-head' }, el('h2', {}, 'By topic')),
        el('div', { class: 'card' }, sorted.map(([t, [a, b]]) => { const p = percent(a, b); return el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', { class: 'tname' }, t), el('div', { class: 'bar-track ' + grade(p) }, el('i', { progress: p }))), p < 50 ? el('span', { class: 'pill bad' }, 'Needs work') : false, el('span', { class: 'num' }, `${a}/${b}`)); }))) : false,
      el('div', { class: 'sec-head' }, el('h2', {}, 'Review your answers')), chips, reviewBox,
      el('p', {}, el('button', { class: 'ub-btn', type: 'button', onclick: back }, 'Back to quizzes')));
  }

  function reviewCard(r, k, st, lg) {
    const hi = lg === 'hi' && r.question_hi, options = hi && Array.isArray(r.options_hi) && r.options_hi.length === r.options.length ? r.options_hi : r.options;
    return el('article', { class: 'qz-rv card s-' + st },
      el('div', { class: 'qz-q-head' }, el('span', { class: 'qx-qn num' }, 'Question ' + (k + 1)), el('span', { class: 'pill ' + (st === 'skip' ? '' : st) }, st === 'ok' ? 'Correct' : st === 'bad' ? 'Wrong' : 'Skipped'), r.topic ? el('span', { class: 'pill' }, r.topic) : false,
        el('span', { class: 'qz-marks num' }, st === 'ok' ? `+${num(r.marks)}` : st === 'bad' && +r.negative_marks ? `\u2212${num(r.negative_marks)}` : '0')),
      el('h3', { class: 'qx-text', lang: hi ? 'hi' : false }, hi ? r.question_hi : r.question),
      el('ul', { class: 'qx-opts ro', lang: hi ? 'hi' : false }, ...options.map((o, j) => {
        const right = j === r.correct_index, mine = j === r.your_pick;
        return el('li', { class: 'qx-opt ' + (right ? 'right' : mine ? 'wrong' : '') }, el('span', { class: 'qx-letter' }, LETTERS[j]), el('span', { class: 'qx-opt-text' }, o),
          right ? el('span', { class: 'qz-tag' }, icon('check'), mine ? 'Your answer' : 'Correct answer') : mine ? el('span', { class: 'qz-tag' }, icon('x'), 'Your answer') : false);
      })),
      st === 'skip' ? el('p', { class: 'qz-note' }, 'You did not answer this question.') : false,
      r.explanation ? el('div', { class: 'qz-explain' }, el('b', {}, 'Explanation'), el('p', {}, r.explanation)) : false);
  }

  return { page, run };
}
