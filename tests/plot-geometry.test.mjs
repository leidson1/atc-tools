import assert from 'node:assert/strict';
import test from 'node:test';
import { distanceNm } from '../src/lib/haversine.js';
import { declinationForBase, magneticDeclination, formatDeclination } from '../src/lib/magnetic.js';
import { DEFAULT_AERODROMES } from '../src/lib/defaults.js';
import { destination, measure } from '../src/lib/plot-geometry.js';

const origin = { lat: 0, lon: 0 };

test('SBPJ uses the published aerodrome reference and labels negative declination W', () => {
  const sbpj = DEFAULT_AERODROMES.SBPJ;
  approximately(sbpj.arp_lat, -(10 + 17 / 60 + 24 / 3600), 1e-6);
  approximately(sbpj.arp_lon, -(48 + 21 / 60 + 28 / 3600), 1e-6);
  const decl = declinationForBase(sbpj);
  assert.equal(decl, -22);
  assert.equal(formatDeclination(decl), '22° W');
  const arp = { lat: sbpj.arp_lat, lon: sbpj.arp_lon };
  approximately(measure(arp, { lat: arp.lat + 0.25, lon: arp.lon }, decl).mag, 22);
});

test('declination displays direction and provenance without losing zero', () => {
  assert.equal(formatDeclination(0), '0°');
  assert.equal(formatDeclination(3.3), '3.3° E');
  assert.equal(formatDeclination(-20.8, true), '20.8° W (est.)');
});

function approximately(actual, expected, tolerance = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

test('measure returns nautical miles and uses the signed declination', () => {
  const east = { lat: 0, lon: 1 };
  const result = measure(origin, east, -21.5);
  approximately(result.nm, 60.04045715149);
  approximately(result.mag, 111.5);
  assert.equal(measure(origin, east, 90).mag, 0);
  assert.equal(measure(origin, east, 100).mag, 350);
});

test('destination and measurement agree in both hemispheres and across the date line', () => {
  const examples = [
    { a: { lat: -10.2914, lon: -48.3569 }, mag: 315, nm: 24.7, decl: -21.5 },
    { a: { lat: 41, lon: 11 }, mag: 190, nm: 315, decl: 5.2 },
    { a: { lat: 0, lon: 179.5 }, mag: 90, nm: 60, decl: 0 },
  ];

  for (const { a, mag, nm, decl } of examples) {
    const point = destination(a, mag, nm, decl);
    const result = measure(a, point, decl);
    approximately(result.mag, mag);
    approximately(result.nm, nm);
    assert.ok(point.lon >= -180 && point.lon < 180);
  }

  assert.ok(destination({ lat: 0, lon: 179.5 }, 90, 60, 0).lon < -179);
});

test('destination wraps 360 degrees and preserves the point at zero distance', () => {
  const a = { lat: -10.2914, lon: -48.3569 };
  assert.deepEqual(destination(a, 360, 40, -21.5), destination(a, 0, 40, -21.5));
  assert.deepEqual(destination(a, -45, 40, -21.5), destination(a, 315, 40, -21.5));
  assert.deepEqual(destination(a, 360, 0, -21.5), a);
  assert.deepEqual(destination({ lat: 0, lon: 180 }, 0, 0, 0), { lat: 0, lon: -180 });
});

test('destination stays finite to and from the poles', () => {
  const latitude = -82.55;
  const toPole = destination({ lat: latitude, lon: 0 }, 0, distanceNm(latitude, 0, 90, 0), 0);
  approximately(toPole.lat, 90);
  assert.ok(Number.isFinite(toPole.lon));

  const pole = { lat: 90, lon: 0 };
  const fromPole = destination(pole, 30, 60, 0);
  approximately(fromPole.lon, 150);
  const result = measure(pole, fromPole, 0);
  approximately(result.nm, 60);
  approximately(result.mag, 30);
});

test('measurement rejects coincident and antipodal points but works near them', () => {
  assert.throws(() => measure(origin, origin, 0), /rumo/);
  assert.throws(() => measure({ lat: 1, lon: 180 }, { lat: 1, lon: -180 }, 0), /rumo/);
  assert.throws(() => measure({ lat: 90, lon: 0 }, { lat: 90, lon: 90 }, 0), /rumo/);
  assert.throws(() => measure({ lat: -12, lon: -2 }, { lat: 12, lon: 178 }, 0), /rumo/);
  assert.throws(() => measure({ lat: -90, lon: 0 }, { lat: 90, lon: 90 }, 0), /rumo/);

  const nearAntipode = measure({ lat: -12, lon: -2 }, { lat: 12, lon: 177.999999 }, 0);
  approximately(nearAntipode.nm, distanceNm(0, 0, 0, 180), 0.001);
  assert.ok(nearAntipode.mag >= 0 && nearAntipode.mag < 360);
});

test('measurement and projection reject invalid numbers and coordinates', () => {
  const east = { lat: 0, lon: 1 };
  const invalid = [null, { lat: 91, lon: 0 }, { lat: 0, lon: -181 }, { lat: '0', lon: 0 }];
  for (const point of invalid) {
    assert.throws(() => measure(point, east, 0), RangeError);
    assert.throws(() => measure(origin, point, 0), RangeError);
    assert.throws(() => destination(point, 90, 60, 0), RangeError);
  }
  assert.throws(() => measure(origin, east, NaN), RangeError);
  assert.throws(() => destination(origin, Infinity, 60, 0), RangeError);
  assert.throws(() => destination(origin, 90, -1, 0), RangeError);
  assert.throws(() => destination(origin, 90, Infinity, 0), RangeError);
  assert.throws(() => destination(origin, 90, 60, null), RangeError);
});

test('base declination preserves published values including zero and estimates missing values', () => {
  const coordinates = { arp_lat: -10.2914, arp_lon: -48.3569 };
  assert.equal(declinationForBase({ ...coordinates, magnetic_variation: 0 }), 0);
  assert.equal(declinationForBase({ ...coordinates, magnetic_variation: -21.5 }), -21.5);
  assert.equal(
    declinationForBase({ ...coordinates, magnetic_variation: null }),
    magneticDeclination(coordinates.arp_lat, coordinates.arp_lon),
  );
});
