import { defaultLayers } from '../lib/map-layers.js';
import { listAerodromes } from '../lib/data-loader.js';
import waypoints from '../data/waypoints.json';
import fir from '../fir-boundaries.json';
import tma from '../tma-boundaries.json';
import ctr from '../ctr-boundaries.json';
// Natural Earth, recortes da prévia aprovada de etiquetas, usados offline.
import { terminalLabels } from '../lib/terminal-labels.js';
import water from './geography/water-pj.json';
import streets from './geography/roads-pj.json';
import municipalities from './geography/municipios.json';
import locations from './geography/cities.json';
import regions from './geography/admin_1_states_provinces_lines.json';
import coast from './geography/coastline.json';
import lakes from './geography/lakes.json';
import rivers from './geography/rivers_lake_centerlines.json';

const rad = (d) => (d * Math.PI) / 180;
const ringSizes = [
  0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400, 500, 600, 800,
  1000, 1500, 2000, 3000,
];
const dark = {
  back: '#0b1b27',
  water: '#1a4057',
  shore: '#225875',
  edge: '#3e5365',
  ticks: '#7796a9',
  comp: '#aec7d7',
  ring: '#406171',
  fix: '#94afbf',
  ad: '#c2d4de',
  fir: '#d59d66',
  tma: '#a394eb',
  ctr: '#71d6ab',
  ink: '#e2f1ff',
  label: '#101f2e',
  orient: '#6ddbf6',
};
const light = {
  back: '#f2f4ed',
  water: '#88cbe3',
  shore: '#8bc6da',
  edge: '#a2b9c0',
  ticks: '#4b748b',
  comp: '#375c70',
  ring: '#98b2bf',
  fix: '#446579',
  ad: '#304f63',
  fir: '#ac693f',
  tma: '#6941a6',
  ctr: '#107858',
  ink: '#173b50',
  label: '#fff',
  orient: '#006a8b',
};

function prepare(lines) {
  return lines.map(([rank, points]) => {
    let west = 180,
      east = -180,
      south = 90,
      north = -90;
    for (const [x, y] of points) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
    return { rank, points, west, east, south, north };
  });
}
function polygonLines(geo) {
  return geo.features
    .filter((f) => f.geometry)
    .flatMap((f) => {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      return polys.flatMap((poly) => poly.map((ring) => [0, ring]));
    });
}
const shapes = {
  reservoir: prepare(water.slice(0, 73)),
  tocantins: prepare(water.slice(73)),
  roads: prepare(streets.filter(([r]) => r < 2)),
  local: prepare(streets.filter(([r]) => r === 2)),
  regions: prepare(regions),
  coast: prepare(coast),
  lakes: prepare(lakes),
  rivers: prepare(rivers),
  fir: prepare(polygonLines(fir)),
  tma: prepare(polygonLines(tma)),
  ctr: prepare(polygonLines(ctr)),
};
const ads = listAerodromes()
  .filter((a) => Number.isFinite(a.arp_lat) && Number.isFinite(a.arp_lon))
  .map((a) => ({ id: a.icao_code, lat: a.arp_lat, lon: a.arp_lon, type: a.type }));
const fixes = waypoints.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));

const cities = [...locations.map(([name, x, y], i) => [name, x, y, i === 0 ? 2 : 1]), ...municipalities];
export function createPlotBase(map, base, decl, { geographyOnly = false } = {}) {
  const options = { ...defaultLayers, light: true, tiles: false, transparency: 0 };
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    zIndex: geographyOnly ? '0' : '250',
    pointerEvents: 'none',
  });
  canvas.setAttribute('aria-hidden', 'true');
  // Between tiles (200) and Leaflet's routes, markers and radial labels.
  // The drawing below uses container pixels even as the map pane is panned.
  const parent = geographyOnly ? map.getContainer() : map.getPane('mapPane');
  parent.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let obstacles = [], continuations = [];
  // Check the entire dashed extension against map labels, including the part
  // before the position. The perpendicular distance uses the projected label size.
  function crossesTrack(x, y, w, h) {
    return continuations.some(([ax, ay, bx, by]) => {
      const dx = bx - ax, dy = by - ay;
      if (!dx && !dy) return false;
      return Math.abs(dx * (y - ay) - dy * (x - ax)) <=
        Math.abs(dy) * (w / 2 + 4) + Math.abs(dx) * (h / 2 + 4);
    });
  }
  let frame = null,
    destroyed = false,
    visiblePoints = [];
  const center = { lat: base.lat, lon: base.lon, id: base.id };
  const schedule = () => {
    if (!destroyed && frame === null)
      frame = requestAnimationFrame(() => {
        frame = null;
        paint();
      });
  };
  function paint() {
    if (!map._loaded || destroyed) return;
    const size = map.getSize(),
      W = size.x,
      H = size.y;
    if (!W || !H) return;
    if (!geographyOnly) {
      const offset = map.containerPointToLayerPoint([0, 0]);
      canvas.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const c = options.light ? light : dark,
      bounds = map.getBounds(),
      zoom = map.getZoom();
    const pt = (lat, lon) => map.latLngToContainerPoint([lat, lon]);
    const o = pt(center.lat, center.lon);
    const scale = (256 * 2 ** zoom) / 360 / Math.cos(rad(center.lat)) / 60.04;
    const occupied = obstacles.slice();
    const keep = (x, y, w, h) => occupied.push({ x, y, w, h });
    const blocked = (x, y, w, h = 20, pointId) =>
      x - w / 2 < 8 ||
      x + w / 2 > W - 8 ||
      y - h / 2 < 8 ||
      y + h / 2 > H - 8 ||
      occupied.some(
        (a) => (!pointId || a.endId !== pointId) &&
          Math.abs(x - a.x) < (w + a.w) / 2 + 5 && Math.abs(y - a.y) < (h + a.h) / 2 + 4,
      );
    const line = (x, y, u, v, color, width = 1) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const circle = (x, y, r, color, width = 1, fill = null) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    };
    const text = (s, x, y, color, size = 14, weight = 500) => {
      ctx.font = `${weight} ${size}px Consolas, monospace`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = c.back;
      ctx.strokeText(s, x, y);
      ctx.fillStyle = color;
      ctx.fillText(s, x, y);
    };
    const drawShapes = (key, color, width = 1, dash = [], fill = false, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (const s of shapes[key]) {
        if (
          s.east < bounds.getWest() ||
          s.west > bounds.getEast() ||
          s.north < bounds.getSouth() ||
          s.south > bounds.getNorth() ||
          (key === 'rivers' && zoom < 6 && s.rank > 5)
        )
          continue;
        let first = true;
        for (const [lon, lat] of s.points) {
          const p = pt(lat, lon);
          if (first) {
            ctx.moveTo(p.x, p.y);
            first = false;
          } else ctx.lineTo(p.x, p.y);
        }
      }
      if (fill) ctx.fill('evenodd');
      else ctx.stroke();
      ctx.restore();
    };
    if (!geographyOnly) {
      keep(o.x + 37, o.y, 114, 34);
      keep(W - 40, H / 2, 56, 146);
    }
    const cityNames = [];
    if (!options.tiles) {
      ctx.fillStyle = c.back;
      ctx.fillRect(0, 0, W, H);
      drawShapes('regions', c.edge, 1.15, [], false, 0.68);
      drawShapes('coast', c.edge, 1.5);
      drawShapes('lakes', c.water, 0, [], true);
      drawShapes('rivers', c.shore, Math.min(3, Math.max(1.1, scale * 0.34)), [], false, 0.85);
      for (const layer of ['reservoir', 'tocantins']) {
        drawShapes(layer, c.water, 0, [], true);
        if (zoom >= 9) drawShapes(layer, options.light ? '#5eacc9' : '#347694', 0.85);
      }
      const roadColor = options.light ? '#d7bf94' : '#5b584e';
      if (zoom >= 8.5) drawShapes('roads', roadColor, zoom >= 10 ? 1.45 : 0.95);
      if (zoom >= 10.5) drawShapes('local', roadColor, 1, [], false, 0.7);
      if (options.cities) {
        const spacing = zoom >= 10 ? 80 : zoom >= 8 ? 153 : 192;
        for (const [name, lon, lat, capital] of cities) {
          if (
            (!capital && zoom < 7) ||
            lon < bounds.getWest() ||
            lon > bounds.getEast() ||
            lat < bounds.getSouth() ||
            lat > bounds.getNorth()
          )
            continue;
          const { x, y } = pt(lat, lon);
          if (x < 9 || x > W - 9 || y < 16 || y > H - 24) continue;
          if (!capital && cityNames.some((city) => Math.hypot(city.x - x, city.y - y) < spacing))
            continue;
          const font = capital === 2 ? 17 : capital ? 15 : 14;
          ctx.font = (capital ? '650 ' : '500 ') + font + 'px "Segoe UI",sans-serif';
          const w = ctx.measureText(name).width;
          for (const [dx, dy, besideEnd] of [
            [w / 2 + 9, -1],
            [-w / 2 - 9, -1],
            [0, -16],
            [0, 17],
            // Offset the name beside the end of an extended vector, clear of its dashed continuation.
            ...(capital && continuations.some(([, , bx, by]) => Math.hypot(bx - x, by - y) < 18)
              ? [[w / 2 + 13, 22, true], [-w / 2 - 13, 22, true], [w / 2 + 13, -22, true], [-w / 2 - 13, -22, true]] : []),
          ]) {
            if (blocked(x + dx, y + dy, w, 19)) continue;
            if (besideEnd && crossesTrack(x + dx, y + dy, w, 19)) continue;
            if (
              !geographyOnly &&
              options.rose &&
              !capital &&
              Math.abs(Math.hypot(x + dx - o.x, y + dy - o.y) - Math.min(W, H) * 0.376) < 40
            )
              continue;
            keep(x + dx, y + dy, w, 19);
            keep(x, y, 9, 9);
            cityNames.push({ x, y, name, dx, dy, font, capital });
            break;
          }
        }
      }
    } else {
      ctx.fillStyle = options.light ? 'rgba(250,251,246,.25)' : 'rgba(8,27,42,.28)';
      ctx.fillRect(0, 0, W, H);
    }
    // Cover the cartographic background before painting chart symbols and labels.
    if (options.transparency > 0) {
      ctx.save();
      ctx.globalAlpha = options.transparency / 100;
      ctx.fillStyle = c.back;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    const paintCities = () => {
      for (const { x, y, name, dx, dy, font, capital } of cityNames) {
        const ink = options.light ? (capital ? '#344b50' : '#597066') : capital ? '#dfedf0' : '#a4bdc2';
        circle(x, y, capital ? 3.8 : 2.4, c.back, 1.3, ink);
        ctx.font = (capital ? '650 ' : '500 ') + font + 'px "Segoe UI",sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = c.back;
        ctx.strokeText(name, x + dx, y + dy);
        ctx.fillStyle = ink;
        ctx.fillText(name, x + dx, y + dy);
      }
    };
    if (geographyOnly) {
      paintCities();
      return;
    }
    if (options.tma) {
      drawShapes('tma', c.tma, 0, [], true, 0.043);
      drawShapes('tma', c.tma, 2.9, [12, 4], false, 0.95);
    }
    if (options.fir) drawShapes('fir', c.fir, 1.55, [12, 6, 2, 6], false, 0.78);
    if (options.ctr) {
      drawShapes('ctr', c.ctr, 0, [], true, 0.08);
      drawShapes('ctr', c.ctr, 1.3, [3, 3]);
    }
    const desired = (Math.min(W, H) * 0.383) / scale,
      ring = ringSizes.reduce((a, b) => (Math.abs(b - desired) < Math.abs(a - desired) ? b : a)),
      R = ring * scale;
    const polar = (d, r) => ({
      x: o.x + r * Math.sin(rad(d + decl)),
      y: o.y - r * Math.cos(rad(d + decl)),
    });
    const labelWidth = Math.max(75, String(center.id).length * 10 + 24),
      labelX = o.x + labelWidth / 2 + 17 < W - 8 ? o.x + labelWidth / 2 + 17 : o.x - labelWidth / 2 - 17;
    keep(o.x, o.y, 30, 30);
    keep(labelX, o.y, labelWidth, 35);
    paintCities();
    let labels = [];
    if (options.tma && options.terminalName) {
      // Reserve the north arrow and its letter before laying out the TMA name.
      const north = polar(0, R + 5);
      const labelBlocked = (x, y, w, h) => blocked(x, y, w, h) || crossesTrack(x, y, w, h) ||
        (options.rose && Math.abs(x - north.x) < w / 2 + 18 && Math.abs(y - north.y) < h / 2 + 26);
      labels = terminalLabels(map, labelBlocked);
      for (const { x, y, width } of labels) {
        keep(x, y, width, 28);
      }
    }
    visiblePoints = [];
    const include = (p) => {
      if (
        p.id === center.id ||
        p.lat < bounds.getSouth() ||
        p.lat > bounds.getNorth() ||
        p.lon < bounds.getWest() ||
        p.lon > bounds.getEast()
      )
        return;
      const q = pt(p.lat, p.lon);
      if (
        p.fix &&
        zoom < 9.6 &&
        (Math.hypot(q.x - o.x, q.y - o.y) < Math.min(105, W * 0.17) ||
          visiblePoints.some((t) => Math.hypot(t.x - q.x, t.y - q.y) < (zoom < 8.65 ? 62 : 38)))
      )
        return;
      // A vector must not hide its own destination or make it impossible to snap to again.
      // Its label still has to fit beside the line, just like any other map label.
      if (blocked(q.x, q.y, 9, 9, p.id)) return;
      if (q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H) visiblePoints.push({ ...p, x: q.x, y: q.y });
    };
    if (options.ad)
      for (const a of ads)
        if (
          a.id.startsWith('SB') ||
          a.id === 'SDPE' ||
          a.id === 'SWGN' ||
          (zoom >= 8 && a.type !== 'HP') ||
          (zoom >= 10 && a.type === 'HP')
        )
          include(a);
    if (options.fx && zoom >= 6)
      for (const p of fixes) if (p.type === 'ICAO' || zoom >= 9.6) include({ ...p, fix: true });
    for (const p of visiblePoints) keep(p.x, p.y, 9, 9);
    if (options.rings) {
      const n = ring === 50 || R > 230 ? 5 : 4;
      // The rose supplies the outer ring only when it is visible.
      const last = options.rose ? n - 1 : n;
      for (let i = 1; i <= last; i++) {
        ctx.setLineDash([3, 6]);
        circle(o.x, o.y, (R * i) / n, c.ring, 1);
        ctx.setLineDash([]);
        const q = polar(255, (R * i) / n),
          s = `${+((ring * i) / n).toFixed(1)} NM`;
        if (!blocked(q.x, q.y, 55, 16)) {
          text(s, q.x, q.y, c.comp, 13);
          keep(q.x, q.y, 55, 17);
        }
      }
    }
    if (options.rose) {
      circle(o.x, o.y, R, c.ring, 1);

      for (let a = 0; a < 360; a += 5) {
        const u = polar(a, R),
          v = polar(a, R - (a % 30 === 0 ? 17 : a % 10 === 0 ? 11 : 4));
        line(u.x, u.y, v.x, v.y, a % 10 === 0 ? c.comp : c.ticks, a % 30 === 0 ? 2 : 1);
        if (a % 30 === 0) {
          const p = polar(a, R + 21);
          if (!blocked(p.x, p.y, 35, 20)) {
            text(
              a === 0 ? 'N' : String(a).padStart(3, '0'),
              p.x,
              p.y,
              a === 0 ? c.orient : c.comp,
              a === 0 ? 18 : 15,
              600,
            );
            keep(p.x, p.y, 35, 20);
          }
        }
      }
      const tip = polar(0, R + 7),
        l = polar(-1.5, R - 13),
        r = polar(1.5, R - 13);
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.closePath();
      ctx.fillStyle = c.orient;
      ctx.fill();
      const p = polar(250, R - 22);
      if (!blocked(p.x, p.y, 60, 17)) {
        text(`${ring} NM`, p.x, p.y, c.comp, 13, 600);
        keep(p.x, p.y, 60, 17);
      }
    }
    for (const p of visiblePoints) {
      if (p.fix) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 5);
        ctx.lineTo(p.x - 5, p.y + 4);
        ctx.lineTo(p.x + 5, p.y + 4);
        ctx.closePath();
        ctx.fillStyle = c.back;
        ctx.fill();
        ctx.strokeStyle = c.fix;
        ctx.lineWidth = 1.35;
        ctx.stroke();
      } else {
        circle(p.x, p.y, 5, c.ad, 1.4, c.back);
        line(p.x - 2.2, p.y + 3, p.x + 2.2, p.y - 3, c.ad, 1.6);
      }
      if (!options.names || (zoom < 9.5 && Math.hypot(p.x - o.x, p.y - o.y) < 57)) continue;
      const width = p.id.length * 8.5,
        off = width / 2 + 12;
      for (const [dx, dy] of [
        [off, 0],
        [-off, 0],
        [0, 18],
        [0, -18],
      ]) {
        const x = p.x + dx,
          y = p.y + dy;
        if (
          blocked(x, y, width, 16) || crossesTrack(x, y, width, 16) ||
          (options.rose && Math.abs(Math.hypot(x - o.x, y - o.y) - R) < 21)
        )
          continue;
        const dense = !p.fix && zoom < 9.5;
        text(p.id, x, y, p.fix ? c.fix : c.ad, 14, p.fix ? 400 : dense ? 500 : 600);
        keep(x, y, width + (dense ? 22 : 5), dense ? 27 : 19);
        break;
      }
    }
    // Paint text after rings and tick marks so that they cannot cross the label.
    for (const { name, x, y, width } of labels) {
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y - 11, width, 22, 5);
      ctx.fillStyle = options.light ? '#f9f8ffef' : '#241e3aef';
      ctx.fill();
      ctx.strokeStyle = options.light ? '#ada0d6' : '#8873be';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = options.light ? '#5a3786' : '#e0d6ff';
      ctx.font = '600 14px "Segoe UI", sans-serif';
      ctx.fillText(name, x, y);
    }
    circle(o.x, o.y, 13, c.ink, 1.4, c.back);
    circle(o.x, o.y, 6, c.ink, 1, c.ink);
  }
  const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  resizeObserver?.observe(map.getContainer());
  map.on('move zoom resize viewreset', schedule);
  schedule();
  return {
    reserve(rects, tracks = []) {
      // Keep aerodrome and fix names clear of manually placed symbols and labels.
      if (
        tracks.length === continuations.length &&
        tracks.every((t, i) => t.every((v, j) => v === continuations[i][j])) &&
        rects.length === obstacles.length &&
        rects.every((r, i) => ['x', 'y', 'hw', 'hh', 'endId'].every((k) => r[k] === obstacles[i][k]))
      )
        return;
      continuations = tracks;
      obstacles = rects.map(({ x, y, hw, hh, endId }) => ({ x, y, hw, hh, endId, w: hw * 2, h: hh * 2 }));
      schedule();
    },
    setOptions(patch) {
      for (const key of Object.keys(options))
        if (typeof options[key] === 'boolean' && typeof patch?.[key] === 'boolean') options[key] = patch[key];
      if (Number.isFinite(patch?.transparency))
        options.transparency = Math.min(100, Math.max(0, patch.transparency));
      schedule();
    },
    nearest(latlng, radiusPx = 10) {
      if (destroyed || !map._loaded) return null;
      const q = map.latLngToContainerPoint(latlng);
      let best = null,
        bestDistance = radiusPx;
      for (const candidate of [center, ...visiblePoints]) {
        const p = map.latLngToContainerPoint([candidate.lat, candidate.lon]),
          d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d <= bestDistance) {
          bestDistance = d;
          best = { lat: candidate.lat, lon: candidate.lon, id: candidate.id };
        }
      }
      return best;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      map.off('move zoom resize viewreset', schedule);
      resizeObserver?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      canvas.remove();
      visiblePoints = [];
    },
  };
}
