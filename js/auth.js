// Login, registration and contact form, wired to Supabase.
import { supabase, configured } from './config/supabase.js';
window.UB_AUTH_READY = true;

const HOME = { student: 'student/dashboard.html', teacher: 'teacher/dashboard.html', parent: 'parent/dashboard.html', staff: 'admin/dashboard.html', admin: 'admin/dashboard.html' };

// Only same-site relative paths are allowed as the page to return to after signing in.
export function safeNext() {
  const next = new URLSearchParams(location.search).get('next');
  return next && /^[\w\-./?=&%#]+$/.test(next) && !next.includes('..') && !next.startsWith('/') && !/^[a-z]+:/i.test(next) ? next : null;
}
// Keeps the page the student wanted (for example the checkout) when they move between Log in and Create account.
export function carryNext() {
  const next = new URLSearchParams(location.search).get('next');
  if (!next) return;
  document.querySelectorAll('a[href="login.html"], a[href="register.html"]').forEach(a => { a.href = a.getAttribute('href') + '?next=' + encodeURIComponent(next); });
}
carryNext();

// Shows a spinner on the button while working. On success the page moves on, so the spinner just keeps going until it does.
async function run(form, work) {
  const out = form.querySelector('.form-status');
  const btn = form.querySelector('button[type=submit]');
  if (!configured) { out.textContent = 'Supabase is not set up yet. See docs/SETUP_GUIDE.md.'; return; }
  btn.disabled = true; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true'); out.textContent = '';
  try { out.textContent = (await work(Object.fromEntries(new FormData(form)))) || ''; }
  catch (err) { out.textContent = err.message; }
  if (!out.dataset.done && !btn.dataset.redirecting) { btn.disabled = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); }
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
      supabase.from('contact_messages').insert({ name: v.name, email: v.email, phone: v.phone,
        message: 'Offline admission enquiry from sign-up. Class ' + v.class + '. Please call the family to complete the registration.' });
    }
    document.querySelector('[type=submit]').dataset.redirecting = '1';
    location.replace(safeNext() || 'student/dashboard.html');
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
  document.querySelector('[type=submit]')?.setAttribute('data-redirecting', '1');
  location.replace(safeNext() || HOME[p?.role] || HOME.student);
}
