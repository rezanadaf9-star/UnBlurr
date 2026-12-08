// Upgrades every <select> in the portals to a roomy, searchable dropdown.
// The native <select> stays in the page (hidden) so existing code that reads
// .value or listens for "change" keeps working.
const CHECK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const SEARCH = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>';
let open = null;

function enhance(select) {
  if (select.dataset.ps || select.multiple || select.size > 1 || select.hasAttribute('data-native')) return;
  select.dataset.ps = '1';
  const wrap = document.createElement('div');
  wrap.className = 'ps';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ps-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const label = select.getAttribute('aria-label');
  if (label) trigger.setAttribute('aria-label', label);
  trigger.innerHTML = '<span class="ps-label"></span><span class="ps-chev">' + CHEV + '</span>';
  select.parentNode.insertBefore(wrap, select);
  wrap.append(trigger, select);
  select.classList.add('ps-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  const text = trigger.querySelector('.ps-label');

  const options = () => [...select.options];
  const current = () => select.options[select.selectedIndex];
  const sync = () => {
    const o = current();
    text.textContent = o ? o.textContent.trim() : '';
    text.classList.toggle('ph', !o || o.value === '');
    trigger.disabled = select.disabled;
  };
  // programmatic `select.value = x` should update the label too
  const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(select, 'value', { get() { return proto.get.call(this); }, set(v) { proto.set.call(this, v); sync(); }, configurable: true });
  select.addEventListener('change', sync);
  new MutationObserver(sync).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['selected', 'disabled'] });
  sync();

  function close() {
    if (!open || open.select !== select) return;
    open.panel.remove(); open.back?.remove();
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', open.key, true);
    window.removeEventListener('resize', close);
    open = null;
  }

  function show() {
    if (select.disabled) return;
    if (open) { const same = open.select === select; open.close(); if (same) return; }
    const opts = options();
    const sheet = matchMedia('(max-width: 40em)').matches;
    const panel = document.createElement('div');
    panel.className = 'ps-panel' + (sheet ? ' sheet' : '');
    panel.setAttribute('role', 'listbox');
    const list = document.createElement('div');
    list.className = 'ps-list';
    let search = null;
    if (sheet) { const g = document.createElement('div'); g.className = 'ps-grab'; panel.append(g); }
    if (label && sheet) { const t = document.createElement('p'); t.className = 'ps-title'; t.textContent = label; panel.append(t); }
    if (opts.length > 7) {
      const box = document.createElement('div'); box.className = 'ps-search';
      box.innerHTML = SEARCH; search = document.createElement('input');
      search.type = 'search'; search.placeholder = 'Search'; search.setAttribute('aria-label', 'Search options'); search.autocomplete = 'off';
      box.append(search); panel.append(box);
    }
    panel.append(list);
    const items = [];
    const pick = o => { select.value = o.value; select.dispatchEvent(new Event('input', { bubbles: true })); select.dispatchEvent(new Event('change', { bubbles: true })); close(); trigger.focus(); };
    opts.forEach(o => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ps-opt'; b.setAttribute('role', 'option'); b.disabled = o.disabled;
      b.setAttribute('aria-selected', String(o.selected));
      b.innerHTML = '<span class="ps-o-text"></span><span class="ps-o-check">' + CHECK + '</span>';
      b.firstChild.textContent = o.textContent.trim();
      b.addEventListener('click', () => pick(o));
      list.append(b); items.push([b, o]);
    });
    const empty = document.createElement('p'); empty.className = 'ps-empty'; empty.textContent = 'No matches'; empty.hidden = true; list.append(empty);
    const visible = () => items.filter(([b]) => !b.hidden && !b.disabled).map(([b]) => b);
    const focusItem = b => { items.forEach(([x]) => x.classList.remove('hl')); if (b) { b.classList.add('hl'); b.scrollIntoView({ block: 'nearest' }); } };
    if (search) search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase(); let n = 0;
      items.forEach(([b, o]) => { const hit = !q || o.textContent.toLowerCase().includes(q); b.hidden = !hit; if (hit) n++; });
      empty.hidden = n > 0; focusItem(visible()[0]);
    });
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); trigger.focus(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Enter', 'Home', 'End'].includes(e.key)) return;
      const v = visible(); if (!v.length) return;
      const i = v.findIndex(x => x.classList.contains('hl'));
      if (e.key === 'Enter') { if (i >= 0) { e.preventDefault(); v[i].click(); } return; }
      e.preventDefault();
      focusItem(v[e.key === 'Home' ? 0 : e.key === 'End' ? v.length - 1 : e.key === 'ArrowDown' ? Math.min(v.length - 1, i + 1) : Math.max(0, i - 1)]);
    };
    document.addEventListener('keydown', key, true);
    let back = null;
    if (sheet) { back = document.createElement('div'); back.className = 'ps-back'; back.addEventListener('click', close); document.body.append(back); }
    document.body.append(panel);
    // place the panel under (or over) the trigger
    if (!sheet) {
      const r = trigger.getBoundingClientRect();
      const width = Math.max(r.width, 260);
      const left = Math.min(Math.max(8, r.left), innerWidth - width - 8);
      panel.style.width = width + 'px'; panel.style.left = left + 'px';
      const below = innerHeight - r.bottom - 16, above = r.top - 16;
      const up = below < 260 && above > below;
      const room = Math.min(380, up ? above : below);
      list.style.maxHeight = Math.max(160, room - (search ? 56 : 0) - 12) + 'px';
      if (up) { panel.style.bottom = (innerHeight - r.top + 8) + 'px'; panel.classList.add('up'); } else panel.style.top = (r.bottom + 8) + 'px';
    }
    trigger.setAttribute('aria-expanded', 'true');
    open = { select, panel, back, key, close };
    window.addEventListener('resize', close);
    const sel = items.find(([, o]) => o.selected)?.[0];
    focusItem(sel || visible()[0]);
    requestAnimationFrame(() => { panel.classList.add('in'); sel?.scrollIntoView({ block: 'center' }); if (search && !sheet) search.focus(); });
  }
  trigger.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); show(); });
  trigger.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); } });
  select.closest('label')?.addEventListener('click', e => { if (e.target === select || e.target.closest('.ps')) return; });
}

document.addEventListener('pointerdown', e => { if (open && !open.panel.contains(e.target) && !e.target.closest('.ps-trigger')) open.close(); }, true);
document.addEventListener('scroll', e => { if (open && !open.panel.contains(e.target) && !open.panel.classList.contains('sheet')) open.close(); }, true);

const scan = root => { if (root.nodeType !== 1) return; if (root.tagName === 'SELECT') enhance(root); root.querySelectorAll?.('select').forEach(enhance); };
scan(document.body);
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
