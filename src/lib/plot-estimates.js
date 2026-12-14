import { distanceNm } from './haversine.js';

const RAD = Math.PI / 180;
const NM_PER_RADIAN = distanceNm(0, 0, 0, 1) / RAD;
const MAX_LATITUDE = 85.0511287798; // Extensão Web Mercator usada pelo Leaflet.
const POSITION_EPSILON = 1e-7 / NM_PER_RADIAN;
const EXTERIOR = 0;
const BOUNDARY = 1;
const INTERIOR = 2;

function project(point) {
  if (!Number.isFinite(point?.lat) || Math.abs(point.lat) > MAX_LATITUDE ||
      !Number.isFinite(point?.lon) || Math.abs(point.lon) > 180) return null;
  return {
    x: point.lon * RAD,
    y: Math.asinh(Math.tan(point.lat * RAD)),
  };
}

const latitude = (y) => Math.atan(Math.sinh(y));

function unproject(point) {
  return { lat: latitude(point.y) / RAD, lon: point.x / RAD };
}

// No modelo esférico, um segmento reto em Mercator é loxodrômico.
// A razão entre as diferenças de latitude geográfica e isométrica dá a
// escala ao longo do segmento. Para trechos horizontais, vale cos(latitude).
function rhumbDistance(a, b) {
  const dy = b.y - a.y;
  const scale = Math.abs(dy) < 1e-8
    ? Math.cos(latitude((a.y + b.y) / 2))
    : (latitude(b.y) - latitude(a.y)) / dy;
  return NM_PER_RADIAN * Math.hypot(b.x - a.x, dy) * scale;
}

function projectPolygon(coordinates, trackPoint) {
  if (!Array.isArray(coordinates) || coordinates.length === 0) return null;
  const rings = [];
  for (const ring of coordinates) {
    if (!Array.isArray(ring) || ring.length < 4) return null;
    const projectedRing = [];
    for (const coordinate of ring) {
      if (!Array.isArray(coordinate)) return null;
      const point = project({ lon: coordinate[0], lat: coordinate[1] });
      if (!point) return null;
      const local = trackPoint(point);
      if (Math.abs(local.y) <= POSITION_EPSILON) local.y = 0;
      projectedRing.push(local);
    }
    const first = projectedRing[0];
    const last = projectedRing.at(-1);
    if (first.x !== last.x || first.y !== last.y) return null;
    rings.push(projectedRing);
  }
  return rings;
}

const axisIntersection = (a, b) => a.x - a.y * (b.x - a.x) / (b.y - a.y);

function contactsAlongTrack(polygons) {
  const contacts = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i += 1) {
        const a = ring[i - 1];
        const b = ring[i];
        if (b.y === 0) contacts.push(b.x);
        if ((a.y < 0 && b.y > 0) || (a.y > 0 && b.y < 0)) {
          contacts.push(axisIntersection(a, b));
        }
      }
    }
  }
  contacts.sort((a, b) => a - b);
  return contacts.filter((value, i) => i === 0 || value - contacts[i - 1] > POSITION_EPSILON);
}

function ringStateAt(ring, x) {
  let inside = false;
  for (let i = 1; i < ring.length; i += 1) {
    const a = ring[i - 1];
    const b = ring[i];
    if (a.y === 0 && b.y === 0 && x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x)) {
      return BOUNDARY;
    }
    if ((a.y > 0) !== (b.y > 0)) {
      const contact = axisIntersection(a, b);
      if (Math.abs(contact - x) <= POSITION_EPSILON) return BOUNDARY;
      if (contact > x) inside = !inside;
    }
  }
  return inside ? INTERIOR : EXTERIOR;
}

function areaStateAt(polygons, x) {
  let state = EXTERIOR;
  for (const [outer, ...holes] of polygons) {
    const outerState = ringStateAt(outer, x);
    if (outerState === EXTERIOR) continue;

    const holeStates = holes.map((hole) => ringStateAt(hole, x));
    if (holeStates.includes(INTERIOR)) continue;
    if (outerState === INTERIOR && !holeStates.includes(BOUNDARY)) return INTERIOR;
    state = BOUNDARY;
  }
  return state;
}

function areaCrossings(polygons) {
  const contacts = contactsAlongTrack(polygons);
  const crossings = [];
  let previous = EXTERIOR;
  let boundaryStart;
  for (let i = 0; i < contacts.length; i += 1) {
    const x = contacts[i];
    const next = contacts[i + 1];
    const state = next === undefined ? EXTERIOR : areaStateAt(polygons, (x + next) / 2);
    if (state === BOUNDARY) {
      boundaryStart ??= x;
      continue;
    }
    // A tangência preserva o estado dos intervalos dos dois lados.
    // Ao cruzar um trecho colinear, marque o ponto que toca o interior.
    if (state !== previous) {
      const kind = state === INTERIOR ? 'entry' : 'exit';
      crossings.push({ kind, x: kind === 'entry' ? x : boundaryStart ?? x });
    }
    previous = state;
    boundaryStart = undefined;
  }
  return crossings;
}

/**
 * Estimativa 2D na semirreta pos→end da Plotagem (Web Mercator), com
 * distâncias calculadas sobre uma esfera e minutos a GS constante.
 */
export function estimateTrack(options) {
  const { pos, end, reference, features, gs, limitNm = 200 } = options ?? {};
  const origin = project(pos);
  const target = project(end);
  if (!origin || !target || !Number.isFinite(limitNm) || limitNm <= 0) return [];

  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length <= POSITION_EPSILON) return [];

  const east = dx / length;
  const north = dy / length;
  const pointAt = (x) => ({ x: origin.x + x * east, y: origin.y + x * north });
  const trackPoint = (point) => {
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    return { x: x * east + y * north, y: y * east - x * north };
  };

  const events = [];
  const addEvent = (kind, x, details = {}) => {
    if (x <= POSITION_EPSILON) return;
    const projected = pointAt(x);
    const point = unproject(projected);
    if (!project(point)) return;
    const nm = rhumbDistance(origin, projected);
    if (nm > limitNm + POSITION_EPSILON * NM_PER_RADIAN) return;

    const minutes = Number.isFinite(gs) && gs > 0 ? nm / gs * 60 : null;
    events.push({ kind, nm, minutes: Number.isFinite(minutes) ? minutes : null, point, ...details });
  };

  const fix = project(reference);
  if (fix) {
    const { x, y } = trackPoint(fix);
    if (Math.abs(y) <= POSITION_EPSILON) addEvent('overhead', x);
    else addEvent('abeam', x, { offsetNm: rhumbDistance(pointAt(x), fix) });
  }

  for (const feature of Array.isArray(features) ? features : []) {
    const geometry = feature?.geometry;
    if (!Array.isArray(geometry?.coordinates)) continue;
    let coordinates;
    if (geometry.type === 'Polygon') coordinates = [geometry.coordinates];
    else if (geometry.type === 'MultiPolygon') coordinates = geometry.coordinates;
    else continue;

    const polygons = coordinates.map((rings) => projectPolygon(rings, trackPoint)).filter(Boolean);
    const name = feature.properties?.name;
    const details = typeof name === 'string' ? { name } : {};
    for (const { kind, x } of areaCrossings(polygons)) addEvent(kind, x, details);
  }
  return events.sort((a, b) => a.nm - b.nm);
}
