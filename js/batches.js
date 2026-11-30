// Shows published batches as cards. Up to 3 per row, rows are centred, so 1, 2 or a 4th card sit in the middle.
import { supabase, configured } from './config/supabase.js';
const mount = document.getElementById('batches');
const money = n => '₹' + Number(n).toLocaleString('en-IN');

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids); return e;
}
function card(b) {
  const thumb = el('div', { class: 'thumb' });
  if (b.banner_path) thumb.append(el('img', { src: b.banner_path.startsWith('assets/') ? b.banner_path : supabase.storage.from('course-banners').getPublicUrl(b.banner_path).data.publicUrl, alt: b.name, loading: 'lazy' }));
  else thumb.append(el('img', { src: 'assets/images/logo/unblurr-mark-dark-mode.png', alt: '', class: 'ph' }));
  const free = !Number(b.price_current);
  const price = el('div', { class: 'price' }, el('b', {}, free ? 'Free demo' : money(b.price_current)));
  if (!free && Number(b.price_original) > Number(b.price_current)) {
    price.append(el('s', {}, money(b.price_original)), el('span', { class: 'off' }, Math.round(100 - b.price_current / b.price_original * 100) + '% off'));
  }
  return el('article', { class: 'batch-card' }, thumb, el('div', { class: 'batch-body' },
    el('h3', {}, b.name), el('p', { class: 'muted' }, b.short_description || ''), price,
    el('div', { class: 'batch-actions' },
      el('a', { class: 'btn btn-primary', href: 'checkout.html?batch=' + encodeURIComponent(b.slug) }, free ? 'Join now (free demo)' : 'Join now'),
      free ? '' : el('a', { class: 'btn btn-ghost', href: 'checkout.html?mode=reserve&batch=' + encodeURIComponent(b.slug) }, 'Book now, pay within 24h'))));
}
if (mount && configured) {
  let q = supabase.from('batches').select('slug,name,short_description,banner_path,price_original,price_current,courses!inner(class_level)')
    .eq('status', 'published').eq('mode', 'online').order('created_at');
  if (mount.dataset.class) q = q.eq('courses.class_level', Number(mount.dataset.class));
  const { data } = await q;
  if (data?.length) mount.replaceChildren(el('div', { class: 'batch-grid' }, ...data.map(card)));
}
