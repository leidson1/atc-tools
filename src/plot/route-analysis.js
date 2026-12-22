import { routeStations } from '../lib/route-station.js';
import { airspacesAtBase, routeAirspaces } from '../lib/route-airspace.js';
import { measure } from '../lib/plot-geometry.js';
import { distance, escapeText, readout } from './drawing.js';
import { icon } from './view.js';
import { focusGeometry } from './route-overlay.js';
import './route-analysis.css';

const spaceName = a => a.type + ' ' + a.name;
const plural = n => n === 1 ? '1 passagem' : n + ' passagens';
const originDistance = nm => nm < 1e-6 ? 'Origem' : distance(nm) + ' da origem';

export function baseReading(base, p, decl) {
  if (Math.abs(p.lat - base.lat) + Math.abs(p.lon - base.lon) < 1e-9) return 'Na base · 0 NM';
  try { return 'R' + readout(measure(base, p, decl)); }
  catch { return 'Radial indefinida'; }
}

export function createRouteAnalysis({ editor, base, decl, ensureVisible, changeView, paint }) {
  const views = editor.querySelector('.ra-views');
  const terminal = views.querySelector('[data-ra="area"]');
  const complete = views.querySelector('[data-ra="all"]');
  const brief = editor.querySelector('.ra-brief');
  const details = editor.querySelector('.ra-detail');
  const home = airspacesAtBase(base).find(a => a.type === 'TMA');
  let points, stations, areas = [], primary, area, closest, geometry, marks = [], selected = -1;
  const focused = () => editor.classList.contains('ra-focused');

  function set(next) {
    if (points === next) return;
    points = next;
    stations = points?.length > 1 && !points.some(p => p.breakBefore) ? routeStations(points) : null;
    selected = -1;
    area = null;
    editor.classList.remove('ra-focused');
    editor.classList.toggle('ra-ready', !!stations);
    brief.hidden = details.hidden = true;
    views.hidden = !stations;
    if (!stations) return;
    closest = stations.nearest(base);
    areas = routeAirspaces(points, base);
    primary = areas.find(a => a.type === 'TMA' && a.containsBase) || home || areas.find(a => a.type === 'TMA');
    terminal.innerHTML = icon(primary ? 'target' : 'layers') +
      (primary ? 'Focar na terminal' : 'Ver espaços');
    terminal.title = primary ? spaceName(primary) : 'Espaços cruzados e menor distância à base';
    brief.hidden = false;
    const heading = primary ? spaceName(primary) : 'Espaços cruzados';
    const note = primary ? primary.insideNm ? distance(primary.insideNm) + ' dentro' : 'Fora da TMA'
      : areas.length ? areas.length + ' no percurso' : 'Ver análise';
    brief.innerHTML = '<b>' + escapeText(heading) + '</b><span>' + note + '</span>' + icon('orient');
    show(false);
  }

  function show(on) {
    selected = -1;
    marks = [];
    editor.classList.toggle('ra-focused', on);
    complete.setAttribute('aria-pressed', String(!on));
    terminal.setAttribute('aria-pressed', String(on));
    details.hidden = !on;
    brief.hidden = on || !stations;
    if (!on) {
      details.replaceChildren();
      area = null;
      return;
    }
    geometry = focusGeometry(area, stations);
    function row(label, p, kind, sequence = '') {
      const i = marks.push({ label: label + sequence, p, kind }) - 1;
      return '<button type="button" class="ra-event" data-station="' + i + '" aria-pressed="false">' +
        icon(kind === 'nearest' ? 'target' : kind === 'start' || kind === 'end' ? 'pin' : 'orient') +
        '<span>' + label + '</span><b>' + baseReading(base, p, decl) + '</b>' +
        '<small>' + originDistance(p.nm) + '</small></button>';
    }
    function passage(interval, i) {
      const { start, end, startsInside, endsInside } = interval;
      const caption = area.intervals.length > 1 ? '<div class="ra-passage">Passagem ' + (i+1) +
        '<span>' + distance(end.nm - start.nm) + '</span></div>' : '';
      const n = area.intervals.length > 1 ? ' ' + (i + 1) : '';
      return caption + row(startsInside ? 'Início na ' + area.type : 'Ingresso', start, startsInside ? 'start' : 'in', n) +
        row(endsInside ? 'Fim na ' + area.type : 'Saída', end, endsInside ? 'end' : 'out', n);
    }
    const summary = area ? '<div class="ra-heading"><strong>' + escapeText(spaceName(area)) +
      '</strong>' + (area.intervals.length ? '<b>' + distance(area.insideNm) + ' dentro</b>' : '') + '</div>' +
      (area.intervals.length ? area.intervals.map(passage).join('') :
        '<p>A rota não passa pelo interior dessa terminal.</p>') :
      '<p>Nenhuma TMA identificada na base ou no percurso.</p>';
    const options = areas.map((a,i) =>
      '<button type="button" data-space="' + i + '" aria-pressed="' + (area === a) + '">' +
      '<span>' + escapeText(spaceName(a)) + (a.intervals.length > 1 ? '<small>' + plural(a.intervals.length) + '</small>' : '') +
      '</span><b>' + distance(a.insideNm) + '</b>' + icon(area === a ? 'check' : 'target') + '</button>').join('');
    details.innerHTML = '<div class="ra-reference">' + icon('pin') + 'Radiais e distâncias de ' + escapeText(base.id) + '</div>' +
      summary + '<div class="ra-nearest">' + row('Mais perto', closest, 'nearest') + '</div>' +
      '<div class="ra-crossed">Espaços cruzados <span>' + areas.length + '</span></div>' +
      (options || '<p>Nenhum cruzamento identificado.</p>') +
      '<p>O cálculo considera apenas o traçado horizontal. A altitude não entra na análise.</p>';
  }

  function switchView(on, choice = primary) {
    if (!stations) return;
    area = choice;
    show(on);
    changeView(on);
  }
  terminal.addEventListener('click', () => switchView(true));
  brief.addEventListener('click', () => switchView(true));
  complete.addEventListener('click', () => switchView(false));
  details.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.space != null) {
      switchView(true, areas[Number(button.dataset.space)]);
      return;
    }
    const i = Number(button.dataset.station);
    selected = selected === i ? -1 : i;
    for (const el of details.querySelectorAll('[data-station]')) {
      el.setAttribute('aria-pressed', String(Number(el.dataset.station) === selected));
    }
    if (selected >= 0) ensureVisible(marks[i].p);
    paint();
  });

  function probe(pos, hit) {
    if (!stations || !hit) return;
    const p = hit.vertex != null ? stations.at(stations.offsets[hit.vertex]) : stations.nearest(pos, hit.leg);
    if (!p?.legIndex) return;
    const from = points[p.legIndex - 1], to = points[p.legIndex];
    return { p, title: from.id + ' → ' + to.id, value: base.id + '  ' + baseReading(base, p, decl),
      elapsed: distance(p.nm), remaining: distance(p.remainingNm) };
  }
  return {
    set, focused, probe, reset() { if (focused()) show(false); },
    overlay: () => focused() ? { area, base, geometry, marks, selected } : null,
  };
}
