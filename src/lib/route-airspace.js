import tma from '../tma-boundaries.json' with { type: 'json' };
import ctr from '../ctr-boundaries.json' with { type: 'json' };
import fir from '../fir-boundaries.json' with { type: 'json' };
import { distanceNm } from './haversine.js';

const RAD = Math.PI / 180;
const TAU = 2 * Math.PI;
const EPS = 1e-10;
const NM_EPS = 1e-6;
const EXTERIOR = 0;
const BOUNDARY = 1;
const INTERIOR = 2;
const LAYERS = { TMA: tma, CTR: ctr, FIR: fir };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = v => Math.hypot(...v);
const unit = v => { const length = norm(v); return v.map(value => value / length); };

function validPoint(point) {
  return Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point?.lon) && Math.abs(point.lon) <= 180;
}

function vector({ lat, lon }) {
  const phi = lat * RAD, lambda = lon * RAD;
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

function basisAt(center) {
  const axis = Math.abs(center[2]) < 0.999 ? [0, 0, 1] : [1, 0, 0];
  const east = unit(cross(axis, center));
  return { center, east, north: cross(center, east) };
}

// A gnomonic plane maps every short arc of a great circle to a straight line.
// Each local polygon fits in a hemisphere, including all the Brazilian FIRs.
// Its edges are the short great-circle arcs between the supplied vertices.
function project(point, plane) {
  const height = dot(point, plane.center);
  if (height <= EPS) return null;
  return [dot(point, plane.east) / height, dot(point, plane.north) / height];
}

function unproject([x, y], { center, east, north }) {
  return center.map((value, i) => value + x * east[i] + y * north[i]);
}

function boundsOf(points) {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const [x, y] of points) {
    west = Math.min(west, x); east = Math.max(east, x);
    south = Math.min(south, y); north = Math.max(north, y);
  }
  return { west, east, south, north };
}

function preparePolygon(coordinates) {
  if (!coordinates?.length || coordinates.some(ring => ring.length < 4)) return null;
  const vectors = coordinates.map(ring => ring.map(([lon, lat]) => vector({ lon, lat })));
  const sum = vectors[0].reduce((acc, v) => acc.map((value, i) => value + v[i]), [0, 0, 0]);
  if (norm(sum) <= EPS) return null;
  const plane = basisAt(unit(sum));
  const rings = vectors.map(ring => ring.map(point => project(point, plane)));
  if (rings.some(ring => ring.some(point => !point || point.some(value => !Number.isFinite(value))))) return null;
  return { plane, rings, box: boundsOf(rings[0]), geographic: boundsOf(coordinates[0]) };
}

function featurePolygons(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

const familyName = name => name.replace(/\s+\d+$/, '');

// TMA/CTR sector designations share a terminal name. Unite these horizontal
// outlines to avoid double-counting overlapping vertical sectors. FIR IDs are
// retained individually. A standalone numbered name retains its own identity.
function prepareAirspaces(layers) {
  const result = [];
  for (const type of ['TMA', 'CTR', 'FIR']) {
    const features = layers[type]?.features ?? layers[type] ?? [];
    const records = features.map(feature => {
      const name = feature.properties?.name || feature.properties?.id || '';
      const id = feature.properties?.id || `${type}-${name.toUpperCase()}`;
      return { feature, name, id };
    });
    const families = new Map();
    for (const record of records) {
      const key = type === 'FIR' ? record.id : familyName(record.name).toUpperCase();
      if (!families.has(key)) families.set(key, []);
      families.get(key).push(record);
    }
    for (const family of families.values()) {
      const first = family[0];
      const name = family.length > 1 && type !== 'FIR' ? familyName(first.name) : first.name;
      const id = family.find(record => record.name === name)?.id ?? `${type}-${name.toUpperCase()}`;
      const polygons = family.flatMap(({ feature }) => featurePolygons(feature.geometry))
        .map(preparePolygon).filter(Boolean);
      if (!polygons.length) continue;
      const box = boundsOf(polygons.flatMap(({ geographic: b }) => [[b.west, b.south], [b.east, b.north]]));
      result.push({
        id, name, type, polygons, ids: [...new Set(family.map(record => record.id))],
        bounds: [[box.south, box.west], [box.north, box.east]],
      });
    }
  }
  return result;
}

function inBox([x, y], box) {
  return x >= box.west - EPS && x <= box.east + EPS && y >= box.south - EPS && y <= box.north + EPS;
}

function edgeContains([ax, ay], [bx, by], [x, y]) {
  const dx = bx - ax, dy = by - ay;
  return x >= Math.min(ax, bx) - EPS && x <= Math.max(ax, bx) + EPS &&
    y >= Math.min(ay, by) - EPS && y <= Math.max(ay, by) + EPS &&
    Math.abs(dx * (y - ay) - dy * (x - ax)) <= EPS * Math.hypot(dx, dy);
}

function ringState(ring, point) {
  const [x, y] = point;
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay;
    if (edgeContains(ring[i - 1], ring[i], point)) return BOUNDARY;
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * dx / dy) inside = !inside;
  }
  return inside ? INTERIOR : EXTERIOR;
}

function polygonState(polygon, vector) {
  const point = project(vector, polygon.plane);
  if (!point || !inBox(point, polygon.box)) return EXTERIOR;
  const [outer, ...holes] = polygon.rings;
  const state = ringState(outer, point);
  if (state !== INTERIOR) return state;
  for (const hole of holes) {
    const holeState = ringState(hole, point);
    if (holeState === INTERIOR) return EXTERIOR;
    if (holeState === BOUNDARY) return BOUNDARY;
  }
  return INTERIOR;
}

// Along a boundary, a polygon occupies an angular wedge of the local tangent
// plane. A common sector edge is interior to their union if the wedges cover
// the full circle. Ring orientation also handles reflex corners and holes.
function boundaryNeighbours(ring, point) {
  const count = ring.length - 1;
  const coincident = vertex => Math.hypot(vertex[0] - point[0], vertex[1] - point[1]) <= EPS;
  for (let i = 0; i < count; i++) {
    if (!coincident(ring[i])) continue;
    let previous = (i + count - 1) % count, next = (i + 1) % count;
    while (previous !== i && coincident(ring[previous])) previous = (previous + count - 1) % count;
    while (next !== i && coincident(ring[next])) next = (next + 1) % count;
    return previous !== i && next !== i ? [ring[previous], ring[next]] : null;
  }
  for (let i = 1; i <= count; i++) {
    if (edgeContains(ring[i - 1], ring[i], point)) return [ring[i - 1], ring[i]];
  }
  return null;
}

function boundaryWedge(polygon, tangent) {
  const point = project(tangent.center, polygon.plane);
  for (const [index, ring] of polygon.rings.entries()) {
    if (ringState(ring, point) !== BOUNDARY) continue;
    const neighbours = boundaryNeighbours(ring, point);
    if (!neighbours) return null;
    const [previous, next] = neighbours;
    let orientation = 0;
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
      orientation += ax * by - ay * bx;
    }
    if (orientation === 0) return null;
    const heading = position => {
      const v = unproject(position, polygon.plane);
      return (Math.atan2(dot(v, tangent.north), dot(v, tangent.east)) + TAU) % TAU;
    };
    const ccw = index === 0 ? orientation > 0 : orientation < 0;
    const start = heading(ccw ? next : previous), end = heading(ccw ? previous : next);
    return { start, end: start + (end - start + TAU) % TAU };
  }
  return null;
}

function coverNeighbourhood(polygons, point) {
  if (polygons.length < 2) return false;
  const tangent = basisAt(point);
  const arcs = [];
  for (const polygon of polygons) {
    const wedge = boundaryWedge(polygon, tangent);
    if (!wedge) continue;
    arcs.push([wedge.start, Math.min(wedge.end, TAU)]);
    if (wedge.end > TAU) arcs.push([0, wedge.end - TAU]);
  }
  arcs.sort((a, b) => a[0] - b[0]);
  let covered = 0;
  for (const [start, end] of arcs) {
    if (start > covered + EPS) return false;
    covered = Math.max(covered, end);
  }
  return covered >= TAU - EPS;
}

function areaState(space, point) {
  if (!point) return EXTERIOR;
  const boundaries = [];
  for (const polygon of space.polygons) {
    const state = polygonState(polygon, point);
    if (state === INTERIOR) return INTERIOR;
    if (state === BOUNDARY) boundaries.push(polygon);
  }
  if (coverNeighbourhood(boundaries, point)) return INTERIOR;
  return boundaries.length ? BOUNDARY : EXTERIOR;
}

function buildLegs(points) {
  if (points.some(point => !validPoint(point) || point.breakBefore)) return null;
  const legs = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const origin = vector(points[i - 1]), end = vector(points[i]);
    const perpendicular = cross(origin, end);
    const length = norm(perpendicular);
    if (length <= EPS) {
      if (dot(origin, end) < 0) return null; // Antipodes do not define a unique route.
      continue;
    }
    const normal = unit(perpendicular);
    const tangent = cross(normal, origin);
    const angle = Math.atan2(length, dot(origin, end));
    const nm = distanceNm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
    if (!Number.isFinite(nm)) return null;
    legs.push({ origin, end, tangent, normal, angle, nm, total, from: points[i - 1], to: points[i] });
    total += nm;
  }
  return { legs, total };
}

function vectorAt(leg, angle) {
  return leg.origin.map((value, i) => value * Math.cos(angle) + leg.tangent[i] * Math.sin(angle));
}

function locationAt(leg, angle) {
  if (angle <= EPS) return { lat: leg.from.lat, lon: leg.from.lon, nm: leg.total };
  if (leg.angle - angle <= EPS) return { lat: leg.to.lat, lon: leg.to.lon, nm: leg.total + leg.nm };
  const [x, y, z] = vectorAt(leg, angle);
  return {
    lat: Math.atan2(z, Math.hypot(x, y)) / RAD,
    lon: Math.atan2(y, x) / RAD,
    nm: leg.total + leg.nm * angle / leg.angle,
  };
}

// The plane of the route intersects the gnomonic image of the airspace in
// the line c + a*x + b*y = 0. This is exact up to numerical precision and
// detects small areas even when no route waypoint lies within them.
function contacts(leg, polygon) {
  const { plane, rings, box } = polygon;
  const a = dot(leg.normal, plane.east), b = dot(leg.normal, plane.north), c = dot(leg.normal, plane.center);
  const side = ([x, y]) => a * x + b * y + c;
  const corners = [[box.west, box.south], [box.west, box.north], [box.east, box.south], [box.east, box.north]].map(side);
  if (corners.every(value => value > EPS) || corners.every(value => value < -EPS)) return [];
  const from = project(leg.origin, plane), to = project(leg.end, plane);
  if (!from && !to) return [];
  if (from && to && (Math.max(from[0], to[0]) < box.west - EPS || Math.min(from[0], to[0]) > box.east + EPS ||
      Math.max(from[1], to[1]) < box.south - EPS || Math.min(from[1], to[1]) > box.north + EPS)) return [];

  const cuts = [0, leg.angle];
  const add = point => {
    const v = unproject(point, plane);
    const angle = Math.atan2(dot(v, leg.tangent), dot(v, leg.origin));
    if (angle >= -EPS && angle <= leg.angle + EPS) cuts.push(Math.max(0, Math.min(leg.angle, angle)));
  };
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1], q = ring[i];
      const begin = side(p), end = side(q);
      if (Math.abs(begin) <= EPS) add(p);
      if (Math.abs(end) <= EPS) add(q);
      if ((begin < -EPS && end > EPS) || (begin > EPS && end < -EPS)) {
        const fraction = begin / (begin - end);
        add([p[0] + fraction * (q[0] - p[0]), p[1] + fraction * (q[1] - p[1])]);
      }
    }
  }
  return cuts;
}

function intervalsFor(leg, space) {
  const contactsInArea = space.polygons.flatMap(polygon => contacts(leg, polygon)).sort((x, y) => x - y);
  const cuts = contactsInArea.filter((angle, i) => !i || angle - contactsInArea[i - 1] > EPS);
  const intervals = [];
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1], end = cuts[i];
    if (areaState(space, vectorAt(leg, (start + end) / 2)) !== INTERIOR) continue;
    const interval = { start: locationAt(leg, start), end: locationAt(leg, end) };
    if (interval.end.nm - interval.start.nm > NM_EPS) intervals.push(interval);
  }
  return intervals;
}

function mergeIntervals(intervals) {
  const merged = [];
  intervals.sort((a, b) => a.start.nm - b.start.nm);
  for (const interval of intervals) {
    const previous = merged.at(-1);
    if (!previous || interval.start.nm - previous.end.nm > NM_EPS) merged.push(interval);
    else if (interval.end.nm > previous.end.nm) previous.end = interval.end;
  }
  return merged;
}

function details(space, containsBase, intervals) {
  const { id, name, type, ids, bounds } = space;
  return { id, name, type, ids, bounds, containsBase, intervals,
    insideNm: intervals.reduce((total, interval) => total + interval.end.nm - interval.start.nm, 0) };
}

function analyzePrepared(points, base, spaces) {
  if (!Array.isArray(points) || points.length < 2) return [];
  const route = buildLegs(points);
  if (!route?.legs.length) return [];
  const baseVector = validPoint(base) ? vector(base) : null;
  const first = route.legs[0].origin, last = route.legs.at(-1).end;
  const result = [];
  for (const space of spaces) {
    const intervals = mergeIntervals(route.legs.flatMap(leg => intervalsFor(leg, space)));
    if (!intervals.length) continue;
    for (const interval of intervals) {
      interval.startsInside = interval.start.nm <= NM_EPS && areaState(space, first) === INTERIOR;
      interval.endsInside = route.total - interval.end.nm <= NM_EPS && areaState(space, last) === INTERIOR;
    }
    result.push(details(space, areaState(space, baseVector) !== EXTERIOR, intervals));
  }
  return result.sort((a, b) => a.intervals[0].start.nm - b.intervals[0].start.nm);
}

/** Pure horizontal analysis of an entire route, with injectable GeoJSON layers.
 * Points are the successive route vertices. Distance is cumulative from the
 * first vertex. An interval requires positive interior travel; a boundary-only
 * contact is excluded. Endpoint flags refer to being strictly inside the area
 * at the route's start or end. No altitude or vertical inference is applied.
 */
export function analyzeRouteAirspaces(points, base, layers) {
  return analyzePrepared(points, base, prepareAirspaces(layers ?? {}));
}

let localAirspaces;
function localSpaces() {
  localAirspaces ??= prepareAirspaces(LAYERS);
  return localAirspaces;
}

export function routeAirspaces(points, base) {
  return analyzePrepared(points, base, localSpaces());
}

/** Areas whose horizontal outlines contain the base (including the boundary). */
export function airspacesAtBase(base) {
  if (!validPoint(base)) return [];
  const point = vector(base);
  return localSpaces().filter(space => areaState(space, point) !== EXTERIOR).map(space => details(space, true, []));
}
