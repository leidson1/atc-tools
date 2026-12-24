import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { AERODROMES_LAYER, AERODROMES_PATH, aerodromesMatch, parseAerodromes } from '../scripts/lib/aerodromes.mjs';
import { AIRWAY_LAYERS, AIRWAYS_PATH, parseAirways } from '../scripts/lib/airways.mjs';

function feature(overrides = {}, geometry = { type: 'Point', coordinates: [-49.5, -10.5] }) {
  return {
    type: 'Feature',
    properties: {
      localidade_id: 'SBXX',
      nome: ' Aerodromo ',
      cidade: ' Cidade ',
      uf: 'TO',
      tipo: 'AD',
      fir: 'SBBS',
      longitude_dec: -48.35650001,
      latitude_dec: -10.29150001,
      elevacao: 236,
      elev_uom: 'M',
      emenda: '2026-11-26Z',
      ...overrides,
    },
    geometry,
  };
}

function collection(features = [feature()], overrides = {}) {
  return {
    type: 'FeatureCollection',
    features,
    totalFeatures: features.length,
    numberMatched: features.length,
    numberReturned: features.length,
    ...overrides,
  };
}

test('normaliza os campos gravados e preserva zero como coordenada ou elevacao validas', () => {
  const data = collection([feature({ localidade_id: ' sbxx ', latitude_dec: '0', elevacao: 0 })]);
  assert.deepEqual(parseAerodromes(data), [{
    icao: 'SBXX',
    name: 'Aerodromo',
    city: 'Cidade',
    uf: 'TO',
    lat: 0,
    lon: -48.3565,
    type: 'AD',
    fir: 'SBBS',
    elevation_ft: 0,
  }]);
  assert.equal(parseAerodromes(collection())[0].elevation_ft, 774);
});

test('usa a geometria valida com propriedades ausentes e mantem elevacao ausente como null', () => {
  const geometry = { type: 'MultiPoint', coordinates: [[-48, -10]] };
  const [item] = parseAerodromes(collection([feature({
    latitude_dec: null,
    longitude_dec: '',
    elevacao: null,
    fir: null,
  }, geometry)]));
  assert.deepEqual([item.lat, item.lon, item.elevation_ft, item.fir], [-10, -48, null, '']);
});

test('rejeita unidade desconhecida e valor de elevacao nao numerico', () => {
  for (const elev_uom of ['FAH', null]) {
    assert.throws(
      () => parseAerodromes(collection([feature({ elev_uom })])),
      /unidade de elevacao invalida/
    );
  }
  for (const elevacao of ['abc', '', [], false, 1e308]) {
    assert.throws(() => parseAerodromes(collection([feature({ elevacao })])), /elevacao invalida/);
  }
  const [feet] = parseAerodromes(collection([feature({ elevacao: '25', elev_uom: 'FT' })]));
  assert.equal(feet.elevation_ft, 25);
  const [unknown] = parseAerodromes(collection([feature({ elevacao: null, elev_uom: null })]));
  assert.equal(unknown.elevation_ft, null);
});

test('compara por ICAO sem depender da ordem de registros ou campos', () => {
  const data = collection([feature(), feature({ localidade_id: 'SBYY' })]);
  const local = parseAerodromes(data).reverse().map((item) => Object.fromEntries(Object.entries(item).reverse()));
  data.features.reverse();
  data.features[0].properties.gid = 37;
  data.features[1].properties.emenda = '2026-12-24Z';
  assert.equal(aerodromesMatch(local, parseAerodromes(data)), true);
  assert.equal(aerodromesMatch([local[0], local[0]], parseAerodromes(data)), false);
  assert.equal(aerodromesMatch(null, parseAerodromes(data)), false);
});

test('detecta cada campo importado com contagem e emenda iguais', () => {
  const local = parseAerodromes(collection());
  const changes = {
    localidade_id: 'SBYY',
    nome: 'Outro aerodromo',
    cidade: 'Outra cidade',
    uf: 'GO',
    latitude_dec: -10.2916,
    longitude_dec: -48.3566,
    tipo: 'HP',
    fir: 'SBAZ',
    elevacao: 255,
    elev_uom: 'FT',
  };
  for (const [field, value] of Object.entries(changes)) {
    const official = parseAerodromes(collection([feature({ [field]: value })]));
    assert.equal(aerodromesMatch(local, official), false, field);
  }
  assert.equal(aerodromesMatch(local, parseAerodromes(collection([feature({ latitude_dec: -10.2915 })]))), true);
});

test('aceita inclusao e remocao quando o GeoAISWEB confirma o total', () => {
  const before = parseAerodromes(collection());
  const after = parseAerodromes(collection([feature(), feature({ localidade_id: 'SBYY' })]));
  assert.equal(aerodromesMatch(before, after), false);
  assert.equal(aerodromesMatch(after, before), false);
});

test('rejeita resposta vazia, truncada ou sem total verificado', () => {
  assert.throws(() => parseAerodromes({ error: 'WFS' }), /sem localidades/);
  assert.throws(() => parseAerodromes(collection([])), /sem localidades/);
  for (const field of ['numberMatched', 'totalFeatures', 'numberReturned']) {
    assert.throws(() => parseAerodromes(collection([feature()], { [field]: 2 })), new RegExp(field));
  }
  assert.throws(
    () => parseAerodromes(collection([feature()], { totalFeatures: null, numberMatched: 'unknown' })),
    /sem total/
  );
  assert.equal(parseAerodromes(collection([feature()], { numberMatched: 'unknown', totalFeatures: '1' })).length, 1);
});

test('rejeita ICAO duplicado mesmo com caixa e espacos diferentes', () => {
  assert.throws(
    () => parseAerodromes(collection([feature(), feature({ localidade_id: ' sbxx ', nome: 'Outro' })])),
    /duplicada: SBXX/
  );
});

test('rejeita registros que seriam descartados por codigo ou coordenadas invalidas', () => {
  assert.throws(() => parseAerodromes(collection([feature({ localidade_id: ' ' })])), /linha 1/);
  for (const bad of [null, '', [], false, 'abc', 91]) {
    assert.throws(
      () => parseAerodromes(collection([feature({ latitude_dec: bad }, null)])),
      /coordenadas validas/
    );
  }
  assert.throws(
    () => parseAerodromes(collection([feature({ longitude_dec: 181 }, { type: 'Point', coordinates: [181, 0] })])),
    /coordenadas validas/
  );
  assert.throws(
    () => parseAerodromes(collection([feature({ longitude_dec: null, latitude_dec: null }, { type: 'Point', coordinates: '12' })])),
    /coordenadas validas/
  );
});

function airwayCollection(high, { direction = 'BOTH', amendment = '2020-01-01Z', ...overrides } = {}) {
  const level = high ? 'UPPER' : 'LOWER';
  const pk = high ? 2 : 1;
  return collection([{
    type: 'Feature', id: `airway.${pk}`,
    geometry: { type: 'LineString', coordinates: [[-48, -9], [-48, -10]] },
    properties: {
      airwayseg_pk: pk, airway_pk: pk, text_designator: high ? 'UZ84' : 'Z84', level,
      sequence: 10, direction, from_fix_ident: 'MOMDO', to_fix_ident: 'NOVOI',
      from_fix_type: 'WAYPOINT', to_fix_type: 'WAYPOINT', initial_true_track: 180,
      emenda: amendment, emenda_futura: null,
    },
  }], {
    crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::4326' } },
    ...overrides,
  });
}

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'atc-aerodromes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'src', 'data'), { recursive: true });
  cpSync(new URL('../scripts/', import.meta.url), join(root, 'scripts'), { recursive: true });

  const localPath = join(root, AERODROMES_PATH);
  writeFileSync(localPath, JSON.stringify(parseAerodromes(collection())) + '\n');
  const airwaysPath = join(root, AIRWAYS_PATH);
  writeFileSync(airwaysPath, JSON.stringify(parseAirways(airwayCollection(false), airwayCollection(true))) + '\n');
  const airwaySourcePath = join(root, 'source-airways.json');
  writeFileSync(airwaySourcePath, JSON.stringify([airwayCollection(false), airwayCollection(true)]));
  const metadataPath = join(root, 'src', 'data', 'metadata.json');
  writeFileSync(metadataPath, JSON.stringify({
    generated_at: '2026-12-23T11:30:00Z',
    layers: {
      [AERODROMES_LAYER]: {
        layer: AERODROMES_LAYER,
        officialCount: 1,
        comparableCount: 1,
        uniqueCount: 1,
        amendment: '2026-11-26Z (1)',
        futureAmendment: '-',
      },
      ...Object.fromEntries(AIRWAY_LAYERS.map(({ layer }) => [layer, {
        layer, officialCount: 1, comparableCount: 1, uniqueCount: null,
        amendment: '2020-01-01Z (1)', futureAmendment: '-',
      }])),
    },
  }));

  const mockPath = join(root, 'mock-fetch.mjs');
  writeFileSync(mockPath, [
    "import { readFileSync } from 'node:fs';",
    'const NativeDate = Date;',
    'globalThis.Date = class extends NativeDate {',
    '  constructor(...args) { super(...(args.length ? args : [process.env.TEST_UTC])); }',
    '  static now() { return NativeDate.parse(process.env.TEST_UTC); }',
    '};',
    "const official = JSON.parse(readFileSync(new URL('./source.json', import.meta.url), 'utf8'));",
    "const airways = JSON.parse(readFileSync(new URL('./source-airways.json', import.meta.url), 'utf8'));",
    'let requests = 0;',
    'globalThis.fetch = async (input) => {',
    '  const url = new URL(input);',
    '  const layer = url.searchParams.get("typeNames");',
    '  if (!layer) return new Response();',
    '  if (layer === "ICA:vw_aerovia_baixa_v2") return Response.json(airways[0]);',
    '  if (layer === "ICA:vw_aerovia_alta_v2") return Response.json(airways[1]);',
    '  if (layer === process.env.EMPTY_LAYER) return Response.json({});',
    '  const one = (ident,geometry) => Response.json({ type:"FeatureCollection", numberMatched:1, features:[{type:"Feature",properties:{ident},geometry}] });',
    '  if (layer === "ICA:waypoint_aisweb") return one("NOVOI", {type:"Point", coordinates:[-48,-10]});',
    '  if (layer !== "ICA:airport_heliport") return one("TEST", {type:"Polygon", coordinates:[[[-48,-10],[-48,-9],[-49,-9],[-48,-10]]]});',
    '  if (++requests > 1) throw new Error("Consulta repetida dos aerodromos");',
    '  return Response.json(official);',
    '};',
  ].join('\n'));

  return {
    utc: '2026-12-23T18:05:00Z',
    localPath,
    airwaysPath,
    metadataPath,
    updateAirways(lower, upper) {
      writeFileSync(airwaySourcePath, JSON.stringify([lower, upper]));
    },
    run(payload, script, ...args) {
      writeFileSync(join(root, 'source.json'), JSON.stringify(payload));
      // A simulação de rede e relógio também acompanha os filhos de sync-all.
      const child = spawnSync(process.execPath, [join(root, 'scripts', script), ...args], {
        cwd: root, encoding: 'utf8', timeout: 20_000,
        env: { ...process.env, ATC_SYNC_ROOT: root, TEST_UTC: this.utc, EMPTY_LAYER: this.emptyLayer || '',
          NODE_OPTIONS: '--import=' + pathToFileURL(mockPath).href },
      });
      if (child.error) throw child.error;
      return child;
    },
  };
}

test('virada UTC preserva a base na vespera, sincroniza na data e volta ao estado sem mudancas', (t) => {
  const fixture = sandbox(t);
  const amendment = '2026-12-24Z';
  fixture.updateAirways(airwayCollection(false, { amendment }), airwayCollection(true, { amendment }));
  const payload = collection([feature({ nome: 'Novo nome', emenda: amendment })]);
  const snapshot = () => [fixture.localPath, fixture.airwaysPath, fixture.metadataPath].map(path => readFileSync(path, 'utf8'));
  const before = snapshot();
  const wait = fixture.run(payload, 'check-data.mjs', '--fail-on-change', '--write-metadata');
  assert.equal(wait.status, 6, wait.stderr + wait.stdout);
  assert.match(wait.stdout, /AGUARDANDO: emenda de 2026-12-24/);
  for (const script of ['sync-airways.mjs', 'sync-aerodromes.mjs', 'sync-all.mjs']) {
    const result = fixture.run(payload, script);
    assert.equal(result.status, 6, result.stderr + result.stdout);
    assert.deepEqual(snapshot(), before);
  }
  fixture.utc = '2026-12-24T00:00:00Z';
  const check = fixture.run(payload, 'check-data.mjs', '--fail-on-change');
  assert.equal(check.status, 2, check.stderr + check.stdout);
  const sync = fixture.run(payload, 'sync-all.mjs');
  assert.equal(sync.status, 0, sync.stderr + sync.stdout);
  assert.equal(JSON.parse(snapshot()[0])[0].name, 'Novo nome');
  assert.equal(JSON.parse(snapshot()[1]).amendment, '2026-12-24');
  assert.equal(JSON.parse(snapshot()[2]).generated_at, '2026-12-24T00:00:00.000Z');
  const verified = fixture.run(payload, 'check-data.mjs', '--fail-on-change');
  assert.equal(verified.status, 0, verified.stderr + verified.stdout);
});

test('uma falha de validacao prevalece sobre a espera de outra camada', (t) => {
  const fixture = sandbox(t);
  const amendment = '2026-12-24Z';
  fixture.updateAirways(airwayCollection(false, { amendment }), airwayCollection(true, { amendment }));
  const check = fixture.run(collection([feature()], { numberMatched: 2 }), 'check-data.mjs', '--fail-on-change');
  assert.equal(check.status, 4, check.stderr + check.stdout);
  assert.match(check.stdout, /resposta incompleta/);
  assert.doesNotMatch(check.stdout, /AGUARDANDO/);
  fixture.emptyLayer = 'ICA:TMA';
  const empty = fixture.run(collection(), 'check-data.mjs', '--fail-on-change');
  assert.equal(empty.status, 4, empty.stderr + empty.stdout);
  assert.match(empty.stdout, /ICA:TMA: camada vazia/);
});

test('a espera nao esconde arquivo local ilegivel ou emenda ja antecipada por engano', (t) => {
  const fixture = sandbox(t);
  const amendment = '2026-12-24Z';
  fixture.updateAirways(airwayCollection(false, { amendment }), airwayCollection(true, { amendment }));
  const local = JSON.parse(readFileSync(fixture.airwaysPath, 'utf8'));
  for (const contents of ['{', JSON.stringify({ ...local, amendment })]) {
    writeFileSync(fixture.airwaysPath, contents);
    const check = fixture.run(collection(), 'check-data.mjs', '--fail-on-change');
    assert.equal(check.status, 4, check.stderr + check.stdout);
    assert.match(check.stdout, /base local/);
    assert.equal(readFileSync(fixture.airwaysPath, 'utf8'), contents);
  }
});

test('se outra camada antecipar a emenda durante a coleta, descarta a atualizacao parcial', (t) => {
  const fixture = sandbox(t);
  const previous = readFileSync(fixture.airwaysPath, 'utf8');
  const metadata = readFileSync(fixture.metadataPath, 'utf8');
  fixture.updateAirways(airwayCollection(false, { direction: 'BACKWARD' }), airwayCollection(true));
  const payload = collection([feature({ emenda: '2026-12-24Z' })]);
  const sync = fixture.run(payload, 'sync-all.mjs');
  assert.equal(sync.status, 6, sync.stderr + sync.stdout);
  assert.match(sync.stdout, /Sincronizando aerodromos/);
  assert.equal(readFileSync(fixture.airwaysPath, 'utf8'), previous);
  assert.equal(readFileSync(fixture.metadataPath, 'utf8'), metadata);
});

test('checagem sinaliza a mudanca e a sincronizacao grava os mesmos registros comparados', (t) => {
  const fixture = sandbox(t);
  const unchanged = fixture.run(collection(), 'check-data.mjs', '--fail-on-change');
  assert.equal(unchanged.status, 0, unchanged.stderr + unchanged.stdout);

  const updated = collection([feature({ nome: 'Novo nome' })]);
  const check = fixture.run(updated, 'check-data.mjs', '--fail-on-change');
  assert.equal(check.status, 2, check.stderr + check.stdout);
  assert.match(check.stdout, /CONTEUDO DIFERENTE/);
  assert.doesNotMatch(check.stdout, /MUDOU/);

  const previousMetadata = readFileSync(fixture.metadataPath, 'utf8');
  const mismatch = fixture.run(updated, 'check-data.mjs', '--write-metadata');
  assert.equal(mismatch.status, 2, mismatch.stderr + mismatch.stdout);
  assert.equal(readFileSync(fixture.metadataPath, 'utf8'), previousMetadata);

  const sync = fixture.run(updated, 'sync-aerodromes.mjs');
  assert.equal(sync.status, 0, sync.stderr + sync.stdout);
  assert.deepEqual(JSON.parse(readFileSync(fixture.localPath, 'utf8')), parseAerodromes(updated));

  const saved = fixture.run(updated, 'check-data.mjs', '--write-metadata');
  assert.equal(saved.status, 0, saved.stderr + saved.stdout);
  assert.match(saved.stdout, /Metadata gravada/);

  const synced = fixture.run(updated, 'check-data.mjs', '--fail-on-change');
  assert.equal(synced.status, 0, synced.stderr + synced.stdout);
});

test('resposta parcial falha na checagem e preserva o arquivo durante sync', (t) => {
  const fixture = sandbox(t);
  const before = readFileSync(fixture.localPath, 'utf8');
  const previousMetadata = readFileSync(fixture.metadataPath, 'utf8');
  const partial = collection([feature()], { numberMatched: 2 });

  const check = fixture.run(partial, 'check-data.mjs', '--fail-on-change', '--write-metadata');
  assert.equal(check.status, 4, check.stderr + check.stdout);
  assert.match(check.stdout, /resposta incompleta/);
  assert.equal(readFileSync(fixture.metadataPath, 'utf8'), previousMetadata);

  const sync = fixture.run(partial, 'sync-aerodromes.mjs');
  assert.equal(sync.status, 1, sync.stderr + sync.stdout);
  assert.match(sync.stderr, /resposta incompleta/);
  assert.equal(readFileSync(fixture.localPath, 'utf8'), before);
});

test('checagem detecta conteudo de aerovia alterado mesmo com total e emenda iguais', (t) => {
  const fixture = sandbox(t);
  const old = readFileSync(fixture.airwaysPath, 'utf8');
  const previousMetadata = readFileSync(fixture.metadataPath, 'utf8');
  fixture.updateAirways(airwayCollection(false, { direction: 'BACKWARD' }), airwayCollection(true));

  const check = fixture.run(collection(), 'check-data.mjs', '--fail-on-change');
  assert.equal(check.status, 2, check.stderr + check.stdout);
  assert.match(check.stdout, /Aerovias \(base offline\): CONTEUDO DIFERENTE/);
  const mismatch = fixture.run(collection(), 'check-data.mjs', '--write-metadata');
  assert.equal(mismatch.status, 2, mismatch.stderr + mismatch.stdout);
  assert.equal(readFileSync(fixture.metadataPath, 'utf8'), previousMetadata);

  const dryRun = fixture.run(collection(), 'sync-airways.mjs', '--check');
  assert.equal(dryRun.status, 2, dryRun.stderr + dryRun.stdout);
  assert.equal(readFileSync(fixture.airwaysPath, 'utf8'), old);
  const sync = fixture.run(collection(), 'sync-airways.mjs');
  assert.equal(sync.status, 0, sync.stderr + sync.stdout);
  assert.equal(JSON.parse(readFileSync(fixture.airwaysPath, 'utf8')).airways.Z84[0].direction, 'REVERSE');

  const verified = fixture.run(collection(), 'sync-airways.mjs', '--check');
  assert.equal(verified.status, 0, verified.stderr + verified.stdout);
  const saved = fixture.run(collection(), 'check-data.mjs', '--write-metadata');
  assert.equal(saved.status, 0, saved.stderr + saved.stdout);
});

test('uma camada parcial de aerovias impede substituir base e metadata integrados', (t) => {
  const fixture = sandbox(t);
  const before = readFileSync(fixture.airwaysPath, 'utf8');
  const previousMetadata = readFileSync(fixture.metadataPath, 'utf8');
  fixture.updateAirways(airwayCollection(false), airwayCollection(true, { numberMatched: 2 }));

  const check = fixture.run(collection(), 'check-data.mjs', '--write-metadata');
  assert.equal(check.status, 4, check.stderr + check.stdout);
  assert.match(check.stdout, /resposta incompleta/);
  assert.equal(readFileSync(fixture.metadataPath, 'utf8'), previousMetadata);
  const sync = fixture.run(collection(), 'sync-airways.mjs');
  assert.equal(sync.status, 1, sync.stderr + sync.stdout);
  assert.match(sync.stderr, /resposta incompleta/);
  assert.equal(readFileSync(fixture.airwaysPath, 'utf8'), before);
});
