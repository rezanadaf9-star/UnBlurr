export const rupee = n => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
export const date = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const percent = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const firstName = name => (name || '').trim().split(/\s+/)[0] || 'there';
export const initials = name => (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
export const offPercent = (was, now) => Math.round(100 - (Number(now) / Number(was)) * 100);
