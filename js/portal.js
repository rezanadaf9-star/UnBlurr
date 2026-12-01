// One small engine powers all three portals. Each "view" below is a menu item:
//   fields = a form to add something, save = what happens on submit, list = what to show.
// Real protection is Row Level Security in the database; this file only shows the screens.
import { supabase, configured } from './config/supabase.js';
import { pay } from './pay.js';
import { createStudentViews } from './student-views.js';
import { el as h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { emptyState } from './ui/components.js';
import { initials, date } from './ui/format.js';
import { STUDENT_LABELS, studentNav, studentMenu, STUDENT_TABS, AI_TUTOR_URL } from './student-nav.js';

const role = document.body.dataset.role;      // student | teacher | admin
const $ = s => document.querySelector(s);
const q = t => supabase.from(t);
const say = t => { $('#msg').textContent = t; };
const nul = x => (x === '' ? null : x);
let uid = null;
let profile = null;
const normPhone = x => { const d = x.replace(/[^\d+]/g, ''); return /^\+\d{10,15}$/.test(d) ? d : /^\d{10}$/.test(d) ? '+91' + d : /^91\d{10}$/.test(d) ? '+' + d : null; };

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);              // text is added with append(), never innerHTML
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
  e.append(...kids); return e;
}
async function rows(table, select, make, filter) {
  let r = q(table).select(select).order('created_at', { ascending: false });
  if (filter) r = filter(r);
  const { data, error } = await r;
  if (error) say(error.message);
  return (data || []).map(make);
}
const pairs = (t, sel, fn) => () => rows(t, sel, fn);
const link = (text, url) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);

// dropdown sources
const allBatches = pairs('batches', 'id,name', b => [b.id, b.name]);
const myBatches  = pairs('enrolments', 'batches(id,name)', e => [e.batches.id, e.batches.name]);
const taughtOnly = pairs('batch_teachers', 'batches(id,name)', e => [e.batches.id, e.batches.name]);
const taught     = () => (role === 'admin' ? allBatches() : taughtOnly());
const courses    = pairs('courses', 'id,title', c => [c.id, c.title]);
const everyone   = async () => [['', 'Everyone'], ...(await allBatches())];

const count = async (table, filter) => {
  let r = q(table).select('id', { count: 'exact', head: true });
  if (filter) r = filter(r);
  return (await r).count ?? 0;
};
const BUCKET = 'lecture-videos';
let current = ''; // the menu item that is open, so a button can refresh it

// One lecture: play an uploaded video or open a link. Students can mark it completed; teachers and admins can delete it.
function lessonNode(l, done) {
  const box = el('div', {}, `${l.title} (${l.batches?.name || ''}) `);
  if (l.video_url) box.append(link('Open video', l.video_url));
  if (l.video_path) {
    const play = el('button', { class: 'btn btn-primary', type: 'button', style: 'min-height:2.2rem' }, 'Play');
    play.addEventListener('click', async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(l.video_path, 3600);
      if (error) return say(error.message);
      const v = el('video', { controls: '', playsinline: '', preload: 'metadata', controlsList: 'nodownload', style: 'display:block;width:100%;max-width:48rem;margin-top:.75rem;border-radius:12px;background:#000' });
      v.src = data.signedUrl;
      play.replaceWith(v);
      v.play().catch(() => {});
    });
    box.append(play);
  }
  if (role === 'student' && done) {
    if (done.has(l.id)) box.append(' ✓ Completed');
    else {
      const b = el('button', { class: 'btn btn-ghost', type: 'button', style: 'min-height:2.2rem;margin-left:.5rem' }, 'Mark as completed');
      b.addEventListener('click', async () => {
        const { error } = await q('lesson_progress').insert({ lesson_id: l.id });
        error ? say(error.message) : show(current);
      });
      box.append(b);
    }
  }
  if (role !== 'student') {
    const d = el('button', { class: 'btn btn-ghost', type: 'button', style: 'min-height:2.2rem;margin-left:.5rem' }, 'Delete');
    d.addEventListener('click', async () => {
      if (!confirm('Delete this lecture?')) return;
      if (l.video_path) await supabase.storage.from(BUCKET).remove([l.video_path]);
      const { error } = await q('lessons').delete().eq('id', l.id);
      error ? say(error.message) : show(current);
    });
    box.append(d);
  }
  return box;
}
const LESSON_COLS = 'id,title,video_url,video_path,batches(name)';
const doneSet = async () => new Set(((await q('lesson_progress').select('lesson_id')).data || []).map(x => x.lesson_id));
const lessonList = async () => {
  const done = role === 'student' ? await doneSet() : null;
  return rows('lessons', LESSON_COLS, l => lessonNode(l, done));
};
const matList = kind => () => rows('materials', 'title,url,kind,batches(name)', r => link(`${r.title} (${r.batches?.name}${kind ? '' : ' · ' + r.kind})`, r.url), kind ? x => x.eq('kind', kind) : undefined);
const assignList = () => rows('assignments', 'title,details,due_date,batches(name)', a => `${a.title} (${a.batches?.name})${a.due_date ? ' · due ' + a.due_date : ''}${a.details ? ' — ' + a.details : ''}`);
const children = () => rows('profiles', 'id,full_name', c => [c.id, c.full_name], r => r.eq('role', 'student'));
// fee instalments: pay online, or download the receipt once paid
const feesList = () => rows('installments', 'id,seq,total_parts,amount,due_date,status,profiles(full_name)', i => {
  const row = el('div', {}, `${i.profiles?.full_name || ''} · Part ${i.seq} of ${i.total_parts} · ₹${Number(i.amount).toLocaleString('en-IN')} · due ${i.due_date} · ${i.status} `);
  if (i.status === 'due') {
    const b = el('button', { class: 'btn btn-primary', type: 'button', style: 'min-height:2.2rem;margin-top:.5rem' }, 'Pay online');
    b.addEventListener('click', () => pay({ installment_id: i.id }, () => say('Payment received. Reopen this page in a moment to see the receipt.')).catch(e => say(e.message)));
    row.append(b);
  } else row.append(el('a', { href: '../receipt.html?id=' + i.id, target: '_blank', rel: 'noopener' }, 'Download receipt'));
  return row;
}, r => r.order('due_date'));
const newsList   = () => rows('announcements', 'title,body,batches(name)', a => `${a.title}: ${a.body}${a.batches ? ' (' + a.batches.name + ')' : ''}`);
const B = { n: 'batch_id', l: 'Batch', t: 'select' };

// Teachers and admins upload a short video here; it is stored privately and only enrolled students can play it.
const videoView = {
  l: 'Upload video',
  note: 'Upload a short MP4 (a demo of 3 to 5 minutes works well). Keep it under 50 MB. Students of the batch watch it under Lectures.',
  fields: [{ ...B, opts: taught }, { n: 'title', l: 'Title' }, { n: 'video', l: 'Video file (MP4, WebM or MOV)', t: 'file', accept: 'video/mp4,video/webm,video/quicktime' }],
  save: async v => {
    const f = v.video;
    if (!f || !f.size) return { error: { message: 'Choose a video file.' } };
    if (!/^video\/(mp4|webm|quicktime)$/.test(f.type)) return { error: { message: 'Use an MP4, WebM or MOV video.' } };
    if (f.size > 50 * 1024 * 1024) return { error: { message: 'The video is over 50 MB. Compress it (for example with HandBrake) and try again.' } };
    say('Uploading... please keep this page open.');
    const path = `${v.batch_id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, '_')}`;
    const up = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type });
    if (up.error) return up;
    const r = await q('lessons').insert({ batch_id: v.batch_id, title: v.title, video_path: path });
    if (r.error) await supabase.storage.from(BUCKET).remove([path]);
    return r;
  },
  list: lessonList
};

const liveView = {
  l: 'Live classes',
  note: 'Students can join from 10 minutes before the start. Attendance is recorded automatically from their join time and time spent in the class.',
  fields: [{ ...B, opts: taught }, { n: 'title', l: 'Class title' }, { n: 'starts_at', l: 'Starts at', t: 'datetime-local' }, { n: 'duration_min', l: 'Length in minutes', t: 'number' },
    { n: 'join_url', l: 'Class link (https://...). A YouTube embed link plays inside the portal; any other link opens in a new tab.', t: 'url' }],
  save: v => q('live_classes').insert({ batch_id: v.batch_id, title: v.title, starts_at: new Date(v.starts_at).toISOString(), duration_min: Math.round(Number(v.duration_min)), join_url: v.join_url, teacher_id: uid }),
  list: () => rows('live_classes', 'title,starts_at,duration_min,batches(name)', c => `${c.title} · ${c.batches?.name} · ${new Date(c.starts_at).toLocaleString('en-GB')} · ${c.duration_min} min`, r => r.order('starts_at', { ascending: false }))
};

// One question per line: Question | Option A | Option B | Option C | Option D | Correct letter | Marks | Topic
const quizView = {
  l: 'Quizzes',
  note: 'Add one question per line, in this order: Question | A | B | C | D | correct letter | marks | topic. Students are scored automatically when they submit.',
  fields: [{ ...B, opts: taught }, { n: 'title', l: 'Quiz title' }, { n: 'duration_min', l: 'Time allowed (minutes)', t: 'number' },
    { n: 'opens_at', l: 'Opens at', t: 'datetime-local', opt: 1 }, { n: 'closes_at', l: 'Closes at', t: 'datetime-local', opt: 1 }, { n: 'questions', l: 'Questions', t: 'textarea', max: 12000 }],
  save: async v => {
    const parsed = [];
    for (const [i, line] of v.questions.split('\n').map(x => x.trim()).filter(Boolean).entries()) {
      const c = line.split('|').map(x => x.trim());
      const correct = 'ABCD'.indexOf((c[5] || '').toUpperCase());
      if (c.length < 6 || c.slice(0, 5).some(x => !x) || correct < 0) return { error: { message: `Line ${i + 1} is not in the format Question | A | B | C | D | correct letter.` } };
      parsed.push({ position: i + 1, question: c[0], options: c.slice(1, 5), correct_index: correct, marks: Number(c[6]) || 1, topic: c[7] || null });
    }
    if (!parsed.length) return { error: { message: 'Add at least one question.' } };
    const iso = x => (x ? new Date(x).toISOString() : null);
    const made = await q('quizzes').insert({ batch_id: v.batch_id, title: v.title, duration_min: Math.round(Number(v.duration_min)), opens_at: iso(v.opens_at), closes_at: iso(v.closes_at), total_marks: parsed.reduce((a, x) => a + x.marks, 0) }).select('id').single();
    if (made.error) return made;
    const r = await q('quiz_questions').insert(parsed.map(x => ({ ...x, quiz_id: made.data.id })));
    if (r.error) await q('quizzes').delete().eq('id', made.data.id);
    return r;
  },
  list: () => rows('quizzes', 'title,duration_min,total_marks,batches(name)', z => `${z.title} · ${z.batches?.name} · ${z.total_marks} marks · ${z.duration_min} min`)
};

// Attendance, time spent, last login and quiz average per student. Teachers see their batches, parents their children.
async function attendanceReport() {
  const { data, error } = await supabase.rpc('attendance_overview');
  if (error) say(error.message);
  const list = data || [];
  const box = h('div', { class: 'table-wrap' });
  const search = h('input', { type: 'search', placeholder: 'Search student', 'aria-label': 'Search student' });
  const draw = () => {
    const term = search.value.toLowerCase();
    const shown = list.filter(r => r.student_name.toLowerCase().includes(term));
    const pct = r => (r.held ? Math.round((r.attended / r.held) * 100) : null);
    const pill = r => { const x = pct(r); return x == null ? h('span', { class: 'pill' }, 'No classes yet') : h('span', { class: 'pill num ' + (x >= 75 ? 'ok' : x >= 50 ? 'warn' : 'bad') }, `${x}% (${r.attended}/${r.held})`); };
    box.replaceChildren(shown.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ...['Student', 'Batch', 'Live attendance', 'Watched this week', 'Last login', 'Quiz average'].map(t => h('th', {}, t)))),
      h('tbody', {}, ...shown.map(r => h('tr', {}, h('td', {}, r.student_name), h('td', {}, r.batch_name), h('td', {}, pill(r)), h('td', { class: 'num' }, r.week_minutes + ' min'),
        h('td', {}, r.last_login ? date(r.last_login) : 'Never'), h('td', { class: 'num' }, r.quiz_avg == null ? '-' : r.quiz_avg + '%')))))
      : emptyState('No students to show', 'Attendance appears once students are enrolled and a live class has ended.'));
  };
  search.addEventListener('input', draw);
  draw();
  return h('div', {}, h('h1', {}, role === 'parent' ? 'Progress' : 'Attendance'), h('p', { class: 'lede' }, 'Live attendance is counted automatically: present means at least 60% of the class and joined within 10 minutes of the start.'), h('p', {}, search), box);
}

const profileView = {
  l: 'Profile',
  note: 'Leave a box empty to keep it as it is. A new password needs at least 8 characters.',
  fields: [{ n: 'full_name', l: 'Full name', opt: 1 }, { n: 'phone', l: 'Mobile number', t: 'tel', opt: 1 }, { n: 'password', l: 'New password', t: 'password', opt: 1 }],
  save: async v => {
    const patch = {};
    if (v.full_name) patch.full_name = v.full_name;
    if (v.phone) {
      const ph = normPhone(v.phone);
      if (!ph) return { error: { message: 'Enter a valid mobile number.' } };
      patch.phone = ph;
    }
    if (Object.keys(patch).length) {
      const r = await q('profiles').update(patch).eq('id', uid);
      if (r.error) return r;
    }
    if (v.password) {
      if (v.password.length < 8) return { error: { message: 'The password needs at least 8 characters.' } };
      return supabase.auth.updateUser({ password: v.password });
    }
    return { error: null };
  },
  list: () => rows('profiles', 'full_name,email,phone,class_level,login_code', x => `${x.full_name} · ${x.email} · ${x.phone || 'no phone'} · class ${x.class_level ?? '-'}${x.login_code ? ' · ID ' + x.login_code : ''}`, r => r.eq('id', uid))
};

const studentViews = createStudentViews({ supabase, getUid: () => uid, getProfile: () => profile, say, go: (k, p) => show(k, p) });
const VIEWS = {
  parent: {
    overview: { l: 'My child', list: async () => [
      ...await rows('profiles', 'full_name,class_level,student_mode,login_code', c => `${c.full_name} · Class ${c.class_level} · ${c.student_mode} · ID ${c.login_code}`, r => r.eq('role', 'student')),
      ...await rows('enrolments', 'status,profiles(full_name),batches(name)', e => `${e.profiles?.full_name}: ${e.batches?.name} (${e.status})`)] },
    progress: { l: 'Progress', render: attendanceReport },
    fees: { l: 'Fees and receipts', list: feesList },
    complaints: { l: 'Complaints', fields: [{ n: 'student_id', l: 'About which child', t: 'select', opts: children }, { n: 'subject', l: 'Subject' }, { n: 'body', l: 'Details', t: 'textarea' }],
      save: v => q('complaints').insert(v), list: () => rows('complaints', 'subject,status,created_at', c => `${c.subject} · ${c.status} · ${new Date(c.created_at).toLocaleDateString()}`) }
  },
  student: {
    home: { l: 'Home', render: () => studentViews.home(), _old: async () => {
      const [b, l, m, d, a, done] = await Promise.all([count('enrolments', r => r.eq('status', 'active')), count('lessons'), count('materials'), count('doubts', r => r.is('answer', null)), count('assignments'), count('lesson_progress')]);
      const latest = await rows('lessons', LESSON_COLS, x => lessonNode(x, null), r => r.limit(3));
      const news = await rows('announcements', 'title,body', x => `Announcement: ${x.title}. ${x.body}`, r => r.limit(3));
      return [`Active batches: ${b}`, `Lectures completed: ${done} of ${l}`, `Study material: ${m} · Assignments: ${a}`, `Doubts waiting for a reply: ${d}`,
        ...(latest.length ? [el('b', {}, 'Continue learning'), ...latest] : []), ...news];
    } },
    ai: { l: 'AI Tutor', href: AI_TUTOR_URL.fromPortal },
    batches: { l: 'My batches', render: () => studentViews.batches() },
    batch: { l: 'Batch', render: p => studentViews.batch(p) },
    live: { l: 'Live class', render: p => studentViews.live(p) },
    quiz: { l: 'Quiz', render: p => studentViews.quiz(p) },
    lectures: { l: 'Lectures', list: lessonList },
    notes: { l: 'Notes', list: matList() },
    news: { l: 'Announcements', list: newsList },
    doubts: { l: 'Doubts', fields: [{ ...B, opts: myBatches }, { n: 'question', l: 'Your question', t: 'textarea' }],
      save: v => q('doubts').insert({ batch_id: v.batch_id, question: v.question }),
      list: () => rows('doubts', 'question,answer', d => `Q: ${d.question} — ${d.answer ? 'A: ' + d.answer : 'waiting for your teacher'}`) },
    practice: { l: 'Practice', render: () => studentViews.practice() },
    quizzes: { l: 'Quizzes', note: 'Quiz links your teachers add appear here. Automatic scoring is coming later.', list: matList('quiz') },
    assignments: { l: 'Assignments', list: assignList },
    fees: { l: 'Fees', list: feesList },
    history: { l: 'Purchase history', list: () => rows('payments', 'amount,status,created_at,batches(name)', x => `₹${Number(x.amount).toLocaleString('en-IN')} · ${x.batches?.name || 'Fee instalment'} · ${x.status} · ${new Date(x.created_at).toLocaleDateString()}`) },
    profile: profileView,
    account: { l: 'Phone login', note: 'Verify your mobile number once to log in with an SMS code. Needs the SMS setup from the guide.',
      fields: [{ n: 'phone', l: 'Mobile number', t: 'tel' }, { n: 'code', l: 'Code from SMS (leave empty to receive a code)', opt: 1 }],
      save: async v => {
        const phone = normPhone(v.phone);
        if (!phone) return { error: { message: 'Enter a 10-digit mobile number.' } };
        if (!v.code) { const r = await supabase.auth.updateUser({ phone }); return r.error ? r : { error: { message: 'Code sent. Type it above and press Save.' } }; }
        return supabase.auth.verifyOtp({ phone, token: v.code.trim(), type: 'phone_change' });
      } }
  },
  teacher: {
    live: liveView, quiz: quizView, attendance: { l: 'Attendance', render: attendanceReport },
    batches: { l: 'My batches', list: () => rows('batch_teachers', 'batches(name,start_date)', e => e.batches?.name, r => r.order('batch_id')) },
    students: { l: 'My students', list: () => rows('enrolments', 'status,profiles(full_name,class_level),batches(name)', e => `${e.profiles?.full_name} · Class ${e.profiles?.class_level ?? '-'} · ${e.batches?.name} · ${e.status}`) },
    video: videoView,
    lecture: { l: 'Add lecture', fields: [{ ...B, opts: taught }, { n: 'title', l: 'Title' }, { n: 'video_url', l: 'Video link (https://...)', t: 'url' }],
      save: v => q('lessons').insert(v), list: lessonList },
    notes: { l: 'Add notes', fields: [{ ...B, opts: taught }, { n: 'kind', l: 'Type', t: 'select', opts: async () => [['notes', 'Notes'], ['practice', 'Practice'], ['quiz', 'Quiz link']] }, { n: 'title', l: 'Title' }, { n: 'url', l: 'File link (https://...)', t: 'url' }],
      save: v => q('materials').insert(v), list: matList('notes') },
    assignments: { l: 'Assignments', fields: [{ ...B, opts: taught }, { n: 'title', l: 'Title' }, { n: 'details', l: 'Details', t: 'textarea', opt: 1 }, { n: 'due_date', l: 'Due date', t: 'date', opt: 1 }],
      save: v => q('assignments').insert(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, nul(x)]))), list: assignList },
    news: { l: 'Announce', fields: [{ ...B, opts: taught }, { n: 'title', l: 'Title' }, { n: 'body', l: 'Message', t: 'textarea' }],
      save: v => q('announcements').insert(v), list: newsList },
    doubts: { l: 'Doubts', list: () => rows('doubts', 'id,question,batches(name)', d => {
      const box = el('input', { placeholder: 'Type your answer', required: '', maxlength: 2000 });
      const f = el('form', { class: 'inline' }, box, el('button', { class: 'btn btn-primary', type: 'submit' }, 'Reply'));
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const { error } = await q('doubts').update({ answer: box.value, answered_by: uid, answered_at: new Date().toISOString() }).eq('id', d.id);
        error ? say(error.message) : show('doubts');
      });
      return el('div', {}, `${d.batches?.name}: ${d.question}`, f);
    }, r => r.is('answer', null)) },
    profile: profileView
  },
  admin: {
    live: liveView, quiz: quizView, attendance: { l: 'Attendance', render: attendanceReport },
    home: { l: 'Overview', render: adminOverview, _old: async () => {
      const [s, b, e, d, a, m] = await Promise.all([count('profiles', r => r.eq('role', 'student')), count('batches', r => r.eq('status', 'published')), count('enrolments', r => r.eq('status', 'active')), count('installments', r => r.eq('status', 'due')), count('educator_applications', r => r.eq('status', 'new')), count('contact_messages')]);
      return [`Students: ${s}`, `Published batches: ${b}`, `Active enrolments: ${e}`, `Fee instalments due: ${d}`, `New educator applications: ${a}`, `Contact messages: ${m}`];
    } },
    courses: { l: 'Courses', fields: [{ n: 'title', l: 'Title' }, { n: 'slug', l: 'Slug (lowercase-with-dashes)' },
      { n: 'class_level', l: 'Class', t: 'select', opts: async () => [[10, 'Class 10'], [12, 'Class 12']] }, { n: 'description', l: 'Description', t: 'textarea', opt: 1 }],
      save: v => q('courses').insert({ ...v, description: nul(v.description) }),
      list: () => rows('courses', 'title,class_level', c => `${c.title} (Class ${c.class_level})`) },
    batches: { l: 'Batches', fields: [{ n: 'course_id', l: 'Course', t: 'select', opts: courses }, { n: 'name', l: 'Batch name' }, { n: 'slug', l: 'Slug' },
      { n: 'mode', l: 'Mode', t: 'select', opts: async () => [['online', 'Online'], ['offline', 'Offline (UnBlurr Classroom)']] }, { n: 'short_description', l: 'Short description', opt: 1 }, { n: 'banner', l: 'Banner image (16:9, e.g. 1280x720, JPG/PNG/WebP, max 2 MB)', t: 'file', opt: 1 }, { n: 'price_original', l: 'Original price', t: 'number', opt: 1 }, { n: 'price_current', l: 'Current price', t: 'number', opt: 1 },
      { n: 'start_date', l: 'Start date', t: 'date', opt: 1 }, { n: 'end_date', l: 'End date', t: 'date', opt: 1 },
      { n: 'status', l: 'Status', t: 'select', opts: async () => [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']] }],
      save: async v => {
        const { banner, ...rest } = v; let path = null;
        if (banner && banner.size) {
          if (!/^image\/(jpeg|png|webp)$/.test(banner.type) || banner.size > 2 * 1024 * 1024) return { error: { message: 'Banner must be JPG, PNG or WebP under 2 MB.' } };
          path = crypto.randomUUID() + '-' + banner.name.replace(/[^\w.-]/g, '_');
          const up = await supabase.storage.from('course-banners').upload(path, banner);
          if (up.error) return up;
        }
        return q('batches').insert({ ...Object.fromEntries(Object.entries(rest).map(([k, x]) => [k, nul(x)])), banner_path: path });
      },
      list: () => rows('batches', 'id,name,status,mode,courses(title)', b => {
        const sel = el('select', { 'aria-label': 'Status' });
        for (const s of ['draft', 'published', 'archived']) sel.append(new Option(s, s, false, s === b.status));
        sel.addEventListener('change', async () => { const { error } = await q('batches').update({ status: sel.value }).eq('id', b.id); say(error ? error.message : 'Status updated.'); });
        return el('div', {}, `${b.name} · ${b.courses?.title} · ${b.mode} `, sel);
      }) },
    video: videoView,
    users: { l: 'Users', list: () => rows('profiles', 'id,full_name,email,role', u => {
      const sel = el('select', { 'aria-label': 'Role' });
      for (const r of ['student', 'teacher', 'staff', 'admin', 'parent']) sel.append(new Option(r, r, false, r === u.role));
      sel.addEventListener('change', async () => { const { error } = await q('profiles').update({ role: sel.value }).eq('id', u.id); say(error ? error.message : 'Role updated.'); });
      return el('div', {}, `${u.full_name || '(no name)'} · ${u.email} `, sel);
    }) },
    enrol: { l: 'Enrol student', fields: [{ n: 'email', l: 'Student email', t: 'email' }, { ...B, opts: allBatches }],
      save: async v => { const id = await who(v.email); return id ? q('enrolments').upsert({ student_id: id, batch_id: v.batch_id, status: 'active', reserved_until: null }, { onConflict: 'student_id,batch_id' }) : { error: { message: 'No user with that email.' } }; },
      list: () => rows('enrolments', 'status,profiles(email),batches(name)', e => `${e.profiles?.email} → ${e.batches?.name} (${e.status})`) },
    teachers: { l: 'Assign teacher', fields: [{ n: 'email', l: 'Teacher email', t: 'email' }, { ...B, opts: allBatches }],
      save: async v => { const id = await who(v.email); return id ? q('batch_teachers').insert({ teacher_id: id, batch_id: v.batch_id }) : { error: { message: 'No user with that email. Make them a teacher under Users first.' } }; },
      list: () => rows('batch_teachers', 'profiles(email),batches(name)', t => `${t.profiles?.email} teaches ${t.batches?.name}`, r => r.order('batch_id')) },
    news: { l: 'Announcements', fields: [{ ...B, opts: everyone, opt: 1 }, { n: 'title', l: 'Title' }, { n: 'body', l: 'Message', t: 'textarea' }],
      save: v => q('announcements').insert({ ...v, batch_id: nul(v.batch_id) }), list: newsList },
    messages: { l: 'Contact messages', list: () => rows('contact_messages', 'name,email,phone,message', m => `${m.name} · ${m.phone || 'no phone'} · ${m.email}: ${m.message}`) },
    orders: { l: 'Payments', list: () => rows('payments', 'amount,status,provider,created_at,profiles(full_name),batches(name)', x => `₹${Number(x.amount).toLocaleString('en-IN')} · ${x.profiles?.full_name || '-'} · ${x.batches?.name || 'Fee instalment'} · ${x.status} · ${new Date(x.created_at).toLocaleDateString()}`) },
    leads: { l: 'Leads', list: () => rows('profiles', 'full_name,email,phone,class_level,created_at', u => el('details', {},
      el('summary', {}, `${u.full_name || '(no name)'} · ${u.phone || 'no phone'}`),
      el('p', {}, `Email: ${u.email} · Class: ${u.class_level ?? '-'} · Joined: ${new Date(u.created_at).toLocaleDateString()}`),
      el('p', {}, el('a', { href: 'tel:' + (u.phone || '') }, 'Call'), ' · ', el('a', { href: 'mailto:' + u.email }, 'Email'))), r => r.eq('role', 'student')) },
    educators: { l: 'Educator applications', list: () => rows('educator_applications', 'id,full_name,phone,email,city,subjects,classes,experience_years,qualification,current_work,mode,resume_url,message,status', a => {
      const sel = el('select', { 'aria-label': 'Status' });
      for (const s of ['new', 'contacted', 'shortlisted', 'rejected']) sel.append(new Option(s, s, false, s === a.status));
      sel.addEventListener('change', async () => { const { error } = await q('educator_applications').update({ status: sel.value }).eq('id', a.id); say(error ? error.message : 'Status updated.'); });
      return el('details', {}, el('summary', {}, `${a.full_name} · ${a.subjects} · ${a.status}`),
        el('p', {}, `${a.phone} · ${a.email} · ${a.city || '-'} · ${a.experience_years} yrs · ${a.qualification} · ${a.classes} · ${a.mode || '-'}`),
        el('p', {}, a.current_work ? 'Currently: ' + a.current_work : ''), el('p', {}, a.message || ''),
        el('p', {}, el('a', { href: 'tel:' + a.phone }, 'Call'), ' · ', el('a', { href: 'mailto:' + a.email }, 'Email'), a.resume_url ? el('span', {}, ' · ', link('Resume', a.resume_url)) : ''), sel);
    }) },
    payments: { l: 'Payment settings', fields: [{ n: 'upi_name', l: 'Account name', opt: 1 }, { n: 'upi_id', l: 'UPI ID (name@bank)', opt: 1 }, { n: 'upi_qr_url', l: 'QR code image link (https://...)', t: 'url', opt: 1 }],
      save: v => q('site_settings').upsert(Object.entries(v).map(([key, value]) => ({ key, value }))),
      list: async () => ((await q('site_settings').select('key,value')).data || []).map(s => `${s.key}: ${s.value || '(not set)'}`) },
    offline: { l: 'Classroom admissions', list: () => rows('offline_registrations', 'student_name,parent_name,parent_phone,plan,fee_total,student_code,parent_code,delivery,details,batches(name)', r => el('details', {},
      el('summary', {}, `${r.student_name} · ${r.batches?.name || ''} · ${r.plan}`),
      el('p', {}, `Parent: ${r.parent_name} · ${r.parent_phone} · Fee ₹${Number(r.fee_total).toLocaleString('en-IN')} · IDs ${r.student_code} / ${r.parent_code} · Messages ${r.delivery}`),
      el('p', {}, el('a', { href: 'tel:' + r.parent_phone }, 'Call parent')), el('pre', { style: 'white-space:pre-wrap;font-size:.8rem' }, JSON.stringify(r.details, null, 1)))) },
    fees: { l: 'Fee settings', note: 'Discounts are percentages. The kiosk key must match the one saved on each reception device. Leave a box empty to keep its current value.',
      fields: [{ n: 'offline_fee_base', l: 'Classroom fee (₹)', t: 'number', opt: 1 }, { n: 'disc_one_time_pct', l: 'Discount for paying once (%)', t: 'number', opt: 1 }, { n: 'disc_3_pct', l: 'Discount for 3 instalments (%)', t: 'number', opt: 1 },
        { n: 'disc_4_pct', l: 'Discount for 4 instalments (%)', t: 'number', opt: 1 }, { n: 'disc_5_pct', l: 'Discount for 5 instalments (%)', t: 'number', opt: 1 }, { n: 'kiosk_key', l: 'Kiosk key (a long secret phrase)', opt: 1 }],
      save: v => q('site_settings').upsert(Object.entries(v).filter(([, x]) => x !== '').map(([key, value]) => ({ key, value }))),
      list: async () => ((await q('site_settings').select('key,value').order('key')).data || []).map(s => `${s.key}: ${s.key === 'kiosk_key' ? (s.value ? '(set)' : '(not set)') : s.value}`) },
    installments: { l: 'Instalments', list: () => rows('installments', 'id,seq,total_parts,amount,due_date,status,profiles(full_name)', i => {
      const row = el('div', {}, `${i.profiles?.full_name} · ${i.seq}/${i.total_parts} · ₹${Number(i.amount).toLocaleString('en-IN')} · due ${i.due_date} · ${i.status} `);
      if (i.status === 'due') {
        const b = el('button', { class: 'btn btn-ghost', type: 'button', style: 'min-height:2.2rem' }, 'Mark paid (cash or UPI)');
        b.addEventListener('click', async () => { const { error } = await q('installments').update({ status: 'paid', paid_at: new Date().toISOString(), receipt_no: 'UBR-' + Date.now() }).eq('id', i.id); error ? say(error.message) : show('installments'); });
        row.append(b);
      }
      return row;
    }, r => r.order('due_date')) }
  }
};
const who = async email => (await q('profiles').select('id').eq('email', email.toLowerCase().trim()).maybeSingle()).data?.id;

async function field(f) {
  const t = f.t || 'text';
  const input = t === 'select' ? el('select', { name: f.n }) : t === 'textarea' ? el('textarea', { name: f.n, maxlength: f.max || 2000, rows: 6 }) : el('input', { name: f.n, type: t, ...(t === 'file' ? { accept: f.accept || 'image/jpeg,image/png,image/webp' } : {}) });
  if (t === 'number') { input.min = 0; input.step = '0.01'; }
  if (t === 'select') for (const [v, l] of await f.opts()) input.append(new Option(l, v));
  input.required = !f.opt;
  return el('label', {}, f.l, input);
}

async function show(key, params) {
  const v = VIEWS[role][key];
  if (v.href) { location.href = v.href; return; }   // pages that live outside the dashboard, such as the AI Tutor
  current = key;
  if (!params) { try { history.replaceState(null, '', '#' + key); } catch (e) {} }  // lets a refresh or Back return to this screen
  say('');
  const navKey = ['batch', 'live', 'quiz'].includes(key) ? 'batches' : key;
  document.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-current', String(b.dataset.v === navKey)));
  closeMenus();
  const main = $('#view');
  scrollTo(0, 0);
  if (v.render) return main.replaceChildren(await v.render(params));
  main.replaceChildren(el('h1', {}, v.l));
  if (v.note) main.append(el('p', { class: 'notice' }, v.note));
  if (v.fields) {
    const form = el('form', { class: 'form' });
    for (const f of v.fields) form.append(await field(f));
    form.append(el('button', { class: 'ub-btn primary', type: 'submit' }, 'Save'));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const { error } = await v.save(Object.fromEntries(new FormData(form)));
      if (error) return say(error.message);
      await show(key);
      say('Saved.');
    });
    main.append(form);
  }
  if (v.list) {
    const items = await v.list();
    if (!items.length) return main.append(emptyState('Nothing here yet', 'New entries will show up in this list.'));
    const ul = el('ul', { class: 'items' });
    items.forEach(i => ul.append(el('li', {}, i)));
    main.append(ul);
  }
}

// Admin overview: counts and a 30-day enrolment trend, drawn as one inline SVG line.
async function adminOverview() {
  const since = new Date(Date.now() - 29 * 864e5).toISOString();
  const [students, published, active, due, apps, msgs, recent] = await Promise.all([
    count('profiles', r => r.eq('role', 'student')), count('batches', r => r.eq('status', 'published')), count('enrolments', r => r.eq('status', 'active')),
    count('installments', r => r.eq('status', 'due')), count('educator_applications', r => r.eq('status', 'new')), count('contact_messages'),
    q('enrolments').select('created_at').gte('created_at', since)]);
  const perDay = Array(30).fill(0);
  (recent.data || []).forEach(e => { const i = 29 - Math.floor((Date.now() - new Date(e.created_at)) / 864e5); if (perDay[i] != null) perDay[i]++; });
  const max = Math.max(1, ...perDay);
  const ns = 'http://www.w3.org/2000/svg';
  const spark = document.createElementNS(ns, 'svg');
  spark.setAttribute('viewBox', '0 0 120 30'); spark.setAttribute('class', 'spark'); spark.setAttribute('preserveAspectRatio', 'none');
  const line = document.createElementNS(ns, 'polyline');
  line.setAttribute('points', perDay.map((n, i) => `${(i / 29) * 120},${28 - (n / max) * 26}`).join(' '));
  line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor'); line.setAttribute('stroke-width', '1.5');
  spark.append(line);
  const kpi = (n, l, key) => h('button', { class: 'stat', type: 'button', onclick: () => key && show(key) }, h('b', { class: 'num' }, String(n)), h('span', {}, l));
  const trend = h('div', { class: 'stat' }, h('b', { class: 'num' }, String(perDay.reduce((a, b) => a + b, 0))), h('span', {}, 'New enrolments, last 30 days'), spark);
  return h('div', {}, h('h1', {}, 'Overview'), h('p', { class: 'lede' }, 'What needs attention today.'),
    h('div', { class: 'stats' }, kpi(students, 'Students', 'leads'), kpi(active, 'Active enrolments', 'enrol'), kpi(published, 'Published batches', 'batches'),
      kpi(due, 'Fee instalments due', 'installments'), kpi(apps, 'New educator applications', 'educators'), kpi(msgs, 'Contact messages', 'messages'), trend));
}

function closeMenus() {
  $('.a-side')?.classList.remove('open');
  const m = $('#menu-list'); if (m) m.hidden = true;
}

async function start() {
  if (!configured) return say('Supabase is not set up yet. See docs/SETUP_GUIDE.md.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return location.replace('../login.html');
  uid = session.user.id;
  const { data: p } = await q('profiles').select('full_name,role,student_mode,login_code').eq('id', uid).single();
  const allowed = { student: ['student', 'teacher', 'staff', 'admin'], teacher: ['teacher', 'admin'], admin: ['admin', 'staff'], parent: ['parent', 'admin'] }[role];
  if (!p || !allowed.includes(p.role)) return location.replace('../index.html');
  supabase.rpc('log_login');
  setInterval(() => { if (document.visibilityState === 'visible') supabase.rpc('heartbeat', { p_kind: 'portal', p_ref: null, p_batch: null, p_secs: 60 }); }, 60000);
  const offline = role === 'student' && p.student_mode === 'offline';
  profile = p;
  const NAV = {
    student: studentNav(offline),
    teacher: ['batches', 'live', 'quiz', 'attendance', 'doubts'],
    parent: ['overview', 'progress', 'fees', 'complaints']
  };
  const MENU = {
    student: studentMenu(offline),
    teacher: ['students', 'lecture', 'video', 'notes', 'assignments', 'news', 'profile'],
    parent: [], admin: []
  };
  const GROUPS = [['Overview', ['home']], ['Academics', ['courses', 'batches', 'video', 'live', 'quiz', 'attendance']], ['People', ['users', 'enrol', 'teachers', 'leads', 'educators']],
    ['Money', ['orders', 'installments', 'fees', 'payments', 'offline']], ['Communication', ['news', 'messages']]];
  const goTo = k => () => show(k);
  if (role === 'admin') {
    const side = $('.a-side');
    for (const [name, keys] of GROUPS) { side.append(h('h4', {}, name)); keys.forEach(k => side.append(h('button', { 'data-v': k, onclick: goTo(k) }, VIEWS.admin[k].l))); }
  } else {
    NAV[role].forEach(k => $('#nav').append(h('button', { 'data-v': k, onclick: goTo(k) }, VIEWS[role][k].l)));
    const tabs = $('#tab-bar');
    if (tabs && role === 'student') STUDENT_TABS
      .forEach(([k, l, i]) => tabs.append(h('button', { 'data-v': k, onclick: goTo(k) }, icon(i), l)));
  }
  const list = $('#menu-list');
  list.append(h('p', { class: 'menu-who' }, `${p.full_name || session.user.email}`));
  MENU[role].forEach(k => list.append(h('button', { 'data-v': k, onclick: goTo(k) }, VIEWS[role][k].l)));
  list.append(h('button', { onclick: async () => { await supabase.auth.signOut(); location.replace('../login.html'); } }, 'Log out'));
  $('#avatar').textContent = initials(p.full_name || session.user.email);
  $('#avatar').addEventListener('click', e => { e.stopPropagation(); list.hidden = !list.hidden; });
  document.addEventListener('click', () => { list.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });
  const wanted = decodeURIComponent(location.hash.slice(1));
  const deep = VIEWS[role][wanted] && !VIEWS[role][wanted].href && !['batch', 'live', 'quiz'].includes(wanted) ? wanted : null;
  show(deep || (role === 'admin' ? 'home' : NAV[role][0]));
}

// shell controls
$('#menu')?.addEventListener('click', () => $('.a-side').classList.toggle('open'));
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  const store = role === 'admin' || role === 'teacher' ? 'unblurr-theme-staff' : 'unblurr-theme';
  try { localStorage.setItem(store, next); } catch (e) {}
});
start();
