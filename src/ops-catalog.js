import './styles/ops-catalog.css';

const colors = { orange: 'Laranja', red: 'Vermelho', yellow: 'Amarelo', blue: 'Azul', purple: 'Roxo' };
const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function mountOpsCatalog(el, { groups, getProtocol, groupIcons, icons, banner, escapeHTML: esc }) {
  function entry(p, group) {
    const annex = p.id.match(/^avsec-anexo-(\d+)$/);
    const label = annex ? 'Anexo ' + annex[1] : '';
    const short = annex && (/\bNO SOLO\b/i.test(p.title) ? 'No solo' : /\bEM VOO\b/i.test(p.title) ? 'Em voo' : '');
    const keywords = [group.title, group.source, colors[group.color], p.title, p.subtitle, label].join(' ');
    return `
      <div class="ops-catalog-entry">
      <button type="button" data-start="${esc(p.id)}" data-search="${esc(normalize(keywords))}"
              title="${esc(p.title)}" aria-label="${esc([p.title, label].filter(Boolean).join(', '))}">
        <span>${esc(short || p.title)}</span>
        ${label ? `<small>${label}</small>` : ''}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>
      </button>
      <button type="button" data-ficha="${esc(p.id)}" aria-label="Ficha PDF de ${esc(p.title)}" title="Consultar sem iniciar">${icons.pdf}<span>PDF</span></button>
      </div>`;
  }

  function groupCard(group) {
    const protocols = group.protocols.map(getProtocol).filter(Boolean);
    const pdf = protocols[0]?.pdf;
    const pdfLink = pdf ? `<button type="button" data-manual="${esc(protocols[0].id)}"
      title="${esc(group.source)}" aria-label="Abrir PDF de ${esc(group.title)}">${icons.pdf} Original</button>` : '';
    return `
      <section class="ops-index-group ops-color-${group.color}">
        <div class="ops-index-head">
          <div>${groupIcons[group.icon] || icons.clipboard}${colors[group.color]}${pdfLink}</div>
          <h2 title="${esc(group.subtitle)}">${esc(group.title)}</h2>
        </div>
        ${protocols.map((p) => entry(p, group)).join('')}
      </section>`;
  }

  el.className = 'ops-fullscreen ops-catalog';
  delete el.dataset.mode;
  delete el.dataset.pane;
  const ordered = [...groups].sort((a, b) => b.protocols.length - a.protocols.length);
  el.innerHTML = `
    <header class="ops-index-bar">
      <button id="ops-fs-close" type="button">${icons.back} Radiais</button>
      <strong>${icons.clipboard} Apoio operacional</strong>
    </header>
    <div class="ops-index-body">
      ${banner}
      <div class="ops-index-title">
        <h1>Fichas de apoio</h1>
        <label>
          <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input type="search" id="ops-search" placeholder="Buscar por nome, cor ou anexo" aria-label="Buscar por nome, cor ou anexo">
        </label>
      </div>
      <div class="ops-index-grid">${ordered.map(groupCard).join('')}</div>
      <p role="status" class="ops-index-status"></p>
      <p class="ops-index-help">As marcações registram o horário UTC. As fichas usam o modelo APP PJ 2024/01 e a CIRCEA 100-56.</p>
    </div>`;
  el.scrollTop = 0;
  const input = el.querySelector('#ops-search');
  const grid = el.querySelector('.ops-index-grid');
  input.addEventListener('input', () => {
    const query = normalize(input.value);
    const terms = query.split(/\s+/);
    grid.classList.toggle('is-filtered', !!query);
    let matches = 0;
    for (const section of grid.children) {
      let count = 0;
      for (const btn of section.querySelectorAll('[data-start]')) {
        btn.hidden = !terms.every((word) => btn.dataset.search.includes(word));
        btn.parentElement.hidden = btn.hidden;
        if (!btn.hidden) count++;
      }
      section.hidden = !count;
      matches += count;
    }
    el.querySelector('.ops-index-status').textContent = !query ? ''
      : !matches ? 'Nenhuma ficha encontrada. Experimente outro nome, cor ou anexo.'
      : matches === 1 ? '1 ficha encontrada' : matches + ' fichas encontradas';
  });
}
