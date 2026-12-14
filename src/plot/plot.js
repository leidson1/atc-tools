import L from 'leaflet';
import { PROVIDERS, TERRAIN } from '../basemap.js';
import { cursorReadout } from '../lib/cursor-readout.js';
import { declinationForBase, formatDeclination } from '../lib/magnetic.js';
import { measure, destination } from '../lib/plot-geometry.js';
import { createPlotBase } from './basemap.js';
import { createDrawing, angle, distance, readout, escapeText } from './drawing.js';
import { button, icon, layout, help } from './view.js';
import './plot.css';

const sessions = new Map();
const empty = () => ({ marks: [], selected: null, next: 1, measurement: null });
const clock = () => new Date().toISOString().slice(11, 19);
const tones = ['mint', 'gold', 'violet', 'blue', 'coral', 'lime'];
const freshMark = (state, pos) => {
  const id = state.next++;
  const tone =
    tones.find((c) => !state.marks.some((m) => m.tone === c)) || tones[(id - 1) % tones.length];
  let number = id,
    name;
  do {
    name = 'AC ' + String(number++).padStart(2, '0');
  } while (state.marks.some((m) => m.name === name));
  const mark = { id, tone, pos, name, time: clock(), extend: true };
  state.marks.push(mark);
  state.selected = id;
  return mark;
};

function exercise(base, decl) {
  const state = empty();
  // Synthetic points, with no connection to a real flight or to elapsed time.
  for (const [rdl, nm, dir, len, time] of [
    [70, 39.2, 253, 31, '14:12:00'],
    [298, 33.5, 128, 37, '14:13:00'],
    [166, 32, 331, 24, '14:14:00'],
  ]) {
    const mark = freshMark(state, destination(base, rdl, nm, decl));
    Object.assign(mark, { example: true, time, end: destination(mark.pos, dir, len, decl) });
  }
  state.selected = 1;
  return state;
}

export function openPlot(info, { onClose } = {}) {
  if (document.querySelector('.plot-shell')) return;
  const base = { lat: info.arp_lat, lon: info.arp_lon, id: info.icao_code };
  const decl = declinationForBase(info);
  const session = sessions.get(base.id) || { state: empty(), undo: [] };
  sessions.set(base.id, session);
  let state = session.state,
    mode = 'select',
    first = null,
    cursor = null,
    message = '';
  const shell = document.createElement('dialog');
  shell.className = 'plot-shell pl-light';
  shell.setAttribute('aria-label', 'Plotagem manual para estudo');
  shell.innerHTML = layout(escapeText(base.id));
  document.body.append(shell);
  const $ = (s) => shell.querySelector(s);
  const action = (name) => $(`[data-act="${name}"]`);
  const popup = $('.pl-popup');
  const chosen = () => state.marks.find((m) => m.id === state.selected);
  const measureHere = (a, b) => measure(a, b, decl);
  const stage = $('.pl-stage');
  shell.showModal();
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
    const zoom = Math.log2(
      (((Math.min(x, y) * 0.376) / 50) * 60.04 * Math.cos((base.lat * Math.PI) / 180) * 360) / 256,
    );
    map.setView([base.lat, base.lon], zoom, { animate: false });
  }
  home();
  const basemap = createPlotBase(map, base, decl);
  const hint = cursorReadout(
    stage,
    '.pl-tag,.pl-tip,.pl-reading,.pl-zoom,.pl-layers,.pl-map-attribution',
  );
  let lastMouse = null;
  const chooser = $('.pl-basestyle select');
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
    chooser.value = 'local';
    credit.innerHTML = localCredit;
    status.textContent = message;
    status.title = message;
  }
  chooser.addEventListener('change', () => {
    const style = chooser.value;
    shell.focus({ preventScroll: true });
    localMap();
    if (style === 'local') return;
    if (!navigator.onLine) {
      localMap('Sem rede · mapa local');
      return;
    }
    chooser.value = style;
    const source = style === 'terrain' ? TERRAIN : PROVIDERS.light.find((p) => p.id === 'esri-street');
    const url = source.url;
    const current = L.tileLayer(url, { maxNativeZoom: 16, maxZoom: 18 });
    tiles = current;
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
      status.textContent = style === 'terrain' ? 'Relevo · Esri' : 'Ruas · Esri';
      status.title = status.textContent;
    });
    current.addTo(map);
  });
  const draw = createDrawing(map, stage, base, decl, {
    reserve: basemap.reserve,
    select(id) {
      const mark = state.marks.find((m) => m.id === id);
      if (mode === 'radial' || mode === 'ruler' || mode === 'orient') place(mark.pos);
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
    ['radial', 'new', 'move'].includes(mode) ? base : mode === 'orient' ? chosen()?.pos : first;
  const paint = () => draw(state, mode, currentOrigin(), cursor);
  const resize = new ResizeObserver(() => map.invalidateSize({ pan: true, animate: false }));
  resize.observe(stage);
  const tick = () => {
    $('time').textContent = clock();
  };
  tick();
  const timer = setInterval(tick, 1000);
  $('.pl-decl').textContent = 'DM ' + formatDeclination(decl, info.magnetic_variation == null);
  $('.pl-decl').title = 'Declinação magnética de ' + base.id;
  function save() {
    session.undo.push(structuredClone(state));
    if (session.undo.length > 40) session.undo.shift();
  }
  function select(id) {
    state.selected = id;
    setMode('select');
  }
  function setMode(next) {
    mode = next;
    cursor = first = null;
    message = '';
    $('.pl-layers').hidden = true;
    if (next !== 'select') shell.classList.remove('pl-open');
    render();
  }
  function ensureVisible(pos) {
    const p = project(pos),
      size = map.getSize();
    if (p.x < 30 || p.x > size.x - 30 || p.y < 35 || p.y > size.y - 35)
      map.panTo([pos.lat, pos.lon], { animate: false });
  }
  function report(pos, updating, direction) {
    save();
    const m = updating ? chosen() : freshMark(state, pos);
    if (updating) {
      m.previous = { pos: m.pos, time: m.time };
      Object.assign(m, { pos, time: clock(), end: null, offset: null });
    }
    // A fixed graphic length for a typed direction. No speed or time is inferred.
    if (direction != null) m.end = destination(pos, direction, 20, decl);
    ensureVisible(pos);
    setMode(direction != null ? 'select' : 'orient');
  }
  function place(pos) {
    $('.pl-layers').hidden = true;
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
    if (mode === 'new' || mode === 'move') report(pos, mode === 'move');
    else if (mode === 'orient') {
      save();
      chosen().end = pos;
      setMode('select');
    } else if (mode === 'ruler' && !first) {
      first = pos;
      cursor = null;
      render();
    } else if (mode === 'ruler' || mode === 'radial') {
      save();
      state.measurement = { a, b: pos, kind: mode };
      setMode('select');
    }
  }
  function pointAt(e) {
    const { lat, lng } = e.latlng.wrap();
    const pos = { lat, lon: lng };
    if (mode === 'new' || mode === 'move') return { pos };
    const candidates = state.marks.map((m) => ({
      ...m,
      d: project(m.pos).distanceTo(e.containerPoint),
    }));
    const nearest = candidates.sort((a, b) => a.d - b.d)[0];
    if (nearest && nearest.d <= 12) return { id: nearest.id, pos: nearest.pos, label: nearest.name };
    const fix = basemap.nearest(e.latlng, 8);
    return fix ? { pos: fix, label: fix.id } : { pos };
  }
  map.on('click', (e) => {
    const { id, pos } = pointAt(e);
    if (mode === 'select') {
      $('.pl-layers').hidden = true;
      if (id) select(id);
    } else place(pos);
  });
  map.on('contextmenu', () => setMode('select'));
  function hover(e) {
    if (
      e.originalEvent?.buttons ||
      !map.getBounds().contains(e.latlng) ||
      popup.open ||
      !$('.pl-layers').hidden
    )
      return;
    lastMouse = e;
    const { pos, label } = pointAt(e);
    cursor = pos;
    const origin = currentOrigin() || base;
    const prefix =
      mode === 'orient'
        ? 'Direção · ' + chosen().name
        : first
          ? 'Trecho A → B'
          : mode === 'move'
            ? 'Nova posição · ' + base.id
            : mode === 'new'
              ? 'Posição · ' + base.id
              : 'Radial · ' + base.id;
    const anchor = project(origin);
    const value = anchor.equals(project(pos)) ? '— · 0.0 NM' : readout(measureHere(origin, pos));
    const title = label ? `${prefix} → ${label}` : prefix;
    $('.pl-current').textContent = `${title}   ${value}`;
    if (mode !== 'select') paint();
    hint.display(e.containerPoint, title, value, anchor);
  }
  map.on('mousemove', hover);
  function clearPointer() {
    hint.hide();
    lastMouse = null;
    cursor = null;
    $('.pl-current').textContent = 'Radial e distância no cursor';
    paint();
  }
  map.on('mouseout movestart', clearPointer);
  map.on('move zoom resize', paint);
  stage.addEventListener('pointerleave', clearPointer);
  stage.addEventListener('pointerdown', () => {
    hint.hide();
    lastMouse = null;
  });

  function tips() {
    const name = chosen()?.name;
    const hints = {
      new: 'Clique no mapa para marcar a posição.',
      move: `Marque a nova posição de ${name}.`,
      orient: `${name} · Clique para orientar a linha.`,
      radial: `Clique para medir a partir de ${base.id}.`,
      ruler: first ? 'Clique no fim do trecho.' : 'Clique no início do trecho.',
    };
    const tip = $('.pl-tip');
    tip.hidden = mode === 'select';
    tip.innerHTML = tip.hidden
      ? ''
      : `<span>${escapeText(message || hints[mode])}</span>${button('cancel', null, 'Encerrar gesto', mode === 'orient' && !chosen().end ? 'Só o ponto' : 'Cancelar')}`;
  }

  function details(m) {
    const r = measureHere(base, m.pos);
    const dir = m.end ? angle(measureHere(m.pos, m.end).mag) : '—';
    const previous = m.previous
      ? `<p>${icon('history')}Anterior ${m.previous.time.slice(0, 5)}Z · ${readout(measureHere(base, m.previous.pos))}</p>`
      : '';
    return `<div class="pl-card" data-tone="${m.tone}">
      <div class="pl-row"><strong>${escapeText(m.name)}</strong>${button('rename', 'edit', 'Editar identificação')}<div class="pl-push"></div><time>${m.time} Z</time></div>
      <div class="pl-figures">
        <div>Radial mag.<b>${angle(r.mag)}</b></div>
        <div>Distância<b>${r.nm.toFixed(r.nm < 0.1 ? 2 : 1)}<small> NM</small></b></div>
        <div>Direção<b>${dir}</b></div>
      </div>
      ${previous}
      <div class="pl-pair">${button('move', 'pin', 'Marcar nova posição', 'Nova posição')}${button('orient', 'orient', 'Orientar o traço', 'Direção')}</div>
      <label><input data-extend type="checkbox" ${m.extend ? 'checked' : ''}>Prolongar nos dois sentidos</label>
    </div>
    <div class="pl-options">${button('update', null, 'Atualizar por valores', 'Editar valores')}${button('remove', 'delete', 'Remover aeronave', 'Remover')}</div>`;
  }

  function render() {
    const list = $('.pl-list'),
      item = chosen();
    list.innerHTML = state.marks.length
      ? state.marks
          .map((m) => {
            const value = measureHere(base, m.pos);
            return `<button data-mark="${m.id}" data-tone="${m.tone}" aria-pressed="${m.id === state.selected}">
        <i></i><b>${escapeText(m.name)}</b><span>${angle(value.mag)}</span><span>${distance(value.nm)}</span>
      </button>`;
          })
          .join('')
      : `<div class="pl-empty">${icon('draw')}<h3>Marque a primeira posição</h3><p>Escolha “Nova aeronave” e clique no mapa. Um segundo clique define a direção da linha.</p>${button('example', null, 'Carregar exercício fictício', 'Ver exemplo com 3 aeronaves')}</div>`;
    const demo = state.marks.some((m) => m.example);
    $('.pl-session span').textContent = demo ? 'Exemplo fictício' : 'Posições manuais';
    $('.pl-session').hidden = !state.marks.length && !state.measurement;
    action('reset').hidden = !state.marks.length && !state.measurement;
    action('example').hidden = !state.marks.length || demo;
    $('.pl-detail').innerHTML = item ? details(item) : '';
    for (const name of ['select', 'ruler', 'radial', 'new', 'orient', 'move']) {
      action(name)?.setAttribute('aria-pressed', String(mode === name));
    }
    action('undo').disabled = !session.undo.length;
    const m = state.measurement;
    $('.pl-reading').hidden = !m;
    $('.pl-reading').innerHTML = m
      ? `${icon(m.kind === 'radial' ? 'target' : 'ruler')}<span>${m.kind === 'radial' ? 'Radial de ' + escapeText(base.id) : 'Régua'}</span> <b>${readout(measureHere(m.a, m.b))}</b>${button('clear', 'close', 'Apagar medição')}`
      : '';
    shell.dataset.mode = mode;
    if (!shell.contains(document.activeElement) && !popup.open) shell.focus({ preventScroll: true });
    tips();
    clearPointer();
  }

  function form(title, body, submit, callback) {
    clearPointer();
    popup.innerHTML = `<form><h2>${title}</h2>${body}<div class="pl-pair">${button('dismiss', null, 'Cancelar', 'Cancelar')}<button class="pl-primary">${submit}</button></div></form>`;
    popup.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      if (callback(data) !== false) popup.close();
    };
    popup.showModal();
    popup.querySelector('input')?.focus();
  }
  function values(updating) {
    const m = updating ? chosen() : null;
    const r = m && measureHere(base, m.pos);
    const field = (key, label, max, value = '', optional = false) =>
      `<label>${label}<input name="${key}" type="number" inputmode="decimal" min="${key === 'nm' ? 0.01 : 0}" max="${max}" step="any" ${optional ? '' : 'required'} value="${value}"></label>`;
    const dir = m?.end ? measureHere(m.pos, m.end).mag.toFixed(1) : '';
    form(
      m ? 'Editar valores' : 'Nova aeronave',
      `<p>Referência · ARP de ${escapeText(base.id)}</p>
      ${field('mag', 'Radial magnética (°)', 360, r ? r.mag.toFixed(1) : '')}
      ${field('nm', 'Distância (NM)', 1000, r ? r.nm.toFixed(2) : '')}
      ${field('dir', 'Direção do traço (°) · opcional', 360, dir, true)}
      <p>Ao digitar a direção, o trecho sólido representa 20 NM de referência gráfica.</p>`,
      m ? 'Aplicar' : 'Marcar',
      (data) => {
        const same =
          m &&
          Number(data.get('mag')) === Number(r.mag.toFixed(1)) &&
          Number(data.get('nm')) === Number(r.nm.toFixed(2));
        const d = data.get('dir') === '' ? null : Number(data.get('dir'));
        if (same) {
          if (String(dir) !== data.get('dir')) {
            save();
            m.end = d === null ? null : destination(m.pos, d, 20, decl);
          }
          setMode('select');
          return;
        }
        const pos = destination(base, Number(data.get('mag')), Number(data.get('nm')), decl);
        report(pos, updating, d);
      },
    );
  }
  const commands = {
    back: () => shell.close(),
    panel: () => shell.classList.toggle('pl-open'),
    expand: () => shell.classList.toggle('pl-wide'),
    theme: () => basemap.setOptions({ light: shell.classList.toggle('pl-light') }),
    layers: () => {
      clearPointer();
      shell.classList.remove('pl-open');
      $('.pl-layers').hidden = !$('.pl-layers').hidden;
    },
    in: () => map.zoomIn(0.5),
    out: () => map.zoomOut(0.5),
    home,
    help: () => {
      clearPointer();
      popup.innerHTML =
        help + button('dismiss', null, 'Fechar instruções', 'Entendi', 'class="pl-primary"');
      popup.showModal();
    },
    dismiss: () => popup.close(),
    cancel: () => setMode('select'),
    'mobile-new': () => setMode('new'),
    new: () => setMode('new'),
    exact: () => values(false),
    update: () => values(true),
    clear: () => {
      save();
      state.measurement = null;
      render();
    },
    reset: () => {
      save();
      state = session.state = empty();
      setMode('new');
    },
    example: () => {
      save();
      state = session.state = exercise(base, decl);
      home();
      setMode('select');
      shell.classList.remove('pl-open');
    },
    undo: () => {
      if (session.undo.length) {
        state = session.state = session.undo.pop();
        setMode('select');
      }
    },
    remove: () => {
      save();
      state.marks = state.marks.filter((m) => m.id !== state.selected);
      select(state.marks.at(-1)?.id ?? null);
    },
    rename: () => {
      const m = chosen();
      form(
        'Identificação',
        '<label>Nome da marcação<input name="name" required maxlength="10" autocomplete="off"></label>',
        'Salvar',
        (data) => {
          const name = String(data.get('name')).trim().toUpperCase();
          if (!name || state.marks.some((a) => a.id !== m.id && a.name === name)) {
            const el = popup.querySelector('input');
            el.setCustomValidity('Escolha um nome diferente para esta marcação.');
            el.oninput = () => el.setCustomValidity('');
            el.reportValidity();
            return false;
          }
          save();
          m.name = name;
          render();
        },
      );
      const input = popup.querySelector('input');
      input.value = m.name;
      input.select();
    },
  };
  shell.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.mark) {
      select(Number(btn.dataset.mark));
      ensureVisible(chosen().pos);
      return;
    }
    const key = btn.dataset.act;
    if (!key) return;
    if (key !== 'layers') $('.pl-layers').hidden = true;
    if (commands[key]) commands[key]();
    else if (['radial', 'select', 'move', 'orient', 'ruler'].includes(key))
      setMode(mode === key ? 'select' : key);
  });
  shell.addEventListener('change', (e) => {
    const { checked, dataset } = e.target;
    if (dataset.layer) basemap.setOptions({ [dataset.layer]: checked });
    if ('extend' in dataset) {
      save();
      chosen().extend = checked;
      paint();
      action('undo').disabled = false;
    }
  });
  function handleKey(e) {
    if (!shell.open) return;
    e.stopPropagation();
    if (popup.open || e.isComposing) return;
    if (
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.shiftKey &&
      !e.repeat &&
      !e.target.closest('input:not([type=checkbox]),textarea,select,[contenteditable]')
    ) {
      const key = e.key.toLowerCase();
      const tool = { r: 'radial', e: 'ruler', n: 'new', d: 'orient', p: 'move', s: 'select' }[key];
      const mark = /^[1-9]$/.test(key) ? state.marks[Number(key) - 1] : null;
      if (tool || mark) {
        if ((tool === 'orient' || tool === 'move') && !chosen()) return;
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
        $('.pl-layers').hidden = true;
        shell.focus();
      } else if (mode !== 'select') setMode('select');
      else if (shell.classList.contains('pl-open')) shell.classList.remove('pl-open');
      else shell.close();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      commands.undo();
    }
  }
  // Re-rendering a clicked control (e.g. clearing the ruler) can return
  // focus to body. Keep the shortcuts active while this modal owns the page.
  function recoverFocus(e) {
    if (e.target === document.body) handleKey(e);
  }
  shell.addEventListener('keydown', handleKey);
  document.addEventListener('keydown', recoverFocus, true);
  shell.addEventListener(
    'close',
    () => {
      document.removeEventListener('keydown', recoverFocus, true);
      clearInterval(timer);
      localMap();
      resize.disconnect();
      basemap.destroy();
      map.remove();
      shell.remove();
      onClose?.();
    },
    { once: true },
  );
  render();
  shell.focus({ preventScroll: true });
}
