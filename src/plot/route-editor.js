import { parseRoute } from '../lib/route-parser.js';
import { editRoute, emptyRoute, freePointName, insertionIndex, routeCoordinate, routeText, touchesAirway } from '../lib/route-edit.js';
import { legOrigin, measureLeg } from '../lib/plot-reference.js';
import { destination, measure } from '../lib/plot-geometry.js';
import { parseCoordinate } from '../lib/coord-parser.js';
import airways from '../data/airways.json' with { type: 'json' };
import { angle, distance, escapeText, readout } from './drawing.js';
import { icon } from './view.js';
import { showToast } from '../results-panel.js';
import { createRouteMap } from './route-map.js';
import { createRouteAnalysis } from './route-analysis.js';
import { numberAt } from './position-entry.js';
import './route.css';

const action = (key, label, glyph, text = '') =>
  `<button type="button" data-rp="${key}" title="${label}" aria-label="${label}">${glyph ? icon(glyph) : ''}${text}</button>`;

const template = `
  <div class="rp-fields">
    <label>Origem<input name="from" maxlength="32" placeholder="Opcional" autocapitalize="characters"></label>
    ${icon('orient')}
    <label>Destino<input name="to" maxlength="32" placeholder="Opcional" autocapitalize="characters"></label>
  </div>
  <div class="rp-line">
    <label for="rp-text">Rota</label>
    ${action('generate', 'Gerar ponto por radial e distância ou coordenadas', 'add', 'Ponto')}
    ${action('example', 'Usar exemplo da Z84', null, 'Exemplo')}
    ${action('clear', 'Limpar rota', null, 'Limpar')}
  </div>
  <div class="rp-box">
    <textarea id="rp-text" rows="2" maxlength="2500" spellcheck="false" autocapitalize="characters"
      aria-describedby="rp-status" placeholder="Cole a rota ou clique no mapa"></textarea>
    ${action('fit', 'Enquadrar rota (Enter)', 'frame')}
  </div>
  <p id="rp-status" role="status"></p>
  <div class="ra-views" role="group" aria-label="Enquadramento e análise da rota" hidden>
    <button type="button" data-ra="all">${icon('frame')}Rota completa</button>
    <button type="button" data-ra="area">Focar na terminal</button>
  </div>
  <div class="ra-detail" hidden></div>
  <div class="rp-bar">
    <div class="rp-total"></div>
    ${action('undo', 'Desfazer alteração da rota', 'undo')}
    ${action('copy', 'Copiar rota com coordenadas dos pontos livres', 'copy')}
  </div>
  <button type="button" class="ra-brief" title="Ver cruzamentos e menor distância à base" hidden></button>
  <div class="rp-selection"></div>
  <div class="rp-list" role="group" aria-label="Pontos da rota"></div>
  <div class="rp-foot"></div>`;

function queryCode(input) {
  const raw = input?.value.trim().toUpperCase();
  if (!raw) return '';
  const coord = parseCoordinate(raw);
  return coord && !coord.assumed ? routeCoordinate(coord) : raw;
}

function evaluate(value) {
  const result = parseRoute(value.text, value);
  result.total = 0;
  if (result.points.length > 500) {
    result.issues.push({ tokenIndex: 0, message: 'Divida a rota em partes com até 500 pontos.' });
  }
  if (!result.issues.length) {
    for (const [i, point] of result.points.entries()) {
      if (Math.abs(point.lat) > 80 || Math.abs(point.lon) > 178 ||
          (i && Math.abs(point.lon - result.points[i - 1].lon) >= 180)) {
        result.issues.push({ tokenIndex: point.tokenIndex, message: 'Trecho fora da área representada no mapa.' });
        break;
      }
      if (i === 0) continue;
      try {
        const origin = legOrigin(result.points[i - 1]);
        point.leg = measureLeg(origin, point);
        point.estimatedDecl = origin.estimatedDecl;
        result.total += point.leg.nm;
      } catch (err) {
        if (!(err instanceof RangeError)) throw err;
        result.issues.push({ tokenIndex: point.tokenIndex, message: `Confira os pontos ${result.points[i - 1].id} e ${point.id}. O trecho não tem direção definida.` });
        break;
      }
    }
  }
  return result;
}

export function createRouteEditor({ shell, stage, session, map, base, decl, panel, contextMenu, start, paint,
  findPoint, ensureVisible, resetUndo, form, showReading, hideReading }) {
  const $ = selector => shell.querySelector(selector);
  const editor = $('#route-editor'), launcher = $('.rp-open'), summary = $('.rp-summary');
  const grip = $('.pl-float-grip span:first-child');
  const gripLabel = grip.innerHTML;
  editor.innerHTML = template;
  const fields = { from: $('input[name=from]'), to: $('input[name=to]'), text: $('#rp-text') };
  const status = $('#rp-status');
  const side = $('.pl-side');
  const list = $('.rp-list');
  const command = key => editor.querySelector('[data-rp="' + key + '"]');
  const record = session.route ??= { value: emptyRoute(), undo: [] };
  let value = record.value, result = evaluate(value), selected = -1, focusEdit = null;
  const layer = createRouteMap(stage, map, { base: base.id, pick, menu, change });
  const analysis = createRouteAnalysis({ editor, base, decl, ensureVisible,
    paint: () => canvas(),
    changeView() {
      selected = -1;
      renderSelection();
      for (const row of list.children) row.setAttribute('aria-pressed', 'false');
      side.scrollTop = 0;
      canvas();
      frame();
    },
  });
  const editing = () => !editor.hidden;
  const valid = () => !result.issues.length;
  const count = () => result.points.length;
  const visible = () => valid() && count() > 0;
  const hasInput = () => !!(value.text.trim() || value.from || value.to);
  const canvas = () => {
    const points = visible() ? result.points : null;
    analysis.set(points);
    if (!editing()) analysis.reset();
    hideReading();
    layer.set(points || [], editing() ? selected : -1, editing(), analysis.overlay());
    paint();
  };
  function hover(pixel, radius) {
    if (!visible() || count() < 2) return false;
    const hit = layer.hitAt(pixel, radius);
    const { lat, lng } = map.containerPointToLatLng(pixel);
    const reading = analysis.probe({ lat, lon: lng }, hit);
    layer.probe(reading?.p);
    if (!reading) return false;
    showReading(pixel, reading);
    return true;
  }
  const pointLabel = p => Object.hasOwn(value.custom, p.id) ? 'Ponto livre' : p.via || 'Direto';
  const notify = msg => {
    status.classList.add('rp-warning');
    status.textContent = msg;
  };
  function showStatus() {
    const issue = result.issues[0];
    status.classList.remove('rp-warning');
    for (const f of Object.values(fields)) f.removeAttribute('aria-invalid');
    if (issue) {
      const key = issue.tokenIndex < 0 ? 'from' : issue.tokenIndex === result.tokens.length ? 'to' : 'text';
      fields[key].setAttribute('aria-invalid', 'true');
      notify(issue.message);
    } else if (!count()) status.textContent = 'Clique para criar pontos livres ou use códigos de fixos e aeródromos.';
    else if (count() === 1) status.textContent = 'Marque o próximo ponto no mapa.';
    else status.textContent = 'Clique para adicionar, arraste para desviar ou passe o mouse na rota para medir.';
  }

  function renderSelection() {
    const target = $('.rp-selection');
    target.replaceChildren();
    const p = result.points[selected];
    if (!p || !valid()) return;
    let reading = 'Centro da base';
    if (base.lat !== p.lat || base.lon !== p.lon) {
      try { reading = 'R' + readout(measure(base, p, decl)); } catch { reading = 'Radial indefinida'; }
    }
    target.innerHTML = `<div><strong>${escapeText(p.id)}</strong> · ${base.id} <b>${reading}</b></div>
      <div>${routeCoordinate(p)}${action('remove', 'Remover ponto selecionado', 'delete', 'Remover')}</div>`;
  }
  function update() {
    const total = distance(result.total);
    const ok = visible();
    command('clear').hidden = !hasInput();
    command('example').hidden = hasInput();
    command('copy').disabled = !ok;
    command('undo').disabled = !record.undo.length;
    command('fit').disabled = !hasInput();
    if (editing()) $('[data-act=undo]').disabled = !record.undo.length;
    summary.hidden = !hasInput() || editing();
    const overview = ok && count() > 1 ? `${count()} pontos · ${total}` : 'Editar rota';
    summary.innerHTML = `${action('open','Editar rota', 'route', escapeText(overview))}${ok ? action('fit','Enquadrar rota', 'frame') : ''}${action('clear','Limpar rota','close')}`;
    $('.rp-total').innerHTML = ok ? `<b>${count() === 1 ? '1 ponto' : count() + ' pontos'}</b>${count() > 1 ? ' · ' + total : ''}` : 'Rota em edição';
    showStatus();
    renderSelection();
    const y = list.scrollTop;
    list.innerHTML = ok ? result.points.map((p, i) => {
      const leg = p.leg;
      const via = i ? pointLabel(p) : Object.hasOwn(value.custom, p.id) ? 'Ponto livre' : 'Início';
      return `<button type="button" data-point="${i}" aria-pressed="${i === selected}">
        <span class="rp-line-node"></span><span class="rp-id">${escapeText(p.id)}</span>
        <span class="rp-via">${escapeText(via)}</span>
        <span class="rp-deg" title="Rumo magnético inicial${p.estimatedDecl ? ' com declinação estimada' : ''}">${leg ? angle(leg.mag) : ''}</span>
        <span class="rp-nm">${leg ? distance(leg.nm) : ''}</span></button>`;
    }).join('') : '';
    list.scrollTop = y;
    const source = airways.amendment.split('-').reverse().join('/');
    $('.rp-foot').textContent = ok && count() > 1 ? 'Rumo magnético e distância por trecho' + (result.points.some(p => p.via) ? '\nAerovias de ' + source : '') : '';
    command('generate').disabled = !valid();
    canvas();
  }

  function assign(next, save = true, sync = true) {
    if (save) {
      record.undo.push(value);
      if (record.undo.length > 40) record.undo.shift();
    }
    value = record.value = next;
    if (sync) {
      focusEdit = null;
      for (const [key, field] of Object.entries(fields)) field.value = value[key];
    }
    result = evaluate(value);
    selected = -1;
    update();
  }
  function open(inserted, reuse = true) {
    if (!editing()) {
      const qFrom = queryCode($('#traj-from')), qTo = queryCode($('#traj-to'));
      const currentQuery = $('#rdl-result:not(.hidden), #traj-result:not(.hidden)');
      start();
      editor.hidden = false;
      shell.classList.add('rp-editing');
      panel.revealSide();
      panel.showTab();
      grip.innerHTML = icon('route') + 'Rota';
      launcher.setAttribute('aria-expanded', 'true');
      launcher.title = 'Concluir edição (Esc)';
      launcher.innerHTML = icon('check') + '<span>Concluir</span>';
      // A cleared route stays empty. Reopening it must not consume the undo
      // that restores the previous drawing by importing a stale query.
      if (reuse && !hasInput() && !inserted && qFrom && qTo && currentQuery &&
          !evaluate({ ...emptyRoute(), from: qFrom, to: qTo }).issues.length)
        assign({ ...emptyRoute(), from: qFrom, to: qTo }, false);
      else assign(value, false);
      side.scrollTop = 0;
    }
    if (inserted) {
      assign({ ...emptyRoute(), text: inserted });
      frame();
    }
    if (matchMedia('(min-width:761px)').matches) fields.text.focus({ preventScroll: true });
  }
  function close() {
    if (!editing()) return;
    layer.cancel();
    contextMenu.close();
    editor.hidden = true;
    shell.classList.remove('rp-editing');
    grip.innerHTML = gripLabel;
    launcher.setAttribute('aria-expanded','false');
    launcher.title = 'Montar rota (G)';
    launcher.innerHTML = icon('route') + '<span>Rota</span>';
    selected = -1;
    side.scrollTop = 0;
    update();
    resetUndo();
    shell.focus({ preventScroll: true });
  }
  function frame() {
    if (!valid()) {
      const issue = result.issues[0];
      const field = issue.tokenIndex < 0 ? fields.from : issue.tokenIndex === result.tokens.length ? fields.to : fields.text;
      field.focus();
      if (field === fields.text) {
        const m = [...field.value.matchAll(/\S+/g)][issue.tokenIndex];
        if (m) field.setSelectionRange(m.index, m.index + m[0].length);
      } else field.select();
      return;
    }
    if (visible()) {
      fields.text.blur();
      requestAnimationFrame(() => {
        if (!shell.isConnected) return;
        map.invalidateSize({ animate: false });
        layer.fit();
      });
    }
  }
  function pick(index) {
    if (!visible() || !result.points[index]) return;
    panel.showTab();
    selected = selected === index ? -1 : index;
    for (const row of list.children) row.setAttribute('aria-pressed', String(Number(row.dataset.point) === selected));
    renderSelection();
    if (selected >= 0) {
      list.children[index]?.scrollIntoView({ block: 'nearest' });
      ensureVisible(result.points[index]);
    }
    canvas();
  }
  function undo() {
    if (record.undo.length) assign(record.undo.pop(), false);
  }
  function apply(index, operation, position) {
    const next = editRoute(value, result, index, operation, position);
    const parsed = evaluate(next);
    if (parsed.issues.length) return notify(parsed.issues[0].message);
    if (next.text.length > fields.text.maxLength) return notify('O texto ultrapassa o limite da rota.');
    assign(next);
    if (operation !== 'remove') {
      selected = index;
      update();
      if (list.children[index]) list.scrollTop = Math.max(0, list.children[index].offsetTop - list.clientHeight + 40);
    }
    return true;
  }
  function menu(event, index) {
    const p = result.points[index];
    const airway = touchesAirway(result.points, index, 'remove');
    const remove = () => apply(index, 'remove');
    const title = airway ? `${p.id} · Editar converte a ${airway} em trechos diretos` : p.id;
    const r = event.currentTarget?.getBoundingClientRect?.();
    contextMenu.open({
      x: event.clientX || r?.left, y: event.clientY || r?.bottom, title,
      items: [
        { label: 'Ver radial e distância', icon: 'target', action: () => { selected = -1; pick(index); } },
        { label: 'Remover ponto', icon: 'delete', action: remove },
      ],
    });
  }
  function change(event, pixel, index, operation, forceFree = false, location) {
    if (!valid()) { showStatus(); return; }
    const latlng = location || map.containerPointToLatLng(pixel).wrap();
    const free = { lat: latlng.lat, lon: latlng.lng };
    const named = forceFree ? null : findPoint(latlng, pixel);
    const airway = touchesAirway(result.points, index, operation);
    const put = pos => apply(index, operation, pos);
    if (!airway && !named) return put(free);
    const items = [];
    if (named) items.push({ label: 'Usar ' + named.id, icon: 'pin', action: () => put(named) });
    items.push({ label: 'Ponto livre aqui', icon: 'add', action: () => put(free) });
    items.push({ label: 'Cancelar', icon: 'close', action: showStatus });
    const show = () => {
      if (editing() && shell.isConnected) contextMenu.open({ x: event.clientX, y: event.clientY, items,
        title: airway ? `Editar converte a ${airway} em trechos diretos` : routeCoordinate(free) });
    };
    // The click immediately following pointerup otherwise dismisses its own menu.
    if (event.type === 'pointerup') setTimeout(show, 0);
    else show();
  }
  function add(e, forceFree = false) {
    if (!editing()) open(null, false);
    if (analysis.focused()) {
      if (e.originalEvent?.type !== 'contextmenu') {
        if (!hover(e.containerPoint, 14)) hideReading();
        return;
      }
      analysis.reset();
      canvas();
    }
    if (e.originalEvent?.detail > 1) return;
    const i = insertionIndex(value, result);
    change(e.originalEvent, e.containerPoint, i, 'insert', forceFree || e.originalEvent?.shiftKey, e.latlng?.wrap());
  }
  function generate() {
    const index = insertionIndex(value, result);
    const airway = touchesAirway(result.points, index, 'insert');
    const pointName = freePointName(value);
    const popup = $('.pl-popup');
    let coordinate = false;
    form('Criar ponto ' + pointName,
      `<div class="pl-pair rp-method">
        <button type="button" aria-pressed="true">Radial e distância</button>
        <button type="button" aria-pressed="false">Coordenadas</button>
      </div>
      <div class="rp-polar">
        <label>Radial de ${escapeText(base.id)} (°)<input name="mag" inputmode="decimal" placeholder="080" autocomplete="off"></label>
        <label>Distância (NM)<input name="nm" inputmode="decimal" placeholder="30" autocomplete="off"></label>
      </div>
      <label hidden class="rp-coordinate">Coordenadas ICAO ou graus decimais
        <input name="coord" placeholder="1015S04830W" spellcheck="false" autocomplete="off">
      </label>
      ${airway ? '<p>A inserção converte o trecho da ' + escapeText(airway) + ' em trechos diretos.</p>' : ''}
      <div role="alert" class="rp-error"></div>`, 'Criar ponto', () => {
        const error = (message, el) => {
          popup.querySelector('.rp-error').textContent = message;
          el.focus();
          el.select();
          return false;
        };
        let pos;
        if (coordinate) {
          const raw = coord.value.trim().toUpperCase();
          if (/^\d+[NS]\d+[EW]$/.test(raw)) pos = parseRoute(raw).points[0];
          else if (/^[+-]?\d+(?:\.\d+)?(?:\s*,\s*|\s+)[+-]?\d+(?:\.\d+)?$/.test(raw)) pos = parseCoordinate(raw);
          if (!pos || pos.assumed) return error('Use 1015S04830W ou graus com sinal, como -10.25, -48.50.', coord);
        } else {
          const radial = numberAt(mag), miles = numberAt(nm);
          if (radial === null) return error('Informe a radial de 000° a 360°.', mag);
          if (miles === null) return error('Informe de 0,01 a 1.000 NM.', nm);
          pos = destination(base, radial, miles, decl);
        }
        if (!apply(index, 'insert', { lat: pos.lat, lon: pos.lon })) return error(status.textContent, coordinate ? coord : mag);
        ensureVisible(pos);
        return true;
      });
    const { mag, nm, coord } = popup.querySelector('form').elements;
    const buttons = popup.querySelectorAll('.rp-method button');
    buttons.forEach((btn, i) => btn.addEventListener('click', () => {
      coordinate = i === 1;
      buttons.forEach(other => other.setAttribute('aria-pressed', String(btn === other)));
      popup.querySelector('.rp-polar').hidden = coordinate;
      popup.querySelector('.rp-coordinate').hidden = !coordinate;
      popup.querySelector('.rp-error').textContent = '';
      (coordinate ? coord : mag).focus();
    }));
    mag.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); nm.focus(); }
    });
  }
  async function copy() {
    const text = routeText(value, result);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Rota copiada', 'success');
    } catch {
      const temp = document.createElement('textarea');
      temp.value = text;
      editor.append(temp);
      temp.select();
      if (document.execCommand('copy')) showToast('Rota copiada', 'success');
      else notify('Não foi possível copiar a rota.');
      temp.remove();
    }
  }
  function click(e) {
    const row = e.target.closest('[data-point]');
    if (row) return pick(Number(row.dataset.point));
    const btn = e.target.closest('[data-rp]');
    if (!btn) return;
    const actions = {
      open: () => open(), fit: frame, undo, copy,
      generate,
      clear: () => { assign(emptyRoute()); },
      example: () => { assign({ ...emptyRoute(), text: 'SINOV Z84 LIBEC' }); frame(); },
      remove() {
        if (touchesAirway(result.points, selected, 'remove')) return menu(e, selected);
        apply(selected, 'remove');
      },
    };
    actions[btn.dataset.rp]?.();
  }
  launcher.addEventListener('click', () => editing() ? close() : open());
  editor.addEventListener('click', click);
  summary.addEventListener('click', click);
  list.addEventListener('contextmenu', e => {
    const row = e.target.closest('[data-point]');
    if (row) { e.preventDefault(); menu(e, Number(row.dataset.point)); }
  });
  editor.addEventListener('input', e => {
    if (!Object.values(fields).includes(e.target)) return;
    const next = { ...value, from: fields.from.value.trim().toUpperCase(),
      to: fields.to.value.trim().toUpperCase(), text: fields.text.value };
    assign(next, focusEdit !== e.target, false);
    focusEdit = e.target;
  });
  editor.addEventListener('focusout', () => { focusEdit = null; });
  editor.addEventListener('keydown', e => {
    if (e.isComposing || e.key !== 'Enter' || e.shiftKey || !Object.values(fields).includes(e.target)) return;
    e.preventDefault();
    if (e.target === fields.from) fields.to.focus();
    else if (e.target === fields.to) fields.text.focus();
    else frame();
  });
  editor.addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text/plain').trim();
    if (e.target !== fields.text || !text) return;
    if (fields.text.value.length - (fields.text.selectionEnd - fields.text.selectionStart) +
        e.clipboardData.getData('text/plain').length > fields.text.maxLength) {
      e.preventDefault();
      return notify('O texto ultrapassa o limite de 2.500 caracteres. Cole a rota em partes.');
    }
    requestAnimationFrame(() => { if (editing() && visible()) frame(); });
  });
  // Paste a complete sequence straight into the compact destination field,
  // while leaving multi-part geographic coordinates with the regular search.
  $('.pl-lookup').addEventListener('paste', e => {
    if (e.target.id !== 'traj-to') return;
    const text = e.clipboardData?.getData('text/plain')?.trim();
    if (!text || !/\s/.test(text)) return;
    if (text.length > fields.text.maxLength) {
      e.preventDefault();
      return showToast('Cole a rota em partes de até 2.500 caracteres.', 'warning');
    }
    const parsed = parseRoute(text);
    if (!parsed.points.length && !parsed.tokens.some(t => ['direct','airway','cruise'].includes(t.kind))) return;
    e.preventDefault();
    open(text);
  });
  return { open, close, editing, add, undo, render: layer.render, nearest: layer.nearest, visible, hover,
    focused: analysis.focused,
    clearProbe() { layer.probe(null); },
    isFree: pos => Object.hasOwn(value.custom, pos.id),
    restore() { if (hasInput()) assign(value, false); },
    key(e) {
      if (e.key === 'Escape' && editing()) { e.preventDefault(); close(); return true; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && editing() && !e.target.matches('input,textarea')) {
        e.preventDefault(); undo(); return true;
      }
      if (!e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'g'
        && !e.repeat && !e.target.closest('input, textarea, select, [contenteditable]')) {
        e.preventDefault();
        if (editing()) close(); else open();
        return true;
      }
      return false;
    },
  };
}
