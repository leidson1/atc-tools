import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRouteParser, parseRoute } from '../src/lib/route-parser.js';
import { lookupNamedPoint } from '../src/api.js';
import catalogue from '../src/data/airways.json' with { type: 'json' };

function segment(from, to, seq, direction = 'BOTH') {
  return { from, to, seq, direction };
}

const fixture = createRouteParser({
  points: {
    TESTA: { lat: -10, lon: -48 },
    TESTB: { lat: -11, lon: -48 },
    TESTC: { lat: -12, lon: -48 },
    TESTD: { lat: -13, lon: -48 },
  },
  airways: {
    A1: [segment('TESTA', 'TESTB', 10), segment('TESTB', 'TESTC', 30, 'FORWARD'), segment('TESTC', 'TESTD', 40)],
    A2: [segment('TESTA', 'TESTB', 10), segment('TESTC', 'TESTD', 20)],
    A3: [segment('TESTA', 'TESTB', 10, 'FORWARD'), segment('TESTB', 'TESTD', 20, 'FORWARD'),
      segment('TESTA', 'TESTC', 30, 'FORWARD'), segment('TESTC', 'TESTD', 40, 'FORWARD')],
    A4: [segment('TESTA', 'NODATA', 10), segment('NODATA', 'TESTD', 20)],
    A5: [segment('TESTA', 'TESTB', 10, 'REVERSE')],
  },
});

function ids(result) {
  return result.points.map(point => point.id);
}

// Snapshot of the example in Palmas. A later amendment may change its
// waypoints, directions or coordinates without changing parser behaviour.
const z84 = createRouteParser({
  points: {
    MOMDO: { lat: -9.6516, lon: -48.1635 }, NOVOI: { lat: -9.8073, lon: -48.2112 },
    PMS: { lat: -10.288, lon: -48.3585 }, EGDOD: { lat: -10.9594, lon: -48.3206 },
    LIBEC: { lat: -11.2908, lon: -48.299 },
  },
  airways: { Z84: [segment('MOMDO', 'NOVOI', 1), segment('NOVOI', 'PMS', 2),
    segment('PMS', 'EGDOD', 3), segment('EGDOD', 'LIBEC', 4)] },
});

test('every current airway endpoint is also available to the query and heading tools', () => {
  for (const id of Object.keys(catalogue.points)) {
    const reference = lookupNamedPoint(id);
    assert.ok(reference, id);
    const [point] = parseRoute(id).points;
    assert.equal(point?.lat, reference.lat, id);
    assert.equal(point?.lon, reference.lon, id);
  }
});

test('accepts one point or an empty workspace for editing', () => {
  assert.deepEqual(parseRoute('').points, []);
  assert.deepEqual(parseRoute('').issues, []);
  const point = parseRoute('SBPJ');
  assert.deepEqual(point.issues, []);
  assert.deepEqual(ids(point), ['SBPJ']);
  assert.equal(point.points[0].lat, lookupNamedPoint('SBPJ').lat);
});

test('accepts named points and DCT with normalized identifiers and original tokens', () => {
  const result = parseRoute('  sbpj\nDct   momdo   LIBEC ');
  assert.deepEqual(ids(result), ['SBPJ', 'MOMDO', 'LIBEC']);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.points.map(point => point.tokenIndex), [0, 2, 3]);
  assert.deepEqual(result.tokens.map(token => token.text), ['sbpj', 'Dct', 'momdo', 'LIBEC']);
});

test('parses initial cruise information and point speed/level suffixes', () => {
  const result = parseRoute('n0450f350 MOMDO/N0400F330 DCT LIBEC/K0800S1130 IFR');
  assert.deepEqual(ids(result), ['MOMDO', 'LIBEC']);
  assert.deepEqual(result.issues, []);
  assert.equal(result.tokens[0].kind, 'cruise');
  assert.equal(result.tokens[1].speedLevel, 'N0400F330');
  assert.equal(result.tokens[3].speedLevel, 'K0800S1130');
  assert.equal(result.tokens[4].kind, 'rules');
});

test('reports unsupported or misplaced flight plan tokens', () => {
  const suffix = parseRoute('MOMDO/N0450 LIBEC');
  assert.equal(suffix.issues[0].code, 'speed-level-format');
  assert.equal(suffix.issues[0].tokenIndex, 0);
  const misplaced = parseRoute('MOMDO N0450F350 LIBEC');
  assert.equal(misplaced.issues[0].code, 'cruise-position');
  assert.equal(misplaced.points[1].breakBefore, true);
  assert.equal(parseRoute('IFR MOMDO').issues[0].code, 'rules-position');
  assert.equal(parseRoute('MOMDO SID12 LIBEC').issues[0].tokenIndex, 1);
});

test('decodes compact ICAO coordinates with degrees, minutes and seconds', () => {
  const route = parseRoute('10S048W 0030S00030E 101717S0482131W');
  assert.deepEqual(route.issues, []);
  assert.deepEqual(ids(route), ['10S048W', '0030S00030E', '101717S0482131W']);
  assert.equal(route.points[0].lat, -10);
  assert.equal(route.points[0].lon, -48);
  assert.equal(route.points[1].lat, -0.5);
  assert.equal(route.points[1].lon, 0.5);
  assert.ok(Math.abs(route.points[2].lat - -(10 + 17 / 60 + 17 / 3600)) < 1e-10);
  assert.ok(Math.abs(route.points[2].lon - -(48 + 21 / 60 + 31 / 3600)) < 1e-10);
  assert.deepEqual(parseRoute(ids(route).join(' ')).points, route.points);
});

test('rejects out-of-range or malformed compact coordinates', () => {
  for (const coordinate of ['1060S04800W', '1000S04860W', '100060S0480000W', '9100N04800W',
    '9001S04800E', '1000N18001W', '1000S048W', '10100S04800W']) {
    const result = parseRoute(coordinate);
    assert.equal(result.points.length, 0, coordinate);
    assert.equal(result.issues[0].code, 'coordinate-format', coordinate);
  }
});

test('uses custom points with priority, even over a known identifier', () => {
  const custom = { P01: { lat: -9.123456, lon: -48.654321 }, P02: { lat: -9.13, lon: -48.65 },
    SBPJ: { lat: -10.1, lon: -48.1 } };
  const result = parseRoute('p01 DCT P02 SBPJ', { custom });
  assert.deepEqual(ids(result), ['P01', 'P02', 'SBPJ']);
  assert.deepEqual(result.issues, []);
  assert.equal(result.points[0].lon, custom.P01.lon);
  assert.equal(result.points[2].lat, custom.SBPJ.lat);
  assert.equal(parseRoute('P01', { custom: { P01: { lat: 100, lon: 40 } } }).issues[0].code, 'custom-coordinate');
});

test('expands the published Z84 chain and retains the reference navaid', () => {
  const result = z84('MOMDO Z84 LIBEC');
  assert.deepEqual(result.issues, []);
  assert.deepEqual(ids(result), ['MOMDO', 'NOVOI', 'PMS', 'EGDOD', 'LIBEC']);
  assert.deepEqual(result.points.map(point => point.tokenIndex), [0, 1, 1, 1, 2]);
  assert.deepEqual(result.points.map(point => point.via), [undefined, 'Z84', 'Z84', 'Z84', 'Z84']);
  assert.deepEqual(result.points.map(point => point.implicit), [undefined, true, true, true, undefined]);
  assert.deepEqual(result.points[2], { id: 'PMS', lat: -10.288, lon: -48.3585, tokenIndex: 1, via: 'Z84', implicit: true });
  const reverse = z84('LIBEC Z84 MOMDO');
  assert.deepEqual(reverse.issues, []);
  assert.deepEqual(ids(reverse), ids(result).reverse());
});

test('can use explicit or contextual route endpoints without duplicating them', () => {
  const result = z84('N0450F350 MOMDO/N0400F330 Z84 LIBEC', { from: 'momdo', to: 'libec' });
  assert.deepEqual(result.issues, []);
  assert.deepEqual(ids(result), ['MOMDO', 'NOVOI', 'PMS', 'EGDOD', 'LIBEC']);
  assert.equal(result.points[0].tokenIndex, 1);
  assert.equal(result.points.at(-1).tokenIndex, 3);
  assert.equal(result.tokens[1].speedLevel, 'N0400F330');

  const context = z84('Z84', { from: 'MOMDO', to: 'LIBEC' });
  assert.deepEqual(context.issues, []);
  assert.deepEqual(ids(context), ids(result));
  assert.equal(context.points[0].tokenIndex, -1);
  assert.equal(context.points.at(-1).tokenIndex, 1);
  assert.deepEqual(ids(parseRoute('DCT', { from: 'SBPJ', to: 'SBBR' })), ['SBPJ', 'SBBR']);
  assert.deepEqual(ids(parseRoute('', { from: 'SBPJ', to: 'SBPJ' })), ['SBPJ']);
});

test('expands only the permitted direction and tolerates gaps in sequence numbering', () => {
  assert.deepEqual(ids(fixture('TESTA A1 TESTD')), ['TESTA', 'TESTB', 'TESTC', 'TESTD']);
  assert.equal(fixture('TESTA A1 TESTD').issues.length, 0);
  const reverse = fixture('TESTD A1 TESTA');
  assert.equal(reverse.issues[0].code, 'airway-path');
  assert.match(reverse.issues[0].message, /sentido/);
  assert.equal(reverse.points[1].breakBefore, true);
  assert.deepEqual(ids(fixture('TESTB A5 TESTA')), ['TESTB', 'TESTA']);
  assert.equal(fixture('TESTB A5 TESTA').issues.length, 0);
  assert.equal(fixture('TESTA A5 TESTB').issues[0].code, 'airway-path');
});

test('rejects disconnected, ambiguous, or incomplete airway chains', () => {
  for (const name of ['A2', 'A3', 'A4']) {
    const result = fixture(`TESTA ${name} TESTD`);
    assert.equal(result.issues.length, 1, name);
    assert.equal(result.issues[0].tokenIndex, 1);
    assert.deepEqual(ids(result), ['TESTA', 'TESTD']);
    assert.equal(result.points[1].via, undefined);
    assert.equal(result.points[1].breakBefore, true);
  }
  assert.equal(fixture('TESTA A3 TESTB').issues.length, 0);
  assert.equal(fixture('TESTA A1 TESTA').issues[0].code, 'airway-path');
  assert.match(fixture('TESTA A1 SBPJ').issues[0].message, /não pertence/);
  const customEndpoint = fixture('TESTA A1 TESTD', { custom: { TESTA: { lat: -20, lon: -48 } } });
  assert.equal(customEndpoint.issues[0].code, 'airway-path');
});

test('does not draw across missing or unrecognized route tokens', () => {
  const result = parseRoute('SBPJ MISSING Z999 MOMDO DCT LIBEC');
  assert.deepEqual(result.issues.map(issue => issue.tokenIndex), [1, 2]);
  assert.deepEqual(ids(result), ['SBPJ', 'MOMDO', 'LIBEC']);
  assert.equal(result.points[1].breakBefore, true);
  assert.equal(result.points[2].breakBefore, undefined);
  assert.equal(z84('MOMDO Z84').issues[0].code, 'missing-endpoint');
  assert.equal(parseRoute('SBPJ DCT ERRADO SBBR').issues[0].token, 'ERRADO');
  assert.equal(parseRoute('DCT MOMDO').issues[0].code, 'missing-endpoint');
  assert.equal(parseRoute('MOMDO DCT DCT LIBEC').issues.length, 2);
});

test('reports unresolved contextual endpoints with their reserved token indices', () => {
  const result = parseRoute('MOMDO', { from: 'MISSING', to: 'ALSONOTFOUND' });
  assert.deepEqual(result.issues.map(issue => issue.tokenIndex), [-1, 1]);
  assert.deepEqual(ids(result), ['MOMDO']);
});

test('can reserialize expanded points to edit a route directly, preserving its geometry', () => {
  const result = z84('MOMDO Z84 LIBEC');
  const expanded = z84(ids(result).join(' '));
  assert.deepEqual(expanded.issues, []);
  const coordinates = route => route.points.map(({ id, lat, lon }) => ({ id, lat, lon }));
  assert.deepEqual(coordinates(expanded), coordinates(result));
  const inserted = z84(['MOMDO', 'NOVOI', 'P01', 'PMS', 'EGDOD', 'LIBEC'].join(' '), {
    custom: { P01: { lat: -9.95, lon: -48.3 } },
  });
  assert.deepEqual(inserted.issues, []);
  assert.equal(inserted.points[2].id, 'P01');
  assert.equal(inserted.points[3].id, 'PMS');
});
