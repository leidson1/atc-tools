import pages from './data/protocols/previas.json';
import app from './data/protocols/trechos-app.json';
import avsec from './data/protocols/trechos-avsec.json';

const ranges = { ...app, ...avsec };
const cache = new Map();

// In the offline edition, decode just the opened sheets. Keep the bytes out
// of the session model, the DOM markup and the text export.
function pageUrl(file) {
  if (!__SINGLE_FILE__) return new URL(file, document.baseURI).href;
  if (!cache.has(file)) {
    const tag = document.querySelector(`script[data-ops-page="${file}"]`);
    if (!tag) throw new Error('Página ausente');
    const bytes = Uint8Array.from(atob(tag.textContent), c => c.charCodeAt(0));
    cache.set(file, URL.createObjectURL(new Blob([bytes], { type: 'image/png' })));
  }
  return cache.get(file);
}

export function sheetPages(protocol, step) {
  const items = ranges[protocol.id];
  const active = step?.protocolId === protocol.id ? step.key : null;
  return (pages[protocol.id] || []).map(({file, width, height}, page) => {
    const marks = Object.entries(items || {}).flatMap(([key, runs]) => runs
      .filter(([p]) => p === page)
      .map(([, top, size]) => `<button type="button" class="ops-sheet-hit" data-ops-ui="locate"
        data-value="${key}" aria-label="Ver item ${key.toUpperCase()}" ${active === key ? 'aria-current="step"' : ''}
        style="top:${top * 100}%;height:${size * 100}%"></button>`));
    return `<div class="ops-paper-page">
      <img width="${width}" height="${height}" data-page-file="${file}" alt="Ficha original, página ${page + 1}">
      ${marks.join('')}
    </div>`;
  }).join('');
}

export function mountSheets(root) {
  for (const img of root.querySelectorAll('[data-page-file]')) {
    function fallback() {
      const slot = img.closest('.ops-paper-pages');
      if (slot) slot.textContent = 'Prévia indisponível. Abra a ficha PDF ou selecione Foco para ler o item.';
    }
    img.addEventListener('error', fallback, { once: true });
    try { img.src = pageUrl(img.dataset.pageFile); } catch { fallback(); }
  }
}

export function revealSheet(root) {
  const list = root.querySelector('.ops-paper-pages');
  const mark = list?.querySelector('[aria-current]');
  if (!mark || !list.clientHeight) return;
  const pane = list.getBoundingClientRect();
  const box = mark.getBoundingClientRect();
  if (box.top < pane.top || box.bottom > pane.bottom) {
    list.scrollTop += box.top - pane.top - Math.max(12, (pane.height - box.height) / 3);
  }
}
