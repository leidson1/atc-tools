import L from 'leaflet';
import '../styles/map-display.css';

const key = 'atc-map-display-v1';
const modes = ['compact', 'full', 'off'];
const choice = { cursor: 'compact', rings: true, terminalName: true };
try {
  const saved = JSON.parse(localStorage.getItem(key)) || {};
  if (modes.includes(saved.cursor)) choice.cursor = saved.cursor;
  for (const field of ['rings', 'terminalName']) {
    if (typeof saved[field] === 'boolean') choice[field] = saved[field];
  }
} catch { /* Preferences still work in memory. */ }

const changes = new EventTarget();
export const cursorMode = () => choice.cursor;

export function bindMapDisplay(element, apply) {
  const update = () => {
    for (const input of element.querySelectorAll('[data-display]')) {
      const name = input.dataset.display;
      input.checked = name === 'cursor' ? input.value === choice.cursor : choice[name];
    }
    apply({ ...choice });
  };
  const handle = ({ target }) => {
    const name = target.dataset.display;
    if (!name) return;
    choice[name] = name === 'cursor' ? target.value : target.checked;
    try { localStorage.setItem(key, JSON.stringify(choice)); } catch { /* Private mode. */ }
    changes.dispatchEvent(new Event('change'));
  };
  element.innerHTML = `
    <fieldset>
      <legend>Etiqueta do cursor</legend>
      <div class="md-modes">
        ${['Compacta', 'Completa', 'Oculta'].map((name, i) =>
          `<label><input type="radio" name="cursor-${element.id}" value="${modes[i]}" data-display="cursor"><span>${name}</span></label>`
        ).join('')}
      </div>
    </fieldset>
    <label><input type="checkbox" data-display="rings">Anéis de distância</label>
    <label><input type="checkbox" data-display="terminalName">Nome da TMA</label>`;
  element.addEventListener('change', handle);
  changes.addEventListener('change', update);
  update();
  return () => {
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
