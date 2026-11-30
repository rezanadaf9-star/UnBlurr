// Opens Razorpay checkout. The server decides the amount (see supabase/functions/create-order).
import { supabase } from './config/supabase.js';
export async function pay(body, done) {
  const { data, error } = await supabase.functions.invoke('create-order', { body });
  let msg = data?.error;
  if (error && !msg) { try { msg = (await error.context.json()).error; } catch { msg = error.message; } }
  if (msg) throw new Error(msg);
  if (!window.Razorpay) await new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => no(new Error('Could not load the payment window.')); document.head.append(s);
  });
  new window.Razorpay({ key: data.key_id, order_id: data.order_id, amount: data.amount, currency: 'INR', name: 'UnBlurr', description: data.description, theme: { color: '#01D3D4' }, handler: () => done?.() }).open();
}
