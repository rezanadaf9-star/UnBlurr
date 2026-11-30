// Small DOM helper. Text always goes in with append(), never innerHTML.
export function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'progress') node.style.setProperty('--progress', v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.flat().filter(x => x !== false && x != null));
  return node;
}
