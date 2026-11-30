// Checkout. For now: free (Rs 0) test enrolment, or reserve a seat for 24 hours.
// Real online payment is added later through a secure server function.
import { supabase, configured } from './config/supabase.js';
import { pay } from './pay.js';
const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const reserve = params.get('mode') === 'reserve';
const box = $('#pay'), info = $('#summary');
function say(t) { info.textContent = t; }

async function start() {
  if (!configured) return say('Supabase is not set up yet. See docs/SUPABASE_GUIDE.pdf.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return location.replace('login.html?next=' + encodeURIComponent('checkout.html' + location.search));
  const { data: b } = await supabase.from('batches').select('id,name,short_description,price_current,price_original').eq('slug', params.get('batch') || '').eq('status', 'published').maybeSingle();
  if (!b) return say('This batch is not available.');
  const free = !Number(b.price_current);
  info.replaceChildren();
  const h = document.createElement('h2'); h.textContent = b.name;
  const p = document.createElement('p'); p.textContent = b.short_description || '';
  const pr = document.createElement('p'); pr.className = 'big-price'; pr.textContent = free ? '₹0 (free demo)' : '₹' + Number(b.price_current).toLocaleString('en-IN');
  info.append(h, p, pr);

  const { data: s } = await supabase.from('site_settings').select('key,value');
  const set = Object.fromEntries((s || []).map(x => [x.key, x.value]));
  if (set.upi_qr_url?.startsWith('https://')) { const i = document.createElement('img'); i.src = set.upi_qr_url; i.alt = 'UPI QR code'; i.className = 'qr'; box.append(i); }
  if (set.upi_id) { const u = document.createElement('p'); u.textContent = `UPI: ${set.upi_id}${set.upi_name ? ' (' + set.upi_name + ')' : ''}`; box.append(u); }
  const note = document.createElement('p'); note.className = 'muted';
  note.textContent = free ? 'This demo batch costs ₹0. No payment or UPI PIN is needed. Click below to get access.'
    : 'Pay securely online, or reserve your seat now and pay within 24 hours.';
  const btn = document.createElement('button'); btn.className = 'btn btn-primary';
  btn.textContent = free ? 'Continue with ₹0' : 'Reserve my seat for 24 hours';
  const out = document.createElement('p'); out.setAttribute('role', 'status');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const { error } = await supabase.rpc(free ? 'enrol_free' : 'reserve_seat', { b: b.id });
    if (error) { out.textContent = error.message; btn.disabled = false; return; }
    out.textContent = free ? 'You are enrolled! Opening your portal...' : 'Seat reserved for 24 hours.';
    setTimeout(() => location.assign('student/dashboard.html'), 1200);
  });
  if (free) box.append(note, btn, out);
  else {
    const payBtn = document.createElement('button'); payBtn.className = 'btn btn-primary'; payBtn.textContent = 'Pay now';
    payBtn.addEventListener('click', () => pay({ batch_id: b.id }, () => { out.textContent = 'Payment received. Opening your portal...'; setTimeout(() => location.assign('student/dashboard.html'), 3000); }).catch(e => { out.textContent = e.message; }));
    btn.className = 'btn btn-ghost'; box.append(note, payBtn, btn, out);
  }
}
start();
