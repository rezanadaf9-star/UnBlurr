// Shows published batches as cards. Up to 3 per row, rows are centred, so 1, 2 or a 4th card sit in the middle.
import { supabase, configured } from './config/supabase.js';
const mount = document.getElementById('batches');
import { batchCard } from './ui/components.js';
import { el } from './ui/dom.js';

async function seatsFor(b) {
  if (!b.show_seats_left) return null;
  const { data } = await supabase.rpc('batch_seats', { b: b.id });
  return data?.[0]?.seats_left ?? null;
}
if (mount && configured) {
  let q = supabase.from('batches').select('*, courses!inner(class_level)').eq('status', 'published').eq('mode', 'online').order('created_at');
  if (mount.dataset.class) q = q.eq('courses.class_level', Number(mount.dataset.class));
  const { data } = await q;
  if (data?.length) {
    const cards = await Promise.all(data.map(async b => batchCard(b, { supabase, seatsLeft: await seatsFor(b) })));
    mount.replaceChildren(el('div', { class: 'batch-grid' }, ...cards));
  }
}
