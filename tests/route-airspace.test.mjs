import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRouteAirspaces, airspacesAtBase, routeAirspaces } from '../src/lib/route-airspace.js';
import { distanceNm } from '../src/lib/haversine.js';
import { parseRoute } from '../src/lib/route-parser.js';
import { lookupNamedPoint } from '../src/api.js';
import airways from '../src/data/airways.json' with { type: 'json' };
import tma from '../src/tma-boundaries.json' with { type: 'json' };
import ctr from '../src/ctr-boundaries.json' with { type: 'json' };
import fir from '../src/fir-boundaries.json' with { type: 'json' };

const point = (lon, lat = 0) => ({ lon, lat });
const box = (west, east, south = -1, north = 1) => [
  [west, south], [east, south], [east, north], [west, north], [west, south],
];
const polygon = (id, name, ...rings) => ({ type: 'Feature', properties: { id, name },
  geometry: { type: 'Polygon', coordinates: rings } });
const alongEquator = (a, b) => distanceNm(0, a, 0, b);
const close = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `expected ${actual} to be within ${tolerance} of ${expected}`);

test('detects a small airspace between route vertices and reports cumulative crossing distances', () => {
  const layers = {
    TMA: [polygon('TMA-TINY', 'Tiny', box(3, 3.001))],
    FIR: [polygon('FIR-ALL', 'Everywhere', box(-2, 9))],
    CTR: [polygon('CTR-A', 'A', box(1, 2))],
  };
  const spaces = analyzeRouteAirspaces([point(0), point(6)], point(1.5), layers);
  assert.deepEqual(spaces.map(area => area.id), ['FIR-ALL', 'CTR-A', 'TMA-TINY']);
  const [all, ctr, tiny] = spaces;
  assert.equal(ctr.containsBase, true);
  assert.equal(tiny.containsBase, false);
  assert.deepEqual(tiny.ids, ['TMA-TINY']);
  assert.deepEqual(tiny.bounds, [[-1, 3], [1, 3.001]]);
  assert.equal(all.intervals[0].startsInside, true);
  assert.equal(all.intervals[0].endsInside, true);
  const [crossing] = tiny.intervals;
  close(crossing.start.lon, 3);
  close(crossing.end.lon, 3.001);
  close(crossing.start.nm, alongEquator(0, 3));
  close(crossing.end.nm, alongEquator(0, 3.001));
  close(tiny.insideNm, alongEquator(3, 3.001));
  assert.equal(crossing.startsInside, false);
  assert.equal(crossing.endsInside, false);
});

test('merges consecutive internal legs and reports an internally terminated route', () => {
  const [space] = analyzeRouteAirspaces([point(-2), point(0), point(0.5), point(1.5)], point(0), {
    TMA: [polygon('TMA-A', 'A', box(-1, 2))],
  });
  assert.equal(space.intervals.length, 1);
  const [interval] = space.intervals;
  close(interval.start.nm, alongEquator(-2, -1));
  close(interval.end.nm, alongEquator(-2, 1.5));
  close(interval.end.lon, 1.5);
  close(space.insideNm, alongEquator(-1, 1.5));
  assert.equal(interval.startsInside, false);
  assert.equal(interval.endsInside, true);
});

test('reports multiple entries in route order, even when the route reverses', () => {
  const [space] = analyzeRouteAirspaces([point(0), point(4), point(0)], point(2), {
    FIR: [polygon('FIR-A', 'A', box(1, 3))],
  });
  assert.equal(space.intervals.length, 2);
  const [first, second] = space.intervals;
  close(first.start.nm, alongEquator(0, 1));
  close(first.end.nm, alongEquator(0, 3));
  close(second.start.nm, alongEquator(0, 5));
  close(second.end.nm, alongEquator(0, 7));
  assert.ok(second.start.lon > second.end.lon);
  close(space.insideNm, alongEquator(0, 4));
});

test('cuts holes and separates components of a MultiPolygon', () => {
  const geometry = { type: 'MultiPolygon', coordinates: [[box(1, 6), box(2, 4, -0.5, 0.5)], [box(8, 9)]] };
  const layers = { CTR: [{ type: 'Feature', properties: { id: 'CTR-A', name: 'A' }, geometry }] };
  const [space] = analyzeRouteAirspaces([point(0), point(10)], point(3), layers);
  assert.equal(space.containsBase, false);
  assert.equal(space.intervals.length, 3);
  for (const [interval, [start, end]] of space.intervals.map((interval, i) => [interval, [[1, 2], [4, 6], [8, 9]][i]])) {
    close(interval.start.lon, start);
    close(interval.end.lon, end);
  }
  close(space.insideNm, alongEquator(0, 4));
});

test('ignores a tangent vertex and a shared line with the outer boundary', () => {
  const layers = { TMA: [
    polygon('TMA-VERTEX', 'Vertex', [[2, 0], [1, 1], [3, 1], [2, 0]]),
    polygon('TMA-EDGE', 'Edge', box(1, 3, 0, 1)),
  ] };
  assert.deepEqual(analyzeRouteAirspaces([point(0), point(4)], point(2), layers), []);
});

test('treats a base or route endpoint on the boundary consistently', () => {
  const layers = { TMA: [polygon('TMA-A', 'A', box(0, 2))] };
  const [space] = analyzeRouteAirspaces([point(0), point(1), point(2)], point(2), layers);
  assert.equal(space.containsBase, true);
  const [interval] = space.intervals;
  close(interval.start.nm, 0);
  close(interval.end.nm, alongEquator(0, 2));
  assert.equal(interval.startsInside, false);
  assert.equal(interval.endsInside, false);
});

test('unites horizontal terminal sectors while retaining source ids and bounds', () => {
  const layers = { TMA: { type: 'FeatureCollection', features: [
    polygon('TMA-A', 'A', box(1, 4)),
    polygon('TMA-A 1', 'A 1', box(1, 3)),
    polygon('TMA-A 2', 'A 2', box(3, 5)),
    { type: 'Feature', properties: { id: 'TMA-NULL', name: 'Null' }, geometry: null },
  ] } };
  const [space, ...others] = analyzeRouteAirspaces([point(0), point(6)], point(4.5), layers);
  assert.deepEqual(others, []);
  assert.equal(space.name, 'A');
  assert.deepEqual(space.ids, ['TMA-A', 'TMA-A 1', 'TMA-A 2']);
  assert.deepEqual(space.bounds, [[-1, 1], [1, 5]]);
  assert.equal(space.containsBase, true);
  assert.equal(space.intervals.length, 1);
  close(space.insideNm, alongEquator(1, 5));
});

test('counts a common boundary as internal when adjacent terminal sectors occupy both sides', () => {
  const layers = { TMA: [
    polygon('TMA-TESTE 1', 'Teste 1', box(-1, 1, 0, 1)),
    polygon('TMA-TESTE 2', 'Teste 2', box(-1, 1, -1, 0).reverse()),
  ] };
  const [space] = analyzeRouteAirspaces([point(-2), point(0), point(2)], point(0), layers);
  assert.equal(space.containsBase, true);
  assert.equal(space.intervals.length, 1);
  close(space.intervals[0].start.lon, -1);
  close(space.intervals[0].end.lon, 1);
  close(space.insideNm, alongEquator(-1, 1));
  const [internal] = analyzeRouteAirspaces([point(-0.5), point(0.5)], point(0), layers);
  assert.equal(internal.intervals[0].startsInside, true);
  assert.equal(internal.intervals[0].endsInside, true);
});

test('does not count an unfilled outer or hole boundary, including coincident edges of sectors', () => {
  const sameSide = { TMA: [
    polygon('TMA-TESTE 1', 'Teste 1', box(-1, 1, 0, 1)),
    polygon('TMA-TESTE 2', 'Teste 2', box(-1, 1, 0, 2).reverse()),
  ] };
  const corner = { TMA: [
    polygon('TMA-TESTE 1', 'Teste 1', box(-1, 0, 0, 1)),
    polygon('TMA-TESTE 2', 'Teste 2', box(0, 1, -1, 0)),
  ] };
  const hole = { TMA: [
    polygon('TMA-TESTE 1', 'Teste 1', box(-2, 2, -2, 2), box(-1, 1, 0, 1)),
    polygon('TMA-TESTE 2', 'Teste 2', box(-1, 1, -1, 0)),
  ] };
  for (const layers of [sameSide, corner, hole]) {
    assert.deepEqual(analyzeRouteAirspaces([point(-1), point(1)], point(0), layers), []);
  }
  // Filling the hole from the opposite side produces an interior seam.
  hole.TMA[1] = polygon('TMA-TESTE 2', 'Teste 2', box(-1, 1, 0, 1));
  const [filled] = analyzeRouteAirspaces([point(-1), point(1)], point(0), hole);
  close(filled.insideNm, alongEquator(-1, 1));
});

test('an endpoint at a sector vertex is interior only if the entire neighbourhood is covered', () => {
  const layers = { TMA: [
    polygon('TMA-TESTE 1', 'Teste 1', box(0, 1, 0, 1)),
    polygon('TMA-TESTE 2', 'Teste 2', box(0, 1, -1, 0)),
    polygon('TMA-TESTE 3', 'Teste 3', box(-1, 0, 0, 1)),
    polygon('TMA-TESTE 4', 'Teste 4', box(-1, 0, -1, 0)),
  ] };
  const route = [point(0), point(0.5)];
  const [complete] = analyzeRouteAirspaces(route, point(0), layers);
  assert.equal(complete.intervals[0].startsInside, true);
  assert.equal(complete.intervals[0].endsInside, true);
  layers.TMA.pop();
  const [incomplete] = analyzeRouteAirspaces(route, point(0), layers);
  assert.equal(incomplete.intervals[0].startsInside, false);
  assert.equal(incomplete.intervals[0].endsInside, true);
  close(incomplete.insideNm, complete.insideNm);
});

test('uses a true great-circle route, including the northward arc at high latitude', () => {
  const layers = { TMA: [polygon('TMA-A', 'A', box(-1, 1, 61, 62))] };
  const [space] = analyzeRouteAirspaces([point(-20, 60), point(20, 60)], point(0, 60), layers);
  const [interval] = space.intervals;
  assert.equal(space.containsBase, false);
  close(interval.start.lon, -1);
  close(interval.end.lon, 1);
  assert.ok(interval.start.lat > 61);
  assert.ok(interval.end.lat > 61);
  close(interval.start.nm, distanceNm(60, -20, interval.start.lat, interval.start.lon));
});

test('accepts an empty or repeated route without inventing a traversal', () => {
  const layers = { TMA: [polygon('TMA-A', 'A', box(-1, 1))] };
  for (const points of [[], [point(0)], [point(0), point(0)], [point(-2), { ...point(2), breakBefore: true }]]) {
    assert.deepEqual(analyzeRouteAirspaces(points, point(0), layers), []);
  }
});

test('identifies the terminal exit and control area crossings in a fixed synthetic Palmas exercise', () => {
  const longitude = -48.3;
  const diamond = (north, south, width) => {
    const middle = (north + south) / 2;
    return [[longitude, north], [longitude + width, middle], [longitude, south],
      [longitude - width, middle], [longitude, north]];
  };
  const base = point(longitude, -10.29);
  const route = [-9.6516, -9.8073, -10.288, -10.9594, -11.2908].map(lat => point(longitude, lat));
  const layers = {
    TMA: [polygon('TMA-PALMAS-EXERCISE', 'Palmas exercise', diamond(-9.6, -10.95, 0.7))],
    CTR: [polygon('CTR-PALMAS-EXERCISE', 'Palmas exercise', diamond(-10.04, -10.54, 0.25))],
    FIR: [polygon('FIR-EXERCISE', 'FIR exercise', diamond(-9, -12, 2))],
  };
  const result = analyzeRouteAirspaces(route, base, layers);
  const terminal = result.find(area => area.type === 'TMA');
  const control = result.find(area => area.type === 'CTR');
  const region = result.find(area => area.type === 'FIR');
  const fromOrigin = lat => distanceNm(route[0].lat, longitude, lat, longitude);
  assert.equal(terminal.containsBase, true);
  assert.equal(terminal.intervals[0].startsInside, true);
  assert.equal(terminal.intervals[0].endsInside, false);
  close(terminal.insideNm, fromOrigin(-10.95));
  assert.equal(control.intervals.length, 1);
  close(control.intervals[0].start.nm, fromOrigin(-10.04));
  close(control.intervals[0].end.nm, fromOrigin(-10.54));
  assert.equal(region.intervals[0].startsInside, true);
  assert.equal(region.intervals[0].endsInside, true);
  close(region.insideNm, fromOrigin(route.at(-1).lat));
});

// Prefer the example used in the interface. A later published amendment may
// change its designators, permitted direction or connectivity, so fall back
// to another currently published route rather than freezing that amendment.
function currentPublishedRoute() {
  const z84 = parseRoute('MOMDO Z84 LIBEC');
  if (!z84.issues.length && z84.points.length > 1) return z84.points;
  for (const [designator, segments] of Object.entries(airways.airways)) {
    for (const segment of segments) {
      const [start, end] = segment.direction === 'REVERSE' ? [segment.to, segment.from] : [segment.from, segment.to];
      const route = parseRoute(`${start} ${designator} ${end}`);
      if (!route.issues.length && route.points.length > 1) return route.points;
    }
  }
  assert.fail('the offline catalogue must provide at least one connected published airway');
}

const distance = (a, b) => distanceNm(a.lat, a.lon, b.lat, b.lon);

test('the current offline layers give consistent base membership and geometry along a published route', () => {
  const base = lookupNamedPoint('SBPJ');
  const areas = airspacesAtBase(base);
  const layers = { TMA: tma, CTR: ctr, FIR: fir };
  assert.ok(areas.some(area => area.type === 'FIR'));
  assert.ok(areas.every(area => area.containsBase && !area.intervals.length && area.insideNm === 0));

  const points = currentPublishedRoute();
  const result = routeAirspaces(points, base);
  assert.ok(result.length);
  assert.deepEqual(result, analyzeRouteAirspaces(points, base, layers));

  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + distance(points[i - 1], points[i]));
  const total = cumulative.at(-1);
  const tolerance = 1e-5;
  const checkLocation = location => {
    const endIndex = cumulative.findIndex((nm, i) => i > 0 && nm >= location.nm - tolerance);
    assert.ok(endIndex > 0);
    const from = points[endIndex - 1], to = points[endIndex];
    close(distance(from, location) + distance(location, to), distance(from, to), tolerance);
    close(cumulative[endIndex - 1] + distance(from, location), location.nm, tolerance);
  };

  for (const area of [...areas, ...result]) {
    const ids = layers[area.type].features.map(feature => feature.properties.id);
    assert.ok(area.ids.length);
    assert.ok(area.ids.every(id => ids.includes(id)));
    const [[south, west], [north, east]] = area.bounds;
    assert.ok([south, west, north, east].every(Number.isFinite));
    assert.ok(south <= north && west <= east);
  }
  const reverse = routeAirspaces([...points].reverse(), base);
  assert.equal(reverse.length, result.length);
  let previousFirst = -Infinity;
  for (const area of result) {
    assert.equal(area.containsBase, areas.some(baseArea => baseArea.id === area.id && baseArea.type === area.type));
    assert.ok(area.intervals.length);
    assert.ok(area.intervals[0].start.nm >= previousFirst - tolerance);
    previousFirst = area.intervals[0].start.nm;

    const reversedArea = reverse.find(other => other.type === area.type && other.id === area.id);
    assert.ok(reversedArea);
    assert.equal(reversedArea.intervals.length, area.intervals.length);
    let length = 0, previousEnd = -Infinity;
    for (const [index, interval] of area.intervals.entries()) {
      const { start, end, startsInside, endsInside } = interval;
      assert.ok(start.nm >= 0 && end.nm <= total + tolerance && end.nm > start.nm);
      assert.ok(start.nm > previousEnd);
      previousEnd = end.nm;
      length += end.nm - start.nm;
      checkLocation(start);
      checkLocation(end);
      if (startsInside) close(start.nm, 0, tolerance);
      if (endsInside) close(end.nm, total, tolerance);
      const opposite = reversedArea.intervals.at(-index - 1);
      close(opposite.start.nm, total - end.nm, tolerance);
      close(opposite.end.nm, total - start.nm, tolerance);
      assert.equal(opposite.startsInside, endsInside);
      assert.equal(opposite.endsInside, startsInside);
    }
    close(area.insideNm, length, tolerance);
    close(reversedArea.insideNm, area.insideNm, tolerance);
  }
  assert.deepEqual(routeAirspaces([base], base), []);
});
