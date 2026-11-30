// Printable fee receipt. Row-level security means only the student, their parent and staff can open it.
import { supabase, configured } from './config/supabase.js';
const box = document.getElementById('r');
const id = new URLSearchParams(location.search).get('id');
function row(k, v) { const d = document.createElement('div'); d.className = 'r-row'; const a = document.createElement('span'); a.textContent = k; const b = document.createElement('b'); b.textContent = v; d.append(a, b); return d; }
if (!configured || !id) box.textContent = 'Receipt not available.';
else {
  const { data: i } = await supabase.from('installments').select('seq,total_parts,amount,paid_at,receipt_no,status,profiles(full_name,login_code),batches(name)').eq('id', id).maybeSingle();
  if (!i || i.status !== 'paid') box.textContent = 'This receipt is not available (payment not completed, or you do not have access).';
  else box.replaceChildren(row('Receipt no.', i.receipt_no), row('Date', new Date(i.paid_at).toLocaleDateString('en-IN')), row('Student', `${i.profiles?.full_name} (${i.profiles?.login_code ?? ''})`),
    row('Batch', i.batches?.name ?? ''), row('Payment', `Instalment ${i.seq} of ${i.total_parts}`), row('Amount paid', '₹' + Number(i.amount).toLocaleString('en-IN')));
}
document.getElementById('print').addEventListener('click', () => print());
