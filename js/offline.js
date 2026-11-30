// UnBlurr Classroom admission kiosk. Locked-down behaviour for the reception iPads and computers.
// A web page cannot truly lock a device: also use iPad Guided Access / Chrome kiosk mode (see the guide).
import { supabase, configured } from './config/supabase.js';

const $ = s => document.querySelector(s);
const form = $('#reg'), msg = $('#k-msg');
const money = n => '₹' + Math.round(n).toLocaleString('en-IN');
function el(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; }

// The kiosk key is stored once on each device by opening  offline-register.html?k=YOUR_KEY
const q = new URLSearchParams(location.search);
if (q.get('k')) { try { localStorage.setItem('ub_kiosk', q.get('k')); } catch {} history.replaceState(null, '', location.pathname); }
let key = ''; try { key = localStorage.getItem('ub_kiosk') || ''; } catch {}
if (!key) { $('#k-lock').hidden = false; form.hidden = true; }

// Lock-down: no Back button, no accidental reload, no right-click, reset when idle.
let finished = false, step = 1;
history.pushState(null, '', location.href);
addEventListener('popstate', () => history.pushState(null, '', location.href));
addEventListener('beforeunload', e => { if (!finished && form.elements.s_name.value) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerdown', () => { try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); } catch {} }, { once: true });
let idle; const bump = () => { clearTimeout(idle); idle = setTimeout(() => { if (!finished) location.reload(); }, 5 * 60 * 1000); };
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, bump)); bump();

// Batches and fees come from the database; the discounts are set in Admin > Fee settings.
let batches = [], set = {};
const PLANS = [['one_time', 1, 'disc_one_time_pct', 'Pay once'], ['i3', 3, 'disc_3_pct', '3 instalments'], ['i4', 4, 'disc_4_pct', '4 instalments'], ['i5', 5, 'disc_5_pct', '5 instalments']];
function drawPlans() {
  const bt = batches.find(x => x.id === form.elements.batch.value);
  const base = Number(bt?.price_current) > 0 ? Number(bt.price_current) : Number(set.offline_fee_base || 0);
  const box = $('#plans'); box.replaceChildren();
  for (const [id, n, k, label] of PLANS) {
    const pct = Number(set[k] || 0), total = base * (1 - pct / 100);
    const card = el('label', { class: 'plan' }, el('input', { type: 'radio', name: 'plan', value: id, required: '' }),
      el('span', { class: 'plan-body' }, el('b', {}, label), el('span', { class: 'plan-amt' }, n === 1 ? money(total) : `${n} × ${money(total / n)}`),
        el('small', {}, pct > 0 ? `Total ${money(total)} · you save ${money(base - total)}` : `Total ${money(total)}`)));
    if (id === 'one_time' && pct > 0) card.append(el('em', {}, 'Best value'));
    box.append(card);
  }
}
async function load() {
  if (!configured || !key) return;
  const [b, s] = await Promise.all([supabase.from('batches').select('id,name,price_current').eq('mode', 'offline').eq('status', 'published').order('created_at'), supabase.from('site_settings').select('key,value')]);
  batches = b.data || []; set = Object.fromEntries((s.data || []).map(x => [x.key, x.value]));
  const sel = form.elements.batch; sel.replaceChildren(new Option(batches.length ? 'Select a batch' : 'No batch open yet', ''), ...batches.map(x => new Option(x.name, x.id)));
  sel.addEventListener('change', drawPlans); drawPlans();
}

function render() {
  form.querySelectorAll('[data-step]').forEach(s => { s.hidden = Number(s.dataset.step) !== step; });
  form.querySelectorAll('.k-steps li').forEach((li, i) => { li.classList.toggle('on', i + 1 === step); li.classList.toggle('ok', i + 1 < step); });
  $('#back').hidden = step === 1; $('#next').hidden = step === 4; $('#done').hidden = step !== 4; msg.textContent = '';
  scrollTo({ top: 0 });
}
$('#next').addEventListener('click', () => {
  const ok = [...form.querySelector(`[data-step="${step}"]`).querySelectorAll('input,select,textarea')].every(i => i.reportValidity());
  if (ok) { step++; render(); }
});
$('#back').addEventListener('click', () => { step--; render(); });

form.addEventListener('submit', async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  const btn = $('#done'); btn.disabled = true; msg.textContent = 'Saving the admission. Please wait...';
  try {
    const body = { kiosk_key: key, device: navigator.userAgent.slice(0, 80), batch_id: f.batch, plan: f.plan, commitment: f.commitment, signed_by: f.signed_by,
      student: { name: f.s_name, dob: f.s_dob, gender: f.s_gender, class_level: f.s_class, board: f.s_board, school: f.s_school, last_marks: f.s_marks, phone: f.s_phone, email: f.s_email, address: f.address, city: f.city, pin: f.pin },
      parent: { name: f.p_name, relation: f.p_relation, phone: f.p_phone, alt_phone: f.p_alt, email: f.p_email, occupation: f.p_occ, source: f.source },
      emergency: { name: f.e_name, phone: f.e_phone } };
    const { data, error } = await supabase.functions.invoke('register-offline', { body });
    let m = data?.error;
    if (error && !m) { try { m = (await error.context.json()).error; } catch { m = error.message; } }
    if (m) throw new Error(m);
    finished = true; form.hidden = true; $('#k-done').hidden = false;
    $('#o-s').textContent = data.student_code; $('#o-p').textContent = data.parent_code;
    if (data.fallback) $('#o-msg').textContent = `Messages could not be sent. Please note down: student password ${data.fallback.student_password}, parent password ${data.fallback.parent_password}.`;
    let t = data.fallback ? 120 : 45; const clock = setInterval(() => { $('#o-t').textContent = --t; if (t <= 0) { clearInterval(clock); location.reload(); } }, 1000);
  } catch (err) { msg.textContent = err.message; btn.disabled = false; }
});
render(); load();
