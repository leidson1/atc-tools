import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { airwaysMatch, assertSafeAirwaysReplacement, parseAirways } from '../scripts/lib/airways.mjs';
import { UpcomingAmendmentError } from '../scripts/lib/amendments.mjs';

const asOf = '2020-02-01';

function feature({ from = 'MOMDO', to = 'NOVOI', seq = 90, direction = 'BOTH', pk = 1,
  id = 'Z84', level = 'LOWER', amendment = '2020-01-01Z', coordinates = [[-48, -9], [-48, -10]],
  fromType = 'WAYPOINT', toType = 'WAYPOINT', track = 180 } = {}) {
  return {
    type: 'Feature', id: `trecho.${pk}`,
    geometry: { type: 'LineString', coordinates },
    properties: {
      airwayseg_pk: pk, airway_pk: level === 'LOWER' ? 77 : 78, text_designator: id,
      emenda: amendment, emenda_futura: '2020-03-01Z', level, sequence: seq, direction,
      from_fix_ident: from, to_fix_ident: to, from_fix_type: fromType, to_fix_type: toType,
      initial_true_track: track,
    },
  };
}

function collection(features, overrides = {}) {
  return {
    type: 'FeatureCollection', features,
    totalFeatures: features.length, numberMatched: features.length, numberReturned: features.length,
    crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::4326' } },
    ...overrides,
  };
}

function upper(overrides = {}) {
  return feature({ id: 'UZ84', level: 'UPPER', pk: 10, from: 'NOVOI', to: 'PMS', toType: 'VOR',
    coordinates: [[-48, -10], [-48, -11]], ...overrides });
}

function parse(lower = collection([feature()]), high = collection([upper()])) {
  return parseAirways(lower, high, { asOf });
}

test('usa extremos em lon/lat, normaliza sentido e ignora emenda_futura', () => {
  const next = feature({ from: 'NOVOI', to: 'PMS', seq: 110, pk: 2, direction: 'BACKWARD', toType: 'VOR',
    coordinates: [[-48, -10], [-48.01, -10.5], [-48, -11]] });
  const a = parse(collection([next, feature()]), collection([upper({ direction: 'FORWARD' })]));
  assert.equal(a.amendment, '2020-01-01');
  assert.deepEqual(a.points, {
    MOMDO: { lat: -9, lon: -48, type: 'WAYPOINT' },
    NOVOI: { lat: -10, lon: -48, type: 'WAYPOINT' },
    PMS: { lat: -11, lon: -48, type: 'VOR' },
  });
  assert.deepEqual(a.airways.Z84, [
    { from: 'MOMDO', to: 'NOVOI', seq: 90, direction: 'BOTH' },
    { from: 'NOVOI', to: 'PMS', seq: 110, direction: 'REVERSE' },
  ]);
  assert.equal(a.airways.UZ84[0].direction, 'FORWARD');
  assert.ok(airwaysMatch(a, parse(collection([feature(), next]), collection([upper({ direction: 'FORWARD' })]))));
  assert.ok(!airwaysMatch(a, parse(collection([feature(), next]), collection([upper()]))));
});

test('rejeita respostas incompletas, vazias, sem total confirmado ou com CRS inesperado', () => {
  for (const field of ['numberMatched', 'totalFeatures', 'numberReturned']) {
    assert.throws(() => parse(collection([feature()], { [field]: 2 })), /resposta incompleta/);
  }
  assert.throws(() => parse(collection([])), /sem trechos/);
  assert.throws(() => parse(collection([feature()], { totalFeatures: null, numberMatched: 'unknown' })), /sem total/);
  assert.throws(() => parse(collection([feature()], { crs: null })), /EPSG:4326/);
  assert.throws(() => parse(collection([feature()]), collection([upper()], { numberMatched: 2 })), /resposta incompleta/);
});

test('aguarda somente a emenda integra de amanha e aceita o mesmo pacote na data UTC', () => {
  const amendment = '2020-02-02Z';
  const low = collection([feature({ amendment })]);
  const high = collection([upper({ amendment })]);
  assert.throws(() => parse(low, high), UpcomingAmendmentError);
  assert.equal(parseAirways(low, high, { asOf: '2020-02-02' }).amendment, '2020-02-02');
  assert.throws(() => parse(low, collection([upper({ amendment })], { numberMatched: 2 })), /incompleta/);
  assert.throws(() => parse(low, collection([upper({ amendment, track: 0 })])), /rumo verdadeiro/);
  assert.throws(() => parse(low), /emendas vigentes diferentes/);
});

test('rejeita emenda distante, mista ou invalida', () => {
  const amendment = '2020-03-01Z';
  assert.throws(() => parse(collection([feature({ amendment })]), collection([upper({ amendment })])), /fora da janela/);
  assert.throws(() => parse(collection([feature()]), collection([upper({ amendment: '2020-01-02Z' })])), /emendas vigentes diferentes/);
  assert.throws(() => parse(collection([feature({ amendment: '2020-02-30Z' })])), /emenda invalida/);
});

test('integra trechos de alta e baixa pela mesma chave oficial sem criar ligacoes', () => {
  // Como na UZ44 de 24/12/2026, o trecho central vem na camada inferior.
  const first = feature({ id: 'UZ44', level: 'UPPER', pk: 10, seq: 60, from: 'ILMAB', to: 'ILPED' });
  const middle = feature({ id: 'UZ44', pk: 11, seq: 70, from: 'ILPED', to: 'NISTU',
    coordinates: [[-48, -10], [-48, -11]] });
  const last = feature({ id: 'UZ44', level: 'UPPER', pk: 12, seq: 80, from: 'NISTU', to: 'ADA',
    coordinates: [[-48, -11], [-48, -12]] });
  const high = collection([last, first]);
  const low = collection([middle]);
  assert.throws(() => parse(low, high), /designador ambiguo/);
  middle.properties.airway_pk = first.properties.airway_pk;
  const segments = parse(low, high).airways.UZ44;
  assert.deepEqual(segments.map(s => [s.from, s.to]), [['ILMAB', 'ILPED'], ['ILPED', 'NISTU'], ['NISTU', 'ADA']]);
  middle.properties.level = 'UPPER';
  assert.throws(() => parse(low, high), /camada invalida/);
  middle.properties.level = 'LOWER';
  middle.properties.to_fix_ident = 'OTHER';
  assert.throws(() => parse(low, high), /cadeia interrompida/);
});

test('rejeita extremos geograficamente ambiguos ou tipos divergentes', () => {
  assert.throws(() => parse(collection([feature()]), collection([upper({ coordinates: [[-48.01, -10], [-48, -11]] })])), /extremo ambiguo: NOVOI/);
  assert.throws(() => parse(collection([feature()]), collection([upper({ fromType: 'VOR' })])), /extremo ambiguo: NOVOI/);
  assert.throws(() => parse(collection([feature({ coordinates: [[-48, -10], [-48, -9]] })])), /rumo verdadeiro/);
});

test('rejeita duplicatas e geometrias que nao representam uma cadeia de aerovia', () => {
  assert.throws(() => parse(collection([feature(), feature()])), /trecho duplicado/);
  assert.throws(() => parse(collection([feature(), feature({ pk: 2 })])), /sequencia duplicada/);
  assert.throws(() => parse(collection([feature(), feature({ pk: 2, seq: 100, from: 'SITUM', to: 'EGDOD' })])), /cadeia interrompida/);
  assert.throws(() => parse(collection([feature({ direction: 'INVALID' })])), /direcao/);
});

test('a sincronizacao protege a emenda local e recusa perdas dentro da mesma emenda', () => {
  const old = parse();
  assert.doesNotThrow(() => assertSafeAirwaysReplacement(old, old));
  assert.throws(() => assertSafeAirwaysReplacement(old, { ...old, amendment: '2019-12-01' }), /anterior/);
  assert.throws(() => assertSafeAirwaysReplacement(old, { ...old, airways: { Z84: old.airways.Z84 } }), /reducao de trechos/);
});

test('a base offline tem cadeias ordenadas e extremos de todos os trechos', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/airways.json', import.meta.url), 'utf8'));
  const references = new Set();
  for (const segments of Object.values(data.airways)) {
    for (const [index, segment] of segments.entries()) {
      const previous = segments[index - 1];
      if (previous) {
        assert.equal(previous.to, segment.from);
        assert.ok(previous.seq < segment.seq);
      }
      assert.ok(['BOTH', 'FORWARD', 'REVERSE'].includes(segment.direction));
      for (const name of [segment.from, segment.to]) {
        const point = data.points[name];
        assert.ok(Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90, name);
        assert.ok(Number.isFinite(point?.lon) && Math.abs(point.lon) <= 180, name);
        references.add(name);
      }
    }
  }
  assert.equal(references.size, Object.keys(data.points).length);

  // Contagens e traçado conferidos para esta emenda específica. A fonte
  // oficial poderá alterar esses números em emendas posteriores.
  if (data.amendment === '2026-11-26') {
    assert.equal(Object.keys(data.points).length, 2289);
    assert.equal(Object.keys(data.airways).length, 264);
    assert.equal(Object.values(data.airways).flat().length, 3979);
    assert.deepEqual(data.airways.Z84.filter((segment) => segment.seq >= 90 && segment.seq <= 120), [
      { from: 'MOMDO', to: 'NOVOI', seq: 90, direction: 'BOTH' },
      { from: 'NOVOI', to: 'PMS', seq: 100, direction: 'BOTH' },
      { from: 'PMS', to: 'EGDOD', seq: 110, direction: 'BOTH' },
      { from: 'EGDOD', to: 'LIBEC', seq: 120, direction: 'BOTH' },
    ]);
    assert.deepEqual(data.points.PMS, { lat: -10.288, lon: -48.3585, type: 'VOR' });
    assert.deepEqual(data.points.LIBEC, { lat: -11.2908, lon: -48.299, type: 'WAYPOINT' });
  }
});
