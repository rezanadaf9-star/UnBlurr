// Practice questions keep the formatting of the Word file (bold, tables, lists, pictures).
// Everything is cleaned here before it is shown, so a file can never run a script on a student's device.
const TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'SUP', 'SUB', 'SPAN', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'IMG', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'CODE', 'PRE', 'HR']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM', 'INPUT', 'BUTTON', 'SVG', 'MATH', 'AUDIO', 'VIDEO']);
const IMG_OK = /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\s]+$/i;

function clean(node) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) continue;
    if (child.nodeType !== 1) { child.remove(); continue; }
    const tag = child.tagName;
    if (DROP.has(tag)) { child.remove(); continue; }
    clean(child);
    if (!TAGS.has(tag)) { child.replaceWith(...child.childNodes); continue; }   // unknown tag: keep its text
    for (const a of [...child.attributes]) {
      const keep = (tag === 'IMG' && (a.name === 'src' || a.name === 'alt')) || ((tag === 'TD' || tag === 'TH') && (a.name === 'colspan' || a.name === 'rowspan'));
      if (!keep) child.removeAttribute(a.name);
    }
    if (tag === 'IMG') {
      if (!IMG_OK.test(child.getAttribute('src') || '')) { child.remove(); continue; }
      child.setAttribute('loading', 'lazy'); child.setAttribute('alt', child.getAttribute('alt') || 'Picture');
    }
  }
}

export function sanitize(html) {
  const doc = new DOMParser().parseFromString('<!doctype html><body>' + String(html || ''), 'text/html');
  clean(doc.body);
  return doc.body.innerHTML;
}

// A <div class="rich"> holding cleaned html.
export function rich(html, cls = '') {
  const d = document.createElement('div');
  d.className = 'rich ' + cls;
  d.innerHTML = sanitize(html);
  return d;
}
