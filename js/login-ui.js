// Login screen switching (Email/Phone, password/code). A normal script, so it works even before the site runs on a server.
// js/login.js (the part that talks to Supabase) takes over the actual sign-in.
(function () {
  var f = document.getElementById('login-form');
  if (!f) return;
  var st = { tab: 'email', mode: 'password', sent: false, ready: false };
  window.UB_LOGIN = st;
  var status = f.querySelector('.form-status'), submit = f.querySelector('[type=submit]'), toggle = document.getElementById('toggle-mode');
  function show(name, on) { f.querySelector('[data-for="' + name + '"]').hidden = !on; }
  st.render = function () {
    if (st.tab === 'phone') st.mode = 'code';
    show('email', st.tab === 'email'); show('phone', st.tab === 'phone');
    show('password', st.tab === 'email' && st.mode === 'password'); show('code', st.sent);
    f.elements.email.required = st.tab === 'email'; f.elements.phone.required = st.tab === 'phone';
    f.elements.password.required = st.tab === 'email' && st.mode === 'password'; f.elements.code.required = st.sent;
    f.querySelectorAll('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === st.tab); });
    submit.textContent = st.mode === 'password' ? 'Log in' : st.sent ? 'Verify and log in' : 'Send code';
    toggle.hidden = st.tab === 'phone';
    toggle.textContent = st.mode === 'password' ? 'Forgot password? Log in with a code' : 'Use my password instead';
  };
  f.querySelectorAll('.seg button').forEach(function (b) {
    b.addEventListener('click', function () { st.tab = b.dataset.tab; st.mode = st.tab === 'phone' ? 'code' : 'password'; st.sent = false; status.textContent = ''; st.render(); });
  });
  toggle.addEventListener('click', function () { st.mode = st.mode === 'password' ? 'code' : 'password'; st.sent = false; status.textContent = ''; st.render(); });
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!st.ready) status.textContent = 'Login needs the site to run through Live Server or your live website. Open it that way and try again.';
  });
  st.render();
})();
