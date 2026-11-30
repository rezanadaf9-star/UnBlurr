// One small engine powers all three portals. Each "view" below is a menu item:
//   fields = a form to add something, save = what happens on submit, list = what to show.
// Real protection is Row Level Security in the database; this file only shows the screens.
import { supabase, configured } from './config/supabase.js';
import { pay } from './pay.js';

const role = document.body.dataset.role;      // student | teacher | admin
const $ = s => document.querySelector(s);
const q = t => supabase.from(t);
const say = t => { $('#msg').textContent = t; };
const nul = x => (x === '' ? null : x);
let uid = null;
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

const VIEWS = {
  parent: {
    overview: { l: 'My child', list: async () => [
      ...await rows('profiles', 'full_name,class_level,student_mode,login_code', c => `${c.full_name} · Class ${c.class_level} · ${c.student_mode} · ID ${c.login_code}`, r => r.eq('role', 'student')),
      ...await rows('enrolments', 'status,profiles(full_name),batches(name)', e => `${e.profiles?.full_name}: ${e.batches?.name} (${e.status})`)] },
    progress: { l: 'Progress', note: 'Quiz scores, attendance and test reports will appear here once your child\'s teachers record them. Reports are not built yet.' },
    fees: { l: 'Fees and receipts', list: feesList },
    complaints: { l: 'Complaints', fields: [{ n: 'student_id', l: 'About which child', t: 'select', opts: children }, { n: 'subject', l: 'Subject' }, { n: 'body', l: 'Details', t: 'textarea' }],
      save: v => q('complaints').insert(v), list: () => rows('complaints', 'subject,status,created_at', c => `${c.subject} · ${c.status} · ${new Date(c.created_at).toLocaleDateString()}`) }
  },
  student: {
    home: { l: 'Home', list: async () => {
      const [b, l, m, d, a, done] = await Promise.all([count('enrolments', r => r.eq('status', 'active')), count('lessons'), count('materials'), count('doubts', r => r.is('answer', null)), count('assignments'), count('lesson_progress')]);
      const latest = await rows('lessons', LESSON_COLS, x => lessonNode(x, null), r => r.limit(3));
      const news = await rows('announcements', 'title,body', x => `Announcement: ${x.title}. ${x.body}`, r => r.limit(3));
      return [`Active batches: ${b}`, `Lectures completed: ${done} of ${l}`, `Study material: ${m} · Assignments: ${a}`, `Doubts waiting for a reply: ${d}`,
        ...(latest.length ? [el('b', {}, 'Continue learning'), ...latest] : []), ...news];
    } },
    batches: { l: 'My batches', list: () => rows('enrolments', 'status,reserved_until,batch_id,batches(name)', e => {
      const box = el('details', {}, el('summary', {}, `${e.batches?.name} · ${e.status}${e.reserved_until ? ' until ' + new Date(e.reserved_until).toLocaleString() : ''}`));
      if (e.status !== 'active') return box;
      let loaded = false;
      box.addEventListener('toggle', async () => {
        if (!box.open || loaded) return;
        loaded = true;
        const done = await doneSet();
        const [ls, ms, as] = await Promise.all([
          rows('lessons', LESSON_COLS, l => lessonNode(l, done), r => r.eq('batch_id', e.batch_id)),
          rows('materials', 'title,url,kind', m => link(`${m.title} (${m.kind})`, m.url), r => r.eq('batch_id', e.batch_id)),
          rows('assignments', 'title,due_date', a => `${a.title}${a.due_date ? ' · due ' + a.due_date : ''}`, r => r.eq('batch_id', e.batch_id))]);
        const part = (t, items) => el('div', { style: 'margin-top:.75rem' }, el('b', {}, `${t} (${items.length})`), ...items.map(x => el('div', { style: 'margin-top:.4rem' }, x)));
        box.append(part('Lectures', ls), part('Study material', ms), part('Assignments', as));
      });
      return box;
    }) },
    lectures: { l: 'Lectures', list: lessonList },
    notes: { l: 'Notes', list: matList() },
    news: { l: 'Announcements', list: newsList },
    doubts: { l: 'Doubts', fields: [{ ...B, opts: myBatches }, { n: 'question', l: 'Your question', t: 'textarea' }],
      save: v => q('doubts').insert({ batch_id: v.batch_id, question: v.question }),
      list: () => rows('doubts', 'question,answer', d => `Q: ${d.question} — ${d.answer ? 'A: ' + d.answer : 'waiting for your teacher'}`) },
    practice: { l: 'Practice', list: matList('practice') },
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
    home: { l: 'Overview', list: async () => {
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
    }, r => r.order('due_date')) },
    more: { l: 'Coming later', note: 'Not built yet: batch wizard steps, website editor, tests, online payment gateway, analytics, audit logs.' }
  }
};
const who = async email => (await q('profiles').select('id').eq('email', email.toLowerCase().trim()).maybeSingle()).data?.id;

async function field(f) {
  const t = f.t || 'text';
  const input = t === 'select' ? el('select', { name: f.n }) : t === 'textarea' ? el('textarea', { name: f.n, maxlength: 2000 }) : el('input', { name: f.n, type: t, ...(t === 'file' ? { accept: f.accept || 'image/jpeg,image/png,image/webp' } : {}) });
  if (t === 'number') { input.min = 0; input.step = '0.01'; }
  if (t === 'select') for (const [v, l] of await f.opts()) input.append(new Option(l, v));
  input.required = !f.opt;
  return el('label', {}, f.l, input);
}

async function show(key) {
  current = key;
  const v = VIEWS[role][key];
  say('');
  document.querySelectorAll('.side button').forEach(b => b.setAttribute('aria-current', b.dataset.v === key));
  $('.side').classList.remove('open');
  const main = $('#view');
  main.replaceChildren(el('h2', {}, v.l));
  if (v.note) main.append(el('p', { class: 'notice' }, v.note));
  if (v.fields) {
    const form = el('form', { class: 'form' });
    for (const f of v.fields) form.append(await field(f));
    form.append(el('button', { class: 'btn btn-primary', type: 'submit' }, 'Save'));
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
    const ul = el('ul', { class: 'items' });
    const items = await v.list();
    if (!items.length) items.push('Nothing here yet.');
    items.forEach(i => ul.append(el('li', {}, i)));
    main.append(ul);
  }
}

async function start() {
  if (!configured) return say('Supabase is not set up yet. See docs/SETUP_GUIDE.md.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return location.replace('../login.html');
  uid = session.user.id;
  const { data: p } = await q('profiles').select('full_name,role,student_mode,login_code').eq('id', uid).single();
  const allowed = { student: ['student', 'teacher', 'staff', 'admin'], teacher: ['teacher', 'admin'], admin: ['admin', 'staff'], parent: ['parent', 'admin'] }[role];
  if (!p || !allowed.includes(p.role)) return location.replace('../index.html');
  $('#who').textContent = `${p.full_name || session.user.email} · ${p.login_code || p.role}`;
  const side = $('.side');
  // Offline (UnBlurr Classroom) students get a lighter portal: practice, quizzes, assignments and fees.
  const keys = role === 'student' && p.student_mode === 'offline' ? ['home', 'quizzes', 'assignments', 'practice', 'fees', 'news', 'profile'] : Object.keys(VIEWS[role]).filter(k => !(role === 'student' && k === 'fees'));
  for (const k of keys) side.append(el('button', { 'data-v': k, onclick: () => show(k) }, VIEWS[role][k].l));
  show(keys[0]);
}

// shell controls
$('#logout').addEventListener('click', async () => { await supabase?.auth.signOut(); location.replace('../login.html'); });
$('#menu').addEventListener('click', () => $('.side').classList.toggle('open'));
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  const store = role === 'admin' || role === 'teacher' ? 'unblurr-theme-staff' : 'unblurr-theme';
  try { localStorage.setItem(store, next); } catch (e) {}
});
start();
