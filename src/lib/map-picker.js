import '../styles/map-picker.css';

const mapIcon = '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>';
const chevronIcon = '<path d="m6 9 6 6 6-6"/>';
const checkIcon = '<path d="m5 12 4 4L19 6"/>';

function icon(path) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

const streetGrid = '<path class="map-sample__detail" d="M0 46 39 32l42 9 53-18M0 18l39 14 14 40M22 0l17 32M55 0l-6 20 32 21 9 32M72 0l6 19 23 14 20 39M105 0l-4 33 35 18M12 71l15-21 26-11M0 58l120-5 16 8"/>';
const samples = {
  gray: '<path class="map-sample__water" d="M97-8c-20 13-23 28-13 35 15 11 20 18 11 27-7 7-6 15 1 25h40V-8Z"/><path class="map-sample__land" d="M0 0h34l-8 16L0 25Zm37 50 16-6 17 12-8 19H31Z"/><path class="map-sample__detail" d="M0 49 31 27 79 13M16 0l15 27 9 43M52 0 47 15l24 40-4 15M0 37l16-5 28 7 32-6M0 62l34-8 30 2 20-15"/><path class="map-sample__route" d="M-4 21 31 27l26 17 35 26M20 75l20-31L77 6"/><circle class="map-sample__point" cx="40" cy="37" r="3"/>',
  osm: `<path class="map-sample__land" d="m0 0 38 0-9 19L0 30Zm89 47 34-8 13 12v22H92Z"/><path class="map-sample__river" d="M117-6c-18 18-5 25 2 35 11 15-12 30-15 46"/>${streetGrid}<path class="map-sample__route" d="m-4 48 46-14 34-15 63 4M58 75l-12-38L60-3"/><circle class="map-sample__point" cx="47" cy="32" r="2.5"/>`,
  street: `<path class="map-sample__land" d="M0 3 38 0l-5 17-18 10L0 24Zm74 52 28 4 6 14H65Z"/><path class="map-sample__river" d="M107-5C95 17 87 24 90 34s18 12 19 22l-5 18"/>${streetGrid}<path class="map-sample__route" d="M-3 63 39 33l38-8 59-18M53 74l-14-41L62-3"/><circle class="map-sample__point" cx="39" cy="33" r="3"/>`,
  terrain: '<path class="map-sample__land" d="M-5 49 15 38l12-18L57 7l16-11h44l-6 28-15 10-9 17-25 23H-5Z"/><path class="map-sample__detail" d="M-2 41q16 0 24-17T55 8L69 0M1 50q17-2 27-19T64 15L86 0M1 59q20-3 31-20t36-17L94 0M4 67q25-3 34-20t33-17l25-15 11-15M32 75q13-4 16-19t28-19l26-18 19-19M55 75q6-17 26-24t21-21l30-24M73 75q3-12 18-19t19-21l26-18"/><path class="map-sample__river" d="M109 74q7-18 17-28t10-28"/><path class="map-sample__route" d="m0 37 24 12 25-8 19 9 16 23"/>',
  local: '<path class="map-sample__land" d="m0 0 53 0-7 14-33 19L0 32Zm91 45 33-10 12 12v25H95Z"/><path class="map-sample__water" d="M73-5 65 3l3 7-7 7-2 9-7 3 3 12-10 10-1 11-10 14h15l6-15 4-4-1-9 10-13 1-13 7-6-3-10 8-11Z"/><path class="map-sample__detail" d="m15-3 7 23 14 7 27 6 29 24 44 5M107 0 87 17l-11 23 11 14-12 18"/><path class="map-sample__route" d="M1 48 21 43l21 5 25-14 24 3 35-20 10 3"/><circle class="map-sample__point" cx="68" cy="34" r="3"/>',
};

const sampleFor = {
  'esri-gray': 'gray',
  'esri-dark': 'gray',
  'esri-gray-inv': 'gray',
  osm: 'osm',
  'osm-inv': 'osm',
  'esri-street': 'street',
  'esri-terrain': 'terrain',
  street: 'street',
  terrain: 'terrain',
  local: 'local',
};

let nextId = 0;

function thumbnail(id) {
  const style = sampleFor[id] || 'gray';
  const dark = id === 'esri-dark' || id.endsWith('-inv');
  return `<svg class="map-sample" data-style="${style}" data-dark="${dark}" viewBox="0 0 136 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="136" height="72" class="map-sample__ground"/>${samples[style]}</svg>`;
}

export function createMapPicker({ options, value, onSelect, placement = 'end' }) {
  const element = document.createElement('div');
  element.className = 'map-picker';
  const columns = options.length === 3 ? 3 : 2;
  const panelId = `map-picker-${++nextId}`;
  element.innerHTML = `
    <button type="button" class="map-picker__trigger" aria-expanded="false" aria-controls="${panelId}">
      ${icon(mapIcon)}<span class="map-picker__value"></span><span class="map-picker__chevron">${icon(chevronIcon)}</span>
    </button>
    <div class="map-picker__panel" id="${panelId}" role="group" aria-labelledby="${panelId}-label" hidden>
      <p class="map-picker__heading" id="${panelId}-label">Mapa de fundo</p>
      <div class="map-picker__grid"></div>
    </div>`;

  const trigger = element.querySelector('.map-picker__trigger');
  const currentName = element.querySelector('.map-picker__value');
  const panel = element.querySelector('.map-picker__panel');
  const grid = element.querySelector('.map-picker__grid');
  panel.style.setProperty('--picker-columns', columns);
  const buttons = options.map(({ id, label }) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'map-picker__option';
    option.dataset.value = id;
    option.innerHTML = `${thumbnail(id)}<span class="map-picker__label"></span><span class="map-picker__check">${icon(checkIcon)}</span>`;
    option.querySelector('.map-picker__label').textContent = label;
    option.addEventListener('click', () => {
      close(true);
      onSelect(id);
    });
    grid.append(option);
    return option;
  });
  let current;

  function setValue(id) {
    current = id;
    const label = options.find((option) => option.id === id)?.label || 'Sem mapa de fundo';
    currentName.textContent = label;
    trigger.setAttribute('aria-label', `Mapa de fundo: ${label}`);
    for (const option of buttons) option.setAttribute('aria-pressed', String(option.dataset.value === id));
  }

  function positionPanel() {
    const gap = 8;
    const margin = 10;
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const left = placement === 'start' ? rect.left : rect.right - width;
    panel.style.left = `${Math.max(margin, Math.min(left, document.documentElement.clientWidth - width - margin))}px`;

    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const openAbove = panel.scrollHeight > below && above > below;
    panel.style.maxHeight = `${Math.max(0, openAbove ? above : below)}px`;
    panel.style.top = `${openAbove ? rect.top - panel.offsetHeight - gap : rect.bottom + gap}px`;
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    delete element.dataset.open;
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', closeFromOutside, true);
    window.removeEventListener('resize', positionPanel);
    window.removeEventListener('scroll', updateOnScroll, true);
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function closeFromOutside(event) {
    if (!element.contains(event.target)) close();
  }

  function updateOnScroll(event) {
    if (!(event.target instanceof Node) || !panel.contains(event.target)) positionPanel();
  }

  function open(focusLast = false) {
    panel.hidden = false;
    element.dataset.open = 'true';
    trigger.setAttribute('aria-expanded', 'true');
    positionPanel();
    document.addEventListener('pointerdown', closeFromOutside, true);
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', updateOnScroll, true);
    const selected = buttons.find((button) => button.dataset.value === current);
    const focus = focusLast ? buttons.at(-1) : selected || buttons[0];
    focus?.focus();
  }

  trigger.addEventListener('click', () => {
    if (panel.hidden) open();
    else close(true);
  });
  element.addEventListener('focusout', (event) => {
    if (!element.contains(event.relatedTarget)) close();
  });
  element.addEventListener('keydown', (event) => {
    const { key, target } = event;
    if (panel.hidden && !['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) return;
    event.stopPropagation();
    if (key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (target === trigger && (key === 'ArrowDown' || key === 'ArrowUp')) {
      event.preventDefault();
      open(key === 'ArrowUp');
      return;
    }
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[key];
    const index = buttons.indexOf(target);
    if (index < 0 || (offset == null && key !== 'Home' && key !== 'End')) return;
    event.preventDefault();
    const next = key === 'Home' ? 0 : key === 'End' ? buttons.length - 1 : index + offset;
    buttons[Math.max(0, Math.min(next, buttons.length - 1))].focus();
  });

  function stopPropagation(event) {
    event.stopPropagation();
  }
  for (const name of ['click', 'dblclick', 'contextmenu', 'pointerdown', 'mousedown', 'touchstart', 'wheel']) {
    element.addEventListener(name, stopPropagation);
  }
  setValue(value);

  return {
    element,
    setValue,
    destroy() {
      close();
      element.remove();
    },
  };
}
