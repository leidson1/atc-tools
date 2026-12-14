// Manual annotations are separate from Leaflet's layers and from live traffic.
import { measure } from '../lib/plot-geometry.js';

export const angle = (v) => String(Math.round(v) % 360).padStart(3, '0') + '°';
export const distance = (v) => v.toFixed(v < 0.1 ? 2 : 1) + ' NM';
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
  let best,
    min = Infinity;
  for (const [dx, dy] of candidates) {
    const p = { x: bound(x + dx, hw + 7, w - hw - 7), y: bound(y + dy, hh + 7, h - hh - 7), hw, hh };
    let cost = Math.hypot(p.x - x - dx, p.y - y - dy);
    for (const item of avoid) {
      if (Math.abs(item.x - p.x) < item.hw + hw + 6 && Math.abs(item.y - p.y) < item.hh + hh + 6)
        cost += 1000;
    }
    if (cost < min) {
      best = p;
      min = cost;
    }
  }
  return best;
}

export function createDrawing(map, stage, base, decl, handlers) {
  const svg = stage.querySelector('.pl-vectors');
  const layer = stage.querySelector('.pl-labels');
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
    tag.innerHTML =
      '<span class="pl-handle" aria-hidden="true">⠿</span><span><b></b><small></small></span>';
    tag.title = 'Clique para selecionar ou arraste a etiqueta';
    tag.dataset.tag = id;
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
    layer.append(tag);
    tags.set(id, tag);
    return tag;
  }

  function render(state, mode, from, cursor) {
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
    const avoid = marks.map((m) => ({ ...m.p, hw: 17, hh: 17 }));
    const occupied = avoid.slice();
    // Keep city names out of the solid segments. Reserve samples only for
    // settled lines, so that labels do not jump as the pointer moves.
    for (const m of marks) {
      if (!m.end) continue;
      const end = project(m.end);
      const n = Math.min(150, Math.ceil(m.p.distanceTo(end) / 11));
      for (let k = 1; k <= n; k++) {
        const x = m.p.x + ((end.x - m.p.x) * k) / n,
          y = m.p.y + ((end.y - m.p.y) * k) / n;
        if (x > 0 && y > 0 && x < w && y < h) occupied.push({ x, y, hw: 4, hh: 3 });
      }
    }
    avoid.push(
      { x: center.x + side * 35, y: center.y, hw: 62, hh: 22 },
      { x: w - 38, y: h / 2, hw: 30, hh: 76 },
    );
    const parts = [],
      dots = [];
    function path(d, style, attrs = '') {
      return `<path d="${d}" class="${style}" ${attrs}/>`;
    }
    const line = (a, b, style) => path(`M${a.x} ${a.y}L${b.x} ${b.y}`, style);
    const dot = (p, r, style) => `<circle cx="${p.x}" cy="${p.y}" r="${r}" class="${style}"/>`;
    function trace(a, b, extend, preview = false) {
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1) return '';
      const ux = (b.x - a.x) / length,
        uy = (b.y - a.y) / length;
      const at = (n) => ({ x: a.x + n * ux, y: a.y + n * uy });
      const end = 2 * Math.hypot(w, h) + Math.hypot(a.x, a.y);
      const arrow = at(Math.min(85, length * 0.72));
      return [
        extend ? line(at(-end), a, 'pl-dash') + line(b, at(end), 'pl-dash') : '',
        line(a, b, preview ? 'pl-draft' : 'pl-ink'),
        path(
          'M-6 -5L2 0L-6 5',
          'pl-ink',
          `transform="translate(${arrow.x} ${arrow.y}) rotate(${(Math.atan2(uy, ux) * 180) / Math.PI})"`,
        ),
        dot(b, 3, 'pl-end'),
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
      tag.querySelector('b').textContent = m.name;
      tag.querySelector('small').textContent = readout(measure(base, m.pos, decl));
      let leader = '';
      if (!tag.hidden) {
        const t = positionLabel(
          p,
          m.offset,
          { w, h, hw: tag.offsetWidth / 2, hh: tag.offsetHeight / 2 },
          avoid,
        );
        avoid.push(t);
        occupied.push(t);
        tag.style.left = t.x + 'px';
        tag.style.top = t.y + 'px';
        const tail = t.x + (t.x > p.x ? -1 : 1) * Math.min(32, t.hw * 0.6);
        const elbow = p.x + (tail - p.x) * 0.33;
        occupied.push({ x: (p.x + elbow) / 2, y: p.y, hw: Math.abs(elbow - p.x) / 2, hh: 3 });
        leader = path(`M${p.x} ${p.y}H${elbow}L${tail} ${t.y}`, 'pl-leader');
      }
      if (m.end) parts.push(`<g data-tone="${m.tone}">${trace(p, project(m.end), m.extend)}</g>`);
      const old = selected && m.previous ? dot(project(m.previous.pos), 5, 'pl-old') : '';
      dots.push(
        `<g data-tone="${m.tone}">${old}${leader}${selected ? dot(p, 14, 'pl-halo') : ''}${dot(p, 9, 'pl-point')}${dot(p, 4, 'pl-center')}</g>`,
      );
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
            ? trace(a, b, marks.find((m) => m.id === state.selected).extend, true)
            : line(a, b, 'pl-draft');
      if (b && mode !== 'select') draft += dot(b, 7, 'pl-point');
      const tone = mode === 'orient' ? marks.find((m) => m.id === state.selected).tone : 'guide';
      parts.push(`<g data-tone="${tone}">${draft}</g>`);
    }
    handlers.reserve(occupied);
    svg.innerHTML = parts.join('') + dots.join('');
  }
  return render;
}
