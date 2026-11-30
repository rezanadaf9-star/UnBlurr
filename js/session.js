// Keeps students signed in: on public pages the buttons become "My learning",
// and opening the home page sends a signed-in student straight to their portal.
import { supabase, configured } from './config/supabase.js';
if (configured) {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    const { data: p } = await supabase.from('profiles').select('role').eq('id', session.user.id).single();
    const dest = { parent: 'parent/dashboard.html', teacher: 'teacher/dashboard.html', staff: 'admin/dashboard.html', admin: 'admin/dashboard.html' }[p?.role] || 'student/dashboard.html';
    document.querySelectorAll('.bar-actions .btn-ghost').forEach(a => { a.textContent = 'My learning'; a.href = dest; });
    document.querySelectorAll('.bar-actions .btn-primary').forEach(a => a.remove());
    document.querySelectorAll('.hero-auth').forEach(d => { const l = document.createElement('a'); l.className = 'btn btn-primary'; l.href = dest; l.textContent = 'My learning'; d.replaceChildren(l); });
    if (p?.role === 'student' && /(^|\/)(index\.html)?$/.test(location.pathname)) location.replace(dest);
  }
}
