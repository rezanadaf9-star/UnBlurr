import { el } from './dom.js';
import { rupee, offPercent } from './format.js';

export function bannerUrl(supabase, path) {
  if (!path) return null;
  return path.startsWith('assets/') ? path : supabase.storage.from('course-banners').getPublicUrl(path).data.publicUrl;
}

// Public pages sit at the site root, portals one folder down.
export function batchCard(b, { supabase, base = '', seatsLeft = null }) {
  const src = bannerUrl(supabase, b.banner_path);
  const thumb = el('div', { class: 'thumb' },
    src ? el('img', { src, alt: '', loading: 'lazy' }) : el('img', { src: base + 'assets/images/logo/unblurr-mark-dark-mode.png', alt: '', class: 'ph' }));
  if (b.show_seats_left && seatsLeft != null && seatsLeft > 0 && seatsLeft <= 20) {
    thumb.append(el('span', { class: 'pill warn seats' }, `Only ${seatsLeft} seats left`));
  }
  const free = !Number(b.price_current);
  const row = el('div', { class: 'price-row' }, el('b', { class: 'num' }, free ? 'Free' : rupee(b.price_current)));
  if (!free && Number(b.price_original) > Number(b.price_current)) {
    row.append(el('div', { class: 'was num' }, el('s', {}, rupee(b.price_original)), el('small', {}, offPercent(b.price_original, b.price_current) + '% off')));
  }
  return el('article', { class: 'batch-card' }, thumb,
    el('div', { class: 'batch-body' },
      el('h3', { title: b.name }, b.name), row, el('hr'),
      el('a', { class: 'ub-btn primary block', href: base + 'checkout.html?batch=' + encodeURIComponent(b.slug) }, free ? 'Join free demo' : 'Join now')));
}

export function emptyState(title, text, action) {
  return el('div', { class: 'empty' }, el('h3', {}, title), el('p', {}, text),
    action ? el('button', { class: 'ub-btn primary', type: 'button', onclick: action.run }, action.label) : false);
}
export const skeleton = (n = 3) => el('div', { class: 'stack' }, ...Array.from({ length: n }, () => el('div', { class: 'skel' })));
export const ring = pct => el('div', { class: 'ring num', progress: pct, role: 'img', 'aria-label': pct + '% complete' }, el('span', {}, pct + '%'));
