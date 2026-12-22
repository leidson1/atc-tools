import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeStations } from '../src/lib/route-station.js';
import { distanceNm } from '../src/lib/haversine.js';
import { greatCirclePoints } from '../src/lib/geo-trajectory.js';

const point = (lat, lon) => ({ lat, lon });
const measure = (a, b) => distanceNm(a.lat, a.lon, b.lat, b.lon);
const degreeNm = measure(point(0, 0), point(0, 1));
const close = (actual, expected, tolerance = 1e-8) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected} (tolerance ${tolerance})`);
};

function checkStation(stations, actual, expectedPoint, expectedNm, legIndex) {
  close(measure(actual, expectedPoint), 0);
  close(actual.nm, expectedNm);
  close(actual.remainingNm + actual.nm, stations.totalNm);
  assert.equal(actual.legIndex, legIndex);
}

test('accumulates distances and locates positions along two connected legs', () => {
  const points = [point(0, 0), point(0, 10), point(10, 10)];
  const route = routeStations(points);
  assert.equal(route.offsets[0], 0);
  close(route.offsets[1], 10 * degreeNm);
  close(route.offsets[2], 20 * degreeNm);
  close(route.totalNm, route.offsets[2]);
  checkStation(route, route.at(5 * degreeNm), point(0, 5), 5 * degreeNm, 1);
  checkStation(route, route.at(15 * degreeNm), point(5, 10), 15 * degreeNm, 2);
  checkStation(route, route.at(route.offsets[1]), points[1], route.offsets[1], 1);
  checkStation(route, route.at(-4), points[0], 0, 1);
  checkStation(route, route.at(route.totalNm + 4), points[2], route.totalNm, 2);
});

test('projects onto the finite arc and restricts the calculation to a specified leg', () => {
  const points = [point(0, 0), point(0, 10), point(10, 10)];
  const route = routeStations(points);
  const target = point(3, 5);
  const first = route.nearest(target, 1);
  checkStation(route, first, point(0, 5), 5 * degreeNm, 1);
  close(first.distanceNm, 3 * degreeNm);
  assert.deepEqual(route.nearest(target), first);
  const onSecond = route.nearest(point(5, 10));
  checkStation(route, onSecond, point(5, 10), 15 * degreeNm, 2);
  close(onSecond.distanceNm, 0);
  const restricted = route.nearest(point(5, 10), 1);
  checkStation(route, restricted, points[1], route.offsets[1], 1);
  close(restricted.distanceNm, 5 * degreeNm);
  assert.equal(route.nearest(target, 0), null);
  assert.equal(route.nearest(target, 1.5), null);
  assert.equal(route.nearest(target, 3), null);
});

test('clamps projection to start and end of the short arc rather than its extension', () => {
  const points = [point(0, 0), point(0, 10)];
  const route = routeStations(points);
  const before = route.nearest(point(0, -2));
  checkStation(route, before, points[0], 0, 1);
  close(before.distanceNm, 2 * degreeNm);
  const after = route.nearest(point(0, 12));
  checkStation(route, after, points[1], route.totalNm, 1);
  close(after.distanceNm, 2 * degreeNm);
  // Every point on an equatorial arc is equally close to the north pole.
  const pole = route.nearest(point(90, 0));
  checkStation(route, pole, points[0], 0, 1);
});

test('nearest and at agree on great-circle geometry at high latitude', () => {
  const start = point(60, -60);
  const end = point(60, 60);
  const route = routeStations([start, end]);
  const expected = greatCirclePoints(start.lat, start.lon, end.lat, end.lon, 2)[1];
  assert.ok(expected.lat > 70);
  const mid = route.at(route.totalNm / 2);
  checkStation(route, mid, expected, route.totalNm / 2, 1);
  const nearest = route.nearest(point(90, 0));
  checkStation(route, nearest, expected, route.totalNm / 2, 1);
  close(nearest.distanceNm, measure(point(90, 0), expected));
});

test('handles the date line, exact polar coincidence, and antipodal endpoints', () => {
  const acrossDateLine = routeStations([point(0, 170), point(0, -170)]);
  close(acrossDateLine.totalNm, 20 * degreeNm);
  const nearest = acrossDateLine.nearest(point(1, 180));
  checkStation(acrossDateLine, nearest, point(0, 180), 10 * degreeNm, 1);
  close(nearest.distanceNm, degreeNm);

  const poles = routeStations([point(90, 0), point(90, 90)]);
  assert.equal(poles.totalNm, 0);
  close(poles.nearest(point(90, -30)).distanceNm, 0);

  const antipodes = routeStations([point(0, 0), point(0, 180)]);
  close(antipodes.totalNm, 180 * degreeNm);
  const mid = antipodes.at(antipodes.totalNm / 2);
  checkStation(antipodes, mid, point(90, 0), antipodes.totalNm / 2, 1);
  close(antipodes.nearest(mid).distanceNm, 0);
});

test('resolves a shared vertex or repeated route crossing deterministically', () => {
  const points = [point(0, 0), point(0, 10), point(0, 0)];
  const route = routeStations(points);
  checkStation(route, route.nearest(point(0, 5)), point(0, 5), 5 * degreeNm, 1);
  checkStation(route, route.nearest(point(0, 5), 2), point(0, 5), 15 * degreeNm, 2);
  const shared = route.nearest(points[1]);
  checkStation(route, shared, points[1], route.offsets[1], 1);
  assert.equal(shared.distanceNm, 0);
  checkStation(route, route.nearest(points[1], 2), points[1], route.offsets[1], 2);
});

test('handles zero and one vertex, and coincident consecutive vertices', () => {
  const empty = routeStations([]);
  assert.deepEqual(empty.offsets, []);
  assert.equal(empty.totalNm, 0);
  assert.equal(empty.at(0), null);
  assert.equal(empty.nearest(point(0, 1)), null);
  const single = routeStations([point(0, 0)]);
  assert.deepEqual(single.offsets, [0]);
  assert.deepEqual(single.at(200), { lat: 0, lon: 0, nm: 0, remainingNm: 0, legIndex: null });
  const nearest = single.nearest(point(0, 1));
  checkStation(single, nearest, point(0, 0), 0, null);
  close(nearest.distanceNm, degreeNm);
  assert.equal(single.nearest(point(0, 1), 1), null);
  assert.equal(single.at(NaN), null);

  const duplicate = routeStations([point(0, 0), point(0, 0), point(0, 1), point(0, 1)]);
  assert.deepEqual(duplicate.offsets.slice(0, 2), [0, 0]);
  assert.equal(duplicate.offsets[2], duplicate.offsets[3]);
  close(duplicate.totalNm, degreeNm);
  checkStation(duplicate, duplicate.at(0), point(0, 0), 0, 1);
  checkStation(duplicate, duplicate.at(degreeNm / 2), point(0, 0.5), degreeNm / 2, 2);
  checkStation(duplicate, duplicate.nearest(point(0, 0)), point(0, 0), 0, 1);
  checkStation(duplicate, duplicate.nearest(point(0, 0), 3), point(0, 1), duplicate.totalNm, 3);
});

test('does not invent a route arc across a parser discontinuity', () => {
  const points = [point(0, 0), point(0, 1), { ...point(0, 9), breakBefore: true }, point(0, 10)];
  const route = routeStations(points);
  close(route.totalNm, 2 * degreeNm);
  assert.equal(route.offsets[1], route.offsets[2]);
  assert.equal(route.nearest(point(0, 5), 2), null);
  const nearest = route.nearest(point(0, 5));
  checkStation(route, nearest, points[1], route.offsets[1], 1);
  close(nearest.distanceNm, 4 * degreeNm);
  checkStation(route, route.at(route.offsets[2]), points[1], route.offsets[1], 1);
});

// Historical snapshot of the expanded Z84 example near Palmas. A future AIRAC
// may legitimately change the fixes or positions without changing the geometry.
test('agrees with snapshot Z84 leg distances and the approach near the SBPJ base', () => {
  const points = [
    { id: 'MOMDO', lat: -9.651612, lon: -48.163518 },
    { id: 'NOVOI', lat: -9.807333, lon: -48.211167 },
    { id: 'PMS', lat: -10.288, lon: -48.3585 },
    { id: 'EGDOD', lat: -10.959445, lon: -48.32065 },
    { id: 'LIBEC', lat: -11.290833, lon: -48.299 },
  ];
  const base = { id: 'SBPJ', lat: -10.29, lon: -48.357778 };
  const route = routeStations(points);
  const expected = points.slice(1).reduce((sum, p, i) => sum + measure(points[i], p), 0);
  close(route.totalNm, expected);
  const nearest = route.nearest(base);
  close(nearest.distanceNm, 0.03595122);
  close(nearest.distanceNm, measure(nearest, base));
  close(nearest.nm + nearest.remainingNm, route.totalNm);
  const closestLeg = points[nearest.legIndex];
  assert.equal(closestLeg.id, 'EGDOD');
  const a = points[nearest.legIndex - 1];
  close(measure(a, nearest) + measure(nearest, closestLeg), measure(a, closestLeg));
  assert.deepEqual(nearest, route.nearest(base, nearest.legIndex));
  const station = route.at(nearest.nm);
  checkStation(route, station, nearest, nearest.nm, nearest.legIndex);
});
