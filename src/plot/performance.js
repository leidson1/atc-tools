import terminals from '../tma-boundaries.json';
import { estimateTrack } from '../lib/plot-estimates.js';
import { escapeText } from './drawing.js';
import { icon } from './view.js';
import './performance.css';

// AISWEB, AIP Brasil AD 2 SBPJ, AD 2.19, edição de 29/10/2026.
// VOR/DME PMS 101716.9S 0482130.7W. Never substitute the airport ARP for this facility.
const pms = { lat: -(10 + 17 / 60 + 16.9 / 3600), lon: -(48 + 21 / 60 + 30.7 / 3600) };
export const referenceFor = base => base.id === 'SBPJ'
  ? { ...pms, label: 'VOR PMS' }
  : { ...base, label: 'ARP ' + base.id };

// Exercise presets only. They do not model IAS, wind, phase of flight or aircraft limits.
const profiles = [['Pistão', 100], ['Turboélice', 180], ['Jato', 250]];
export function speedField(gs) {
  return `<div class="pl-speed-field">
    <label>Velocidade no solo (kt) · opcional
      <input name="gs" type="number" step="1" min="1" max="1200" inputmode="numeric"
             value="${gs ?? ''}" placeholder="Sem estimativa de tempo">
    </label>
    ${presets(gs)}
    <p>Valores fictícios para o exercício. Ajuste a GS se preferir.</p>
  </div>`;
}

function presets(gs) {
  return `<div class="pl-presets" role="group" aria-label="Perfis fictícios de velocidade no solo">
    ${profiles.map(([type, speed]) => `<button type="button" data-speed="${speed}"
      aria-pressed="${speed === gs}"><span>${type}</span><b>${speed} kt</b></button>`).join('')}
  </div>`;
}

export function predict(mark, reference) {
  if (!mark?.end) return [];
  return estimateTrack({ pos: mark.pos, end: mark.end, reference, features: terminals.features, gs: mark.gs });
}

function timing(start, minutes) {
  if (!Number.isFinite(minutes)) return '';
  const [hh, mm, ss] = start.split(':').map(Number);
  const total = Math.round(hh * 60 + mm + ss / 60 + minutes);
  const two = n => String(n).padStart(2, '0');
  const stamped = two(Math.floor(total / 60) % 24) + ':' + two(total % 60) + 'Z';
  const tomorrow = total >= 1440 ? ' +' + Math.floor(total / 1440) + 'd' : '';
  const delta = minutes < 1 ? '&lt;1 min' : '+' + Math.round(minutes) + ' min';
  return `<span class="pl-eta"><b>≈ ${stamped}${tomorrow}</b><small>${delta}</small></span>`;
}

export function estimatesBlock(mark, reference, events, expanded, highlighted) {
  if (!expanded) return `<button type="button" data-act="estimate" class="pl-show-estimates">
    ${icon('history')} Estimativas${mark.gs ? `<b>GS ${mark.gs} kt</b>` : ''}
  </button>`;
  const rows = events.map((event, i) => {
    const labels = { abeam: 'Través', overhead: 'Sobrevoo', entry: 'Entrada', exit: 'Saída' };
    const fix = ['abeam', 'overhead'].includes(event.kind);
    const label = labels[event.kind] + ' · ' +
      (fix ? reference.label : 'TMA ' + (event.name || ''));
    const lateral = event.kind === 'abeam' ? ' · lateral ' + event.offsetNm.toFixed(1) + ' NM' : '';
    return `<button type="button" data-event="${i}" aria-pressed="${highlighted === i}"
             title="Destacar este ponto no mapa">
      <span><b>${escapeText(label)}</b><small>${event.nm.toFixed(1)} NM${lateral}</small></span>
      ${timing(mark.time, event.minutes)}
    </button>`;
  }).join('');
  return `<section class="pl-estimates">
    <div class="pl-estimate-title" data-tone="${mark.tone}">
      <strong>${escapeText(mark.name)}</strong> Estimativas
      <button type="button" data-act="estimate">Voltar</button>
    </div>
    <div id="pl-events">
      <div class="pl-speed-line"><span>Perfis fictícios</span>
        <button type="button" data-act="speed">${mark.gs ? 'GS ' + mark.gs + ' kt · Editar' : 'Ajustar GS'}</button>
      </div>
      ${presets(mark.gs)}
      ${rows || `<p>${mark.end ? 'Nenhum cruzamento ou través à frente nos próximos 200 NM.' : 'Defina a proa para ver o través e os cruzamentos.'}</p>`}
      <p>Até 200 NM em linha reta, sem altitude.${mark.gs ? ' GS constante desde a marcação.' : ' Escolha a GS para estimar horários.'}</p>
    </div>
  </section>`;
}
