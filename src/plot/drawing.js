// Manual annotations are separate from Leaflet's layers and from live traffic.
import { reportHistory } from '../lib/plot-position.js';
import { aircraftSymbol } from '../lib/aircraft-symbol.js';
import { measure } from '../lib/plot-geometry.js';

const radialDigits = (v) => String(Math.round(v) % 360).padStart(3, '0');
const distanceDigits = (v) => v.toFixed(v < 0.1 ? 2 : 1);
export const angle = (v) => radialDigits(v) + '°';
export const distance = (v) => distanceDigits(v) + ' NM';
export const readout = (m) => `${angle(m.mag)} · ${distance(m.nm)}`;
export const escapeText = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const bound = (v, min, max) => Math.max(min, Math.min(max, v));

function positionLabel(anchor, offset, rect, avoid) {
  const { x, y } = anchor;
  const { w, h, hw, hh } = rect;
  const sign = x < w / 2 ? -1 : 1;
  const up = y < h / 2 ? -1 : 1;
  const candidates = offset
    ? [offset]
    : [
        [sign * (hw + 54), up * 62],
        [sign * (hw + 54), -up * 62],
        [-sign * (hw + 54), up * 62],
        [-sign * (hw + 54), -up * 62],
        [0, up * 107],
        [0, -up * 107],
        [sign * (hw + 55), 0],
        [-sign * (hw + 55), 0],
      ];
  if (!offset && h < 340) {
    // With the phone sheet extended, use the narrow gaps beside the toolbar.
    for (const dir of [sign, -sign]) {
      const dx = dir * (hw + 30);
      candidates.push([dx, 0], [dx, 36], [dx, -36], [dx, 85], [dx, -85]);
    }
  }
  let best,
    min = Infinity;
  for (const [dx, dy] of candidates) {
    const p = { x: bound(x + dx, hw + 7, w - hw - 7), y: bound(y + dy, hh + 7, h - hh - 7), hw, hh };
    let cost = Math.hypot(p.x - x - dx, p.y - y - dy);
    for (const item of avoid) {
      if (Math.abs(item.x - p.x) < item.hw + hw + 6 && Math.abs(item.y - p.y) < item.hh + hh + 6)
        cost += item.priority ?? 1000;
    }
    if (cost < min) {
      best = p;
      min = cost;
    }
  }
  return best;
}

function minutePosition(p, hw, w, h, boxes) {
  let best, least = Infinity;
  for (const radius of [26, 40, 58, 78]) {
    for (const [dx, dy] of [[0,-1], [0,1], [1,0], [-1,0], [0.8,-0.8], [-0.8,-0.8], [0.8,0.8], [-0.8,0.8]]) {
      const x = bound(p.x + dx * radius, hw + 2, w - hw - 2);
      const y = bound(p.y + dy * radius, 12, h - 12);
      let collisions = 0;
      for (const b of boxes) {
        if (Math.abs(x - b.x) < hw + b.hw && Math.abs(y - b.y) < 9 + b.hh) collisions++;
      }
      if (collisions < least) {
        best = { x, y, hw, hh: 9 };
        if (!collisions) return best;
        least = collisions;
      }
    }
  }
  return best;
}

export function createDrawing(map, stage, base, decl, handlers) {
  const svg = stage.querySelector('.pl-vectors');
  const layer = stage.querySelector('.pl-labels');
  const controls = [...stage.querySelectorAll('.pl-zoom, .pl-tools, .pl-tip')];
  const attribution = stage.querySelector('.pl-map-attribution');
  const station = document.createElement('span');
  station.className = 'pl-station';
  station.textContent = base.id;
  layer.append(station);
  const project = (p) => map.latLngToContainerPoint([p.lat, p.lon]);
  const tags = new Map();

  function makeTag(id) {
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = 'pl-tag';
    tag.innerHTML = '<b></b><small></small>';
    tag.dataset.tag = id;
    tag.setAttribute('aria-haspopup', 'menu');
    let drag;
    tag.onpointerdown = (e) => {
      if (e.button !== 0 || drag) return;
      e.preventDefault();
      const rect = tag.getBoundingClientRect();
      const panel = layer.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        l: rect.x + rect.width / 2 - panel.x,
        t: rect.y + rect.height / 2 - panel.y,
      };
      tag.setPointerCapture(e.pointerId);
    };
    tag.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moving && Math.hypot(dx, dy) < 4) return;
      if (!drag.moving) handlers.beginOffset();
      drag.moving = true;
      handlers.offset(id, drag.l + dx, drag.t + dy);
    };
    tag.onpointerup = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const click = !drag.moving;
      drag = null;
      if (click) handlers.select(id);
    };
    tag.onlostpointercapture = tag.onpointercancel = () => {
      drag = null;
    };
    tag.onclick = (e) => {
      if (e.detail === 0) handlers.select(id);
    };
    tag.ondblclick = e => {
      e.preventDefault();
      // Pointer capture retargets the event to the button, including on touch.
      const anchor = tag.querySelector('b');
      const name = anchor.getBoundingClientRect();
      const insideName = e.clientX >= name.left && e.clientX <= name.right
        && e.clientY >= name.top && e.clientY <= name.bottom;
      if (insideName) handlers.rename(id, anchor);
      else handlers.editHeading(id);
    };
    layer.append(tag);
    tags.set(id, tag);
    return tag;
  }

  function render(state, mode, from, cursor, estimate, reference, draftPath) {
    const { x: w, y: h } = map.getSize();
    const center = project(base);
    const marks = state.marks.map((m) => ({ ...m, p: project(m.pos) }));
    const busy = (side) =>
      marks.some((m) => Math.abs(m.p.y - center.y) < 28 && Math.abs(m.p.x - center.x - side * 55) < 52);
    const side = center.x + 97 > w || (busy(1) && center.x > 97) ? -1 : 1;
    station.hidden =
      busy(side) ||
      center.x < 0 ||
      center.x > w ||
      center.y < 0 ||
      center.y > h ||
      (cursor &&
        mode !== 'select' &&
        Math.abs(project(cursor).y - center.y) < 23 &&
        Math.abs(project(cursor).x - center.x - side * 55) < 45);
    station.style.left = center.x + side * 55 + 'px';
    station.style.top = center.y + 'px';
    const avoid = marks.map((m) => ({ ...m.p, hw: 17, hh: 17, priority: 5000 }));
    const selectedMark = marks.find(m => m.id === state.selected);
    const history = state.showPrevious === false ? [] : reportHistory(selectedMark)
      .map(report => ({ ...report, p: project(report.pos) }));
    for (const report of history) avoid.push({ ...report.p, hw: 10, hh: 10 });
    const occupied = avoid.slice();
    const radial = stage.querySelector('.rdl-map-label:not([hidden])');
    if (radial) {
      const box = stage.getBoundingClientRect();
      const point = radial.getBoundingClientRect();
      avoid.push({ x: point.left - box.left, y: point.top - box.top, hw: 9, hh: 9, priority: 5000 });
      for (const node of radial.querySelectorAll('.rdl-map-label-tag, .rdl-map-label-details:not([hidden])')) {
        const r = node.getBoundingClientRect();
        const label = { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2,
          hw: r.width / 2 + 3, hh: r.height / 2 + 3 };
        occupied.push(label);
        if (h < 340) avoid.push(label);
      }
    }
    const extended = [];
    // Keep city names out of the solid segments. Reserve samples only for
    // settled lines, so that labels do not jump as the pointer moves.
    for (const m of marks) {
      if (!m.end) continue;
      const end = project(m.end);
      if (m.extend) extended.push([m.p.x, m.p.y, end.x, end.y]);
      const n = Math.min(150, Math.ceil(m.p.distanceTo(end) / 11));
      for (let k = 1; k <= n; k++) {
        const x = m.p.x + ((end.x - m.p.x) * k) / n,
          y = m.p.y + ((end.y - m.p.y) * k) / n;
        if (x > 0 && y > 0 && x < w && y < h) occupied.push({ x, y, hw: 4, hh: 3, endId: m.courseTo });
      }
    }
    const bounds = stage.getBoundingClientRect();
    // Measure the actual overlay positions after a drag or breakpoint change.
    for (const el of [stage.querySelector('.pl-side'), ...controls, attribution]) {
      if (!el || !stage.contains(el) || !el.offsetWidth) continue;
      const box = el.getBoundingClientRect();
      const obstacle = { x: box.left - bounds.left + box.width / 2, y: box.top - bounds.top + box.height / 2,
        hw: box.width / 2 + 4, hh: box.height / 2 + 4, priority: 10000 };
      avoid.push(obstacle);
      occupied.push(obstacle);
    }
    avoid.push({ x: center.x + side * 35, y: center.y, hw: 62, hh: 22 });
    const parts = [],
      dots = [];
    function path(d, style, attrs = '') {
      return `<path d="${d}" class="${style}" ${attrs}/>`;
    }
    const line = (a, b, style) => path(`M${a.x} ${a.y}L${b.x} ${b.y}`, style);
    const dot = (p, r, style) => `<circle cx="${p.x}" cy="${p.y}" r="${r}" class="${style}"/>`;
    function trace(a, b, extend, preview = false, named = false) {
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1) return '';
      const ux = (b.x - a.x) / length,
        uy = (b.y - a.y) / length;
      const at = (n) => ({ x: a.x + n * ux, y: a.y + n * uy });
      const end = 2 * Math.hypot(w, h) + Math.hypot(a.x, a.y);
      const arrow = at(Math.min(85, length * 0.72));
      return [
        extend ? line(at(-end), a, 'pl-dash') + line(b, at(length + end), 'pl-dash') : '',
        line(a, b, preview ? 'pl-draft' : 'pl-ink'),
        path(
          'M-6 -5L2 0L-6 5',
          'pl-ink',
          `transform="translate(${arrow.x} ${arrow.y}) rotate(${(Math.atan2(uy, ux) * 180) / Math.PI})"`,
        ),
        named ? dot(b, 5, 'pl-destination') : '',
      ].join('');
    }

    for (const [id, tag] of tags)
      if (!state.marks.some((m) => m.id === id)) {
        tag.remove();
        tags.delete(id);
      }
    for (const m of marks) {
      const selected = m.id === state.selected;
      const { p } = m;
      const tag = tags.get(m.id) || makeTag(m.id);
      tag.hidden = p.x < 0 || p.x > w || p.y < 0 || p.y > h;
      tag.dataset.tone = m.tone;
      tag.classList.toggle('is-selected', selected);
      const { mag, nm } = measure(base, m.pos, decl);
      const value = stage.dataset.aircraftLabel === 'full'
        ? 'R' + angle(mag) + ' · ' + distance(nm)
        : 'R' + radialDigits(mag) + '/' + distanceDigits(nm) + ' NM';
      const reading = (m.estimated ? '≈' : '') + value;
      const [name, numbers] = tag.children;
      if (name.textContent !== m.name || numbers.textContent !== reading) {
        name.textContent = m.name;
        numbers.textContent = reading;
        const description = `${m.name} · ${m.estimated ? 'Posição estimada · ' : ''}Radial ${angle(mag)} · ${distance(nm)}`;
        tag.setAttribute('aria-label', description);
        tag.title = description + '\nDois cliques no nome para renomear ou nos valores para alterar a proa. Arraste para mover a etiqueta.';
      }
      tag.setAttribute('aria-pressed', String(selected));
      let leader = '';
      if (!tag.hidden) {
        // An expanded editor must not cause the label to jump to another
        // side of the mark halfway through a double click.
        const left = name.dataset.editingName;
        const offset = left == null ? m.offset
          : [Number(left) + tag.offsetWidth / 2 - p.x, tag.offsetTop - p.y];
        const t = positionLabel(
          p,
          offset,
          { w, h: h - attribution.offsetHeight, hw: tag.offsetWidth / 2, hh: tag.offsetHeight / 2 },
          avoid,
        );
        avoid.push({ ...t, priority: 4000 });
        occupied.push(t);
        tag.style.left = t.x + 'px';
        tag.style.top = t.y + 'px';
        const tail = t.x + (t.x > p.x ? -1 : 1) * Math.min(32, t.hw * 0.6);
        const elbow = p.x + (tail - p.x) * 0.33;
        occupied.push({ x: (p.x + elbow) / 2, y: p.y, hw: Math.abs(elbow - p.x) / 2, hh: 3 });
        leader = path(`M${p.x} ${p.y}H${elbow}L${tail} ${t.y}`, 'pl-leader');
      }
      if (m.end) parts.push(`<g data-tone="${m.tone}">${trace(p, project(m.end), m.extend, false, Boolean(m.courseTo))}</g>`);
      let old = '';
      if (selected && history.length) {
        let next = p;
        let strokes = '';
        for (const { p: prev } of history) {
          old += dot(prev, 6, 'pl-old');
          if (state.linkReports) strokes += line(prev, next, 'pl-history-link');
          next = prev;
        }
        if (strokes) parts.unshift(`<g>${strokes}</g>`);
      }
      dots.push(
        `<g data-tone="${m.tone}">${old}${leader}${selected ? dot(p, 15, 'pl-halo') : ''}<g class="pl-aircraft" transform="translate(${p.x} ${p.y})">${aircraftSymbol(stage.dataset.marker)}</g></g>`,
      );
    }
    if (estimate) {
      const at = project(estimate.point);
      const tone = marks.find(m => m.id === state.selected)?.tone || 'guide';
      const anchor = marks.find(m => m.id === state.selected)?.p;
      const cross = estimate.kind === 'abeam' ? line(at, project(reference), 'pl-estimate-guide') : '';
      const along = anchor ? line(anchor, at, 'pl-estimate-guide') : '';
      parts.push(`<g data-tone="${tone}">${along}${cross}</g>`);
      dots.push(`<g data-tone="${tone}">${dot(at, 10, 'pl-estimate-ring')}${dot(at, 6, 'pl-estimate-halo')}</g>`);
      occupied.push({ x: at.x, y: at.y, hw: 12, hh: 12 });
    }
    for (const { id, points } of [...state.traces, { points: draftPath }]) {
      if (!points.length) continue;
      const vertices = points.map(project);
      const outline = vertices.map(({ x, y }, i) => (i ? 'L' : 'M') + x + ' ' + y).join('');
      const nodes = vertices.map(p => dot(p, 4, 'pl-end')).join('');
      parts.push(`<g class="pl-free-trace"${id ? ` data-trace="${id}"` : ''}>${path(outline, 'pl-ink')}${nodes}</g>`);
      for (const p of vertices) occupied.push({ x: p.x, y: p.y, hw: 6, hh: 6 });
    }
    const guide = state.measurement;
    if (guide) {
      const a = project(guide.a),
        b = project(guide.b);
      parts.push(
        `<g class="pl-rule">${line(a, b, 'pl-ink')}${dot(a, 5, 'pl-end')}${dot(b, 5, 'pl-end')}</g>`,
      );
    }
    if (from || cursor) {
      const a = from && project(from),
        b = cursor && project(cursor);
      let draft = from && mode === 'ruler' ? dot(a, 5, 'pl-end') : '';
      if (a && b)
        draft +=
          mode === 'orient'
            ? trace(a, b, marks.find((m) => m.id === state.selected).extend, true, Boolean(cursor.id))
            : line(a, b, 'pl-draft');
      if (b && cursor.draftEnd) {
        draft += trace(b, project(cursor.draftEnd), false, true, Boolean(cursor.draftEnd.id));
      }
      if (b && mode !== 'select') draft += dot(b, cursor.id ? 10 : 7, 'pl-point');
      const tone = mode === 'orient' ? marks.find((m) => m.id === state.selected).tone : 'guide';
      parts.push(`<g data-tone="${tone}">${draft}</g>`);
    }
    // Fit minute labels after placing aircraft tags. Short leaders are only
    // needed when several reports cluster within the same few screen pixels.
    const minutes = [...marks, ...history.map(report => ({ ...report, tone: selectedMark.tone }))];
    const keepOut = [...avoid, ...occupied].filter(item => item.hw >= 6);
    for (const { p, time, tone, estimated } of minutes) {
      if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) continue;
      const minute = (estimated ? '≈' : '') + time.slice(3, 5);
      const label = minutePosition(p, estimated ? 14 : 10, w, h, keepOut);
      occupied.push(label);
      keepOut.push(label);
      const stem = Math.hypot(p.x - label.x, p.y - label.y) > 32 ? line(p, label, 'pl-minute-stem') : '';
      dots.push(`<g data-tone="${tone}">${stem}<text class="pl-minute" x="${label.x}" y="${label.y}">${minute}</text></g>`);
    }
    handlers.reserve(occupied, extended);
    svg.innerHTML = parts.join('') + dots.join('');
  }
  return render;
}
