// Header, navigation and sign-in check for the AI Tutor page.
// The chat window itself lives in ai-tutor.js and does not need an account to run.
import { supabase, configured } from './config/supabase.js';
import { el as h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { initials } from './ui/format.js';
import { STUDENT_LABELS, studentNav, studentMenu, STUDENT_TABS } from './student-nav.js';

const $ = s => document.querySelector(s);
const toPortal = key => () => { location.href = key === 'ai' ? 'ai-tutor.html' : 'student/dashboard.html#' + key; };

function build(offline, name) {
  const nav = $('#nav');
  studentNav(offline).forEach(k => nav.append(h('button', { 'data-v': k, 'aria-current': String(k === 'ai'), onclick: toPortal(k) }, STUDENT_LABELS[k])));
  const tabs = $('#tab-bar');
  STUDENT_TABS.forEach(([k, l, i]) => tabs.append(h('button', { 'data-v': k, 'aria-current': String(k === 'ai'), onclick: toPortal(k) }, icon(i), l)));
  const list = $('#menu-list');
  list.append(h('p', { class: 'menu-who' }, name || ''));
  studentMenu(offline).forEach(k => list.append(h('button', { onclick: toPortal(k) }, STUDENT_LABELS[k])));
  list.append(h('button', { onclick: async () => { await supabase?.auth.signOut(); location.replace('login.html'); } }, 'Log out'));
  $('#avatar').textContent = initials(name || 'U');
  $('#avatar').addEventListener('click', e => { e.stopPropagation(); list.hidden = !list.hidden; });
  document.addEventListener('click', () => { list.hidden = true; });
}

$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('unblurr-theme', next); } catch (e) {}
});

async function start() {
  if (!configured) return build(false, 'Student');          // Supabase not set up yet: show the page for preview
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return location.replace('login.html');
  const { data: p } = await supabase.from('profiles').select('full_name,role,student_mode').eq('id', session.user.id).single();
  if (!p || !['student', 'teacher', 'staff', 'admin'].includes(p.role)) return location.replace('index.html');
  build(p.role === 'student' && p.student_mode === 'offline', p.full_name || session.user.email);
  supabase.rpc('log_login');
}
start();
