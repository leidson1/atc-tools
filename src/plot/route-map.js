import L from 'leaflet';
import { greatCirclePoints } from '../lib/geo-trajectory.js';
import { distanceNm } from '../lib/haversine.js';
import { escapeText } from './drawing.js';
import { fitOptions } from './viewport.js';
import { drawFocus, routeHit } from './route-overlay.js';

export function createRouteMap(stage, map, callbacks) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'rp-map');
  svg.setAttribute('aria-hidden', 'true');
  stage.querySelector('.pl-vectors').before(svg);
  const project = p => map.latLngToContainerPoint([p.lat, p.lon]);
  const xy = p => p.x + ' ' + p.y;
  let points = [], paths = [], active = -1, drag, anchors = [];
  let interactive = false, focus, projected = [];

  function set(route, selected, editing, overlay = null) {
    focus = overlay;
    active = selected;
    interactive = editing && !focus;
    svg.classList.toggle('rp-editable', interactive);
    if (points === route) return;
    points = route;
    paths = points.map((b, i) => {
      if (!i) return [];
      const a = points[i - 1];
      const nm = distanceNm(a.lat, a.lon, b.lat, b.lon);
      return greatCirclePoints(a.lat, a.lon, b.lat, b.lon, Math.max(1, Math.ceil(nm / 12)));
    });
    anchors = points.map(project);
  }

  function nearest(containerPoint, radius = 10) {
    let best;
    for (const [i, p] of anchors.entries()) {
      const d = containerPoint.distanceTo(p);
      if (d <= radius) {
        best = points[i];
        radius = d;
      }
    }
    return best;
  }

  // Plot labels last, using the same reservations as aircraft, tools and the floating panel.
  function render(occupied) {
    if (!points.length) {
      projected = [];
      if (svg.childElementCount) svg.replaceChildren();
      return;
    }
    const { x: w, y: h } = map.getSize();
    anchors = points.map(project);
    const parts = [];
    const hits = [];
    const blocks = [];
    projected = paths.map(path => path.map(project));
    for (let i = 1; i < points.length; ++i) {
      const a = anchors[i - 1], b = anchors[i];
      const path = 'M' + projected[i].map(xy).join('L');
      parts.push(`<path class="rp-casing" d="${path}"/><path class="rp-course${active === i ? ' rp-hot' : ''}" d="${path}"/>`);
      if (interactive) hits.push(`<path class="rp-edge" data-leg="${i}" d="${path}"/>`);
      const d = a.distanceTo(b);
      if (d > 70) {
        const half = project(paths[i][Math.floor(paths[i].length / 2)]);
        const p = paths[i].length <= 2 ? a.add(b).divideBy(2) : half;
        parts.push(`<path class="rp-arrow" transform="translate(${xy(p)}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI})" d="M-5 -4L1 0L-5 4"/>`);
      }
      const count = Math.min(90, Math.ceil(d / 14));
      for (let k = 1; k < count; k++) {
        const sample = a.add(b.subtract(a).multiplyBy(k / count));
        if (sample.x > 0 && sample.x < w && sample.y > 0 && sample.y < h)
          blocks.push({ ...sample, hw: 2, hh: 2 });
      }
    }
    const labels = [];
    for (const [i, p] of anchors.entries()) {
      if (p.x < -10 || p.y < -10 || p.x > w + 10 || p.y > h + 10) continue;
      const chosen = i === active;
      const end = i === 0 || i === points.length - 1;
      const r = chosen ? 7 : end ? 6 : 4;
      parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${r}" class="rp-node${chosen || end ? ' rp-cap' : ''}"/>`);
      if (chosen) parts.push(`<circle cx="${p.x}" cy="${p.y}" r="11" class="rp-ring"/>`);
      if (interactive) hits.push(`<circle class="rp-handle" data-vertex="${i}" cx="${p.x}" cy="${p.y}" r="11"/>`);
      blocks.push({ ...p, hw: 7, hh: 7 });
      labels.push({ i, p, priority: chosen ? 3 : end ? 2 : points[i].implicit ? 0 : 1 });
    }
    // The base already has its own permanent callout.
    const baseTag = stage.querySelector('.pl-station:not([hidden])');
    const avoid = occupied.concat(blocks);
    if (baseTag) avoid.push({ x: baseTag.offsetLeft, y: baseTag.offsetTop, hw: 43, hh: 20 });
    const isFree = (x, y, hw) => x - hw > 3 && x + hw < w - 3 && y > 13 && y < h - 16 &&
      !avoid.some(r => Math.abs(x - r.x) < hw + r.hw + 2 && Math.abs(y - r.y) < 12 + r.hh);
    for (const { i, p } of labels.sort((a, b) => b.priority - a.priority)) {
      const name = points[i].id;
      if (name === callbacks.base && baseTag) continue;
      const hw = 6 + name.length * 4.3;
      const off = hw + 13;
      const places = [[off,0],[-off,0],[off,-18],[-off,18],[off,18],[-off,-18],[0,24],[0,-24]];
      for (const [dx, dy] of places) {
        const x = p.x + dx, y = p.y + dy;
        if (!isFree(x, y, hw)) continue;
        const rect = { x, y, hw, hh: 11 };
        blocks.push(rect);
        avoid.push(rect);
        parts.push(`<g class="rp-point-name${active === i ? ' rp-active' : ''}" transform="translate(${x} ${y})">
          <rect rx="4" x="-${hw}" y="-10" width="${hw * 2}" height="21"/>
          <text y="1">${escapeText(name)}</text></g>`);
        break;
      }
    }
    if (focus) drawFocus(focus, project, parts, blocks, avoid, isFree, w, h);
    occupied.push(...blocks);
    svg.innerHTML = parts.join('') + hits.join('') + '<path class="rp-preview"/><circle class="rp-probe" r="5" visibility="hidden"/>';
    if (drag?.moving) preview(drag.point);
  }
  function fit() {
    if (!points.length) return;
    const area = focus?.area;
    // A FIR can be much larger than the entire route. Frame only its
    // traversed arcs, with context for very short crossings at the border.
    const bounds = area ? L.latLngBounds(area.bounds) : L.latLngBounds(points.map(p => [p.lat, p.lon]));
    if (!area) for (const path of paths) for (const p of path) bounds.extend([p.lat, p.lon]);
    const focusBounds = area?.type === 'FIR'
      ? L.latLngBounds(focus.geometry.segments.flat().map(p => [p.lat, p.lon])) : bounds;
    const pad = map.getSize().x < 700 ? [44, 28] : [84, 44];
    const opts = fitOptions(map, { padding: pad, paddingBottomRight: map.getSize().x < 700 ? [44, 48] : pad, maxZoom: 12, animate: false });
    if (area?.type === 'FIR') opts.maxZoom = 10;
    map.fitBounds(focusBounds, opts);
  }
  function preview(point) {
    const { index, action } = drag;
    const before = anchors[index - 1], after = anchors[index + (action === 'replace' ? 1 : 0)];
    const screen = [before, point, after].filter(Boolean);
    svg.querySelector('.rp-preview')?.setAttribute('d', 'M' + screen.map(xy).join('L'));
  }
  function probe(point) {
    const dot = svg.querySelector('.rp-probe');
    if (!dot) return;
    dot.setAttribute('visibility', point ? 'visible' : 'hidden');
    if (point) {
      const p = project(point);
      dot.setAttribute('cx', p.x);
      dot.setAttribute('cy', p.y);
    }
  }
  function cancel() {
    if (!drag) return;
    if (svg.hasPointerCapture(drag.pointer)) svg.releasePointerCapture(drag.pointer);
    drag = null;
    svg.querySelector('.rp-preview')?.removeAttribute('d');
  }
  const hit = e => {
    if (!interactive) return null;
    const { vertex, leg } = e.target.dataset;
    if (leg != null) return { index: Number(leg), action: 'insert' };
    if (vertex != null) return { index: Number(vertex), action: 'replace' };
    return null;
  };
  svg.addEventListener('pointerdown', e => {
    const found = hit(e);
    if (!found || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    drag = { ...found, pointer: e.pointerId, start: map.mouseEventToContainerPoint(e) };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (drag?.pointer !== e.pointerId) return;
    const point = map.mouseEventToContainerPoint(e);
    if (!drag.moving && point.distanceTo(drag.start) < 5) return;
    drag.moving = true;
    drag.point = point;
    preview(point);
  });
  svg.addEventListener('pointerup', e => {
    if (drag?.pointer !== e.pointerId) return;
    const { action, index, moving } = drag;
    cancel();
    if (!interactive) return;
    const p = map.mouseEventToContainerPoint(e);
    if (!L.bounds([0, 0], map.getSize()).contains(p)) return;
    if (!moving && action === 'replace') return callbacks.pick(index);
    callbacks.change(e, p, index, action);
  });
  svg.addEventListener('pointercancel', cancel);
  svg.addEventListener('lostpointercapture', cancel);
  svg.addEventListener('contextmenu', e => {
    e.preventDefault();
    const target = hit(e);
    if (!target) return;
    cancel();
    if (target.action === 'replace') callbacks.menu(e, target.index);
    else callbacks.change(e, map.mouseEventToContainerPoint(e), target.index, 'insert');
  });
  return { render, set, fit, nearest, cancel, probe,
    hitAt: (pixel, radius) => drag ? null : routeHit(pixel, anchors, projected, radius) };
}
