import { calculateRdl, lookupPoint } from './api.js';
import { trueBearing } from './lib/bearing.js';
import { formatDeclination } from './lib/magnetic.js';
import { legOrigin, measureLeg } from './lib/plot-reference.js';
import { greatCirclePoints, ORIGIN_NM, routeEntries, tmaEntriesAlong } from './lib/geo-trajectory.js';
import { firSequenceAlong, getFirForPoint, getFirInfo } from './fir-data.js';
import { showRdlOnMap, clearRdlVisuals, showTrajectory, clearTrajectory } from './map.js';
import { displayResult, showToast } from './results-panel.js';
import tmaGeoJSON from './tma-boundaries.json';
import {
  AIRCRAFT_PROFILES, PROFILES, aircraftDisplayLabel, aircraftHint, findAircraftProfile,
  headwindComponent, timeToDistanceMin, parseHHMM, formatHHMM, parseWind,
} from './lib/flight-time.js';

let lastEvents = [];   // ingressos à frente: [{kind, id, name, distNm, feature?}]
let lastOrigin = null; // { id, name } da FIR de origem
let lastDest = null;   // { distNm, id, name, type }
let lastTrack = 0;
let consultationRevision = 0;
let radialLeg = null;
// Recalculating the displayed coordinates should keep the report's provenance.
let reportTarget = null;
let operationBase = null;
let currentOperationMode = null;
let selectedFlightProfile = PROFILES.jato;

export function setOperationBase(info) {
  reportTarget = null;
  const previousBase = operationBase?.icao_code;
  operationBase = info;

  const from = document.getElementById('traj-from');
  if (from) {
    const current = from.value.trim().toUpperCase();
    if (!current || current === previousBase) {
      from.value = info.icao_code;
    }
  }

  updateOperationMode();
}

// Keep the search and its result mounted when the panel shows a secondary view.
function showConsultPage(opener, restoreFocus = false) {
  const panel = document.getElementById('consultation-panel');
  const heading = panel.querySelector('.pl-consult-heading');
  const active = panel.querySelector('[data-consult-page]:not([hidden])');
  const pageId = opener?.dataset.consultOpen || 'view-operacao';
  if (active?.id === pageId) return;
  const side = panel.closest('.pl-side');
  if (side) side.scrollTop = 0;
  for (const page of panel.querySelectorAll('[data-consult-page]')) page.hidden = page.id !== pageId;
  heading.hidden = !opener;
  if (opener) {
    heading.querySelector('h3').textContent = opener.getAttribute('aria-label') || opener.textContent.trim();
    heading.querySelector('button').focus({ preventScroll: true });
  } else if (restoreFocus && active) {
    panel.querySelector(`[data-consult-open="${active.id}"]`)?.focus();
  }
}

export function initTrajectory() {
  const panel = document.getElementById('consultation-panel');
  panel.addEventListener('click', e => {
    const opener = e.target.closest('[data-consult-open]');
    if (e.target.closest('.quick-crossings')) {
      renderCrossings();
      document.getElementById('view-crossings').showModal();
      return;
    }
    if (opener) showConsultPage(opener);
    else if (e.target.closest('#consult-return')) showConsultPage(null, true);
  });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing && document.getElementById('view-operacao').hidden) {
      e.preventDefault();
      showConsultPage(null, true);
    }
  });
  document.getElementById('btn-trajectory')?.addEventListener('click', runOperation);
  document.getElementById('btn-trajectory-clear')?.addEventListener('click', () => {
    const destination = document.getElementById('traj-to');
    destination.value = '';
    reportTarget = null;
    clearOperationResults();
    if (destination.closest('.pl-quick')) destination.focus({ preventScroll: true });
  });
  document.getElementById('btn-origin-base')?.addEventListener('click', () => {
    setOperationToRadialMode();
    document.getElementById('traj-to')?.focus();
  });
  document.getElementById('btn-traj-swap')?.addEventListener('click', () => {
    // Keep the two edit fields in place and discard only the old direction.
    const a = document.getElementById('traj-from');
    const b = document.getElementById('traj-to');
    [a.value, b.value] = [b.value, a.value];
    reportTarget = null;
    clearOperationResults();
    updateOperationMode();
    if (a.closest('.pl-quick')) (a.value ? b : a).focus();
  });

  for (const id of ['traj-from', 'traj-to']) {
    const el = document.getElementById(id);
    el?.addEventListener('focus', () => {
      if (el.closest('.pl-quick')) el.select();
    });
    el?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.ctrlKey || e.isComposing) return;
      e.preventDefault();
      if (id === 'traj-from' && el.value.trim() && el.closest('.pl-quick')) {
        document.getElementById('traj-to').focus();
        return;
      }
      runOperation();
    });
    el?.addEventListener('input', () => {
      el.value = el.value.toUpperCase();
      if (id === 'traj-to') reportTarget = null;
      // An in-flight lookup and any displayed route belong to the old pair.
      clearOperationResults();
      updateOperationMode();
    });
  }

  // Parâmetros de voo: recalculam a linha do tempo ao vivo (sem re-traçar)
  setupAircraftProfiles();
  for (const id of ['fp-tas', 'fp-fl', 'fp-dep', 'fp-wind']) {
    const el = document.getElementById(id);
    el?.addEventListener('input', renderTimeline);
    el?.addEventListener('change', renderTimeline);
  }
  updateOperationMode();
}

function setupAircraftProfiles() {
  const input = document.getElementById('fp-aircraft');
  const list = document.getElementById('fp-aircraft-list');

  if (list) {
    const seen = new Set();
    const options = [];
    for (const p of AIRCRAFT_PROFILES) {
      const values = [aircraftDisplayLabel(p), p.icao, ...(p.aliases || [])].filter(Boolean);
      for (const value of values) {
        const key = value.toUpperCase();
        if (seen.has(key)) continue;
        seen.add(key);
        options.push(`<option value="${escapeAttr(value)}" label="${escapeAttr(aircraftDisplayLabel(p))}"></option>`);
      }
    }
    list.innerHTML = options.join('');
  }

  const applyFromInput = () => applyAircraftProfile(input?.value);
  input?.addEventListener('change', applyFromInput);
  input?.addEventListener('blur', applyFromInput);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyFromInput();
    }
  });
  input?.addEventListener('input', () => {
    const p = findAircraftProfile(input.value);
    updateAircraftHint(p, !!input.value);
    renderTimeline();
  });

  applyAircraftProfile(input?.value || 'jato');
}

function applyAircraftProfile(value) {
  const p = findAircraftProfile(value);
  if (!p) {
    updateAircraftHint(null, !!value);
    renderTimeline();
    return;
  }

  selectedFlightProfile = p;

  const input = document.getElementById('fp-aircraft');
  const tas = document.getElementById('fp-tas');
  const fl = document.getElementById('fp-fl');

  if (input) input.value = aircraftDisplayLabel(p);
  if (tas) tas.value = p.cruiseTAS;
  if (fl && p.defaultFL) fl.value = p.defaultFL;
  updateAircraftHint(p);
  renderTimeline();
}

function currentFlightProfile() {
  const input = document.getElementById('fp-aircraft');
  const p = findAircraftProfile(input?.value);
  return p || selectedFlightProfile || PROFILES.jato;
}

function updateAircraftHint(profile, hasQuery = true) {
  const hint = document.getElementById('fp-aircraft-hint');
  if (!hint) return;
  hint.textContent = profile
    ? aircraftHint(profile)
    : (hasQuery ? 'Sem preset: mantendo o ultimo perfil selecionado.' : '');
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function setOperationToRadialMode() {
  const from = document.getElementById('traj-from');
  if (from && operationBase) from.value = operationBase.icao_code;
  updateOperationMode();
}

export async function runOperation() {
  const btn = document.getElementById('btn-trajectory');
  if (btn.disabled) return;

  const fromEl = document.getElementById('traj-from');
  const toEl = document.getElementById('traj-to');
  const fromRaw = fromEl.value.trim().toUpperCase();
  const toRaw = toEl.value.trim().toUpperCase();

  if (!fromRaw || !toRaw) {
    showToast('Informe origem e destino', 'warning');
    (fromRaw ? toEl : fromEl).focus();
    return;
  }

  const revision = ++consultationRevision;
  const radialMode = isBaseOrigin(fromRaw);
  const base = operationBase;
  btn.disabled = true;
  btn.textContent = radialMode ? 'Calculando…' : 'Traçando…';

  try {
    if (radialMode) {
      await runRadial(toRaw, base, revision);
    } else {
      await runRoute(fromRaw, toRaw, base, revision);
    }
  } catch (err) {
    if (revision === consultationRevision) showToast(`Erro: ${err.message || err}`, 'error');
  } finally {
    btn.disabled = false;
    updateOperationMode();
  }
}

// The quick list and the full timeline apply the same sampling and origin cut-off.
function collectEntries(traj) {
  const firs = firSequenceAlong(traj).map(f => ({ ...f, name: getFirInfo(f.id).label }));
  const tmas = tmaEntriesAlong(traj, tmaGeoJSON);
  return { originFir: firs[0]?.id, tmas, ...routeEntries(firs, tmas) };
}

function renderCrossings() {
  // Radial clicks stay cheap. Sample that leg only when the user requests the list.
  const events = radialLeg ? collectEntries(greatCirclePoints(...radialLeg, 160)).events : lastEvents;
  const from = document.getElementById('traj-from').value.trim();
  const to = document.getElementById('traj-to').value.trim();
  document.getElementById('crossings-leg').textContent = `${from} → ${to}`;
  document.getElementById('crossings-origin').textContent =
    `Distância estimada desde ${from} até cada ingresso, ao longo do trecho.`;
  document.querySelector('#view-crossings .pl-consult-hint').textContent =
    `A lista considera ingressos a partir de ${ORIGIN_NM} NM da origem.`;
  const list = document.getElementById('crossings-list');
  list.replaceChildren();
  if (!events.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Nenhum ingresso identificado neste trecho.';
    list.append(empty);
  }
  for (const event of events) {
    const row = document.createElement('li');
    const label = document.createElement('span');
    const distance = document.createElement('b');
    label.textContent = `${event.kind} ${event.name || event.id}`;
    label.title = event.id || event.name;
    distance.textContent = `≈ ${event.distNm.toFixed(0)} NM`;
    row.append(label, distance);
    const ref = event.entryRdl;
    if (ref && ref.baseIcao !== from) {
      const baseReading = document.createElement('small');
      baseReading.textContent = `Do ponto de ingresso até ${ref.baseIcao} · ${ref.distanceNmFromBase.toFixed(1)} NM`;
      row.append(baseReading);
    }
    list.append(row);
  }
}

function returnToPlot() {
  const field = document.activeElement;
  if (field?.matches('#traj-from, #traj-to') && field.closest('.pl-quick')) {
    field.closest('.plot-shell').focus({ preventScroll: true });
  }
}

async function runRoute(fromRaw, toRaw, base, revision) {
  const a = await lookupPoint(fromRaw);
  const b = await lookupPoint(toRaw);
  if (revision !== consultationRevision) return;

  const origin = legOrigin(a);
  const { nm: dist, mag: mb } = measureLeg(origin, b);
  const tb = trueBearing(a.lat, a.lon, b.lat, b.lon);
  const traj = greatCirclePoints(a.lat, a.lon, b.lat, b.lon, 160);
  const { originFir, tmas, tmaEntries, events } = collectEntries(traj);
  const tmaEntryLabels = await buildTmaEntryLabels(tmaEntries, mb, base);
  if (revision !== consultationRevision) return;
  lastTrack = tb;
  tmaEntries.forEach((event, i) => { event.entryRdl = tmaEntryLabels[i]; });
  lastEvents = events;
  const originId = originFir || getFirForPoint(a.lat, a.lon);
  lastOrigin = { id: originId, name: getFirInfo(originId).label };
  lastDest = { distNm: dist, id: b.identifier, name: b.name, type: b.point_type };

  clearRdlResult();
  clearRdlVisuals();
  showTrajectory(a, b, traj, tmas, {
    magBearing: mb,
    trueBearing: tb,
    distanceNm: dist,
    baseIcao: base.icao_code,
    tmaEntries: tmaEntryLabels,
    compact: Boolean(document.querySelector('.pl-quick')),
  });
  renderResult(origin, b, dist, mb, tb);
  renderTimeline();
  returnToPlot();
  if (document.querySelector('.pl-quick')) return;
  showToast(
    lastEvents.length ? `Cruza ${lastEvents.length} FIR/TMA até o destino` : 'Sem cruzamentos até o destino',
    'success'
  );
}

async function runRadial(toRaw, base, revision) {
  const point = reportTarget?.input === toRaw ? reportTarget : await lookupPoint(toRaw);
  const result = await calculateRdl(base.icao_code, point.lat, point.lon);
  if (revision !== consultationRevision) return;

  setRadialTarget(result, point);
  renderRadialResult(result);

  // The quick panel already shows the result. Keep warnings about inferred coordinates.
  if (document.querySelector('.pl-quick') && !point.coord?.assumed) return;
  if (point.point_type === 'AIRCRAFT') {
    showToast(`${point.name} · RDL ${result.formatted}`, 'info');
  } else if (point.point_type === 'COORD') {
    const note = point.coord.assumed ? ' (hemisfério S/W assumido)' : '';
    showToast(
      `Coordenada ${point.name}${note} → RDL ${result.formatted} de ${base.icao_code}`,
      point.coord.assumed ? 'warning' : 'success'
    );
  } else {
    showToast(`${toRaw}: RDL ${result.formatted} | FIR ${result.target_fir}`, 'success');
  }
}

export async function consultMapPoint(lat, lon, target) {
  if (!operationBase) return;
  setOperationToRadialMode();
  const revision = ++consultationRevision;
  const base = operationBase;

  try {
    const point = await consultationTarget(target);
    const result = await calculateRdl(base.icao_code, lat, lon);
    if (revision !== consultationRevision) return;

    setRadialTarget(result, point);
    document.getElementById('traj-to').value = destinationInput(result);
    renderRadialResult(result, { reframe: false });
  } catch (error) {
    if (revision === consultationRevision) showToast(`Erro no cálculo: ${error.message || error}`, 'error');
  }
}

async function consultationTarget(target) {
  if (target?.aircraft) {
    return {
      identifier: 'MAP',
      name: `${target.aircraft} · ${target.estimated ? 'posição estimada' : 'posição consultada'}`,
      estimated: Boolean(target.estimated),
      point_type: 'AIRCRAFT',
    };
  }
  if (typeof target === 'string') {
    return lookupPoint(target).catch(() => ({ identifier: target, name: target }));
  }
  return { identifier: 'MAP', name: 'Ponto no mapa' };
}

export function restoreConsultation(result) {
  clearOperationResults();
  setOperationToRadialMode();
  document.getElementById('traj-to').value = destinationInput(result);
  renderRadialResult(result, { saveHistory: false });
  document.getElementById('rdl-result').focus({ preventScroll: true });
}

function destinationInput(result) {
  if (result.target_icao !== 'MAP') return result.target_icao;
  const lat = result.point_lat;
  const lon = result.point_lon;
  return `${Math.abs(lat).toFixed(6)}${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(6)}${lon < 0 ? 'W' : 'E'}`;
}

function setRadialTarget(result, point) {
  result.target_name = point.name;
  result.estimated = Boolean(point.estimated);
  result.target_icao = point.identifier;
  result.target_type = point.point_type;
  result.target_info = point.info;
  result.target_fir = getFirForPoint(result.point_lat, result.point_lon);
  result.target_fir_label = getFirInfo(result.target_fir).label;
}

function renderRadialResult(result, { saveHistory = true, reframe = true } = {}) {
  showConsultPage();
  clearTrajectoryState();
  reportTarget = result.target_type === 'AIRCRAFT' ? {
    input: destinationInput(result), identifier: 'MAP', point_type: 'AIRCRAFT',
    name: result.target_name, estimated: result.estimated,
    lat: result.point_lat, lon: result.point_lon,
  } : null;
  displayResult(result, { saveHistory });
  showRdlOnMap(result, { reframe });
  radialLeg = [result.aerodrome_lat, result.aerodrome_lon, result.point_lat, result.point_lon];
  returnToPlot();

  const label = document.getElementById('rdl-target-name');
  if (result.target_icao === 'MAP') {
    label.textContent = `${result.target_name} · ${result.point_lat.toFixed(4)}, ${result.point_lon.toFixed(4)}`;
  } else {
    const type = result.target_type && result.target_type !== 'AD' ? `[${result.target_type}] ` : '';
    const name = result.target_name && result.target_name !== result.target_icao ? ` · ${result.target_name}` : '';
    const info = result.target_info ? ` (${result.target_info})` : '';
    label.textContent = `${type}${result.target_icao}${name}${info}`;
  }
  label.title = label.textContent;
  document.getElementById('rdl-result').toggleAttribute('data-simple',
    result.target_icao !== 'MAP' && !result.estimated && (!result.target_name || result.target_name === result.target_icao));
  const fir = document.getElementById('rdl-fir');
  fir.textContent = `${result.target_fir} (${result.target_fir_label})`;
}

async function buildTmaEntryLabels(tmas, headingMag, base) {
  return Promise.all(
    tmas.map(async (tma) => {
      const rdl = await calculateRdl(base.icao_code, tma.lat, tma.lon);
      return {
        id: tma.id,
        name: tma.name,
        lat: tma.lat,
        lon: tma.lon,
        distNm: tma.distNm,
        baseIcao: base.icao_code,
        headingMag,
        rdl: rdl.formatted,
        radialMagnetic: rdl.radial_magnetic,
        distanceNmFromBase: rdl.distance_nm,
      };
    })
  );
}

function isBaseOrigin(origin) {
  return !!operationBase && origin.trim().toUpperCase() === operationBase.icao_code;
}

function updateOperationMode() {
  const from = document.getElementById('traj-from')?.value.trim().toUpperCase() || '';
  const radialMode = isBaseOrigin(from);
  const nextMode = radialMode ? 'rdl' : 'route';
  const text = document.getElementById('operation-mode-text');
  const params = document.getElementById('flight-params-button');
  const btn = document.getElementById('btn-trajectory');

  if (currentOperationMode && currentOperationMode !== nextMode) {
    clearOperationResults();
  }
  currentOperationMode = nextMode;
  document.getElementById('view-operacao').dataset.operation = nextMode;

  if (text) {
    text.textContent = radialMode
      ? 'Digite o destino ou clique no mapa.'
      : 'A rota mostra FIRs e TMAs no percurso.';
  }
  params?.classList.toggle('hidden', radialMode);
  if (btn && !btn.disabled) btn.textContent = radialMode ? 'Calcular RDL' : 'Traçar rota';
}

export function clearOperationResults() {
  consultationRevision++;
  showConsultPage();
  clearTrajectoryState();
  clearRdlResult();
  clearRdlVisuals();
}

function clearTrajectoryState() {
  clearTrajectory();
  lastEvents = [];
  lastDest = null;
  lastOrigin = null;
  document.getElementById('traj-result')?.classList.add('hidden');
}

function clearRdlResult() {
  radialLeg = null;
  document.getElementById('rdl-result')?.classList.add('hidden');
}

function altToFt(s) {
  if (!s) return null;
  s = String(s).trim().toUpperCase();
  if (s === 'SFC' || s === 'GND') return 0;
  let m = s.match(/^FL\s*(\d+)/);
  if (m) return parseInt(m[1], 10) * 100;
  m = s.match(/(\d+)\s*FT/);
  if (m) return parseInt(m[1], 10);
  m = s.match(/(\d+)\s*M\b/);
  if (m) return Math.round(parseInt(m[1], 10) * 3.281);
  m = s.match(/(\d+)/);
  if (m) return parseInt(m[1], 10);
  return null;
}

const pad3 = (v) => String(Math.round(v) % 360).padStart(3, '0');

function fmtDur(min) {
  const t = Math.round(min);
  if (t < 60) return `${t} min`;
  return `${Math.floor(t / 60)}h${String(t % 60).padStart(2, '0')}`;
}

function ptLabel(p) {
  const type = p.point_type === 'COORD' ? 'Coord' : p.point_type;
  const name = p.name && p.name !== p.identifier ? ' · ' + p.name : '';
  return `${p.identifier}${name} <span style="color:var(--text-muted)">[${type}]</span>`;
}

function renderResult(a, b, dist, mb, tb) {
  showConsultPage();
  const el = document.getElementById('traj-result');
  if (['WPT', 'AD', 'HP', 'VOR', 'DVOR', 'NDB'].includes(b.point_type)) el.dataset.namedPoint = b.identifier;
  else delete el.dataset.namedPoint;
  const variation = 'DM na origem · ' + formatDeclination(a.legDecl, a.estimatedDecl);
  el.innerHTML = `
    <div class="result-card">
      <div class="quick-reading" role="status">
        <div title="${variation}">Rumo mag.<b>${pad3(mb)}°</b></div>
        <div>Distância<b>${dist.toFixed(1)}<small> NM</small></b></div>
      </div>
      <div class="traj-route-head">
        <div class="traj-route-title">
          <span class="traj-kicker">Destino</span>
          <span class="traj-dest">${ptLabel(b)}</span>
        </div>
        <span class="route-proa-pill">Rumo ${pad3(mb)}°</span>
      </div>
      <div class="traj-route-line">
        <span>${a.identifier}</span>
        <i></i>
        <b>${b.identifier}</b>
      </div>
      <div class="instruments">
        <div class="inst"><div class="inst-lbl">Dist</div><div class="inst-val">${dist.toFixed(1)}<span class="traj-unit"> NM</span></div></div>
        <div class="inst"><div class="inst-lbl">Mag</div><div class="inst-val">${pad3(mb)}°</div></div>
        <div class="inst"><div class="inst-lbl">True</div><div class="inst-val">${pad3(tb)}°</div></div>
      </div>
      <p class="pl-consult-hint">${variation}</p>
      <button type="button" class="pl-consult-action" data-consult-open="view-timeline" aria-controls="view-timeline" aria-label="Linha do tempo">
        Linha do tempo
        <small id="traj-timeline-summary">${timelineSummaryText()}</small>
      </button>
    </div>`;
  el.classList.remove('hidden');
}

function timelineSummaryText() {
  if (!lastDest) return 'sem rota';
  const crossings = lastEvents.length
    ? `${lastEvents.length} ingresso${lastEvents.length > 1 ? 's' : ''}`
    : 'sem cruzamentos';
  return `${crossings} · ${lastDest.distNm.toFixed(1)} NM`;
}

function timeCell(distNm, opts, dep) {
  const t = timeToDistanceMin(distNm, opts);
  const eta = dep != null ? `${formatHHMM(dep + t)}Z` : '';
  return `<div class="tl-eta">${eta || '+' + fmtDur(t)}</div>${eta ? `<div class="tl-dur">+${fmtDur(t)}</div>` : ''}`;
}

function renderTimeline() {
  const tl = document.getElementById('traj-timeline');
  if (!tl || !lastDest) return;

  const profile = currentFlightProfile();
  const tas = parseInt(document.getElementById('fp-tas')?.value, 10) || profile.cruiseTAS;
  const fl = parseInt(document.getElementById('fp-fl')?.value, 10) || 350;
  const dep = parseHHMM(document.getElementById('fp-dep')?.value);
  const wind = parseWind(document.getElementById('fp-wind')?.value);
  const headwind = wind ? headwindComponent(wind.from, wind.kt, lastTrack) : 0;
  const acFt = fl * 100;

  const opts = {
    fl, tas, climbRate: profile.climbRate, climbGS: profile.climbGS,
    descentRate: profile.descentRate, descentGS: profile.descentGS,
    headwind, totalDist: lastDest.distNm,
  };

  const rows = [];

  // Origem (contexto, sem tempo)
  if (lastOrigin) {
    rows.push(`<div class="tl-item tl-origin">
      <span class="tl-dot" style="background:#0891b2"></span>
      <div class="tl-main"><div class="tl-name">${lastOrigin.id} · ${lastOrigin.name} <span class="tl-kind">FIR</span></div>
      <div class="tl-sub">origem</div></div>
      <div class="tl-time"><div class="tl-eta" style="color:var(--text-muted)">saída</div></div>
    </div>`);
  }

  // Ingressos à frente
  for (const ev of lastEvents) {
    const isFir = ev.kind === 'FIR';
    const color = isFir ? '#0891b2' : '#9b5de5';
    let sub = `≈ ${ev.distNm.toFixed(0)} NM desde a origem`;
    let badge = '';
    if (!isFir) {
      const lo = altToFt(ev.feature?.properties?.lower);
      const hi = altToFt(ev.feature?.properties?.upper);
      const lower = ev.feature?.properties?.lower || '';
      const upper = ev.feature?.properties?.upper || '';
      if (lower || upper) sub += ` · ${lower || '?'}–${upper || '?'}`;
      if (ev.entryRdl) sub += ` · RDL ${ev.entryRdl.baseIcao} ${ev.entryRdl.rdl}`;
      if (lo != null && hi != null) {
        const inside = acFt >= lo && acFt <= hi;
        badge = `<span class="tl-badge ${inside ? 'in' : 'out'}">${inside ? 'DENTRO' : 'fora'}</span>`;
      }
    }
    rows.push(`<div class="tl-item">
      <span class="tl-dot" style="background:${color}"></span>
      <div class="tl-main">
        <div class="tl-name">${ev.id || ev.name} ${isFir ? `· ${ev.name}` : ''} <span class="tl-kind">${ev.kind}</span> ${badge}</div>
        <div class="tl-sub">${sub}</div>
      </div>
      <div class="tl-time">${timeCell(ev.distNm, opts, dep)}</div>
    </div>`);
  }

  // Destino (chegada)
  const destName = lastDest.name && lastDest.name !== lastDest.id ? ` · ${lastDest.name}` : '';
  rows.push(`<div class="tl-item tl-dest">
    <span class="tl-dot" style="background:#16a34a"></span>
    <div class="tl-main"><div class="tl-name">${lastDest.id}${destName} <span class="tl-kind">DESTINO</span></div>
    <div class="tl-sub">${lastDest.distNm.toFixed(1)} NM desde a origem</div></div>
    <div class="tl-time">${timeCell(lastDest.distNm, opts, dep)}</div>
  </div>`);

  tl.innerHTML = rows.join('');

  const summary = document.getElementById('traj-timeline-summary');
  if (summary) summary.textContent = timelineSummaryText();

  const hint = document.getElementById('traj-tl-hint');
  if (hint) {
    hint.textContent = dep == null
      ? 'Informe a decolagem (HH:MM Z) para ver os horários. Trocar perfil/TAS/nível recalcula na hora.'
      : `${profile.label} · TAS ${tas}kt · FL${fl}${wind ? ` · vento ${wind.from}/${wind.kt}` : ''} · estimativa em rota direta.`;
  }
}
