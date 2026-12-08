// Header, navigation and sign-in check for the AI Tutor page.
// The bottom bar matches where the student came from: the home menu, or the batch menu after "My batch".
// The chat window itself lives in ai-tutor.js and does not need an account to run.
import { supabase, configured } from './config/supabase.js';
import { el as h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { initials } from './ui/format.js';
import { navFor, readMode, PORTAL_PAGE } from './student-nav.js';

const $ = s => document.querySelector(s);
const toPortal = route => () => { location.href = PORTAL_PAGE.fromRoot + '#' + route; };

function build(name) {
  const items = navFor(readMode());
  const make = (it, withIcon) => h('button', { 'data-v': it[0], 'aria-current': String(it[0] === 'ai'), onclick: it[0] === 'ai' ? null : toPortal(it[0]) }, withIcon ? icon(it[2]) : false, it[1]);
  $('#nav').replaceChildren(...items.map(it => make(it, false)));
  $('#tab-bar').replaceChildren(...items.map(it => make(it, true)));
  const list = $('#menu-list');
  list.append(h('p', { class: 'menu-who' }, name || ''), h('button', { onclick: toPortal('profile') }, 'Profile'),
    h('button', { onclick: async () => { await supabase?.auth.signOut(); location.replace('login.html'); } }, 'Log out'));
  $('#avatar').textContent = initials(name || 'U');
  $('#avatar').addEventListener('click', e => { e.stopPropagation(); list.hidden = !list.hidden; });
  document.addEventListener('click', () => { list.hidden = true; });
}

// The AI workspace stays dark, so there is no theme switch on this page.
$('#theme')?.remove();

async function start() {
  if (!configured) return build('Student');          // Supabase not set up yet: show the page for preview
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return location.replace('login.html?next=ai-tutor.html');
  const { data: p } = await supabase.from('profiles').select('full_name,role').eq('id', session.user.id).single();
  if (!p || !['student', 'teacher', 'staff', 'admin'].includes(p.role)) return location.replace('index.html');
  build(p.full_name || session.user.email);
  supabase.rpc('log_login');
}
start();

// Sidebar: new chat, and quick prompts that reuse the welcome-screen buttons.
(function aiSidebar() {
  const nc = document.getElementById('aiNewChat');
  if (nc) nc.addEventListener('click', () => location.reload());
  const box = document.getElementById('aiSidePrompts');
  if (!box) return;
  document.querySelectorAll('.suggested-prompt').forEach(b => {
    const c = document.createElement('button');
    c.type = 'button'; c.className = 'ai-side-prompt'; c.textContent = b.textContent.trim();
    c.addEventListener('click', () => b.click());
    box.append(c);
  });
})();
