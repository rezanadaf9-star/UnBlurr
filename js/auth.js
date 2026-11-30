// Login, registration and contact form, wired to Supabase.
import { supabase, configured } from './config/supabase.js';
window.UB_AUTH_READY = true;

const HOME = { student: 'student/dashboard.html', teacher: 'teacher/dashboard.html', parent: 'parent/dashboard.html', staff: 'admin/dashboard.html', admin: 'admin/dashboard.html' };

async function run(form, work) {
  const out = form.querySelector('.form-status');
  const btn = form.querySelector('button[type=submit]');
  if (!configured) { out.textContent = 'Supabase is not set up yet. See docs/SETUP_GUIDE.md.'; return; }
  btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = form.dataset.auth === 'login' ? 'Logging in...' : 'Please wait...'; out.textContent = '';
  try { out.textContent = (await work(Object.fromEntries(new FormData(form)))) || ''; }
  catch (err) { out.textContent = err.message; }
  btn.disabled = false; btn.textContent = btn.dataset.label;
}

const handlers = {
  async register(v) {
    const offline = v.mode === 'offline';
    const { data, error } = await supabase.auth.signUp({
      email: v.email, password: v.password,
      options: { data: { full_name: v.name, class_level: v.class, phone: v.phone, student_mode: offline ? 'offline' : 'online' } }
    });
    if (error) throw error;
    // Supabase must have "Confirm email" switched off (see docs/SETUP_GUIDE.md) so a session exists right away.
    let session = data.session;
    if (!session) session = (await supabase.auth.signInWithPassword({ email: v.email, password: v.password })).data.session;
    if (!session) throw new Error('Your account was created but we could not log you in. Please use the Log in page.');
    if (offline) {
      await supabase.from('contact_messages').insert({ name: v.name, email: v.email, phone: v.phone,
        message: 'Offline admission enquiry from sign-up. Class ' + v.class + '. Please call the family to complete the registration.' });
      document.querySelector('.form-status').textContent = 'Enquiry received. Our team will contact you for the other details. Taking you to your dashboard...';
      await new Promise(r => setTimeout(r, 1800));
    } else {
      document.querySelector('.form-status').textContent = 'Account created. Opening your dashboard...';
    }
    location.assign('student/dashboard.html');
  },
  async login(v) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password });
    if (error) throw error;
    await goHome(data.user.id);
  },
  async educator(v) {
    if (v.website) return 'Thank you!';   // hidden field: only bots fill it
    const nul = x => (x ? x : null);
    const { error } = await supabase.from('educator_applications').insert({ full_name: v.name, phone: v.phone, email: v.email, city: nul(v.city), subjects: v.subjects, classes: v.classes,
      experience_years: Number(v.experience), qualification: v.qualification, current_work: nul(v.work), mode: nul(v.mode), resume_url: nul(v.resume), message: nul(v.message) });
    if (error) throw error;
    return 'Thank you! We have your application and will call you if we would like to take it forward.';
  },
  async contact(v) {
    const { error } = await supabase.from('contact_messages')
      .insert({ name: v.name, email: v.email, phone: v.phone || null, message: v.message });
    if (error) throw error;
    return 'Thanks! Your message has been sent.';
  }
};

document.querySelectorAll('form[data-auth]').forEach(f =>
  f.addEventListener('submit', e => { e.preventDefault(); run(f, handlers[f.dataset.auth]); }));

// After any successful login: go to ?next=... if given, else to the right portal for the role.
export async function goHome(userId) {
  const { data: p } = await supabase.from('profiles').select('role').eq('id', userId).single();
  const next = new URLSearchParams(location.search).get('next');
  location.assign(next && /^[\w\-.?=&%]+$/.test(next) ? next : (HOME[p?.role] || HOME.student));
}
