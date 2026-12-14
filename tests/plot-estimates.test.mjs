import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_AERODROMES } from '../src/lib/defaults.js';
import { distanceNm } from '../src/lib/haversine.js';
import { estimateTrack } from '../src/lib/plot-estimates.js';

const { features } = JSON.parse(readFileSync(new URL('../src/tma-boundaries.json', import.meta.url), 'utf8'));
const { arp_lat: lat, arp_lon: lon } = DEFAULT_AERODROMES.SBPJ;
const reference = { lat, lon };
const fromSouth = {
  pos: { lat: lat - 1.5, lon },
  end: { lat: lat - 1, lon },
  reference,
  features,
};

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} deve estar a ${tolerance} de ${expected}`);
}

test('cruza o polígono de Palmas entre a entrada e a saída, passando sobre o ARP', () => {
  const events = estimateTrack({ ...fromSouth, gs: 120 });
  assert.deepEqual(events.map(({ kind, name }) => [kind, name]), [
    ['entry', 'Palmas'],
    ['overhead', undefined],
    ['exit', 'Palmas'],
  ]);
  near(events[0].nm, 49.972, 0.001);
  near(events[1].nm, 90.061, 0.001);
  near(events[2].nm, 130.116, 0.001);
  near(events[1].point.lat, lat);
  near(events[1].point.lon, lon);
  for (const event of events) near(event.minutes, event.nm / 2);
});

test('ao começar dentro de Palmas, retorna a saída futura e respeita o horizonte', () => {
  const events = estimateTrack({ ...fromSouth, pos: reference, end: { lat: lat + 1, lon } });
  assert.deepEqual(events.map(({ kind, name }) => [kind, name]), [['exit', 'Palmas']]);
  assert.equal(events[0].minutes, null);

  const [entry] = estimateTrack(fromSouth);
  assert.deepEqual(estimateTrack({ ...fromSouth, limitNm: entry.nm }), [entry]);
  assert.deepEqual(estimateTrack({ ...fromSouth, limitNm: entry.nm - 0.01 }), []);
});

test('encontra o través do ARP dos dois lados, à perpendicular da trajetória', () => {
  for (const longitude of [lon - 0.3, lon + 0.3]) {
    const pos = { lat: lat - 1.5, lon: longitude };
    const end = { lat: lat - 1, lon: longitude };
    const [event] = estimateTrack({ pos, end, reference });
    assert.equal(event.kind, 'abeam');
    assert.equal(event.minutes, null);
    near(event.point.lat, lat);
    near(event.point.lon, longitude);
    near(event.nm, distanceNm(pos.lat, pos.lon, lat, pos.lon));
    near(event.offsetNm, 17.722434, 0.000001);
    assert.deepEqual(estimateTrack({ pos, end: { ...pos, lat: lat - 2 }, reference }), []);
  }
});

// Geometria de teste construída em torno do ARP real, com deltas em Mercator.
const RAD = Math.PI / 180;
const originY = Math.asinh(Math.tan(lat * RAD));
const local = (x, y) => ({ lon: lon + x, lat: Math.atan(Math.sinh(originY + y * RAD)) / RAD });
const ring = (points) => points.map(([x, y]) => {
  const point = local(x, y);
  return [point.lon, point.lat];
});
const polygon = (rings) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rings } });
const rectangle = (left, right, bottom, top) =>
  ring([[left, bottom], [right, bottom], [right, top], [left, top], [left, bottom]]);
const eastbound = { pos: local(0, 0), end: local(0.15, 0) };

test('entradas e saídas passam pelos vértices uma vez e uma tangência fica sem evento', () => {
  const crossings = polygon([ring([[1, 0], [2, -0.2], [3, 0], [3, 0], [2, 0.2], [1, 0]])]);
  const tangent = polygon([ring([[0.5, 0], [0.625, -0.2], [0.375, -0.2], [0.5, 0]])]);
  const outside = polygon([rectangle(0.25, 0.5, 0.1, 0.2)]);
  const border = polygon([rectangle(0.25, 0.5, 0, 0.2)]);
  const events = estimateTrack({ ...eastbound, features: [crossings, tangent, outside, border] });
  assert.deepEqual(events.map(({ kind }) => kind), ['entry', 'exit']);
  near(events[0].point.lon, lon + 1);
  near(events[1].point.lon, lon + 3);
});

test('registra o cruzamento no ponto em que o trecho colinear toca o interior', () => {
  const east = 0.8;
  const west = 0.2;
  const area = polygon([ring([[west, 0], [0.4, 0], [0.6, -0.3], [east, 0], [0.9, 0], [0.9, 0.3], [west, 0.3], [west, 0]])]);
  const events = estimateTrack({ ...eastbound, features: [area] });
  assert.deepEqual(events.map(({ kind }) => kind), ['entry', 'exit']);
  near(events[0].point.lon, lon + 0.4);
  near(events[1].point.lon, lon + east);
});

test('alternância dentro e fora considera furos e polígonos separados', () => {
  const feature = {
    type: 'Feature',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [rectangle(0.25, 1.5, -0.2, 0.2), rectangle(0.5, 0.75, -0.1, 0.1)],
        [rectangle(2, 2.5, -0.2, 0.2)],
      ],
    },
  };
  const events = estimateTrack({ ...eastbound, features: [feature] });
  assert.deepEqual(events.map(({ kind }) => kind), ['entry', 'exit', 'entry', 'exit', 'entry', 'exit']);
  for (const [i, x] of [0.25, 0.5, 0.75, 1.5, 2, 2.5].entries()) near(events[i].point.lon, lon + x);
});

test('o mesmo rumo desenhado conserva a estimativa quando a ponta muda de distância', () => {
  const input = { pos: local(0, 0), reference: local(1, 0), features };
  const shorter = estimateTrack({ ...input, end: local(0.1, 0.1) });
  const longer = estimateTrack({ ...input, end: local(0.6, 0.6) });
  assert.deepEqual(shorter.map(({ kind, name }) => [kind, name]), longer.map(({ kind, name }) => [kind, name]));
  for (const [i, event] of shorter.entries()) near(event.nm, longer[i].nm);

  const first = shorter.find(({ kind }) => kind === 'abeam');
  const second = longer.find(({ kind }) => kind === 'abeam');
  assert.ok(first);
  assert.ok(second);
  near(first.nm, second.nm);
  near(first.point.lon, lon + 0.5);
  near(first.point.lat, local(0.5, 0.5).lat);
  near(first.offsetNm, second.offsetNm);
});

test('dados inválidos ou ausentes são ignorados de acordo com seu escopo', () => {
  assert.deepEqual(estimateTrack(), []);
  assert.deepEqual(estimateTrack(null), []);
  assert.deepEqual(estimateTrack({ ...eastbound, end: eastbound.pos }), []);
  assert.deepEqual(estimateTrack({ ...eastbound, pos: { lat: 86, lon }, reference }), []);
  assert.deepEqual(estimateTrack({ ...fromSouth, limitNm: 0 }), []);
  assert.deepEqual(estimateTrack({ ...fromSouth, limitNm: Infinity }), []);

  const invalid = [null, { geometry: null }, polygon([[[lon, 91]]])];
  for (const gs of [null, '120', -1, 0, NaN, Infinity]) {
    const events = estimateTrack({ ...fromSouth, gs, features: invalid });
    assert.deepEqual(events.map(({ kind, minutes }) => [kind, minutes]), [['overhead', null]]);
  }

  const events = estimateTrack({ ...fromSouth, reference: { lat: '10', lon } });
  assert.deepEqual(events.map(({ kind }) => kind), ['entry', 'exit']);
});
