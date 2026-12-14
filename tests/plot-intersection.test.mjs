import assert from 'node:assert/strict';
import test from 'node:test';
import { distanceNm } from '../src/lib/haversine.js';
import { destination, measure } from '../src/lib/plot-geometry.js';
import { projectReport } from '../src/lib/plot-intersection.js';

const origin = Object.freeze({ lat: 0, lon: 0 });

function makeMark(pos, heading, decl = 0) {
  return Object.freeze({ pos, end: destination(pos, heading, 20, decl) });
}

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, 'Expected ' + expected + ', got ' + actual);
}

function nearPoint(actual, expected) {
  near(distanceNm(actual.lat, actual.lon, expected.lat, expected.lon), 0);
}

test('intersects a magnetic radial at its future crossing using the project declination', () => {
  const decl = -22;
  const base = { lat: -10.2914, lon: -48.3569 };
  const expected = destination(base, 80, 50, decl);
  const previous = destination(expected, 142, 18, decl);
  const heading = measure(previous, expected, decl).mag;

  const report = projectReport(base, makeMark(previous, heading, decl), decl, { mag: 80, nm: null });

  nearPoint(report.pos, expected);
  assert.equal(report.mag, 80);
  near(report.nm, 50);
  near(report.alongNm, 18);
});

test('accepts both 000° and 360° and includes the two radial range limits', () => {
  for (const range of [0.01, 1000]) {
    const expected = destination(origin, 0, range, 0);
    const previous = destination(expected, 90, 25, 0);
    const mark = makeMark(previous, measure(previous, expected, 0).mag);

    const north = projectReport(origin, mark, 0, { mag: 0 });
    const fullTurn = projectReport(origin, mark, 0, { mag: 360 });

    assert.deepEqual(north, fullTurn);
    assert.equal(north.mag, 0);
    nearPoint(north.pos, expected);
    near(north.nm, range);
  }
});

test('uses the radial from the base rather than its reciprocal', () => {
  const mark = makeMark({ lat: -1, lon: -1 }, 0);
  assert.throws(() => projectReport(origin, mark, 0, { mag: 90 }), /fora de 0,01 a 1000 NM/);
  nearPoint(projectReport(origin, mark, 0, { mag: 270 }).pos, { lat: 0, lon: -1 });
});

test('rejects a radial that is collinear, behind, or at the current position', () => {
  assert.throws(
    () => projectReport(origin, makeMark(origin, 90), 0, { mag: 90 }),
    /colineares/,
  );
  assert.throws(
    () => projectReport(origin, makeMark({ lat: 1, lon: 1 }, 0), 0, { mag: 90 }),
    /à frente/,
  );
  assert.throws(
    () => projectReport(origin, makeMark({ lat: 0, lon: 1 }, 0), 0, { mag: 90 }),
    /à frente/,
  );
});

test('rejects a radial crossing beyond the distance range', () => {
  for (const nm of [0, 0.005, 1001]) {
    const crossing = destination(origin, 90, nm, 0);
    const mark = makeMark({ lat: -1, lon: crossing.lon }, 0);
    assert.throws(() => projectReport(origin, mark, 0, { mag: 90 }), /fora de 0,01 a 1000 NM/);
  }
});

test('returns the unique future distance crossing at both limits', () => {
  const mark = makeMark(origin, 90);
  for (const nm of [0.01, 1000]) {
    const report = projectReport(origin, mark, 0, { mag: undefined, nm });
    nearPoint(report.pos, destination(origin, 90, nm, 0));
    near(report.mag, 90);
    assert.equal(report.nm, nm);
    near(report.alongNm, nm);
  }
});

test('excludes the current position when the circle still has a future crossing', () => {
  const start = destination(origin, 270, 20, 0);
  const report = projectReport(origin, makeMark(start, 90), 0, { nm: 20 });
  nearPoint(report.pos, destination(origin, 90, 20, 0));
  near(report.alongNm, 40);
  assert.throws(
    () => projectReport(origin, makeMark(start, 270), 0, { nm: 20 }),
    /à frente/,
  );
});

test('rejects a circle with two distinct future crossings', () => {
  const mark = makeMark({ lat: 0, lon: -1 }, 90);
  assert.throws(() => projectReport(origin, mark, 0, { nm: 20 }), /duas interseções/);
  assert.throws(() => projectReport(origin, mark, 0, { nm: 0.01 }), /duas interseções/);
});

test('accepts a future tangency and rejects circles with no future crossing', () => {
  const base = destination(origin, 0, 20, 0);
  const mark = makeMark({ lat: 0, lon: -1 }, 90);

  const tangent = projectReport(base, mark, 0, { nm: 20 });

  nearPoint(tangent.pos, origin);
  near(tangent.mag, 180);
  near(tangent.alongNm, distanceNm(0, -1, 0, 0));
  assert.throws(() => projectReport(base, mark, 0, { nm: 19 }), /à frente/);
  assert.throws(
    () => projectReport(origin, makeMark({ lat: 0, lon: 1 }, 90), 0, { nm: 20 }),
    /à frente/,
  );
});

test('uses spherical geometry across the date line', () => {
  const base = { lat: 15, lon: 179.9 };
  const mark = makeMark(base, 90);
  const report = projectReport(base, mark, 0, { nm: 50 });

  assert.ok(report.pos.lon < -179);
  nearPoint(report.pos, destination(base, 90, 50, 0));
});

test('rejects an exactly antipodal crossing and does not project a second lap', () => {
  const mark = makeMark({ lat: 0, lon: 179 }, 90);
  const base = { lat: 1, lon: -1 };
  assert.throws(
    () => projectReport(base, mark, 0, { mag: 180 }),
    /à frente/,
  );
});

test('requires exactly one valid numeric measurement and a valid previous heading', () => {
  const mark = makeMark(origin, 90);
  for (const input of [undefined, null, {}, { nm: null }, { mag: 0, nm: 10 }]) {
    assert.throws(() => projectReport(origin, mark, 0, input), /apenas a radial ou a distância/);
  }
  for (const mag of [-1, 361, NaN, Infinity, '000']) {
    assert.throws(() => projectReport(origin, mark, 0, { mag }), /Informe uma radial/);
  }
  for (const nm of [0, 0.009, 1000.01, NaN, Infinity, '10']) {
    assert.throws(() => projectReport(origin, mark, 0, { nm }), /Informe uma distância/);
  }
  for (const end of [undefined, origin, { lat: 0, lon: 180 }]) {
    assert.throws(() => projectReport(origin, { pos: origin, end }, 0, { nm: 20 }), /proa definida/);
  }

  assert.throws(() => projectReport({ lat: 91, lon: 0 }, mark, 0, { nm: 20 }), /Coordenada inválida/);
  assert.throws(() => projectReport(origin, { ...mark, pos: null }, 0, { nm: 20 }), /Coordenada inválida/);
  assert.throws(() => projectReport(origin, mark, NaN, { nm: 20 }), /Declinação inválida/);
});
