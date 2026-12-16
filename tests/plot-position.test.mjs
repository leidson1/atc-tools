import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AERODROMES } from '../src/lib/defaults.js';
import { declinationForBase } from '../src/lib/magnetic.js';
import { destination, measure } from '../src/lib/plot-geometry.js';
import { projectReport } from '../src/lib/plot-intersection.js';
import { headingEnd, headingOf, reportHistory, updatePosition } from '../src/lib/plot-position.js';

const sbpj = DEFAULT_AERODROMES.SBPJ;
const base = { lat: sbpj.arp_lat, lon: sbpj.arp_lon };
const decl = declinationForBase(sbpj);
const reportPosition = destination(base, 80, 50, decl);
const reportTime = '14:18:22';
const nextTime = '14:25:00';

function assertDirection(mark, declination, heading, length) {
  const result = measure(mark.pos, mark.end, declination);
  const bearingDifference = Math.abs(((result.mag - heading + 540) % 360) - 180);
  assert.ok(bearingDifference < 1e-9);
  assert.ok(Math.abs(result.nm - length) < 1e-9);
}

test('a typed heading at SBPJ radial 080/50 creates a 20 NM segment', () => {
  const mark = { id: 1, pos: base, time: reportTime };
  const updated = updatePosition(mark, {
    pos: reportPosition,
    decl,
    time: nextTime,
    heading: 270,
  });

  const radial = measure(base, updated.pos, decl);
  assert.ok(Math.abs(radial.mag - 80) < 1e-9);
  assert.ok(Math.abs(radial.nm - 50) < 1e-9);
  assertDirection(updated, decl, 270, 20);
  assert.deepEqual(updated.previous, { pos: base, end: null, time: reportTime });
});

test('an off-track report preserves drawn heading and length and updates only the report state', () => {
  const end = Object.freeze(destination(reportPosition, 270, 35, decl));
  const mark = Object.freeze({
    id: 2,
    name: 'AC 02',
    tone: 'gold',
    gs: 182,
    extend: false,
    example: true,
    pos: reportPosition,
    end,
    time: reportTime,
    offset: Object.freeze([12, -4]),
    previous: Object.freeze({ pos: base, end: null, time: '14:02:00' }),
  });
  const pos = destination(reportPosition, 210, 8, decl);
  const updated = updatePosition(mark, { pos, decl, time: nextTime });

  assert.notEqual(updated, mark);
  assertDirection(updated, decl, 270, 35);
  assert.deepEqual(updated, {
    ...mark,
    pos,
    end: updated.end,
    time: nextTime,
    offset: null,
    previous: { pos: reportPosition, end, time: reportTime },
    older: [mark.previous],
    estimated: false,
  });
});

test('mantém três informes por aeronave em ordem de registro mesmo à meia-noite', () => {
  const other = { pos: base, time: '23:59:00' };
  let mark = { ...other, end: destination(base, 0, 20, decl) };
  for (const [i, time] of ['23:59:17', '23:59:37', '00:00:23', '00:00:42'].entries()) {
    mark = updatePosition(mark, { pos: destination(base, 0, i + 1, decl), decl, time, estimated: i === 1 });
  }
  const history = reportHistory(mark);
  assert.deepEqual(history.map(p => p.time), ['00:00:23', '23:59:37', '23:59:17']);
  assert.equal(history[1].estimated, true);
  assert.equal(mark.estimated, false);
  assert.ok(history.every(p => !p.previous && !p.older));
  assert.deepEqual(reportHistory(other), []);
});

test('omitted, undefined, and null headings all preserve magnetic north', () => {
  const pos = { lat: 0, lon: 0 };
  const nextPos = { lat: 0, lon: -1 };
  const mark = { pos, end: destination(pos, 0, 9, 0), time: reportTime };
  assert.equal(headingOf(mark, 0), 0);

  for (const optional of [{}, { heading: undefined }, { heading: null }]) {
    const updated = updatePosition(mark, { pos: nextPos, decl: 0, time: nextTime, ...optional });
    assertDirection(updated, 0, 0, 9);
    assert.equal(headingOf(updated, 0), 0);
  }
});

test('an explicit new heading replaces the drawn length and accepts both 000 and 360', () => {
  const mark = {
    pos: reportPosition,
    end: destination(reportPosition, 270, 35, decl),
    time: reportTime,
  };
  const options = { pos: { ...mark.pos }, decl, time: nextTime };
  const north = updatePosition(mark, { ...options, heading: 0 });
  const threeSixty = updatePosition(mark, { ...options, heading: 360 });

  assertDirection(north, decl, 0, 20);
  assert.deepEqual(north.end, threeSixty.end);
  assert.deepEqual(north.previous, { pos: mark.pos, end: mark.end, time: mark.time });
});

test('an unchanged position without a new heading retains the original endpoint exactly', () => {
  const mark = {
    pos: reportPosition,
    end: { lat: -10.4843574, lon: -47.8269245 },
    time: reportTime,
  };
  const updated = updatePosition(mark, { pos: { ...mark.pos }, decl, time: nextTime });

  assert.equal(updated.end, mark.end);
  assert.equal(updated.previous.end, mark.end);
  assert.equal(updated.time, nextTime);
  assert.equal(updated.previous.time, reportTime);
});

test('reports without a measurable previous heading remain points when no heading is supplied', () => {
  const pos = { lat: 0, lon: 0 };
  const nextPos = { lat: 0, lon: 1 };
  for (const end of [undefined, null, pos, { lat: 0, lon: 180 }]) {
    const mark = { pos, end, time: reportTime };
    assert.equal(headingOf(mark, 0), null);
    const updated = updatePosition(mark, { pos: nextPos, decl: 0, time: nextTime });
    assert.deepEqual(updated.pos, nextPos);
    assert.equal(updated.end, null);
    assert.deepEqual(updated.previous, { pos, end: end ?? null, time: reportTime });
  }
});

test('an explicitly invalid heading is rejected', () => {
  const mark = { pos: reportPosition, time: reportTime };
  for (const heading of [-1, 361, NaN, Infinity, '000']) {
    assert.throws(
      () => updatePosition(mark, { pos: base, decl, time: nextTime, heading }),
      RangeError,
    );
  }
});

test('a heading endpoint rejects invalid coordinates, declination and destinations without a unique direction', () => {
  const pos = { lat: 0, lon: 0 };
  const target = { lat: 7, lon: 8, id: 'FIX' };
  assert.throws(() => headingEnd(pos, -1, 0, target), /Proa inválida/);
  assert.throws(() => headingEnd(pos, 270, 0, { lat: 91, lon: 0 }), /Coordenada inválida/);
  assert.throws(() => headingEnd(pos, 270, NaN, target), /Declinação inválida/);
  assert.throws(() => headingEnd(pos, 270, 0, pos), /rumo único/);
  assert.throws(() => headingEnd(pos, 270, 0, { lat: 0, lon: 180 }), /rumo único/);
});

test('SBPJ 080/50 HDG 270 só estima um cruzamento único e aplica a nova proa depois', () => {
  const mark = { pos: reportPosition, end: destination(reportPosition, 270, 20, decl), time: reportTime };
  assert.throws(() => projectReport(base, mark, decl, { nm: 30 }), /duas interseções/);
  const hit = projectReport(base, mark, decl, { mag: 70 });
  const previousCourse = measure(mark.pos, hit.pos, decl);
  assert.ok(Math.abs(previousCourse.mag - 270) < 1e-8);
  assert.ok(Math.abs(measure(base, hit.pos, decl).mag - 70) < 1e-8);
  assert.equal(hit.nm.toFixed(1), '25.5');

  const estimated = updatePosition(mark, {
    pos: hit.pos, decl, time: nextTime, heading: 90, estimated: true,
  });
  assertDirection(estimated, decl, 90, 20);
  assert.equal(estimated.estimated, true);
  assertDirection(estimated.previous, decl, 270, 20);

  const confirmed = updatePosition(estimated, {
    pos: destination(base, 72, 26, decl), decl, time: '14:26:10',
  });
  assert.equal(confirmed.estimated, false);
  assertDirection(confirmed, decl, 90, 20);
  assert.equal(reportHistory(confirmed)[0].estimated, true);
  assert.equal(reportHistory(confirmed).length, 2);
});
