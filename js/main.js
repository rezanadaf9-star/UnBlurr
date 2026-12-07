// UNBLURR front-end behaviour: theme toggle, mobile menu, scroll reveal, blur demo.
const root = document.documentElement;

// 1. Theme. The tiny script in <head> sets the first value; this handles clicks.
document.querySelector('[data-theme-toggle]').addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('unblurr-theme', next); } catch (e) {}
});

// 2. Mobile menu
const menuBtn = document.querySelector('.menu-btn');
const nav = document.getElementById('nav');
menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open);
});
nav.addEventListener('click', e => { if (e.target.tagName === 'A') nav.classList.remove('open'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') nav.classList.remove('open'); });

// 3. Scroll reveal
const items = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { threshold: .15 });
  items.forEach(el => io.observe(el));
} else items.forEach(el => el.classList.add('in'));

// 4. Hero demo: the picture clears by itself, holds, blurs again, and loops. Touching the slider pauses it for 5 seconds.
const stage = document.querySelector('.stage'), slider = document.getElementById('clarity'), label = document.getElementById('clarity-out');
if (stage && slider) {
  const paint = v => {
    stage.style.filter = 'blur(' + ((100 - v) / 100 * 8).toFixed(1) + 'px)';
    slider.value = v;
    label.textContent = v < 40 ? 'Blurry' : v < 92 ? 'Getting clearer' : 'Clear';
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) paint(100);   // no looping for people who ask for less motion
  else {
    paint(0);   // the very first picture is fully blurry
    const start = performance.now(), CYCLE = 8000;   // one full loop takes 9 seconds
    let pausedUntil = 0;
    const ease = x => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
    const frame = now => {
      if (now > pausedUntil) {
        const p = ((now - start) % CYCLE) / CYCLE;   // 0 to 1 through the loop
        paint(p < .7 ? 100 * ease(p / .7) : 100);   // clears over 70% of the loop, stays clear, then jumps back to blurry
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    slider.addEventListener('input', () => { pausedUntil = performance.now() + 5000; paint(Number(slider.value)); });
  }
}

// 5. Forms. Native HTML validation runs first. Saving data comes with the Supabase phase,
// so for now the form says so honestly instead of pretending to submit.
document.querySelectorAll('form[data-pending]').forEach(f => f.addEventListener('submit', e => {
  e.preventDefault();
  f.querySelector('.form-status').textContent = 'Your details look valid. This form is not connected to the backend yet.';
}));
const y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();

// Opened by double-click? Scripts for login and batches are blocked by the browser in that case.
if (location.protocol === 'file:') {
  const n = document.createElement('div'); n.className = 'file-note';
  n.textContent = 'Preview mode: open this folder with Live Server in VS Code so login and batches work (see the setup guide).';
  document.body.prepend(n);
}

// Forms that need Supabase: if the scripts were blocked (page opened by double-click), say so instead of reloading the page.
document.querySelectorAll('form[data-auth]').forEach(f => f.addEventListener('submit', e => {
  if (!window.UB_AUTH_READY) { e.preventDefault(); f.querySelector('.form-status').textContent = 'This needs the site to run through Live Server or your live website. Open it that way and try again.'; }
}));

// Highlight the current page in the header nav.
(function () {
  var here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav a').forEach(function (a) {
    if (a.getAttribute('href') === here) a.setAttribute('aria-current', 'page');
  });
})();
