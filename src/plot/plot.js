import L from 'leaflet';
import { PROVIDERS, TERRAIN } from '../basemap.js';
import { createMapPicker } from '../lib/map-picker.js';
import { bindMapDisplay } from '../lib/map-display.js';
import { cursorReadout } from '../lib/cursor-readout.js';
import { declinationForBase, formatDeclination } from '../lib/magnetic.js';
import { editAircraftName } from './aircraft-name.js';
import { createPositionEntry } from './position-entry.js';
import { createTraceList } from './trace-list.js';
import { coveredByPanel, createPlotViewport, floatingPanel, freeArea } from './viewport.js';
import { bindPlotPanel } from './panel.js';
import { legOrigin, measureLeg } from '../lib/plot-reference.js';
import { headingEnd, headingOf, updatePosition, reportHistory } from '../lib/plot-position.js';
import { createContextMenu } from './context-menu.js';
import { measure, destination } from '../lib/plot-geometry.js';
import { createPlotBase } from './basemap.js';
import { createDrawing, angle, distance, readout, escapeText } from './drawing.js';
import { button, icon, layout, help, licenses } from './view.js';
import './plot.css';
import './workspace.css';
import './tools.css';
import './consultation.css';
import { createRouteEditor } from './route-editor.js';
import { referenceFor, speedField, predict, estimatesBlock } from './performance.js';

const sessions = new Map();
const empty = () => ({ marks: [], selected: null, next: 1, measurement: null, traces: [] });
const clock = () => new Date().toISOString().slice(11, 19);
const tones = ['mint', 'gold', 'violet', 'blue', 'coral', 'lime'];
function suggestedName(state, number = state.next) {
  let name;
  do {
    name = 'AC ' + String(number++).padStart(2, '0');
  } while (state.marks.some(m => m.name === name));
  return name;
}
const freshMark = (state, pos) => {
  const id = state.next++;
  const tone =
    tones.find((c) => !state.marks.some((m) => m.tone === c)) || tones[(id - 1) % tones.length];
  const name = suggestedName(state, id);
  const mark = { id, tone, pos, name, time: clock(), extend: true };
  state.marks.push(mark);
  state.selected = id;
  return mark;
};

function exercise(base, decl) {
  const state = empty();
  // Synthetic points, with no connection to a real flight or to elapsed time.
  for (const [rdl, nm, dir, len, time, earlier = []] of [
    [70, 39.2, 253, 31, '14:12:00', [[112, 59, '14:01:00'], [96, 53, '14:06:00'], [81, 46, '14:09:00']]],
    [298, 33.5, 128, 37, '14:13:00', [[265, 52, '14:03:00'], [280, 42, '14:08:00']]],
    [166, 32, 331, 24, '14:14:00'],
  ]) {
    const mark = freshMark(state, destination(base, rdl, nm, decl));
    Object.assign(mark, { example: true, time, end: destination(mark.pos, dir, len, decl) });
    let next = mark.pos;
    const snapshots = earlier.slice().reverse().map(([radial, distance, time]) => {
      const pos = destination(base, radial, distance, decl);
      const record = { pos, time, end: next };
      next = pos;
      return record;
    });
    [mark.previous, ...mark.older] = snapshots;
  }
  state.selected = 1;
  return state;
}

export function openPlot(info, { onConsult, onClear, onFocusConsultation, nearestConsultationPoint, initialPane = 'aircraft' }) {
  if (document.querySelector('.plot-shell')) return;
  const base = { lat: info.arp_lat, lon: info.arp_lon, id: info.icao_code };
  const decl = declinationForBase(info);
  const reference = referenceFor(base);
  let expanded = false, highlighted = -1, events = [];
  const session = sessions.get(base.id) || { state: empty(), undo: [] };
  sessions.set(base.id, session);
  let state = session.state,
    mode = 'select',
    first = null,
    cursor = null,
    message = '';
  const draftPath = [];
  let nameEdit = null, route;
  const shell = document.createElement('div');
  const isLight = localStorage.getItem('atc-theme') !== 'dark';
  document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  shell.className = 'plot-shell pl-unified pl-joined';
  shell.classList.toggle('pl-light', isLight);
  shell.tabIndex = -1;
  shell.setAttribute('role', 'main');
  shell.setAttribute('aria-label', 'Radiais e Plotagem para estudo');
  shell.innerHTML = layout(escapeText(base.id));
  document.body.append(shell);
  const $ = (s) => shell.querySelector(s);
  const action = (name) => $(`[data-act="${name}"]`);
  const popup = $('.pl-popup');
  const chosen = () => state.marks.find((m) => m.id === state.selected);
  const measureHere = (a, b) => measure(a, b, decl);
  const stage = $('.pl-stage');
  const contextMenu = createContextMenu(shell);
  let entryPreview = null;
  const entry = createPositionEntry($('.pl-entry'), {
    base, decl, measureFromBase: pos => measureHere(base, pos),
    duplicate: name => state.marks.some(m => m.name === name),
    preview({ mag, nm, dir, estimated, pos, courseTo, target }) {
      // The dashed guide follows the fields until the pointer moves again.
      hint.hide();
      lastMouse = null;
      const end = dir == null ? null : headingEnd(pos, dir, decl, target);
      cursor = entryPreview = mode === 'orient' ? end : pos && { ...pos, draftEnd: end };
      $('.pl-current').textContent = !cursor ? 'Radial e distância'
        : mode === 'orient' ? (courseTo ? 'Rumo a ' + courseTo : 'Proa') + ' · ' + angle(dir)
          : (estimated ? '≈ Estimativa · ' : 'Posição · ') + readout({ mag, nm });
      paint();
    },
    submit(values) {
      if (mode === 'orient') {
        setHeading(headingEnd(chosen().pos, values.dir, decl, values.target), values.courseTo);
      } else if (mode === 'new' || mode === 'move') {
        report(values.pos, mode === 'move', values, true);
      }
    },
  });
  const map = L.map($('.pl-map'), {
    attributionControl: false,
    zoomControl: false,
    zoomSnap: 0,
    zoomDelta: 0.5,
    minZoom: 4,
    maxZoom: 15,
    zoomAnimation: false,
    fadeAnimation: false,
    doubleClickZoom: false,
    keyboard: false,
    maxBounds: [
      [-80, -178],
      [80, 178],
    ],
    maxBoundsViscosity: 1,
  });
  function home() {
    const { x, y } = map.getSize();
    const portraitTablet = window.matchMedia('(min-width: 761px) and (max-width: 1099px) and (orientation: portrait)').matches;
    // Leave room for position history beside the zoom controls on portrait tablets.
    const width = portraitTablet ? x - 80 : x;
    const zoom = Math.log2(
      (((Math.min(width, y) * 0.376) / 50) * 60.04 * Math.cos((base.lat * Math.PI) / 180) * 360) / 256,
    );
    const basePoint = [base.lat, base.lon];
    // Give the points south and west of the base room below the floating panel.
    const center = portraitTablet && !shell.classList.contains('pl-wide')
      ? map.unproject(map.project(basePoint, zoom).subtract([0, y * 0.07]), zoom)
      : basePoint;
    map.setView(center, zoom, { animate: false });
  }
  // Read the current session when a result arrives, including after undo.
  const viewport = createPlotViewport(map, () => mode === 'select' && !route?.visible() && !state.marks.length &&
    !state.traces.length && !state.measurement);
  const basemap = createPlotBase(map, base, decl);
  basemap.setOptions({ light: isLight });
  const hint = cursorReadout(
    stage,
    '.pl-side,.pl-tag,.pl-tools,.pl-tip,.pl-measures,.pl-zoom,.pl-layers,.pl-map-attribution,.rdl-map-label-tag,.rdl-map-label-details',
  );
  let lastMouse = null;
  let touchProbe = false;
  function setLayers(open) {
    $('.pl-layers').hidden = !open;
    action('layers').setAttribute('aria-expanded', String(open));
    if (open) {
      $('.pl-layers').scrollTop = 0;
      $('.pl-layers input')?.focus({ preventScroll: true });
    }
  }
  const chooser = createMapPicker({
    options: [
      { id: 'local', label: 'Mapa local' },
      { id: 'street', label: 'Ruas' },
      { id: 'terrain', label: 'Relevo' },
      { id: 'esri-gray', label: 'Cinza claro' },
      { id: 'osm', label: 'OpenStreetMap' },
    ],
    value: 'local',
    onSelect: changeMap,
    placement: 'end',
  });
  $('.pl-basestyle').append(chooser.element);
  chooser.element.addEventListener('pointerdown', () => {
    setLayers(false);
    hint.hide();
  });
  const status = $('.pl-map-status'),
    credit = $('.pl-map-attribution');
  const localCredit = credit.innerHTML;
  let tiles, waitForTiles;
  function localMap(message = 'Mapa local') {
    clearTimeout(waitForTiles);
    if (tiles) {
      tiles.off('load tileerror');
      tiles.remove();
      tiles = null;
    }
    basemap.setOptions({ tiles: false });
    chooser.setValue('local');
    credit.innerHTML = localCredit;
    status.hidden = message === 'Mapa local';
    status.textContent = message;
    status.title = message;
  }
  function changeMap(style) {
    shell.focus({ preventScroll: true });
    localMap();
    if (style === 'local') return;
    if (!navigator.onLine) {
      localMap('Sem rede · mapa local');
      return;
    }
    chooser.setValue(style);
    const source = style === 'terrain' ? TERRAIN
      : PROVIDERS.light.find((p) => p.id === (style === 'street' ? 'esri-street' : style));
    const url = source.url;
    const current = L.tileLayer(url, { ...source.opts, maxNativeZoom: source.opts.maxNativeZoom || 18 });
    tiles = current;
    status.hidden = false;
    status.textContent = 'Carregando mapa…';
    const fallback = () => {
      if (tiles === current) localMap('Sem conexão · mapa local');
    };
    waitForTiles = setTimeout(fallback, 9000);
    current.on('tileerror', fallback);
    current.on('load', () => {
      if (tiles !== current) return;
      clearTimeout(waitForTiles);
      basemap.setOptions({ tiles: true });
      credit.innerHTML = source.opts.attribution;
      status.hidden = true;
      status.textContent = source.nome;
      status.title = status.textContent;
    });
    current.addTo(map);
  }
  const draw = createDrawing(map, stage, base, decl, {
    reserve(rects, tracks) {
      route?.render(rects);
      basemap.reserve(rects, tracks);
    },
    editHeading,
    rename,
    select(id) {
      const mark = state.marks.find((m) => m.id === id);
      if (['radial', 'ruler', 'orient', 'trace'].includes(mode)) place(mark.pos, { aircraft: mark.name, estimated: mark.estimated });
      else select(id);
    },
    beginOffset() {
      save();
      action('undo').disabled = false;
    },
    offset(id, x, y) {
      const mark = state.marks.find((m) => m.id === id);
      const anchor = project(mark.pos);
      mark.offset = [x - anchor.x, y - anchor.y];
      paint();
    },
  });
  const project = (p) => map.latLngToContainerPoint([p.lat, p.lon]);
  const currentOrigin = () =>
    ['radial', 'new', 'move'].includes(mode) ? base : mode === 'orient' ? chosen()?.pos
      : mode === 'trace' ? draftPath.at(-1) : first;
  const paint = () => {
    draw(state, mode, currentOrigin(), cursor,
      expanded && mode === 'select' && shell.dataset.pane === 'aircraft' ? events[highlighted] : null,
      reference, draftPath);
    traceList.syncHighlight();
    nameEdit?.align();
  };
  const releaseDisplay = bindMapDisplay($('#pl-display'), ({ aircraftLabel, marker, ...display }) => {
    basemap.setOptions(display);
    hint.hide();
    if (stage.dataset.aircraftLabel !== aircraftLabel || stage.dataset.marker !== marker) {
      stage.dataset.marker = marker;
      stage.dataset.aircraftLabel = aircraftLabel;
      if (shell.dataset.pane) paint();
    }
  }, { allLayers: true });
  const resizeMap = (panelMoved) => {
    map.invalidateSize({ pan: true, animate: false });
    if (panelMoved === true && shell.dataset.pane) {
      map.fire('plotpanelmove');
      paint();
    }
  };
  const more = $('.pl-more');
  more.addEventListener('click', () => {
    const opening = shell.dataset.pane !== 'consult';
    showPane(opening ? 'consult' : 'aircraft');
    if (opening && !drawingInProgress()) onFocusConsultation();
    $('.pl-side').scrollTop = 0;
  });
  const panel = bindPlotPanel(shell, resizeMap);
  // The desktop panel is now floating. Its former grid row no longer shrinks
  // the height used to calculate the initial map scale.
  home();
  const scrollTimers = new WeakMap();
  shell.addEventListener('scroll', ({ target }) => {
    if (target.matches('.pl-name-editor')) return;
    nameEdit?.onScroll(target);
    target.classList.add('pl-scrolling');
    clearTimeout(scrollTimers.get(target));
    scrollTimers.set(target, setTimeout(() => target.classList.remove('pl-scrolling'), 850));
  }, { capture: true, passive: true });
  const resize = new ResizeObserver(resizeMap);
  resize.observe(stage);
  const tick = () => {
    $('time').textContent = clock();
  };
  tick();
  const timer = setInterval(tick, 1000);
  function showDeclination(origin) {
    const segment = origin?.legDecl != null;
    $('.pl-decl').textContent = 'DM ' + (segment ? formatDeclination(origin.legDecl, origin.estimatedDecl)
      : formatDeclination(decl, info.magnetic_variation == null));
    $('.pl-decl').title = segment ? 'Declinação magnética no início do trecho' : 'Declinação magnética de ' + base.id;
  }
  function save() {
    session.undo.push(structuredClone(state));
    if (session.undo.length > 40) session.undo.shift();
  }
  function setPane(pane) {
    if (shell.dataset.pane !== pane) {
      expanded = false;
      $('.pl-side').scrollTop = 0;
      viewport.switchPane(pane, state.marks.length > 0);
      if (pane === 'aircraft' && chosen() && !state.marks.some(m => map.getBounds().contains([m.pos.lat, m.pos.lon]))) {
        ensureVisible(chosen().pos);
      }
    }
    shell.dataset.pane = pane;
    const quick = pane === 'aircraft';
    $('.pl-side').classList.toggle('pl-quick', quick);
    const origin = document.getElementById('traj-from');
    const destination = document.getElementById('traj-to');
    origin.placeholder = quick ? 'Código' : 'AD, fixo ou coordenada';
    destination.placeholder = quick ? 'AD ou fixo' : 'AD, fixo ou coordenada';
    more.querySelector('span').textContent = quick ? 'Detalhes' : 'Voltar ao painel';
    more.title = quick ? 'Abrir consulta completa e enquadrar o resultado' : 'Voltar ao painel';
    if (quick && $('#view-operacao[hidden]')) $('#consult-return').click();
    for (const selector of ['.pl-upper', '.pl-list', '.pl-detail', '.pl-footnote']) {
      $(selector).hidden = pane !== 'aircraft';
    }
  }
  function drawingInProgress() {
    return (mode === 'trace' && draftPath.length > 0) || (mode === 'ruler' && first !== null);
  }
  function showPane(pane) {
    setPane(pane);
    if (!drawingInProgress()) setMode('select');
    if (pane === 'aircraft') panel.revealSelection();
  }
  function select(id) {
    setPane('aircraft');
    state.selected = id;
    setMode('select');
  }
  function rename(id, anchor) {
    if (mode !== 'select' || !anchor || nameEdit) return;
    const mark = state.marks.find(m => m.id === id);
    if (!mark) return;
    if (id !== state.selected) select(id);
    nameEdit = editAircraftName(shell, anchor, mark,
      name => state.marks.some(m => m.id !== id && m.name === name),
      name => {
        nameEdit = null;
        if (name !== mark.name) {
          save();
          mark.name = name;
          // Keep the original buttons alive. The click ending the edit may
          // also be selecting another row, changing heading, or starting a drag.
          $(`.pl-list [data-mark="${id}"] b`).textContent = name;
          const title = $('.pl-detail [data-act=rename] strong');
          if (title && chosen() === mark) title.textContent = name;
          action('move').title = 'Nova posição de ' + name + ' (P)';
          action('undo').disabled = false;
        }
        paint();
      });
    paint();
  }
  function editHeading(id) {
    if (mode !== 'select' || !state.marks.some(m => m.id === id)) return;
    state.selected = id;
    setMode('orient');
  }
  function setHeading(end, courseTo) {
    save();
    const mark = chosen();
    mark.end = end;
    delete mark.keptCourse;
    if (courseTo) mark.courseTo = courseTo;
    else delete mark.courseTo;
    setMode('select');
  }
  function setMode(next) {
    route?.close();
    mode = next === 'move' && !chosen() ? 'new' : next;
    highlighted = -1;
    entryPreview = cursor = first = null;
    draftPath.length = 0;
    message = '';
    setLayers(false);
    const editing = ['new', 'move', 'orient'].includes(mode);
    const wasEditing = !$('.pl-entry').hidden;
    if (mode !== 'select' && !editing) panel.closeSheet();
    if (mode === 'trace' || mode === 'ruler') map.closePopup();
    if (mode === 'radial') panel.revealSide();
    if (editing) {
      expanded = false;
      setPane('aircraft');
      panel.revealSide();
      $('.pl-side').scrollTop = 0;
    }
    const consulted = $('#rdl-result:not(.hidden)')?.dataset.namedPoint
      ?? $('#traj-result:not(.hidden)')?.dataset.namedPoint;
    entry.show(mode, chosen(), suggestedName(state), consulted);
    if (wasEditing && !editing) $('.pl-side').scrollTop = 0;
    render();
    if (next === 'select' && shell.dataset.pane === 'aircraft' && expanded && chosen()) revealTiming();
  }
  function ensureVisible(pos) {
    const p = project(pos),
      size = map.getSize();
    const overlay = floatingPanel(map);
    if (p.x < 30 || p.x > size.x - 30 || p.y < 35 || p.y > size.y - 35 || coveredByPanel(p, overlay)) {
      const area = freeArea(size, overlay);
      map.panBy([p.x - (area.left + area.right) / 2, p.y - (area.top + area.bottom) / 2], { animate: false });
    }
  }
  function report(pos, updating, { dir, gs, name, estimated, courseTo, target } = {}, fromForm = false) {
    save();
    if (updating) {
      const index = state.marks.findIndex(m => m.id === state.selected);
      state.marks[index] = updatePosition(chosen(), { pos, time: clock(), decl, heading: dir, estimated, courseTo, target });
    } else {
      const mark = freshMark(state, pos);
      if (name) mark.name = name;
      if (courseTo) mark.courseTo = courseTo;
      if (dir != null) mark.end = headingEnd(pos, dir, decl, target);
    }
    if (gs !== undefined) chosen().gs = gs;
    expanded = false;
    ensureVisible(pos);
    setMode(fromForm || updating || dir != null ? 'select' : 'orient');
  }
  function consult(pos, target) {
    if (mode === 'radial') setMode('select');
    shell.focus({ preventScroll: true });
    $('.pl-side').scrollTop = 0;
    if (pos.lat === base.lat && pos.lon === base.lon) return;
    onConsult(pos.lat, pos.lon, route.isFree(pos) ? undefined : target);
  }
  const traceList = createTraceList(shell, measureLeg, {
    remove(id) {
      const index = state.traces.findIndex(trace => trace.id === id);
      if (index < 0) return;
      save();
      state.traces.splice(index, 1);
      render();
    },
    rename(id) {
      const trace = state.traces.find(item => item.id === id);
      if (!trace) return;
      form(
        'Renomear traçado',
        '<label>Nome do traçado<input name="name" autocomplete="off" aria-describedby="trace-name-help"></label><p id="trace-name-help">Deixe em branco para voltar ao nome original.</p>',
        'Salvar',
        (data) => {
          const name = String(data.get('name')).trim();
          if (name === (trace.name || '')) return;
          save();
          trace.name = name;
          render();
        },
      );
      const input = popup.querySelector('input');
      input.placeholder = `Traçado ${id}`;
      input.value = trace.name || '';
      input.select();
    },
  });
  function finishTrace() {
    if (draftPath.length < 2) return;
    save();
    const id = session.nextTrace ?? 1;
    session.nextTrace = id + 1;
    state.traces.push({ id, points: draftPath.slice() });
    setMode('select');
  }
  function place(pos, target) {
    setLayers(false);
    const a = currentOrigin();
    if ((mode === 'new' || mode === 'move') && project(pos).distanceTo(project(base)) < 1) {
      message = 'Escolha um ponto fora do centro da base.';
      tips();
      return;
    }
    if (a && project(pos).distanceTo(project(a)) < 1) {
      message = 'Escolha um segundo ponto diferente.';
      tips();
      return;
    }
    message = '';
    if (mode === 'new' || mode === 'move') {
      const values = entry.read(pos);
      if (values) report(pos, mode === 'move', values);
    } else if (mode === 'orient') setHeading(pos, typeof target === 'string' ? target : undefined);
    else if (mode === 'ruler' && !first) {
      first = legOrigin(pos);
      cursor = null;
      render();
    } else if (mode === 'ruler') {
      save();
      state.measurement = { a, b: pos };
      setMode('select');
    } else if (mode === 'radial') {
      consult(pos, target);
    } else if (mode === 'trace') {
      draftPath.push(legOrigin(pos));
      render();
    }
  }
  function pointAt(e) {
    const { lat, lng } = e.latlng.wrap();
    const pos = { lat, lon: lng };
    const node = route.nearest(e.containerPoint);
    if (mode === 'new' || mode === 'move') {
      if (node && node.id !== base.id) return { pos: node, label: node.id };
      const point = nearestConsultationPoint?.(e.containerPoint, 9);
      const fix = point?.id ? { lat: point.lat, lon: point.lon, id: point.id } : basemap.nearest(e.latlng, 10);
      // The base has no radial of its own. Keep the area around it clickable.
      return fix && fix.id !== base.id ? { pos: fix, label: fix.id } : { pos };
    }
    const candidates = state.marks.map((m) => ({
      ...m,
      d: project(m.pos).distanceTo(e.containerPoint),
    }));
    const nearest = candidates.sort((a, b) => a.d - b.d)[0];
    if (nearest && nearest.d <= 12) return { id: nearest.id, pos: nearest.pos, label: nearest.name, estimated: nearest.estimated };
    if (node) return { pos: node, label: node.id };
    if (mode === 'trace' || mode === 'ruler' || mode === 'orient' || e.type === 'contextmenu') {
      const point = nearestConsultationPoint?.(e.containerPoint, 9);
      if (point) return { pos: { lat: point.lat, lon: point.lon, id: point.id },
        label: mode === 'orient' ? point.id : point.label, estimated: point.estimated };
    }
    const fix = basemap.nearest(e.latlng, 8);
    return fix ? { pos: fix, label: fix.id } : { pos };
  }
  map.on('click', (e) => {
    if (!$('.pl-layers').hidden) {
      setLayers(false);
      return;
    }
    if (mode === 'trace' && e.originalEvent?.detail > 1) return;
    if (route.editing()) {
      touchProbe = route.focused() && (e.originalEvent?.pointerType === 'touch' ||
        e.originalEvent?.sourceCapabilities?.firesTouchEvents || lastPointerType === 'touch');
      return route.add(e);
    }
    const { id, pos, label, estimated } = pointAt(e);
    if (mode === 'select') {
      if (e.originalEvent?.detail > 1) return;
      if (id) select(id);
      else consult(pos, label);
    } else place(pos, id ? { aircraft: label, estimated } : label);
  });
  map.on('dblclick', e => {
    if (mode === 'trace') return finishTrace();
    if (mode !== 'select' || route.editing()) return;
    const { id } = pointAt(e);
    if (id) editHeading(id);
  });
  // Capture the actual point at menu opening. Moving the pointer to an action
  // or opening the side panel must not change the selected map coordinates.
  function openPointMenu(event, point, trigger = shell) {
    event.preventDefault();
    clearPointer();
    if (mode !== 'select') {
      setMode('select');
      return;
    }
    const { id, pos, label, estimated } = point;
    const atBase = project(base).distanceTo(project(pos)) < 1;
    const title = atBase ? base.id :
      [label, (estimated ? '≈ ' : '') + 'R' + readout(measureHere(base, pos))].filter(Boolean).join(' · ');
    const target = id ? { aircraft: label, estimated } : label;
    const fromHere = tool => () => {
      setMode(tool);
      place(pos, target);
    };
    const edit = tool => () => {
      state.selected = id;
      setMode(tool);
    };
    const items = [];
    if (id) {
      items.push(
        { label: 'Nova posição', icon: 'pin', shortcut: 'P', action: edit('move') },
        { label: 'Nova proa', icon: 'orient', shortcut: 'H', action: edit('orient') },
      );
    }
    if (!atBase) items.push({ label: 'Consultar radial', icon: 'target', shortcut: 'R', action: () => consult(pos, target) });
    items.push(
      { label: 'Régua daqui', icon: 'ruler', shortcut: 'E', action: fromHere('ruler') },
      { label: 'Traçado daqui', icon: 'trace', shortcut: 'T', action: fromHere('trace') },
    );
    if (!id) {
      const containerPoint = project(pos);
      items.push({ label: 'Adicionar à rota', icon: 'route', shortcut: 'G',
        action: () => route.add({ originalEvent: event, containerPoint, latlng: L.latLng(pos.lat, pos.lon) }) });
      if (!atBase) items.push({ label: 'Nova aeronave aqui', icon: 'plane', shortcut: 'N', action: fromHere('new') });
    }
    contextMenu.open({ x: event.clientX, y: event.clientY, title, items, trigger });
  }
  map.on('contextmenu', e => openPointMenu(e.originalEvent, pointAt(e)));
  shell.addEventListener('contextmenu', event => {
    const trigger = event.target.closest('.pl-tag, .pl-list [data-mark]');
    if (!trigger || event.target.closest('input, [contenteditable]')) return;
    const mark = state.marks.find(m => m.id === Number(trigger.dataset.tag ?? trigger.dataset.mark));
    if (mark) openPointMenu(event, { id: mark.id, pos: mark.pos, label: mark.name, estimated: mark.estimated }, trigger);
  });
  map.on('movestart', contextMenu.close);
  function hover(e) {
    if (
      e.originalEvent?.buttons ||
      !map.getBounds().contains(e.latlng) ||
      popup.open || !$('.pl-context-menu').hidden ||
      !$('.pl-layers').hidden
    )
      return;
    lastMouse = e;
    if (mode === 'select' && route.hover(e.containerPoint)) return;
    const { pos, label, estimated } = pointAt(e);
    cursor = mode === 'new' || mode === 'move' ? entry.previewAt(pos) : pos;
    const origin = currentOrigin() || base;
    const starting = (mode === 'trace' && !draftPath.length) || (mode === 'ruler' && !first);
    const prefix = route.editing() ? 'Rota · ' + base.id
      : starting ? (mode === 'trace' ? 'Traçado · início' : 'Régua · ponto A')
      : mode === 'orient'
        ? 'Proa · ' + chosen().name
        : mode === 'trace' && draftPath.length
          ? 'Trecho ' + draftPath.length
          : first
            ? 'Trecho A → B'
            : mode === 'move'
              ? 'Nova posição · ' + base.id
              : mode === 'new'
                ? 'Posição · ' + base.id
                : 'Radial · ' + base.id;
    const anchor = project(origin);
    const measureFrom = mode === 'ruler' || mode === 'trace' ? measureLeg : measureHere;
    const value = starting ? 'Clique para marcar' : anchor.equals(project(pos)) ? '— · 0.0 NM' : readout(measureFrom(origin, pos));
    const title = label ? `${prefix} → ${estimated ? '≈ ' : ''}${label}` : prefix;
    $('.pl-current').textContent = `${title}   ${value}`;
    if (mode !== 'select') paint();
    hint.display(e.containerPoint, title, value, anchor);
  }
  map.on('mousemove', hover);
  // In the editor, the SVG receives the pointer so the user can drag a leg.
  // In consultation and analysis, Leaflet owns it and the map stays pannable.
  stage.addEventListener('mousemove', e => {
    if (e.buttons || !e.target.closest('.rp-editable') || popup.open ||
        !$('.pl-context-menu').hidden || !$('.pl-layers').hidden) return;
    route.hover(map.mouseEventToContainerPoint(e), 11);
  });
  function clearPointer() {
    hint.hide();
    route?.clearProbe();
    lastMouse = null;
    cursor = entryPreview;
    $('.pl-current').textContent = 'Radial e distância';
    if (mode !== 'select') paint();
  }
  // Touch browsers synthesize a mouseout just after the tap. Keep the
  // reading pinned until the next gesture instead of flashing it for a frame.
  let lastPointerType;
  const leave = () => { if (!touchProbe) clearPointer(); };
  map.on('mouseout', leave);
  map.on('movestart', clearPointer);
  map.on('move zoom resize rdllabelmove', paint);
  stage.addEventListener('pointerleave', leave);
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') touchProbe = false; });
  stage.addEventListener('pointerdown', e => {
    lastPointerType = e.pointerType;
    touchProbe = false;
    hint.hide();
    route?.clearProbe();
    lastMouse = null;
  });

  function tips() {
    const hints = {
      radial: `Clique no mapa ou em uma aeronave para consultar a radial de ${base.id}.`,
      trace: draftPath.length > 1 ? 'Marque mais pontos ou conclua.'
        : draftPath.length ? 'Marque o próximo ponto.' : 'Clique para iniciar o traçado.',
      ruler: first ? 'Clique no fim do trecho.' : 'Clique no início do trecho.',
    };
    const tip = $('.pl-tip');
    const editing = ['new','move','orient'].includes(mode);
    if (editing && message) entry.error(message);
    tip.hidden = mode === 'select' || editing;
    const done = mode === 'trace' && draftPath.length >= 2
      ? button('finish', 'check', 'Concluir traçado (Enter)', 'Concluir') : '';
    tip.innerHTML = tip.hidden
      ? ''
      : `<span>${escapeText(message || hints[mode])}</span>${done}${button('cancel', null, 'Encerrar gesto', 'Cancelar')}`;
  }

  function details(m) {
    const timing = estimatesBlock(m, reference, events, expanded, highlighted);
    if (expanded) return timing;
    const r = measureHere(base, m.pos);
    const heading = headingOf(m, decl);
    const dir = heading == null ? '—' : angle(heading);
    const history = reportHistory(m);
    const previous = history.length ? `<div class="pl-previous">
      <label title="Até três posições anteriores da aeronave selecionada"><input type="checkbox" data-previous ${state.showPrevious === false ? '' : 'checked'}>Histórico (${history.length})</label>
      ${button('link', null, 'Ligar pontos do histórico', 'Ligar pontos', `aria-pressed="${Boolean(state.linkReports)}" ${state.showPrevious === false ? 'disabled' : ''}`)}
    </div>` : '';
    return `<div class="pl-card" data-tone="${m.tone}">
      <div class="pl-row"><button type="button" data-act="rename" aria-label="Editar nome da aeronave" title="Editar nome"><strong>${escapeText(m.name)}</strong>${icon('edit')}</button><div class="pl-push"></div><time>${m.time} Z</time></div>
      ${m.estimated ? '<p class="pl-estimated">≈ Posição estimada pela proa</p>' : ''}
      <div class="pl-figures">
        <div>${m.pos.id ? 'RDL · ' + escapeText(m.pos.id) : 'Radial mag.'}<b>${angle(r.mag)}</b></div>
        <div>Distância<b>${r.nm.toFixed(r.nm < 0.1 ? 2 : 1)}<small> NM</small></b></div>
        <div title="${m.courseTo || m.keptCourse ? 'Rumo magnético calculado' : 'Heading'}">${m.courseTo ? '→ ' + escapeText(m.courseTo) : m.keptCourse ? 'Rumo' : 'Proa · HDG'}<b>${dir}</b></div>
      </div>
      <label><input data-extend type="checkbox" ${m.extend ? 'checked' : ''}>Prolongar nos dois sentidos</label>
      ${previous}
    </div>
    <div class="pl-options">
      ${button('orient', 'orient', 'Alterar proa · Heading', 'Proa')}
      ${button('update', null, 'Atualizar por valores', 'Editar')}
      ${timing}
      ${button('remove', 'delete', 'Remover aeronave', '')}
    </div>`;
  }

  function render() {
    const list = $('.pl-list'),
      item = chosen();
    const rows = state.marks.length
      ? state.marks
          .map((m) => {
            const value = measureHere(base, m.pos);
            return `<button data-mark="${m.id}" data-tone="${m.tone}" aria-haspopup="menu" aria-pressed="${m.id === state.selected}">
        <i></i><b title="Dois cliques para renomear">${escapeText(m.name)}</b><span${m.estimated ? ' title="Posição estimada"' : ''}>${m.estimated ? '≈' : ''}${angle(value.mag)}</span><span>${distance(value.nm)}</span>
      </button>`;
          })
          .join('')
      : '';
    const previousSelection = list.querySelector('[aria-pressed="true"]');
    // A double click must reach the same name node after the first selection.
    for (const row of list.querySelectorAll('[data-mark]')) {
      row.setAttribute('aria-pressed', String(Number(row.dataset.mark) === state.selected));
    }
    if (list.innerHTML !== rows) list.innerHTML = rows;
    const demo = state.marks.some((m) => m.example);
    const count = state.marks.length;
    $('.pl-session span').textContent =
      `${count} ${count === 1 ? 'aeronave' : 'aeronaves'}${demo ? ' · Exemplo fictício' : ''}`;
    action('move').hidden = !count;
    $('.pl-session').hidden = !state.marks.length;
    const moveLabel = item ? 'Nova posição de ' + item.name : 'Marcar a primeira posição';
    action('move').title = moveLabel + ' (P)';
    action('example').hidden = Boolean(count);
    if (!item) expanded = false;
    events = expanded ? predict(item, reference) : [];
    $('.pl-detail').innerHTML = item ? details(item) : '';
    if (list.querySelector('[aria-pressed="true"]') !== previousSelection) panel.revealSelection();
    for (const name of ['ruler', 'trace', 'new', 'orient', 'move']) {
      for (const control of shell.querySelectorAll(`[data-act="${name}"]`)) {
        control.setAttribute('aria-pressed', String(mode === name));
      }
    }
    action('select').setAttribute('aria-pressed', String(mode === 'radial'));
    action('undo').disabled = mode === 'trace' ? !draftPath.length : !session.undo.length;
    showDeclination(currentOrigin());
    const m = state.measurement;
    $('.pl-reading').hidden = !m;
    $('.pl-reading').title = m ? 'DM na origem · ' + formatDeclination(m.a.legDecl, m.a.estimatedDecl) : '';
    $('.pl-reading').innerHTML = m
      ? `${icon('ruler')}<span>Régua</span> <b>${readout(measureLeg(m.a, m.b))}</b>${button('clear', 'close', 'Apagar medição')}`
      : '';
    if (mode !== 'select') traceList.close();
    traceList.render(state.traces);
    shell.dataset.mode = mode;
    if (!shell.contains(document.activeElement) && !popup.open) shell.focus({ preventScroll: true });
    tips();
    clearPointer();
    map.fire('plotmarkschange');
  }

  function form(title, body, submit, callback) {
    clearPointer();
    popup.innerHTML = `<form><h2>${title}</h2>${body}<div class="pl-pair">${button('dismiss', null, 'Cancelar', 'Cancelar')}<button class="pl-primary">${submit}</button></div></form>`;
    popup.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      if (callback(data) !== false) {
        popup.close();
        // Saving can replace the button that opened the dialog. Keep the next
        // shortcut on the plot even when that button no longer exists.
        shell.focus({ preventScroll: true });
      }
    };
    popup.showModal();
    popup.querySelector('input')?.focus();
  }
  function revealTiming() {
    const block = $('.pl-estimates');
    if (!block || !expanded) return;
    const side = $('.pl-side');
    const view = side.getBoundingClientRect();
    const rect = block.getBoundingClientRect();
    const lastEvent = block.querySelector('[data-event]:last-of-type');
    const top = $('.pl-panes').getBoundingClientRect().bottom;
    const available = view.bottom - top - 10;
    if (rect.height > available || rect.top < top) side.scrollTop += rect.top - top - 4;
    else if ((lastEvent || block).getBoundingClientRect().bottom > view.bottom) {
      side.scrollTop += rect.bottom - view.bottom + 6;
    }
  }
  function applySpeed(speed) {
    if (chosen().gs !== speed) {
      save();
      chosen().gs = speed;
    }
    expanded = true;
    render();
    revealTiming();
  }
  function editValues() {
    const m = chosen();
    const r = measureHere(base, m.pos);
    const field = (key, label, max, value = '', optional = false) =>
      `<label>${label}<input name="${key}" type="number" inputmode="decimal" min="${key === 'nm' ? 0.01 : 0}" max="${max}" step="any" ${optional ? '' : 'required'} value="${value}"></label>`;
    const dir = m?.end ? measureHere(m.pos, m.end).mag.toFixed(1) : '';
    form(
      'Editar valores',
      `<p>Referência · ARP de ${escapeText(base.id)}</p>
      ${field('mag', 'Radial magnética (°)', 360, r.mag.toFixed(1))}
      ${field('nm', 'Distância (NM)', 1000, r.nm.toFixed(2))}
      ${field('dir', 'Proa magnética (°) · opcional', 360, dir, true)}
      ${speedField(m?.gs)}
      <p>Deixe a proa em branco para manter o traço atual.</p>`,
      'Aplicar',
      (data) => {
        const same =
          Number(data.get('mag')) === Number(r.mag.toFixed(1)) &&
          Number(data.get('nm')) === Number(r.nm.toFixed(2));
        const d = data.get('dir') === '' || data.get('dir') === dir ? null : Number(data.get('dir'));
        const gs = data.get('gs') === '' ? null : Number(data.get('gs'));
        if (gs) expanded = true;
        if (same) {
          if (d != null || (m.gs ?? null) !== gs) {
            save();
            m.gs = gs;
            if (d != null) {
              m.end = headingEnd(m.pos, d, decl);
              delete m.courseTo;
              delete m.keptCourse;
            }
          }
          setMode('select');
          return;
        }
        const pos = destination(base, Number(data.get('mag')), Number(data.get('nm')), decl);
        report(pos, true, { dir: d, gs });
        if (gs && d != null) requestAnimationFrame(revealTiming);
      },
    );
  }
  const commands = {
    base: () => document.getElementById('btn-settings')?.click(),
    select: () => setMode(mode === 'radial' ? 'select' : 'radial'),
    finish: finishTrace,
    link: () => {
      state.linkReports = !state.linkReports;
      action('link').setAttribute('aria-pressed', String(state.linkReports));
      paint();
    },
    panel: () => panel.toggle(),
    theme: () => {
      const light = shell.classList.toggle('pl-light');
      const theme = light ? 'light' : 'dark';
      document.documentElement.dataset.theme = theme;
      localStorage.setItem('atc-theme', theme);
      basemap.setOptions({ light });
    },
    layers: () => {
      clearPointer();
      panel.closeSheet();
      setLayers($('.pl-layers').hidden);
    },
    in: () => map.zoomIn(0.5),
    out: () => map.zoomOut(0.5),
    home: () => {
      home();
      // The floating panel can be parked directly over the map center.
      if (coveredByPanel(project(base), floatingPanel(map))) ensureVisible(base);
    },
    help: () => {
      clearPointer();
      popup.innerHTML =
        help + button('dismiss', null, 'Fechar instruções', 'Entendi', 'class="pl-primary"');
      if (!popup.open) popup.showModal();
      popup.scrollTop = 0;
      popup.querySelector('h2').focus({ preventScroll: true });
    },
    licenses: () => {
      popup.innerHTML = `<h2 tabindex="-1">Licenças${button('help', null, 'Voltar à ajuda', 'Voltar')}</h2>
        <p>Você pode usar, modificar e distribuir o código do ATC Tools sob a licença MIT.
        Mantenha os avisos de autoria e licença. Dados, mapas e fichas de terceiros têm termos próprios.</p>
        <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">contribuidores do OpenStreetMap</a> · ODbL.
        <a href="https://github.com/leidson1/atc-tools/blob/master/docs/fontes-e-licencas.md" target="_blank" rel="noopener">Fontes e atribuições no GitHub</a></p>`;
      for (const [name, text] of licenses) {
        const heading = document.createElement('h3');
        heading.textContent = name;
        const notice = document.createElement('pre');
        // Allow paragraph reflow while keeping the original notice intact for copying.
        for (const chunk of text.trim().split(/((?:\r?\n){2,})/)) {
          if (!chunk.trim()) notice.append(chunk);
          else {
            const paragraph = document.createElement('span');
            paragraph.textContent = chunk;
            notice.append(paragraph);
          }
        }
        popup.append(heading, notice);
      }
      popup.insertAdjacentHTML('beforeend', button('dismiss', null, 'Fechar licenças', 'Fechar', 'class="pl-primary"'));
      popup.scrollTop = 0;
      popup.querySelector('h2').focus({ preventScroll: true });
    },
    dismiss: () => popup.close(),
    cancel: () => setMode('select'),
    new: () => setMode('new'),
    estimate: () => {
      expanded = !expanded;
      highlighted = -1;
      render();
      if (!expanded) $('.pl-side').scrollTop = 0;
      action('estimate')?.focus({ preventScroll: true });
      revealTiming();
      paint();
    },
    profiles: () => {
      const field = $('.pl-entry [name=gs]');
      form('Velocidade da aeronave', speedField(field.value ? Number(field.value) : null), 'Aplicar', data => {
        field.value = data.get('gs');
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    speed: () => form('Velocidade da aeronave', speedField(chosen().gs), 'Aplicar',
      data => applySpeed(data.get('gs') === '' ? null : Number(data.get('gs')))),
    update: editValues,
    clear: () => {
      save();
      state.measurement = null;
      render();
    },
    reset: () => {
      save();
      state = session.state = { ...empty(), measurement: state.measurement, traces: state.traces };
      setMode('select');
    },
    example: () => {
      save();
      expanded = false;
      state = session.state = { ...exercise(base, decl), measurement: state.measurement, traces: state.traces };
      panel.closeSheet();
      home();
      setMode('select');
    },
    undo: () => {
      if (route.editing()) return route.undo();
      if (mode === 'trace') {
        draftPath.pop();
        message = '';
        render();
      } else if (session.undo.length) {
        state = session.state = session.undo.pop();
        setMode('select');
      }
    },
    remove: () => {
      save();
      state.marks = state.marks.filter((m) => m.id !== state.selected);
      select(state.marks.at(-1)?.id ?? null);
    },
    rename: () => rename(chosen()?.id, $('.pl-detail [data-act=rename] strong')),
  };
  shell.addEventListener('dblclick', e => {
    const row = e.target.closest('.pl-list [data-mark] b');
    if (row) rename(Number(row.parentElement.dataset.mark), row);
  });
  shell.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'btn-settings') setLayers(false);
    if (btn.closest('.pl-lookup')) return;
    if (btn.dataset.act === 'open-joined') {
      panel.showTab();
      return;
    }
    if ('speed' in btn.dataset) {
      if (popup.open || btn.closest('.pl-entry')) {
        const field = btn.closest('form').querySelector('[name=gs]');
        field.value = btn.dataset.speed;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        const speed = btn.dataset.speed;
        applySpeed(Number(speed));
        $('.pl-presets [data-speed="' + speed + '"]')?.focus({ preventScroll: true });
      }
      return;
    }
    if ('event' in btn.dataset) {
      const index = Number(btn.dataset.event);
      if (mode !== 'select') setMode('select');
      highlighted = highlighted === index ? -1 : index;
      if (highlighted >= 0) {
        panel.closeSheet();
        ensureVisible(events[index].point);
      }
      render();
      return;
    }
    if (btn.dataset.mark) {
      select(Number(btn.dataset.mark));
      ensureVisible(chosen().pos);
      return;
    }
    const key = btn.dataset.act;
    if (!key) return;
    if (key !== 'layers') setLayers(false);
    if (commands[key]) commands[key]();
    else if (['move', 'orient', 'ruler', 'trace'].includes(key))
      setMode(mode === key ? 'select' : key);
  });
  $('.pl-lookup').addEventListener('focusin', () => {
    // Looking up a point should not discard the first click or a draft path.
    if (mode !== 'select' && !drawingInProgress()) setMode('select');
  });
  shell.addEventListener('input', ({ target }) => {
    if (target.name !== 'gs') return;
    for (const button of target.form.querySelectorAll('[data-speed]')) {
      button.setAttribute('aria-pressed', String(button.dataset.speed === target.value));
    }
  });
  shell.addEventListener('change', (e) => {
    const { checked, dataset } = e.target;
    if ('previous' in dataset) {
      state.showPrevious = checked;
      action('link').disabled = !checked;
      paint();
    }
    if ('extend' in dataset) {
      save();
      chosen().extend = checked;
      paint();
      action('undo').disabled = false;
    }
  });
  function handleKey(e) {
    if (e.defaultPrevented || e.isComposing || popup.open ||
        document.querySelector('.ops-fullscreen, .modal:not(.hidden), dialog[open]') ||
        e.target.closest('.map-picker[data-open]')) return;
    if (route.key(e)) return;
    // Search and flight parameters retain native typing, submission and undo.
    if (e.target.closest('.pl-lookup, #route-editor') && e.target.matches('input, textarea, select, [contenteditable]')) {
      if (e.key === 'Escape') shell.focus({ preventScroll: true });
      return;
    }
    if (mode === 'trace' && e.key === 'Enter' && !e.target.closest('.pl-tip, .pl-lookup')) {
      e.preventDefault();
      finishTrace();
      return;
    }
    if (e.target.closest('.pl-entry input') && e.key !== 'Escape') {
      // N, P and S can also start a fix or aerodrome code in the heading field.
      return;
    }
    if (
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.shiftKey &&
      !e.repeat &&
      !e.target.closest('input:not([type=checkbox]),textarea,select,[contenteditable]')
    ) {
      const key = e.key.toLowerCase();
      const tool = { r: 'radial', e: 'ruler', t: 'trace', n: 'new', h: 'orient', p: 'move', s: 'select' }[key];
      const mark = /^[1-9]$/.test(key) ? state.marks[Number(key) - 1] : null;
      if (tool || mark) {
        if (tool === 'orient' && !chosen()) return;
        e.preventDefault();
        const prev = lastMouse;
        if (mark) {
          select(mark.id);
          ensureVisible(mark.pos);
        } else setMode(tool);
        if (prev && !mark) hover(prev);
        return;
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!$('.pl-layers').hidden) {
        setLayers(false);
        action('layers').focus({ preventScroll: true });
      } else if (mode !== 'select') setMode('select');
      else if (shell.dataset.pane === 'aircraft' && expanded) commands.estimate();
      else if (shell.dataset.pane === 'consult') showPane('aircraft');
      else if (shell.classList.contains('pl-open')) panel.closeSheet();
      else onClear();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      commands.undo();
    }
  }
  // Re-rendering a clicked control (e.g. clearing the ruler) can return
  // focus to body. Keep the shortcuts active unless another surface owns them.
  function recoverFocus(e) {
    if (e.target === document.body) handleKey(e);
  }
  shell.addEventListener('keydown', handleKey);
  document.addEventListener('keydown', recoverFocus, true);
  function destroy() {
    contextMenu.destroy();
    nameEdit?.finish(false);
    document.removeEventListener('keydown', recoverFocus, true);
    clearInterval(timer);
    localMap();
    releaseDisplay();
    chooser.destroy();
    panel.destroy();
    resize.disconnect();
    basemap.destroy();
    map.remove();
    shell.remove();
  }
  route = createRouteEditor({
    shell, stage, session, map, base, decl, panel, contextMenu, ensureVisible, paint, form,
    showReading(pixel, reading) {
      const { title, value, elapsed, remaining } = reading;
      $('.pl-current').textContent = value + ' · Percorrido ' + elapsed + ' · Restante ' + remaining;
      hint.display(pixel, title, value, project(base), reading);
    },
    hideReading() {
      touchProbe = false;
      hint.hide();
      $('.pl-current').textContent = 'Radial e distância';
    },
    start() {
      setPane('aircraft');
      setMode('select');
      onClear();
    },
    findPoint: latlng => basemap.nearest(latlng, 10),
    resetUndo() { action('undo').disabled = !session.undo.length; },
  });
  setPane(initialPane);
  render();
  route.restore();
  shell.focus({ preventScroll: true });
  return {
    map, destroy, fitConsultation: viewport.fitConsultation,
    showConsultation: () => showPane('consult'),
    showAircraft: () => showPane('aircraft'),
  };
}
