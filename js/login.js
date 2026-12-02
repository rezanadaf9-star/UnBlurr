// Login with Supabase: email or ID + password, or a one-time code by email or SMS.
// The screen switching lives in js/login-ui.js. Codes need the Supabase settings in the setup guide.
import { supabase, configured } from './config/supabase.js';
import { goHome } from './auth.js';   // also links Log in <-> Create account with the same ?next=

const st = window.UB_LOGIN;
const f = document.getElementById('login-form');
const status = f.querySelector('.form-status');
const submit = f.querySelector('[type=submit]');
const val = n => f.elements[n].value.trim();
st.ready = true;

// 10-digit Indian numbers get +91; anything with a country code is kept.
function normPhone(x) {
  const d = x.replace(/[^\d+]/g, '');
  return /^\+\d{10,15}$/.test(d) ? d : /^\d{10}$/.test(d) ? '+91' + d : /^91\d{10}$/.test(d) ? '+' + d : null;
}
function friendly(e) {
  const m = e.message || '';
  if (/signups not allowed|not found/i.test(m)) return 'No account found with those details. Please create an account first.';
  if (/provider|sms|twilio/i.test(m)) return 'SMS login is not switched on yet. Please use email for now.';
  if (/rate|seconds/i.test(m)) return 'Please wait a minute before asking for another code.';
  if (/expired|invalid/i.test(m)) return 'That did not work: wrong details, wrong code or an expired code.';
  return m;
}

f.addEventListener('submit', async e => {
  e.preventDefault();
  if (!configured) { status.textContent = 'Supabase is not set up yet. See the setup guide.'; return; }
  submit.disabled = true; submit.classList.add('is-loading'); submit.setAttribute('aria-busy', 'true'); status.textContent = '';
  try {
    const raw = val('email').toLowerCase();
    const isId = st.tab === 'email' && !raw.includes('@') && /^ub[sp]\d{2}-\d{4}$/.test(raw);
    if (st.tab === 'email' && !raw.includes('@') && !isId) throw new Error('Enter your email, or your Student or Parent ID like UBS26-0001.');
    if (isId && st.mode === 'code') throw new Error('IDs log in with the password we sent you. Use the password option.');
    const email = isId ? raw + '@id.unblurr.app' : raw;
    const phone = st.tab === 'phone' ? normPhone(val('phone')) : null;
    if (st.tab === 'phone' && !phone) throw new Error('Enter your 10-digit mobile number.');
    let res;
    if (st.tab === 'email' && st.mode === 'password') {
      res = await supabase.auth.signInWithPassword({ email, password: f.elements.password.value });
    } else if (!st.sent) {
      res = await supabase.auth.signInWithOtp({ ...(st.tab === 'email' ? { email } : { phone }), options: { shouldCreateUser: false } });
      if (!res.error) {
        st.sent = true; st.render();
        status.textContent = st.tab === 'email' ? 'We emailed you a code. Enter it below.' : 'We sent you an SMS code. Enter it below.';
        submit.disabled = false; submit.classList.remove('is-loading'); submit.removeAttribute('aria-busy'); return;
      }
    } else {
      res = await supabase.auth.verifyOtp(st.tab === 'email' ? { email, token: val('code'), type: 'email' } : { phone, token: val('code'), type: 'sms' });
    }
    if (res.error) throw res.error;
    await goHome(res.data.user.id);
    return;                                           // the spinner keeps going while the page changes
  } catch (err) { status.textContent = friendly(err); }
  submit.disabled = false; submit.classList.remove('is-loading'); submit.removeAttribute('aria-busy');
});
