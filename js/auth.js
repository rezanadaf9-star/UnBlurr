// Login, registration and contact form, wired to Supabase.
import { supabase, configured } from './config/supabase.js';
window.UB_AUTH_READY = true;

const HOME = { student: 'student/dashboard.html', teacher: 'teacher/dashboard.html', parent: 'parent/dashboard.html', staff: 'admin/dashboard.html', admin: 'admin/dashboard.html' };

async function run(form, work) {
  const out = form.querySelector('.form-status');
  const btn = form.querySelector('button[type=submit]');
  if (!configured) { out.textContent = 'Supabase is not set up yet. See docs/SETUP_GUIDE.md.'; return; }
  btn.disabled = true; out.textContent = 'Please wait...';
  try { out.textContent = (await work(Object.fromEntries(new FormData(form)))) || ''; }
  catch (err) { out.textContent = err.message; }
  btn.disabled = false;
}

const handlers = {
  async register(v) {
    const { data, error } = await supabase.auth.signUp({
      email: v.email, password: v.password,
      options: { data: { full_name: v.name, class_level: v.class, phone: v.phone, student_mode: v.mode === 'offline' ? 'offline' : 'online' }, emailRedirectTo: location.origin + '/login.html' }
    });
    if (error) throw error;
    return data.session ? location.assign('student/dashboard.html')
                        : 'Account created. Check your email and click the verification link, then log in.';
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
