import L from 'leaflet';
import { aircraftSymbol } from './aircraft-symbol.js';
import { defaultLayers, mapLayers, readLayers } from './map-layers.js';
import '../styles/map-display.css';

const key = 'atc-map-display-v1';
const modes = {
  marker: { dot: 'Ponto', ring: 'Anel', diamond: 'Losango' },
  cursor: { compact: 'Compacta', full: 'Completa', off: 'Oculta' },
  aircraftLabel: { compact: 'Compacta', inline: 'Em linha', full: 'Completa' },
};
const choice = { transparency: 0, marker: 'dot', cursor: 'compact', aircraftLabel: 'compact', ...defaultLayers };
try {
  const saved = JSON.parse(localStorage.getItem(key)) || {};
  for (const [field, options] of Object.entries(modes)) {
    if (Object.keys(options).includes(saved[field])) choice[field] = saved[field];
  }
  if (Number.isFinite(saved.transparency)) {
    choice.transparency = Math.min(100, Math.max(0, Math.round(saved.transparency)));
  }
  Object.assign(choice, readLayers(saved));
} catch { /* Preferences still work in memory. */ }

const changes = new EventTarget();
export const cursorMode = () => choice.cursor;

function save() {
  try { localStorage.setItem(key, JSON.stringify(choice)); } catch { /* Private mode. */ }
  changes.dispatchEvent(new Event('change'));
}

const sample = value => `<svg aria-hidden="true" viewBox="-15 -15 30 30" width="23" height="23">${aircraftSymbol(value)}</svg>`;
function group(id, field, title, attr = 'data-display') {
  return `<fieldset>
    <legend>${title}</legend>
    <div class="md-modes">
      ${Object.entries(modes[field]).map(([value, label]) =>
        `<label><input type="radio" name="${field}-${id}" value="${value}" ${attr}="${field}"><span>${field === 'marker' ? sample(value) : ''}${label}</span></label>`
      ).join('')}
    </div>
  </fieldset>`;
}
function appearance(id, sliderId, attr = 'data-display') {
  return `<div class="md-fade">
    <label for="${sliderId}">Transparência do mapa</label><output for="${sliderId}" data-percent></output>
    <input type="range" id="${sliderId}" min="0" max="100" step="1" ${attr}="transparency">
  </div>${group(id, 'marker', 'Marcador da aeronave', attr)}`;
}

function showTransparency(element, slider, value) {
  slider.value = value;
  slider.setAttribute('aria-valuetext', value + '%');
  element.querySelector('[data-percent]').textContent = value + '%';
}

// Settings previews only the two fields it owns. Camadas still commits immediately.
export function bindAppearanceSettings(element) {
  element.innerHTML = appearance(element.id, 'settings-fade', 'data-preview');
  const slider = element.querySelector('[type=range]');
  const values = () => ({
    marker: element.querySelector('[type=radio]:checked').value,
    transparency: slider.valueAsNumber,
  });
  element.addEventListener('input', () => {
    showTransparency(element, slider, slider.valueAsNumber);
    changes.dispatchEvent(new CustomEvent('change', { detail: values() }));
  });
  return {
    open() {
      showTransparency(element, slider, choice.transparency);
      for (const input of element.querySelectorAll('[type=radio]')) input.checked = input.value === choice.marker;
    },
    cancel() { changes.dispatchEvent(new Event('change')); },
    commit() {
      Object.assign(choice, values());
      save();
    },
  };
}

export function bindMapDisplay(element, apply, { allLayers = false } = {}) {
  const update = event => {
    if (event?.detail) return apply({ ...choice, ...event.detail });
    for (const input of element.querySelectorAll('[data-display]')) {
      const name = input.dataset.display;
      if (input.type === 'range') {
        showTransparency(element, input, choice[name]);
      } else input.checked = input.type === 'radio' ? input.value === choice[name] : choice[name];
    }
    apply({ ...choice });
  };
  const handle = ({ target, type }) => {
    const name = target.dataset.display;
    if (!name) return;
    if (target.type === 'range') {
      choice[name] = target.valueAsNumber;
      if (type === 'input') return update();
    } else {
      if (type !== 'change') return;
      choice[name] = target.type === 'radio' ? target.value : target.checked;
    }
    save();
  };
  const reset = () => {
    Object.assign(choice, defaultLayers);
    save();
  };
  element.innerHTML = `
    ${allLayers ? appearance(element.id, 'pl-fade') : ''}
    ${group(element.id, 'cursor', 'Etiqueta do cursor')}
    ${group(element.id, 'aircraftLabel', 'Etiquetas das aeronaves')}
    ${allLayers ? '<div class="md-heading"><strong>Camadas</strong><button type="button" data-reset-layers>Restaurar padrão</button></div>' : ''}
    <div class="md-layers">
      ${(allLayers ? Object.keys(mapLayers) : ['rings', 'terminalName']).map(name =>
        `<label><input type="checkbox" data-display="${name}">${mapLayers[name]}</label>`
      ).join('')}
    </div>`;
  const resetButton = element.querySelector('[data-reset-layers]');
  resetButton?.addEventListener('click', reset);
  element.addEventListener('input', handle);
  element.addEventListener('change', handle);
  changes.addEventListener('change', update);
  update();
  return () => {
    resetButton?.removeEventListener('click', reset);
    element.removeEventListener('input', handle);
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
