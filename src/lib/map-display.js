import L from 'leaflet';
import { defaultLayers, mapLayers, readLayers } from './map-layers.js';
import '../styles/map-display.css';

const key = 'atc-map-display-v1';
const modes = {
  cursor: { compact: 'Compacta', full: 'Completa', off: 'Oculta' },
  aircraftLabel: { compact: 'Compacta', inline: 'Em linha', full: 'Completa' },
};
const choice = { cursor: 'compact', aircraftLabel: 'compact', ...defaultLayers };
try {
  const saved = JSON.parse(localStorage.getItem(key)) || {};
  for (const [field, options] of Object.entries(modes)) {
    if (Object.keys(options).includes(saved[field])) choice[field] = saved[field];
  }
  Object.assign(choice, readLayers(saved));
} catch { /* Preferences still work in memory. */ }

const changes = new EventTarget();
export const cursorMode = () => choice.cursor;

export function bindMapDisplay(element, apply, { allLayers = false } = {}) {
  const update = () => {
    for (const input of element.querySelectorAll('[data-display]')) {
      const name = input.dataset.display;
      input.checked = input.type === 'radio' ? input.value === choice[name] : choice[name];
    }
    apply({ ...choice });
  };
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(choice)); } catch { /* Private mode. */ }
    changes.dispatchEvent(new Event('change'));
  };
  const handle = ({ target }) => {
    const name = target.dataset.display;
    if (!name) return;
    choice[name] = target.type === 'radio' ? target.value : target.checked;
    save();
  };
  const reset = () => {
    Object.assign(choice, defaultLayers);
    save();
  };
  const group = (field, title) => `
    <fieldset>
      <legend>${title}</legend>
      <div class="md-modes">
        ${Object.entries(modes[field]).map(([value, label]) =>
          `<label><input type="radio" name="${field}-${element.id}" value="${value}" data-display="${field}"><span>${label}</span></label>`
        ).join('')}
      </div>
    </fieldset>`;
  element.innerHTML = `
    ${group('cursor', 'Etiqueta do cursor')}
    ${group('aircraftLabel', 'Etiquetas das aeronaves')}
    ${allLayers ? '<div class="md-heading"><strong>Camadas</strong><button type="button" data-reset-layers>Restaurar padrão</button></div>' : ''}
    <div class="md-layers">
      ${(allLayers ? Object.keys(mapLayers) : ['rings', 'terminalName']).map(name =>
        `<label><input type="checkbox" data-display="${name}">${mapLayers[name]}</label>`
      ).join('')}
    </div>`;
  const resetButton = element.querySelector('[data-reset-layers]');
  resetButton?.addEventListener('click', reset);
  element.addEventListener('change', handle);
  changes.addEventListener('change', update);
  update();
  return () => {
    resetButton?.removeEventListener('click', reset);
    element.removeEventListener('change', handle);
    changes.removeEventListener('change', update);
  };
}

export function addDisplayControl(map, apply) {
  const control = L.control({ position: 'topright' });
  control.onAdd = () => {
    const root = L.DomUtil.create('div', 'md-control');
    root.innerHTML = `
      <button type="button" aria-expanded="false" aria-controls="rdl-display" title="Exibição do mapa" aria-label="Exibição do mapa">
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>
        </svg><span>Exibição</span>
      </button>
      <div class="map-display" id="rdl-display" hidden></div>`;
    L.DomEvent.disableClickPropagation(root);
    L.DomEvent.disableScrollPropagation(root);
    const toggle = root.querySelector('button'), panel = root.querySelector('.map-display');
    const setOpen = (open) => {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) map.getContainer().querySelector('.map-pointer-value').hidden = true;
    };
    const outside = e => { if (!root.contains(e.target)) setOpen(false); };
    toggle.addEventListener('click', () => setOpen(panel.hidden));
    root.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape' && !panel.hidden) {
        e.preventDefault();
        setOpen(false);
        toggle.focus();
      }
    });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    const dispose = bindMapDisplay(panel, apply);
    control.onRemove = () => {
      dispose();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
    };
    return root;
  };
  control.addTo(map);
}
