// The student dashboard: sign-in check, the two navigation modes, and hash routing.
//   #home            Home
//   #mybatch         opens your batch directly (no batch list)
//   #batch/<id>/lectures | practice | quizzes      (bottom bar switches to the batch menu)
//   #lecture/<batch>/<lesson>, #live/<batch>/<class>
//   #quizzes, #quiz/<batch>/<id>, #quizresult/<batch>/<id>
//   #profile, #profile/edit | history | news | fees | phone | doubts
import { supabase, configured } from './config/supabase.js';
import { el as h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { emptyState, skeleton } from './ui/components.js';
import { initials } from './ui/format.js';
import { createStudentViews } from './student-views.js';
import { navFor, saveMode, readMode, AI_PAGE } from './student-nav.js';

const $ = s => document.querySelector(s);
const say = t => { $('#msg').textContent = t; };
let uid = null, profile = null, batches = [], views = null, token = 0;

const go = route => { if (decodeURIComponent(location.hash.slice(1)) === route) render(); else location.hash = route; };

function buildNav(mode, active) {
  const items = navFor(mode);
  const click = ([route]) => () => { if (route === 'ai') { saveMode(mode); location.href = AI_PAGE.fromPortal; } else go(route); };
  $('#nav').replaceChildren(...items.map(it => h('button', { 'data-v': it[0], 'aria-current': String(it[0] === active), onclick: click(it) }, it[1])));
  $('#tab-bar').replaceChildren(...items.map(it => h('button', { 'data-v': it[0], 'aria-current': String(it[0] === active), onclick: click(it) }, icon(it[2]), it[1])));
}

async function render() {
  const mine = ++token;
  document.body.classList.remove('quiz-live');
  const seg = (decodeURIComponent(location.hash.slice(1)) || 'home').split('/');
  const stored = readMode();
  let mode = { mode: 'home' }, active = 'home', page;
  const inBatch = b => batches.some(x => x.id === b);
  const main = $('#view');
  say(''); scrollTo(0, 0);
  main.replaceChildren(skeleton(3));
  try {
    switch (seg[0]) {
      case 'mybatch': {
        if (!batches.length) { mode = { mode: 'home' }; active = 'mybatch'; page = emptyState('You have not joined a batch yet', 'Pick a course from the home page and your batch will open here.', { label: 'Explore courses', run: () => go('home') }); break; }
        let last = null; try { last = localStorage.getItem('ub-last-batch'); } catch (e) {}
        return go(`batch/${(batches.find(b => b.id === last) || batches[0]).id}/lectures`);
      }
      case 'batch': case 'lecture': case 'live': {
        const b = seg[1];
        if (!inBatch(b)) return go('mybatch');
        try { localStorage.setItem('ub-last-batch', b); } catch (e) {}
        mode = { mode: 'batch', batch: b };
        if (seg[0] === 'lecture') { active = `batch/${b}/lectures`; page = await views.lecture(b, seg[2]); }
        else if (seg[0] === 'live') { active = `batch/${b}/lectures`; page = await views.live(b, seg[2]); }
        else {
          const tab = seg[2] || 'lectures'; active = `batch/${b}/${tab}`;
          page = tab === 'practice' ? await views.practice(b, seg[3], seg[4]) : tab === 'quizzes' ? await views.quizzes({ batches: batches.filter(x => x.id === b) }) : await views.lectures(b, seg[3]);
        }
        break;
      }
      case 'quizzes': mode = { mode: 'home' }; active = 'quizzes'; page = await views.quizzes({ batches }); break;
      case 'quiz': case 'quizresult': {
        mode = stored; active = mode.mode === 'batch' ? `batch/${mode.batch}/quizzes` : 'quizzes';
        page = await views.quiz({ batch: seg[1], id: seg[2], result: seg[0] === 'quizresult' }); break;
      }
      case 'profile': mode = { mode: 'home' }; active = 'profile'; page = seg[1] ? await views.sub(seg[1]) : await views.more(); break;
      default: mode = { mode: 'home' }; active = 'home'; page = await views.home();
    }
  } catch (err) { page = emptyState('Something went wrong', err.message || 'Please try again.', { label: 'Back to home', run: () => go('home') }); }
  if (mine !== token) return;
  saveMode(mode); buildNav(mode, active);
  main.replaceChildren(page);
}

async function start() {
  if (!configured) return say('Supabase is not set up yet. See docs/SETUP_GUIDE.md.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return location.replace('../login.html?next=' + encodeURIComponent('student/dashboard.html' + location.hash));
  uid = session.user.id;
  const [{ data: p }, { data: enr }] = await Promise.all([
    supabase.from('profiles').select('full_name,role,student_mode,login_code,email,phone').eq('id', uid).single(),
    supabase.from('enrolments').select('batch_id,batches(id,name,mode)').eq('status', 'active')]);
  if (!p || !['student', 'teacher', 'staff', 'admin'].includes(p.role)) return location.replace('../index.html');
  profile = p;
  batches = (enr || []).filter(e => e.batches).map(e => ({ id: e.batches.id, name: e.batches.name }));
  supabase.rpc('log_login');
  setInterval(() => { if (document.visibilityState === 'visible') supabase.rpc('heartbeat', { p_kind: 'portal', p_ref: null, p_batch: null, p_secs: 60 }); }, 60000);
  views = createStudentViews({ supabase, getUid: () => uid, getProfile: () => profile, getBatches: () => batches, say, go });

  const list = $('#menu-list');
  list.append(h('p', { class: 'menu-who' }, p.full_name || session.user.email), h('button', { onclick: () => go('profile') }, 'Profile'),
    h('button', { onclick: async () => { await supabase.auth.signOut(); location.replace('../login.html'); } }, 'Log out'));
  $('#avatar').textContent = initials(p.full_name || session.user.email);
  $('#avatar').addEventListener('click', e => { e.stopPropagation(); list.hidden = !list.hidden; });
  document.addEventListener('click', () => { list.hidden = true; });
  addEventListener('hashchange', () => { list.hidden = true; render(); });
  render();
}

$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('unblurr-theme', next); } catch (e) {}
});
start();
