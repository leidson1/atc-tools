import tma from '../tma-boundaries.json' with { type: 'json' };
import ctr from '../ctr-boundaries.json' with { type: 'json' };
import fir from '../fir-boundaries.json' with { type: 'json' };
import { escapeText } from './drawing.js';

const collections = { TMA: tma, CTR: ctr, FIR: fir };

// The focus outline is transient. Never overwrite the user's layer choices.
export function focusGeometry(area, stations) {
  if (!area) return { rings: [], segments: [] };
  const rings = collections[area.type].features.flatMap(({ properties, geometry }) => {
    if (!geometry || !area.ids.includes(properties.id)) return [];
    const paths = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
    return paths.map(ring => ring.map(([lon, lat]) => ({ lat, lon })));
  });
  const segments = area.intervals.map(({ start, end }) => {
    const path = [start];
    let nm = start.nm;
    for (const stop of [...stations.offsets, end.nm]) {
      if (stop <= start.nm || nm >= end.nm) continue;
      const last = Math.min(stop, end.nm);
      while (nm + 5 < last) path.push(stations.at(nm += 5));
      path.push(last === end.nm ? end : stations.at(last));
      nm = last;
    }
    return path;
  });
  return { rings, segments };
}

export function drawFocus({ geometry, marks, selected, base }, project, parts, blocks, avoid, isFree, width, height) {
  const path = points => 'M' + points.map(p => { const q = project(p); return q.x + ' ' + q.y; }).join('L');
  parts.unshift(...geometry.rings.map(ring => '<path class="ra-border" d="' + path(ring) + 'Z"/>'),
    ...geometry.segments.map(points => '<path class="ra-highlight" d="' + path(points) + '"/>'));
  const center = project(base);
  const priority = marks.map((item, i) => ({ ...item, lit: i === selected, point: project(item.p) }))
    .sort((a, b) => Number(b.lit) - Number(a.lit));
  const pins = [];
  for (const { point, label, kind, lit } of priority) {
    const { x, y } = point;
    if (x < 0 || x > width || y < 0 || y > height) continue;
    const near = kind === 'nearest';
    if (near && point.distanceTo(center) > 16) {
      parts.push(`<path class="ra-guide" d="M${x} ${y}L${center.x} ${center.y}"/>`);
    }
    if (pins.some(other => other.distanceTo(point) < 14)) continue;
    pins.push(point);
    const r = lit ? 10 : 7;
    parts.push(`<circle cx="${x}" cy="${y}" r="${r}" class="ra-ring"/><circle cx="${x}" cy="${y}" r="3" class="ra-pin"/>`);
    if (lit) parts.push(`<circle cx="${x}" cy="${y}" r="14" class="ra-selected"/>`);
    const hw = 9 + label.length * 3.7;
    const shift = hw + 16;
    for (const [dx, dy] of [[-shift,0],[shift,0],[-shift,-23],[shift,-23],[-shift,23],[shift,23],[0,29],[0,-29]]) {
      if (!isFree(x + dx, y + dy, hw)) continue;
      const rect = { x: x + dx, y: y + dy, hw, hh: 12 };
      blocks.push(rect);
      avoid.push(rect);
      parts.push(`<g class="ra-map-label${lit ? ' ra-lit' : ''}" transform="translate(${rect.x} ${rect.y})">
        <rect rx="5" x="-${hw}" y="-11" width="${hw*2}" height="23"/>
        <text y="0">${escapeText(label)}</text></g>`);
      break;
    }
  }
}

// Pixel proximity chooses the visible leg, even on a route crossing itself.
// The actual station and distances are computed on the great circle.
export function routeHit(p, vertices, paths, radius = 9) {
  if (vertices.length < 2) return null;
  let best = radius ** 2, result = null;
  for (const [i, v] of vertices.entries()) {
    const d = (v.x - p.x) ** 2 + (v.y - p.y) ** 2;
    if (d <= best) {
      best = d;
      result = { vertex: i };
    }
  }
  if (result) return result;
  for (let leg = 1; leg < paths.length; ++leg) {
    const path = paths[leg];
    for (let i = 1; i < path.length; ++i) {
      const a = path[i - 1], b = path[i];
      if (p.x < Math.min(a.x,b.x) - radius || p.x > Math.max(a.x,b.x) + radius ||
          p.y < Math.min(a.y,b.y) - radius || p.y > Math.max(a.y,b.y) + radius) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const fraction = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
      const t = Math.max(0, Math.min(1, fraction));
      const d = (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
      if (d <= best) {
        best = d;
        result = { leg };
      }
    }
  }
  return result;
}
