// Student portal screens: Home, My Batches, batch workspace, Practice.
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { rupee, date, percent, firstName, initials } from './ui/format.js';
import { batchCard, emptyState, ring, skeleton } from './ui/components.js';

const BUCKET = 'lecture-videos';

export function createStudentViews({ supabase, getUid, getProfile, say, go }) {
  const q = t => supabase.from(t);
  const rows = async (query) => { const { data, error } = await query; if (error) say(error.message); return data || []; };

  async function leaderboard(batchId) {
    const { data, error } = await supabase.rpc('batch_leaderboard', { b: batchId, lim: 10 });
    return error ? null : data;
  }

  function leaderboardCard(list) {
    const top = list.filter(r => r.rank <= 3);
    const me = list.find(r => r.is_me);
    const podium = el('div', { class: 'podium' }, ...top.map(r =>
      el('div', { class: 'p' + r.rank }, el('b', { class: 'num' }, '#' + r.rank), el('span', {}, r.display_name), el('small', { class: 'num' }, ` ${r.score} marks`))));
    return [podium, me && el('div', { class: 'me-row' }, el('span', {}, 'Your rank'), el('b', { class: 'num' }, '#' + me.rank + ' · ' + me.score + ' marks'))];
  }

  async function home() {
    const wrap = el('div', {}, skeleton(4));
    (async () => {
      const profile = getProfile();
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
      const [enr, lessons, done, news, assignments, pending, liveNext, watch] = await Promise.all([
        rows(q('enrolments').select('batch_id,batches(id,name,slug,banner_path)').eq('status', 'active')),
        rows(q('lessons').select('id,title,batch_id').order('created_at')),
        rows(q('lesson_progress').select('lesson_id')),
        rows(q('announcements').select('title,body,created_at,batches(name)').order('created_at', { ascending: false }).limit(4)),
        rows(q('assignments').select('id,title,due_date,batch_id,batches(name)').order('due_date', { nullsFirst: false }).limit(5)),
        rows(q('doubts').select('id').is('answer', null)),
        rows(q('live_classes').select('id,title,starts_at,duration_min,batch_id,batches(name)').gte('starts_at', new Date(Date.now() - 36e5).toISOString()).order('starts_at').limit(3)),
        rows(q('watch_log').select('seconds').neq('kind', 'portal').gte('day', weekAgo))
      ]);
      const held = (await Promise.all(enr.map(e => supabase.rpc('my_attendance', { b: e.batch_id })))).flatMap(r => r.data || []);
      const present = held.filter(c => c.status === 'present' || c.status === 'late').length;
      const doneIds = new Set(done.map(d => d.lesson_id));
      const mine = new Set(enr.map(e => e.batch_id));
      const myLessons = lessons.filter(l => mine.has(l.batch_id));
      const next = myLessons.find(l => !doneIds.has(l.id));
      const progressOf = id => { const ls = lessons.filter(l => l.batch_id === id); return percent(ls.filter(l => doneIds.has(l.id)).length, ls.length); };

      const out = [el('h1', {}, `Hi, ${firstName(profile.full_name)}`),
        el('p', { class: 'lede' }, enr.length ? 'Here is where you left off.' : 'You are not in a batch yet. Pick one below to begin.')];

      if (next) {
        const batch = enr.find(e => e.batch_id === next.batch_id).batches;
        out.push(el('section', { class: 'resume' },
          el('div', { class: 'grow' }, el('p', {}, 'Continue learning'), el('h2', {}, next.title), el('p', {}, batch.name)),
          el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('batch', { id: batch.id, tab: 'lectures', lesson: next.id }) }, icon('play'), 'Resume lecture')));
      }
      if (enr.length) {
        out.push(el('section', { class: 'stats', style: false }, ...[
          [percent(doneIds.size, myLessons.length) + '%', 'Course completed'],
          [`${doneIds.size} of ${myLessons.length}`, 'Lectures watched'],
          [held.length ? percent(present, held.length) + '%' : 'None yet', 'Live class attendance'],
          [Math.round(watch.reduce((a, w) => a + w.seconds, 0) / 60) + ' min', 'Studied this week']].map(([n, l]) => el('div', { class: 'stat' }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))));
      }

      const left = [el('div', { class: 'sec-head' }, el('h2', {}, 'My batches'), el('a', { href: '#', onclick: e => { e.preventDefault(); go('batches'); } }, 'View all'))];
      left.push(enr.length ? el('div', { class: 'stack' }, ...enr.map(e => el('button', { class: 'card batch-line', type: 'button', onclick: () => go('batch', { id: e.batch_id }) },
        ring(progressOf(e.batch_id)), el('span', { class: 'grow' }, el('b', {}, e.batches.name), el('small', {}, ` ${lessons.filter(l => l.batch_id === e.batch_id).length} lectures`)))))
        : emptyState('No batches yet', 'Choose a batch to see lectures, notes and tests here.'));

      const right = [el('div', { class: 'sec-head' }, el('h2', {}, 'Live classes')),
        el('div', { class: 'card' }, liveNext.length ? liveNext.map(c => {
          const on = Date.now() >= new Date(c.starts_at).getTime() - 600000 && Date.now() <= new Date(c.starts_at).getTime() + c.duration_min * 60000;
          return el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, c.title), el('small', { class: 'num' }, `${c.batches?.name || ''} · ${clock(c.starts_at)}`)),
            on ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('live', { id: c.id, batch: c.batch_id }) }, 'Join') : false);
        }) : el('p', { class: 'lede' }, 'No live classes coming up.')),
        el('div', { class: 'sec-head' }, el('h2', {}, 'Due soon')),
        el('div', { class: 'card' }, assignments.length ? assignments.map(a => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, a.title), el('small', {}, a.batches?.name || '')),
          a.due_date ? el('span', { class: 'pill warn num' }, date(a.due_date)) : false)) : el('p', { class: 'lede' }, 'Nothing is due.')),
        el('div', { class: 'sec-head' }, el('h2', {}, 'Announcements')),
        el('div', { class: 'card' }, news.length ? news.map(n => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, n.title), el('small', {}, n.body)))) : el('p', { class: 'lede' }, 'No announcements.'))];

      if (enr.length) {
        const board = await leaderboard(enr[0].batch_id);
        if (board?.length) right.unshift(el('div', { class: 'sec-head' }, el('h2', {}, 'Leaderboard')), el('div', { class: 'card' }, ...leaderboardCard(board)));
      }
      out.push(el('div', { class: 'cols' }, el('div', {}, ...left), el('div', {}, ...right)));

      const explore = await rows(q('batches').select('*').eq('status', 'published').eq('mode', 'online').order('created_at'));
      const others = explore.filter(b => !mine.has(b.id));
      if (others.length) out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Explore other batches')), el('div', { class: 'batch-grid' }, ...others.map(b => batchCard(b, { supabase, base: '../' }))));
      wrap.replaceChildren(...out);
    })();
    return wrap;
  }

  async function batches() {
    const enr = await rows(q('enrolments').select('status,batch_id,reserved_until,batches(name)').order('created_at', { ascending: false }));
    const wrap = el('div', {}, el('h1', {}, 'My batches'), el('p', { class: 'lede' }, 'Open a batch to see its lectures, notes and assignments.'));
    wrap.append(enr.length ? el('div', { class: 'stack' }, ...enr.map(e => el('div', { class: 'card batch-line' },
      el('span', { class: 'grow' }, el('b', {}, e.batches?.name), el('br'), el('span', { class: 'pill ' + (e.status === 'active' ? 'ok' : 'warn') }, e.status === 'active' ? 'Active' : e.status)),
      e.status === 'active' ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('batch', { id: e.batch_id }) }, 'Open') : false)))
      : emptyState('You have not joined a batch', 'Browse the batches on the home page.', { label: 'See batches', run: () => go('home') }));
    return wrap;
  }

  async function workspace({ id, tab = 'live', lesson }) {
    const { data: batch } = await q('batches').select('name').eq('id', id).single();
    const tabs = [['live', 'Live classes'], ['lectures', 'Recorded'], ['saved', 'Saved'], ['notes', 'Notes'], ['quizzes', 'Quizzes'], ['assignments', 'Assignments'], ['doubts', 'Doubts'], ['attendance', 'Attendance'], ['board', 'Leaderboard']];
    const body = el('div', {}, skeleton(2));
    const bar = el('div', { class: 'tabs', role: 'tablist' }, ...tabs.map(([k, l]) => el('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => go('batch', { id, tab: k }) }, l)));
    const renderers = { live: () => liveTab(id), lectures: () => lecturesTab(id, lesson), saved: () => savedTab(id), quizzes: () => quizzesTab(id), attendance: () => attendanceTab(id), notes: () => notesTab(id), assignments: () => assignmentsTab(id), doubts: () => doubtsTab(id), board: () => boardTab(id) };
    renderers[tab]().then(n => body.replaceChildren(n));
    return el('div', {}, el('h1', {}, batch?.name || 'Batch'), el('p', { class: 'lede' }, ''), bar, body);
  }

  async function lecturesTab(id, selected) {
    const [ls, done, savedRows] = await Promise.all([rows(q('lessons').select('id,title,video_url,video_path').eq('batch_id', id).order('created_at')), rows(q('lesson_progress').select('lesson_id')), rows(q('saved_lectures').select('lesson_id'))]);
    const savedIds = new Set(savedRows.map(r => r.lesson_id));
    if (!ls.length) return emptyState('No lectures yet', 'Your teachers have not uploaded any lectures to this batch.');
    const doneIds = new Set(done.map(d => d.lesson_id));
    const stage = el('div', {});
    const list = el('div', { class: 'card' });
    async function open(l) {
      list.querySelectorAll('.lec').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === l.id)));
      const head = el('h2', {}, l.title);
      const mark = el('button', { class: 'ub-btn', type: 'button' }, doneIds.has(l.id) ? 'Completed' : 'Mark as completed');
      mark.addEventListener('click', async () => {
        const { error } = await q('lesson_progress').upsert({ lesson_id: l.id, student_id: getUid() });
        if (error) return say(error.message);
        doneIds.add(l.id); mark.textContent = 'Completed';
        list.querySelector(`[data-id="${l.id}"] .tick`).classList.add('done');
      });
      let media;
      if (l.video_path) {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(l.video_path, 3600);
        if (error) say(error.message);
        media = el('video', { controls: true, playsinline: true, preload: 'metadata', controlsList: 'nodownload', src: data?.signedUrl });
      } else media = el('a', { class: 'ub-btn primary', href: l.video_url, target: '_blank', rel: 'noopener noreferrer' }, icon('play'), 'Open video');
      if (media.tagName === 'VIDEO') trackWatching(media, l.id, id);
      const save = el('button', { class: 'ub-btn', type: 'button' }, savedIds.has(l.id) ? 'Saved' : 'Save for later');
      save.addEventListener('click', async () => {
        const on = !savedIds.has(l.id);
        const { error } = on ? await q('saved_lectures').insert({ lesson_id: l.id }) : await q('saved_lectures').delete().eq('lesson_id', l.id);
        if (error) return say(error.message);
        on ? savedIds.add(l.id) : savedIds.delete(l.id);
        save.textContent = on ? 'Saved' : 'Save for later';
      });
      stage.replaceChildren(media, el('div', { class: 'sec-head' }, head, el('span', { class: 'btn-row' }, save, mark)));
    }
    ls.forEach(l => list.append(el('button', { class: 'lec', type: 'button', 'data-id': l.id, onclick: () => open(l) }, el('span', { class: 'tick' + (doneIds.has(l.id) ? ' done' : '') }), l.title)));
    open(ls.find(l => l.id === selected) || ls.find(l => !doneIds.has(l.id)) || ls[0]);
    return el('div', { class: 'player' }, stage, list);
  }


  // Counts watched time: 30 seconds are sent every 30 seconds while the video is actually playing.
  function trackWatching(video, lessonId, batchId) {
    let timer = null;
    const stop = () => { clearInterval(timer); timer = null; };
    video.addEventListener('playing', () => {
      if (timer) return;
      timer = setInterval(() => {
        if (!video.isConnected) return stop();
        supabase.rpc('heartbeat', { p_kind: 'recorded', p_ref: lessonId, p_batch: batchId, p_secs: 30 });
      }, 30000);
    });
    ['pause', 'ended'].forEach(ev => video.addEventListener(ev, stop));
  }

  const clock = d => new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  const statusPill = st => el('span', { class: 'pill ' + ({ present: 'ok', late: 'warn', partial: 'warn', absent: 'bad' }[st] || '') }, { present: 'Present', late: 'Late', partial: 'Left early', absent: 'Missed' }[st] || st);

  async function liveTab(id) {
    const cls = await rows(q('live_classes').select('id,title,starts_at,duration_min').eq('batch_id', id).order('starts_at'));
    const now = Date.now(), start = c => new Date(c.starts_at).getTime(), end = c => start(c) + c.duration_min * 60000;
    const active = cls.filter(c => now >= start(c) - 600000 && now <= end(c));
    const upcoming = cls.filter(c => now < start(c) - 600000);
    if (!active.length && !upcoming.length) return emptyState('No live classes scheduled', 'When your teacher schedules a class, it appears here. Past classes are under Attendance.');
    const card = (c, isLive) => el('div', { class: 'card live-card' + (isLive ? ' on' : '') },
      el('div', { class: 'grow' }, isLive ? el('span', { class: 'pill ok' }, now >= start(c) ? 'Live now' : 'Opening soon') : false, el('h3', {}, c.title), el('small', { class: 'num' }, `${clock(c.starts_at)} · ${c.duration_min} min`)),
      isLive ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('live', { id: c.id, batch: id }) }, 'Join class')
             : el('span', { class: 'pill' }, 'Opens 10 min before'));
    return el('div', { class: 'stack' }, ...active.map(c => card(c, true)), ...upcoming.map(c => card(c, false)));
  }

  // The live room. Attendance is recorded from the moment the server accepts the join.
  async function liveRoom({ id, batch }) {
    const back = () => go('batch', { id: batch, tab: 'live' });
    const [{ data: c }, joined] = await Promise.all([q('live_classes').select('title,starts_at,duration_min').eq('id', id).single(), supabase.rpc('join_live', { p_live: id })]);
    if (joined.error) return emptyState('You cannot join yet', joined.error.message, { label: 'Back to live classes', run: back });
    const url = joined.data || '';
    const embed = /^https:\/\/[^/]*(youtube\.com|youtube-nocookie\.com)\/embed\//.test(url);
    const spent = el('b', { class: 'num' }, '00:00');
    let secs = 0;
    const tick = setInterval(() => {
      const room = spent.isConnected;
      if (!room) return clearInterval(tick);
      secs++;
      spent.textContent = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
      if (secs % 30 === 0) supabase.rpc('heartbeat', { p_kind: 'live', p_ref: id, p_batch: batch, p_secs: 30 });
    }, 1000);
    return el('div', {}, el('h1', {}, c.title), el('p', { class: 'lede' }, `Your attendance is recorded automatically while this page stays open. Time in class: `, spent),
      embed ? el('iframe', { class: 'live-frame', src: url, allow: 'autoplay; fullscreen', allowfullscreen: true, title: c.title, referrerpolicy: 'no-referrer' })
            : el('div', { class: 'card' }, el('p', {}, 'This class runs in your teacher\'s meeting link. Open it in a new tab and keep this page open so your time is counted.'),
                el('a', { class: 'ub-btn primary', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open class link')),
      el('p', {}, el('button', { class: 'ub-btn', type: 'button', onclick: back }, 'Leave class')));
  }

  async function savedTab(id) {
    const saved = await rows(q('saved_lectures').select('lesson_id,saved_at,lessons!inner(id,title,batch_id)').eq('lessons.batch_id', id).order('saved_at', { ascending: false }));
    if (!saved.length) return emptyState('Nothing saved yet', 'Use "Save for later" on a recorded lecture to keep it here.', { label: 'Go to recorded lectures', run: () => go('batch', { id, tab: 'lectures' }) });
    return el('div', { class: 'card' }, saved.map(s => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, s.lessons.title), el('small', {}, 'Saved ' + date(s.saved_at))),
      el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('batch', { id, tab: 'lectures', lesson: s.lesson_id }) }, 'Watch'),
      el('button', { class: 'ub-btn', type: 'button', onclick: async e => { await q('saved_lectures').delete().eq('lesson_id', s.lesson_id); e.target.closest('.row-item').remove(); } }, 'Remove'))));
  }

  async function quizzesTab(id) {
    const { data, error } = await supabase.rpc('my_quizzes', { b: id });
    if (error) say(error.message);
    const list = data || [];
    if (!list.length) return emptyState('No quizzes yet', 'Quizzes are scored the moment you submit.');
    const now = Date.now();
    return el('div', { class: 'stack' }, ...list.map(z => {
      const done = !!z.submitted_at, notOpen = z.opens_at && new Date(z.opens_at) > now, closed = z.closes_at && new Date(z.closes_at) < now;
      return el('div', { class: 'card live-card' }, el('div', { class: 'grow' }, el('h3', {}, z.title), el('small', { class: 'num' }, `${z.questions} questions · ${z.total} marks · ${z.duration_min} min`)),
        done ? el('span', { class: 'pill ok num' }, `${z.score} / ${z.total}`) : false,
        done ? el('button', { class: 'ub-btn', type: 'button', onclick: () => go('quiz', { id: z.id, batch: id, result: true }) }, 'View result')
          : notOpen ? el('span', { class: 'pill' }, 'Opens ' + clock(z.opens_at)) : closed ? el('span', { class: 'pill bad' }, 'Closed')
          : el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go('quiz', { id: z.id, batch: id }) }, 'Start quiz'));
    }));
  }

  async function quizRun({ id, batch, result }) {
    const back = () => go('batch', { id: batch, tab: 'quizzes' });
    if (result) return quizResult(id, back);
    const [{ data: z }, started] = await Promise.all([q('quizzes').select('title,duration_min').eq('id', id).single(), supabase.rpc('start_quiz', { qz: id })]);
    if (started.error) return emptyState('You cannot start this quiz', started.error.message, { label: 'Back', run: back });
    const { data: paper } = await supabase.rpc('quiz_paper', { qz: id });
    if (!paper?.length) return emptyState('This quiz has no questions yet', 'Please check again later.', { label: 'Back', run: back });
    const picks = {};
    let i = 0, finished = false;
    const deadline = new Date(started.data).getTime() + z.duration_min * 60000;
    const timer = el('b', { class: 'num' }), body = el('div', { class: 'card' }), palette = el('div', { class: 'palette' });
    async function submit() {
      if (finished) return;
      finished = true; clearInterval(tick);
      const { error } = await supabase.rpc('submit_quiz', { qz: id, picks });
      if (error) { say(error.message); return back(); }
      go('quiz', { id, batch, result: true });
    }
    const tick = setInterval(() => {
      if (!timer.isConnected) return clearInterval(tick);
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      timer.textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
      if (left === 0) submit();
    }, 500);
    function draw() {
      const p = paper[i];
      body.replaceChildren(el('small', { class: 'num' }, `Question ${i + 1} of ${paper.length} · ${p.marks} mark${p.marks > 1 ? 's' : ''}`), el('h2', {}, p.question),
        el('div', { class: 'stack', role: 'radiogroup' }, ...p.options.map((o, k) => el('button', { class: 'choice', type: 'button', role: 'radio', 'aria-checked': String(picks[p.id] === k), onclick: () => { picks[p.id] = k; draw(); } }, o))),
        el('div', { class: 'btn-row' }, el('button', { class: 'ub-btn', type: 'button', disabled: i === 0, onclick: () => { i--; draw(); } }, 'Previous'),
          i < paper.length - 1 ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { i++; draw(); } }, 'Next')
            : el('button', { class: 'ub-btn primary', type: 'button', onclick: () => { if (confirm(`Submit now? You answered ${Object.keys(picks).length} of ${paper.length}.`)) submit(); } }, 'Submit quiz')));
      palette.replaceChildren(...paper.map((q2, k) => el('button', { type: 'button', 'aria-current': String(k === i), class: picks[q2.id] != null ? 'done' : '', 'aria-label': 'Question ' + (k + 1), onclick: () => { i = k; draw(); } }, String(k + 1))));
    }
    draw();
    return el('div', {}, el('div', { class: 'sec-head' }, el('h1', {}, z.title), el('span', { class: 'pill warn' }, 'Time left ', timer)), el('div', { class: 'quiz-grid' }, body, el('div', { class: 'card' }, el('h3', {}, 'Questions'), palette)));
  }

  async function quizResult(id, back) {
    const { data, error } = await supabase.rpc('quiz_result', { qz: id });
    if (error || !data?.length) return emptyState('No result yet', error?.message || 'Submit the quiz to see your result.', { label: 'Back', run: back });
    const got = data.filter(r => r.is_correct).reduce((a, r) => a + r.marks, 0), total = data.reduce((a, r) => a + r.marks, 0);
    const topics = {};
    data.forEach(r => { const t = r.topic || 'General'; topics[t] ||= [0, 0]; topics[t][1]++; if (r.is_correct) topics[t][0]++; });
    return el('div', {}, el('h1', {}, 'Your result'),
      el('div', { class: 'stats' }, el('div', { class: 'stat' }, el('b', { class: 'num' }, `${got} / ${total}`), el('span', {}, 'Score')), el('div', { class: 'stat' }, el('b', { class: 'num' }, percent(got, total) + '%'), el('span', {}, 'Percentage')),
        el('div', { class: 'stat' }, el('b', { class: 'num' }, `${data.filter(r => r.is_correct).length} of ${data.length}`), el('span', {}, 'Correct answers'))),
      el('div', { class: 'sec-head' }, el('h2', {}, 'By topic')),
      el('div', { class: 'card' }, Object.entries(topics).map(([t, [a, b]]) => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, t), el('div', { class: 'bar-track' }, el('i', { progress: percent(a, b) }))), el('span', { class: 'num' }, `${a}/${b}`)))),
      el('div', { class: 'sec-head' }, el('h2', {}, 'Review')),
      el('div', { class: 'card' }, data.map((r, k) => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', { class: 'wrap' }, `${k + 1}. ${r.question}`),
        el('small', {}, r.is_correct ? `Correct: ${r.options[r.correct_index]}` : `You chose ${r.your_pick != null ? r.options[r.your_pick] : 'nothing'}. Correct: ${r.options[r.correct_index]}`)), el('span', { class: 'pill ' + (r.is_correct ? 'ok' : 'bad') }, r.is_correct ? 'Correct' : 'Wrong')))),
      el('p', {}, el('button', { class: 'ub-btn', type: 'button', onclick: back }, 'Back to quizzes')));
  }

  async function attendanceTab(id) {
    const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const [{ data: classes }, watch, logins] = await Promise.all([supabase.rpc('my_attendance', { b: id }),
      rows(q('watch_log').select('seconds').eq('batch_id', id).neq('kind', 'portal').gte('day', since)),
      rows(q('login_events').select('at').gte('at', new Date(Date.now() - 30 * 864e5).toISOString()))]);
    const list = classes || [], attended = list.filter(c => c.status === 'present' || c.status === 'late').length;
    const mins = Math.round(watch.reduce((a, w) => a + w.seconds, 0) / 60), days = new Set(logins.map(l => l.at.slice(0, 10))).size;
    return el('div', {}, el('div', { class: 'stats' },
      ...[[list.length ? percent(attended, list.length) + '%' : 'None yet', 'Live class attendance'], [`${attended} of ${list.length}`, 'Classes attended'], [mins + ' min', 'Watched this week'], [days + (days === 1 ? ' day' : ' days'), 'Logged in, last 30 days']]
        .map(([n, l]) => el('div', { class: 'stat' }, el('b', { class: 'num' }, n), el('span', {}, l)))),
      el('p', { class: 'lede' }, 'Present means you stayed for at least 60% of the class and joined within 10 minutes of the start.'),
      list.length ? el('div', { class: 'card' }, list.map(c => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, c.title), el('small', { class: 'num' }, `${clock(c.starts_at)} · stayed ${c.minutes} of ${c.duration_min} min`)), statusPill(c.status))))
        : emptyState('No finished classes yet', 'Your attendance for each live class is listed here.'));
  }

  async function notesTab(id) {
    const ms = await rows(q('materials').select('title,url,kind,created_at').eq('batch_id', id).order('created_at', { ascending: false }));
    if (!ms.length) return emptyState('No notes yet', 'Notes and practice sheets will show up here.');
    return el('div', { class: 'card' }, ms.map(m => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, m.title), el('small', {}, date(m.created_at))),
      el('span', { class: 'pill' }, m.kind), el('a', { class: 'ub-btn', href: m.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open'))));
  }

  async function assignmentsTab(id) {
    const as = await rows(q('assignments').select('title,details,due_date').eq('batch_id', id).order('due_date', { nullsFirst: false }));
    if (!as.length) return emptyState('No assignments', 'Nothing has been assigned in this batch.');
    return el('div', { class: 'card' }, as.map(a => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, a.title), el('small', {}, a.details || '')), a.due_date ? el('span', { class: 'pill warn num' }, 'Due ' + date(a.due_date)) : false)));
  }

  async function doubtsTab(id) {
    const list = el('div', {});
    const input = el('textarea', { name: 'question', required: true, minlength: 5, maxlength: 1000, rows: 3, 'aria-label': 'Your question' });
    const form = el('form', { class: 'form' }, el('label', {}, 'Ask your teacher', input), el('button', { class: 'ub-btn primary', type: 'submit' }, 'Send question'));
    async function draw() {
      const ds = await rows(q('doubts').select('question,answer,created_at').eq('batch_id', id).order('created_at', { ascending: false }));
      list.replaceChildren(ds.length ? el('div', { class: 'card' }, ds.map(d => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, d.question), el('small', {}, d.answer || 'Waiting for your teacher')), el('span', { class: 'pill ' + (d.answer ? 'ok' : 'warn') }, d.answer ? 'Answered' : 'Open'))))
        : emptyState('No questions yet', 'Ask your first doubt above.'));
    }
    form.addEventListener('submit', async e => { e.preventDefault(); const { error } = await q('doubts').insert({ batch_id: id, question: input.value }); if (error) return say(error.message); input.value = ''; draw(); });
    draw();
    return el('div', {}, form, list);
  }

  async function boardTab(id) {
    const board = await leaderboard(id);
    if (!board?.length) return emptyState('No rankings yet', 'Ranks appear after your first test is marked.');
    return el('div', { class: 'card' }, ...leaderboardCard(board));
  }

  async function practice() {
    const ms = await rows(q('materials').select('title,url,kind,batches(name)').in('kind', ['practice', 'quiz']).order('created_at', { ascending: false }));
    const wrap = el('div', {}, el('h1', {}, 'Practice'), el('p', { class: 'lede' }, 'Practice sheets and quiz links from your batches.'));
    wrap.append(ms.length ? el('div', { class: 'card' }, ms.map(m => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, m.title), el('small', {}, m.batches?.name || '')), el('span', { class: 'pill' }, m.kind),
      el('a', { class: 'ub-btn', href: m.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open')))) : emptyState('Nothing to practise yet', 'Your teachers will add practice sets here.'));
    return wrap;
  }

  return { home, batches, batch: workspace, practice, live: liveRoom, quiz: quizRun };
}
