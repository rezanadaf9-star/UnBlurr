// Student portal screens. Routes are hash routes, e.g. #home, #batch/<id>/lectures, #lecture/<batch>/<lesson>.
import { el } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { date, percent, firstName, initials, rupee } from './ui/format.js';
import { batchCard, emptyState, ring, skeleton } from './ui/components.js';
import { createQuiz } from './student-quiz.js';
import { createPractice } from './student-practice.js';
import { pay } from './pay.js';

const BUCKET = 'lecture-videos';
const clock = d => new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const until = ts => { const m = Math.round((new Date(ts) - Date.now()) / 60000); if (m < 1) return 'any moment'; if (m < 60) return `in ${m} min`; if (m < 1440) return `in ${Math.floor(m / 60)}h ${m % 60}m`; const d = Math.floor(m / 1440); return `in ${d} day${d > 1 ? 's' : ''}`; };
const ago = ts => { const s = (Date.now() - new Date(ts)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return date(ts); };
const normPhone = x => { const d = x.replace(/[^\d+]/g, ''); return /^\+\d{10,15}$/.test(d) ? d : /^\d{10}$/.test(d) ? '+91' + d : /^91\d{10}$/.test(d) ? '+' + d : null; };
// Turns a normal YouTube link into an embeddable one. Anything else stays a plain link.
const ytEmbed = url => { try { const u = new URL(url); const id = u.hostname.includes('youtu.be') ? u.pathname.slice(1) : u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : u.hostname.includes('youtube.com') ? u.searchParams.get('v') : null; return id && /^[\w-]{6,15}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null; } catch (e) { return null; } };
const art = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };   // static markup only, never user text

export function createStudentViews({ supabase, getUid, getProfile, getBatches, say, go }) {
  const q = t => supabase.from(t);
  const quizzes = createQuiz({ supabase, getUid, say, go: r => go(r) });
  const pset = createPractice({ supabase, say, go: r => go(r) });
  const rows = async query => { const { data, error } = await query; if (error) say(error.message); return data || []; };
  const back = (label, route) => el('button', { class: 'back-link', type: 'button', onclick: () => go(route) }, icon('back'), label);
  const head = (title, lede) => (lede ? [el('h1', {}, title), el('p', { class: 'lede' }, lede)] : [el('h1', {}, title)]);
  const row = (ic, label, sub, onclick, extra) => el('button', { class: 'menu-row', type: 'button', onclick }, el('span', { class: 'mr-ico' }, icon(ic)), el('span', { class: 'grow' }, el('b', {}, label), sub ? el('small', {}, sub) : false), extra || false, icon('chevR'));

  async function leaderboard(batchId) { const { data, error } = await supabase.rpc('batch_leaderboard', { b: batchId, lim: 10 }); return error ? null : data; }
  function podium(list) {
    const top = list.filter(r => r.rank <= 3), me = list.find(r => r.is_me);
    return [el('div', { class: 'podium' }, ...top.map(r => el('div', { class: 'p' + r.rank }, el('span', { class: 'medal' }, icon('medal')), el('span', { class: 'pn' }, r.display_name), el('small', { class: 'num' }, `${r.score} marks`), el('b', { class: 'num' }, '#' + r.rank)))),
      me && el('div', { class: 'me-row' }, el('span', {}, 'Your rank'), el('b', { class: 'num' }, '#' + me.rank + ' \u00b7 ' + me.score + ' marks'))];
  }

  /* ================================================================ HOME */
  const comingSoon = () => el('section', { class: 'soon', 'aria-label': 'Coming soon' },
    el('div', { class: 'soon-body' },
      el('span', { class: 'soon-badge' }, icon('spark'), 'Coming soon'),
      el('h2', {}, 'Something big is coming'),
      el('p', {}, 'We are building a next-generation AI learning platform, made for students like you. Get ready to be surprised.'),
      el('div', { class: 'soon-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))),
    art('<svg class="soon-art" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#01d3d4"/><stop offset="1" stop-color="#7c5cff"/></linearGradient></defs><circle cx="100" cy="100" r="86" fill="none" stroke="url(#sg)" stroke-width="1.5" stroke-dasharray="3 7" class="o1"/><circle cx="100" cy="100" r="62" fill="none" stroke="url(#sg)" stroke-width="1.5" class="o2"/><circle cx="100" cy="100" r="38" fill="url(#sg)" opacity=".18"/><path d="M100 70l7 23 23 7-23 7-7 23-7-23-23-7 23-7z" fill="url(#sg)"/><circle cx="186" cy="100" r="5" fill="#01d3d4" class="o1"/><circle cx="38" cy="58" r="4" fill="#7c5cff" class="o2"/></svg>'));

  async function home() {
    const wrap = el('div', { class: 'home' }, skeleton(4));
    (async () => {
      const profile = getProfile(), enr = getBatches();
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
      const [lessons, done, news, assignments, liveNext, watch, explore] = await Promise.all([
        rows(q('lessons').select('id,title,batch_id').order('created_at')),
        rows(q('lesson_progress').select('lesson_id')),
        rows(q('announcements').select('title,body,created_at,batches(name)').order('created_at', { ascending: false }).limit(3)),
        rows(q('assignments').select('id,title,due_date,batch_id,kind,batches(name)').gte('due_date', new Date().toISOString().slice(0, 10)).order('due_date').limit(4)),
        rows(q('live_classes').select('id,title,starts_at,duration_min,batch_id,batches(name)').gte('starts_at', new Date(Date.now() - 36e5).toISOString()).order('starts_at').limit(3)),
        rows(q('watch_log').select('seconds').neq('kind', 'portal').gte('day', weekAgo)),
        rows(q('batches').select('*').eq('status', 'published').eq('mode', 'online').order('created_at'))
      ]);
      const doneIds = new Set(done.map(d => d.lesson_id)), mine = new Set(enr.map(e => e.id));
      const myLessons = lessons.filter(l => mine.has(l.batch_id)), next = myLessons.find(l => !doneIds.has(l.id));
      const hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
      const out = [el('div', { class: 'hello' }, el('div', {}, el('h1', {}, `${greet}, ${firstName(profile.full_name)}`), el('p', { class: 'lede' }, enr.length ? 'Here is where you left off.' : 'You are not in a batch yet. Pick a course below to begin.')), el('span', { class: 'when' }, new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))), comingSoon()];

      const liveNow = liveNext.filter(c => Date.now() >= new Date(c.starts_at).getTime() - 600000 && Date.now() <= new Date(c.starts_at).getTime() + c.duration_min * 60000);
      if (liveNow.length) out.push(...liveNow.map(c => el('section', { class: 'live-hero' }, el('div', { class: 'grow' }, el('span', { class: 'live-badge' }, el('i'), 'Live now'), el('h2', {}, c.title), el('p', {}, c.batches?.name || '')),
        el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go(`live/${c.batch_id}/${c.id}`) }, icon('play'), 'Join class'))));
      if (next) out.push(el('section', { class: 'resume' }, el('div', { class: 'grow' }, el('p', {}, 'Continue learning'), el('h2', {}, next.title), el('p', {}, enr.find(e => e.id === next.batch_id)?.name || '')),
        el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go(`lecture/${next.batch_id}/${next.id}`) }, icon('play'), 'Resume lecture')));
      if (enr.length) out.push(el('section', { class: 'stats' }, ...[[percent(doneIds.size, myLessons.length) + '%', 'Course completed'], [`${doneIds.size} of ${myLessons.length}`, 'Lectures watched'], [Math.round(watch.reduce((a, w) => a + w.seconds, 0) / 60) + ' min', 'Studied this week']]
        .map(([n, l]) => el('div', { class: 'stat' }, el('b', { class: 'num' }, String(n)), el('span', {}, l)))));

      const left = [], right = [];
      if (enr.length) {
        left.push(el('div', { class: 'sec-head' }, el('h2', {}, 'My batch')), el('div', { class: 'stack' }, ...enr.map(e => el('button', { class: 'card batch-line', type: 'button', onclick: () => go(`batch/${e.id}/lectures`) },
          ring(percent(lessons.filter(l => l.batch_id === e.id && doneIds.has(l.id)).length, lessons.filter(l => l.batch_id === e.id).length)), el('span', { class: 'grow' }, el('b', {}, e.name), el('small', {}, ` ${lessons.filter(l => l.batch_id === e.id).length} lectures`)), icon('chevR')))));
      }
      right.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Upcoming live classes')), el('div', { class: 'card' }, liveNext.length ? liveNext.map(c => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, c.title), el('small', { class: 'num' }, `${c.batches?.name || ''} \u00b7 ${clock(c.starts_at)}`)))) : el('p', { class: 'lede' }, 'No live classes coming up.')));
      if (assignments.length) right.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Due soon')), el('div', { class: 'card' }, assignments.map(a => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, a.title), el('small', {}, a.batches?.name || '')), el('span', { class: 'pill warn num' }, date(a.due_date))))));
      if (news.length) right.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Announcements')), el('div', { class: 'card' }, news.map(n => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, n.title), el('small', {}, n.body))))));
      if (enr.length) { const board = await leaderboard(enr[0].id); if (board?.length) right.unshift(el('div', { class: 'sec-head' }, el('h2', {}, 'Leaderboard')), el('div', { class: 'card' }, ...podium(board))); }
      if (left.length || right.length) out.push(el('div', { class: 'cols' }, el('div', {}, ...left), el('div', {}, ...right)));

      const others = explore.filter(b => !mine.has(b.id));
      if (others.length) out.push(el('div', { class: 'sec-head' }, el('h2', {}, 'Explore other courses')), el('div', { class: 'batch-grid' }, ...others.map(b => batchCard(b, { supabase, base: '../' }))));
      wrap.replaceChildren(...out);
    })();
    return wrap;
  }

  /* =========================================================== LECTURES */
  const batchBar = (id, tab) => {
    const list = getBatches();
    if (list.length < 2) return el('p', { class: 'batch-name' }, list.find(b => b.id === id)?.name || '');
    const sel = el('select', { 'aria-label': 'Switch batch', onchange: e => go(`batch/${e.target.value}/${tab}`) }, ...list.map(b => el('option', { value: b.id, selected: b.id === id }, b.name)));
    return el('label', { class: 'batch-switch' }, icon('book'), sel);
  };

  async function lectures(id, focus) {
    const wrap = el('div', {}, ...head('Lectures'), batchBar(id, 'lectures'), skeleton(3));
    (async () => {
      const [cls, ls, done, saved, att] = await Promise.all([
        rows(q('live_classes').select('id,title,starts_at,duration_min').eq('batch_id', id).order('starts_at')),
        rows(q('lessons').select('id,title,video_path,video_url').eq('batch_id', id).order('created_at')),
        rows(q('lesson_progress').select('lesson_id')), rows(q('saved_lectures').select('lesson_id,saved_at')),
        supabase.rpc('my_attendance', { b: id }).then(r => r.data || [])]);
      const now = Date.now(), start = c => new Date(c.starts_at).getTime(), end = c => start(c) + c.duration_min * 60000;
      const active = cls.filter(c => now >= start(c) - 600000 && now <= end(c));
      const upcoming = cls.filter(c => now < start(c) - 600000);
      const missed = att.filter(a => a.status === 'absent' || a.status === 'partial').slice(0, 6);
      const doneIds = new Set(done.map(d => d.lesson_id)), savedIds = new Set(saved.map(s => s.lesson_id));
      const lecCard = (l, n) => el('button', { class: 'lec-card', type: 'button', onclick: () => go(`lecture/${id}/${l.id}`) },
        el('span', { class: 'lec-thumb' }, icon('play'), doneIds.has(l.id) ? el('i', { class: 'lec-done' }, icon('check')) : false),
        el('span', { class: 'lec-info' }, el('small', {}, `Lecture ${n}`), el('b', {}, l.title), el('span', { class: 'pill ' + (doneIds.has(l.id) ? 'ok' : '') }, doneIds.has(l.id) ? 'Watched' : 'New')));
      const out = [...head('Lectures'), batchBar(id, 'lectures')];

      if (active.length) out.push(...active.map(c => el('section', { class: 'live-hero', id: 'live' }, el('div', { class: 'grow' }, el('span', { class: 'live-badge' }, el('i'), now >= start(c) ? 'Live now' : 'Starting soon'), el('h2', {}, c.title), el('p', { class: 'num' }, `${clock(c.starts_at)} \u00b7 ${c.duration_min} min`)),
        el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go(`live/${id}/${c.id}`) }, icon('play'), 'Join live class'))));
      if (upcoming.length) out.push(el('div', { class: 'sec-head', id: 'upcoming' }, el('h2', {}, 'Upcoming live lectures')), el('div', { class: 'stack' }, ...upcoming.slice(0, 4).map((c, k) => el('article', { class: 'card up-card' },
        el('div', { class: 'up-date num' }, el('b', {}, new Date(c.starts_at).getDate()), el('span', {}, new Date(c.starts_at).toLocaleString('en-GB', { month: 'short' }))),
        el('div', { class: 'grow' }, k === 0 ? el('span', { class: 'pill ok' }, 'Next \u00b7 starts ' + until(c.starts_at)) : false, el('h3', {}, c.title), el('small', { class: 'num' }, `${clock(c.starts_at)} \u00b7 ${c.duration_min} min`)),
        el('span', { class: 'pill' }, 'Opens 10 min before')))));
      if (!active.length && !upcoming.length) out.push(el('div', { class: 'qz-none' }, icon('clock'), el('p', {}, 'No live lectures scheduled right now. Your recorded lectures are below.')));

      if (missed.length) out.push(el('div', { class: 'sec-head', id: 'missed' }, el('h2', {}, 'Missed lectures')), el('div', { class: 'card' }, missed.map(m => {
        const rec = ls.find(l => l.title.trim().toLowerCase() === m.title.trim().toLowerCase());
        return el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, m.title), el('small', { class: 'num' }, `${clock(m.starts_at)} \u00b7 stayed ${m.minutes} of ${m.duration_min} min`)),
          rec ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go(`lecture/${id}/${rec.id}`) }, 'Watch recording') : el('span', { class: 'pill bad' }, m.status === 'partial' ? 'Left early' : 'Missed'));
      })));

      out.push(el('div', { class: 'sec-head', id: 'recorded' }, el('h2', {}, 'Recorded lectures'), el('small', { class: 'num' }, `${doneIds.size} of ${ls.length} watched`)));
      out.push(ls.length ? el('div', { class: 'lec-grid' }, ...ls.map((l, k) => lecCard(l, k + 1))) : emptyState('No recorded lectures yet', 'Your teachers have not uploaded any lectures to this batch.'));
      const savedLs = ls.filter(l => savedIds.has(l.id));
      if (savedLs.length) out.push(el('div', { class: 'sec-head', id: 'saved' }, el('h2', {}, 'Saved lectures')), el('div', { class: 'lec-grid' }, ...savedLs.map(l => lecCard(l, ls.indexOf(l) + 1))));
      wrap.replaceChildren(...out);
      if (focus) document.getElementById(focus)?.scrollIntoView({ block: 'start' });
    })();
    return wrap;
  }

  // Wraps a player so it can go full screen. On phones it also turns to landscape.
  function withFullscreen(box, video) {
    const doc = document, active = () => doc.fullscreenElement || doc.webkitFullscreenElement;
    const btn = el('button', { class: 'lp-fs', type: 'button', 'aria-label': 'Full screen', onclick: async () => {
      if (active()) return (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
      try {
        if (box.requestFullscreen) await box.requestFullscreen();
        else if (box.webkitRequestFullscreen) box.webkitRequestFullscreen();
        else if (video?.webkitEnterFullscreen) return video.webkitEnterFullscreen();   // iPhone Safari uses its own player
        screen.orientation?.lock?.('landscape').catch(() => {});
      } catch (e) {}
    } }, icon('expand'));
    const onChange = () => { if (!box.isConnected) return doc.removeEventListener('fullscreenchange', onChange); if (!active()) screen.orientation?.unlock?.(); box.classList.toggle('is-full', !!active()); };
    doc.addEventListener('fullscreenchange', onChange);
    box.append(btn); return box;
  }

  async function lecture(batchId, lessonId) {
    const [ls, done, savedRows] = await Promise.all([rows(q('lessons').select('id,title,video_url,video_path,description,subject,created_at').eq('batch_id', batchId).order('created_at')), rows(q('lesson_progress').select('lesson_id')), rows(q('saved_lectures').select('lesson_id'))]);
    const idx = ls.findIndex(l => l.id === lessonId), l = ls[idx];
    if (!l) return emptyState('Lecture not found', 'It may have been removed.', { label: 'Back to lectures', run: () => go(`batch/${batchId}/lectures`) });
    const doneIds = new Set(done.map(d => d.lesson_id)), savedIds = new Set(savedRows.map(r => r.lesson_id));
    let media, video = null;
    if (l.video_path) {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(l.video_path, 3600);
      if (error) say(error.message);
      video = el('video', { controls: true, playsinline: true, preload: 'metadata', controlsList: 'nodownload nofullscreen', src: data?.signedUrl });
      media = video;
    } else if (ytEmbed(l.video_url)) media = el('iframe', { src: ytEmbed(l.video_url), title: l.title, allow: 'autoplay; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'no-referrer' });
    else media = el('div', { class: 'lp-link' }, el('p', {}, 'This lecture opens on another site.'), el('a', { class: 'ub-btn primary', href: l.video_url, target: '_blank', rel: 'noopener noreferrer' }, icon('play'), 'Open lecture'));
    const player = withFullscreen(el('div', { class: 'lp-player' }, media), video);
    if (video) { trackWatching(video, l.id, batchId); video.addEventListener('ended', async () => { const { error } = await q('lesson_progress').upsert({ lesson_id: l.id, student_id: getUid() }); if (!error) { doneIds.add(l.id); mark.replaceChildren(icon('check'), 'Completed'); } }); }

    const mark = el('button', { class: 'ub-btn' + (doneIds.has(l.id) ? ' on' : ''), type: 'button' }, icon('check'), doneIds.has(l.id) ? 'Completed' : 'Mark as completed');
    mark.addEventListener('click', async () => { const { error } = await q('lesson_progress').upsert({ lesson_id: l.id, student_id: getUid() }); if (error) return say(error.message); doneIds.add(l.id); mark.classList.add('on'); mark.replaceChildren(icon('check'), 'Completed'); });
    const save = el('button', { class: 'ub-btn' + (savedIds.has(l.id) ? ' on' : ''), type: 'button' }, icon('bookmark'), savedIds.has(l.id) ? 'Saved' : 'Save');
    save.addEventListener('click', async () => { const on = !savedIds.has(l.id); const { error } = on ? await q('saved_lectures').insert({ lesson_id: l.id }) : await q('saved_lectures').delete().eq('lesson_id', l.id); if (error) return say(error.message); on ? savedIds.add(l.id) : savedIds.delete(l.id); save.classList.toggle('on', on); save.replaceChildren(icon('bookmark'), on ? 'Saved' : 'Save'); });

    const nextL = ls[idx + 1];
    const side = () => el('div', { class: 'lp-list' }, ...ls.map((x, k) => el('button', { class: 'lp-item', type: 'button', 'aria-current': String(x.id === l.id), onclick: () => go(`lecture/${batchId}/${x.id}`) },
      el('span', { class: 'lp-n num' }, String(k + 1)), el('span', { class: 'grow' }, x.title), doneIds.has(x.id) ? el('span', { class: 'lp-tick' }, icon('check')) : false)));
    return el('div', { class: 'lp' },
      back('Lectures', `batch/${batchId}/lectures`),
      el('div', { class: 'lp-grid' },
        el('div', { class: 'lp-main' }, player,
          el('h1', { class: 'lp-h1' }, l.title),
          el('div', { class: 'lp-tags' }, l.subject ? el('span', {}, l.subject) : false, el('span', {}, l.video_path || l.video_url ? 'Recorded lecture' : 'Lecture')),
          el('p', { class: 'lp-date num' }, new Date(l.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).replace(',', ',')),
          l.description ? el('p', { class: 'lp-desc' }, l.description) : false,
          el('div', { class: 'btn-row' }, save, mark, nextL ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => go(`lecture/${batchId}/${nextL.id}`) }, 'Next lecture', icon('arrowR')) : false),
          await commentsBox(l.id),
          el('details', { class: 'lp-more' }, el('summary', {}, `All lectures (${ls.length})`), side())),
        el('aside', { class: 'lp-side' }, el('h2', {}, 'Lectures'), side())));
  }

  // Discussion: comments, replies (any depth), @mentions, Delete for your own, and teacher/admin badges.
  async function commentsBox(lessonId) {
    const me = getProfile();
    const list = el('div', { class: 'cm-list' }), countBadge = el('span', { class: 'cm-count num' }, '0');
    const hidden = new Set(), openReply = { id: null };
    let all = [];
    // "@Md Jakariya hello" -> the name is highlighted. The name list comes from the comments on this page.
    const names = () => [...new Set(all.map(c => c.author))].sort((a, b) => b.length - a.length);
    const body = text => { const n = names().find(x => text.startsWith('@' + x)); return n ? [el('mark', {}, '@' + n), text.slice(n.length + 1)] : [text]; };
    const composer = (parent, prefill, onDone) => {
      const input = el('textarea', { rows: 1, maxlength: 600, placeholder: parent ? 'Write a reply\u2026' : 'Write a comment\u2026', 'aria-label': parent ? 'Your reply' : 'Your comment' }, prefill || '');
      const send = el('button', { class: 'ub-btn primary', type: 'submit' }, icon('send'), parent ? 'Reply' : 'Post');
      const f = el('form', { class: 'cm-form' }, el('span', { class: 'cm-av' }, initials(me.full_name)), input, send);
      f.addEventListener('submit', async e => { e.preventDefault(); const text = input.value.trim(); if (!text) return; send.disabled = true;
        const { error } = await q('lesson_comments').insert({ lesson_id: lessonId, body: text, parent_id: parent || null }); send.disabled = false; if (error) return say(error.message); input.value = ''; onDone?.(); draw(); });
      return f;
    };
    const node = (c, depth) => {
      const kids = all.filter(x => x.parent_id === c.id).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      const open = !hidden.has(c.id);
      return el('div', { class: 'cm' + (depth ? ' reply' : '') },
        el('span', { class: 'cm-av' + (c.badge ? ' t' : '') }, initials(c.author)),
        el('div', { class: 'cm-main' },
          el('p', { class: 'cm-top' }, el('b', {}, c.author), c.badge ? el('span', { class: 'cm-badge' }, c.badge) : false, el('small', {}, ago(c.created_at))),
          el('p', { class: 'cm-body' }, ...body(c.body)),
          el('div', { class: 'cm-acts' }, el('button', { type: 'button', onclick: () => { openReply.id = openReply.id === c.id ? null : c.id; draw(); } }, 'Reply'),
            c.mine ? el('button', { type: 'button', class: 'del', onclick: async () => { if (!confirm('Delete this comment?')) return; const { error } = await q('lesson_comments').delete().eq('id', c.id); if (error) return say(error.message); draw(); } }, 'Delete') : false),
          openReply.id === c.id ? composer(c.id, `@${c.author} `, () => { openReply.id = null; }) : false,
          kids.length ? el('button', { type: 'button', class: 'cm-hide', onclick: () => { open ? hidden.add(c.id) : hidden.delete(c.id); draw(); } }, el('i'), open ? 'Hide replies' : `Show ${kids.length} repl${kids.length === 1 ? 'y' : 'ies'}`) : false,
          kids.length && open ? el('div', { class: 'cm-kids' }, ...kids.map(k => node(k, depth + 1))) : false));
    };
    async function draw() {
      const { data } = await supabase.rpc('lesson_comment_list', { p_lesson: lessonId });
      all = data || []; countBadge.textContent = String(all.length);
      const roots = all.filter(c => !c.parent_id);
      list.replaceChildren(...(roots.length ? roots.map(c => node(c, 0)) : [el('p', { class: 'lede' }, 'No comments yet. Be the first to write one.')]));
    }
    await draw();
    return el('section', { class: 'cm-box', 'aria-label': 'Discussion' },
      el('div', { class: 'cm-head' }, el('h2', {}, icon('chat'), 'Discussion'), countBadge),
      el('p', { class: 'cm-sub' }, 'Everyone in your class can see these comments. Teachers will reply to doubts.'),
      el('div', { class: 'cm-compose' }, composer(null)), list);
  }

  function trackWatching(video, lessonId, batchId) {
    let timer = null; const stop = () => { clearInterval(timer); timer = null; };
    video.addEventListener('playing', () => { if (timer) return; timer = setInterval(() => { if (!video.isConnected) return stop(); supabase.rpc('heartbeat', { p_kind: 'recorded', p_ref: lessonId, p_batch: batchId, p_secs: 30 }); }, 30000); });
    ['pause', 'ended'].forEach(ev => video.addEventListener(ev, stop));
  }

  // The live room. Attendance is recorded from the moment the server accepts the join.
  async function liveRoom(batchId, id) {
    const backTo = () => go(`batch/${batchId}/lectures`);
    const [{ data: c }, joined] = await Promise.all([q('live_classes').select('title,starts_at,duration_min').eq('id', id).single(), supabase.rpc('join_live', { p_live: id })]);
    if (joined.error) return emptyState('You cannot join yet', joined.error.message, { label: 'Back to lectures', run: backTo });
    const url = joined.data || '';
    const embed = /^https:\/\/[^/]*(youtube\.com|youtube-nocookie\.com)\/embed\//.test(url);
    const spent = el('b', { class: 'num' }, '00:00'); let secs = 0;
    const tick = setInterval(() => {
      if (!spent.isConnected) return clearInterval(tick);
      secs++; spent.textContent = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
      if (secs % 30 === 0) supabase.rpc('heartbeat', { p_kind: 'live', p_ref: id, p_batch: batchId, p_secs: 30 });
    }, 1000);
    return el('div', { class: 'lp' }, back('Lectures', `batch/${batchId}/lectures`),
      el('div', { class: 'lp-title' }, el('span', { class: 'live-badge dark' }, el('i'), 'Live'), el('h1', {}, c.title)),
      embed ? withFullscreen(el('div', { class: 'lp-player' }, el('iframe', { src: url, allow: 'autoplay; fullscreen', allowfullscreen: true, title: c.title, referrerpolicy: 'no-referrer' })))
            : el('div', { class: 'card' }, el('p', {}, 'This class runs in your teacher\u2019s meeting link. Open it in a new tab and keep this page open so your time is counted.'), el('a', { class: 'ub-btn primary', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open class link')),
      el('p', { class: 'lede' }, 'Your attendance is recorded automatically while this page stays open. Time in class: ', spent),
      el('p', {}, el('button', { class: 'ub-btn', type: 'button', onclick: backTo }, 'Leave class')));
  }

  /* ============================================================ PRACTICE */
  const SECTIONS = [
    { k: 'practice', t: 'Practice Questions', d: 'Solve questions and sharpen your concepts', ic: 'pencil' },
    { k: 'assignment', t: 'Assignments', d: 'Submit your work before the due date', ic: 'file' },
    { k: 'weekly', t: 'Weekly Questions', d: 'A fresh set to solve every week', ic: 'trophy' },
    { k: 'homework', t: 'Homework', d: 'Daily homework from your teachers', ic: 'book' },
    { k: 'notes', t: 'Notes & Material', d: 'Notes and study sheets in one place', ic: 'bookmark' }];

  async function practice(id, sec, extra) {
    if (sec === 'set') return pset.run(id, extra);
    const [as, ms] = await Promise.all([rows(q('assignments').select('id,title,details,due_date,kind,link_url,created_at').eq('batch_id', id).order('created_at', { ascending: false })), rows(q('materials').select('id,title,url,kind,created_at').eq('batch_id', id).order('created_at', { ascending: false }))]);
    const items = k => [...as.filter(a => a.kind === k).map(a => ({ title: a.title, text: a.details, due: a.due_date, url: a.link_url, at: a.created_at })),
      ...ms.filter(m => (k === 'practice' && m.kind === 'practice') || (k === 'notes' && m.kind === 'notes')).map(m => ({ title: m.title, url: m.url, at: m.created_at }))];
    if (sec) {
      const s = SECTIONS.find(x => x.k === sec), list = items(sec);
      const sets = sec === 'practice' ? await pset.browse(id) : false;
      return el('div', {}, back('Practice', `batch/${id}/practice`), el('h1', {}, s?.t || 'Practice'), el('p', { class: 'lede' }, s?.d || ''), sets || false,
        sets && list.length ? el('h2', { class: 'pz-h2' }, 'More material') : false,
        sets && !list.length ? false : list.length ? el('div', { class: 'stack' }, ...list.map(i => el('article', { class: 'card pr-item' }, el('span', { class: 'mr-ico' }, icon(s.ic)), el('div', { class: 'grow' }, el('h3', {}, i.title), i.text ? el('p', {}, i.text) : false, el('small', { class: 'num' }, 'Added ' + date(i.at))),
          el('div', { class: 'pr-act' }, i.due ? el('span', { class: 'pill ' + (new Date(i.due) < new Date(new Date().toDateString()) ? 'bad' : 'warn') + ' num' }, 'Due ' + date(i.due)) : false,
            i.url ? el('a', { class: 'ub-btn primary', href: i.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open') : false)))) : emptyState('Nothing here yet', 'Your teacher has not added anything in this section.'));
    }
    const setCount = await pset.countSets(id);
    return el('div', {}, ...head('Practice', 'Questions, assignments and homework for your batch.'), batchBar(id, 'practice'),
      el('div', { class: 'pr-grid' }, ...SECTIONS.map(s => { const n = items(s.k).length + (s.k === 'practice' ? setCount : 0);
        return el('button', { class: 'pr-card k-' + s.k, type: 'button', onclick: () => go(`batch/${id}/practice/${s.k}`) },
          el('span', { class: 'pr-art' }, el('i'), el('i'), el('i'), icon(s.ic)), el('span', { class: 'pr-body' }, el('b', {}, s.t), el('small', {}, s.d), el('span', { class: 'pill' }, n ? plural(n, 'item') : 'Empty')));
      })));
  }
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* ================================================================ MORE */
  async function more() {
    const p = getProfile(), enr = getBatches(), b = enr[0]?.id, offline = p.student_mode === 'offline';
    const L = (ic, t, s, r) => row(ic, t, s, () => go(r));
    const learning = b ? [L('play', 'Live lectures', 'Join live classes and see upcoming ones', `batch/${b}/lectures/live`), L('play', 'Recorded lectures', 'Watch anytime, at your pace', `batch/${b}/lectures/recorded`), L('bookmark', 'Saved lectures', 'Lectures you saved for later', `batch/${b}/lectures/saved`),
      L('list', 'Quizzes', 'Attempt quizzes and see your results', `batch/${b}/quizzes`), L('file', 'Assignments', 'Work to finish before the due date', `batch/${b}/practice/assignment`), L('book', 'Homework', 'Daily homework', `batch/${b}/practice/homework`),
      L('trophy', 'Weekly questions', 'New questions every week', `batch/${b}/practice/weekly`), L('bookmark', 'Notes', 'Notes and study material', `batch/${b}/practice/notes`)] : [];
    const account = [L('user', 'Edit profile', 'Name, mobile number and password', 'profile/edit'), L('rupee', 'Purchase history', 'Payments and receipts', 'profile/history'), L('megaphone', 'Announcements', 'News from your teachers', 'profile/news'),
      offline ? L('rupee', 'Fees', 'Instalments and receipts', 'profile/fees') : L('help', 'Ask a doubt', 'Send a question to your teacher', 'profile/doubts'), L('bell', 'Phone login', 'Log in with an SMS code', 'profile/phone')];
    const themeRow = row('spark', 'Dark mode', 'Switch the look of the app', () => document.getElementById('theme').click());
    return el('div', { class: 'more' },
      el('section', { class: 'me-card' }, el('span', { class: 'me-av' }, initials(p.full_name)), el('div', { class: 'grow' }, el('h1', {}, p.full_name || 'Student'), el('p', {}, p.login_code ? `ID ${p.login_code}` : (p.email || '')), el('span', { class: 'pill' }, offline ? 'Classroom student' : 'Online student'))),
      learning.length ? el('div', {}, el('h2', { class: 'grp' }, 'My learning'), el('div', { class: 'menu-card' }, ...learning)) : false,
      el('h2', { class: 'grp' }, 'Account'), el('div', { class: 'menu-card' }, ...account),
      el('h2', { class: 'grp' }, 'App'), el('div', { class: 'menu-card' }, themeRow, row('logout', 'Log out', '', async () => { await supabase.auth.signOut(); location.replace('../login.html'); })));
  }

  async function sub(name) {
    const wrapHead = t => [back('Profile', 'profile'), el('h1', {}, t)];
    if (name === 'edit') {
      const p = getProfile();
      const f = el('form', { class: 'form' }, el('label', {}, 'Full name', el('input', { name: 'full_name', value: p.full_name || '', maxlength: 100 })), el('label', {}, 'Mobile number', el('input', { name: 'phone', type: 'tel', value: p.phone || '' })),
        el('label', {}, 'New password (leave empty to keep it)', el('input', { name: 'password', type: 'password', minlength: 8, autocomplete: 'new-password' })), el('button', { class: 'ub-btn primary', type: 'submit' }, 'Save changes'));
      f.addEventListener('submit', async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)), patch = {};
        if (v.full_name) patch.full_name = v.full_name; if (v.phone) { const ph = normPhone(v.phone); if (!ph) return say('Enter a valid mobile number.'); patch.phone = ph; }
        if (Object.keys(patch).length) { const r = await q('profiles').update(patch).eq('id', getUid()); if (r.error) return say(r.error.message); Object.assign(p, patch); }
        if (v.password) { const r = await supabase.auth.updateUser({ password: v.password }); if (r.error) return say(r.error.message); f.password.value = ''; }
        say('Saved.'); });
      return el('div', {}, ...wrapHead('Edit profile'), f);
    }
    if (name === 'history') {
      const ps = await rows(q('payments').select('amount,status,created_at,batches(name)').order('created_at', { ascending: false }));
      return el('div', {}, ...wrapHead('Purchase history'), ps.length ? el('div', { class: 'card' }, ps.map(x => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, x.batches?.name || 'Fee instalment'), el('small', { class: 'num' }, date(x.created_at))), el('span', { class: 'num' }, rupee(x.amount)), el('span', { class: 'pill ' + (x.status === 'paid' || x.status === 'captured' ? 'ok' : 'warn') }, x.status)))) : emptyState('No payments yet', 'Your payments will show here.'));
    }
    if (name === 'news') {
      const ns = await rows(q('announcements').select('title,body,created_at,batches(name)').order('created_at', { ascending: false }));
      return el('div', {}, ...wrapHead('Announcements'), ns.length ? el('div', { class: 'stack' }, ns.map(n => el('article', { class: 'card' }, el('h3', {}, n.title), el('p', {}, n.body), el('small', { class: 'num' }, `${n.batches?.name || 'All students'} \u00b7 ${date(n.created_at)}`)))) : emptyState('No announcements', 'Nothing new right now.'));
    }
    if (name === 'fees') {
      const ins = await rows(q('installments').select('id,seq,total_parts,amount,due_date,status').order('due_date'));
      return el('div', {}, ...wrapHead('Fees'), ins.length ? el('div', { class: 'card' }, ins.map(i => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, `Part ${i.seq} of ${i.total_parts}`), el('small', { class: 'num' }, `${rupee(i.amount)} \u00b7 due ${date(i.due_date)}`)),
        i.status === 'due' ? el('button', { class: 'ub-btn primary', type: 'button', onclick: () => pay({ installment_id: i.id }, () => say('Payment received. Reopen this page in a moment to see the receipt.')).catch(e => say(e.message)) }, 'Pay online') : el('a', { class: 'ub-btn', href: '../receipt.html?id=' + i.id, target: '_blank', rel: 'noopener' }, 'Receipt')))) : emptyState('No instalments', 'Nothing is due.'));
    }
    if (name === 'phone') {
      const f = el('form', { class: 'form' }, el('p', { class: 'lede' }, 'Verify your mobile number once to log in with an SMS code. Needs the SMS setup from the guide.'), el('label', {}, 'Mobile number', el('input', { name: 'phone', type: 'tel', required: true })), el('label', {}, 'Code from SMS (leave empty to receive a code)', el('input', { name: 'code' })), el('button', { class: 'ub-btn primary', type: 'submit' }, 'Continue'));
      f.addEventListener('submit', async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)), phone = normPhone(v.phone); if (!phone) return say('Enter a 10-digit mobile number.');
        if (!v.code) { const r = await supabase.auth.updateUser({ phone }); return say(r.error ? r.error.message : 'Code sent. Type it above and press Continue.'); }
        const r = await supabase.auth.verifyOtp({ phone, token: v.code.trim(), type: 'phone_change' }); say(r.error ? r.error.message : 'Your number is verified.'); });
      return el('div', {}, ...wrapHead('Phone login'), f);
    }
    if (name === 'doubts') {
      const enr = getBatches(), list = el('div', {});
      if (!enr.length) return el('div', {}, ...wrapHead('Ask a doubt'), emptyState('Join a batch first', 'Doubts go to your batch teachers.'));
      const pick = el('select', { name: 'b' }, ...enr.map(b => el('option', { value: b.id }, b.name))), input = el('textarea', { required: true, minlength: 5, maxlength: 1000, rows: 3, 'aria-label': 'Your question' });
      const form = el('form', { class: 'form' }, enr.length > 1 ? el('label', {}, 'Batch', pick) : false, el('label', {}, 'Ask your teacher', input), el('button', { class: 'ub-btn primary', type: 'submit' }, 'Send question'));
      const draw = async () => { const ds = await rows(q('doubts').select('question,answer,created_at').order('created_at', { ascending: false })); list.replaceChildren(ds.length ? el('div', { class: 'card' }, ds.map(d => el('div', { class: 'row-item' }, el('div', { class: 'grow' }, el('b', {}, d.question), el('small', {}, d.answer || 'Waiting for your teacher')), el('span', { class: 'pill ' + (d.answer ? 'ok' : 'warn') }, d.answer ? 'Answered' : 'Open')))) : emptyState('No questions yet', 'Ask your first doubt above.')); };
      form.addEventListener('submit', async e => { e.preventDefault(); const { error } = await q('doubts').insert({ batch_id: pick.value, question: input.value }); if (error) return say(error.message); input.value = ''; draw(); });
      draw(); return el('div', {}, ...wrapHead('Ask a doubt'), form, list);
    }
    return more();
  }

  return { home, lectures, lecture, live: liveRoom, practice, more, sub, quizzes: opts => quizzes.page(opts), quiz: quizzes.run };
}
