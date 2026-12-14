import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateRdl, getAerodromeInfo, lookupPoint, searchAerodrome } from '../src/api.js';
import officialAerodromes from '../src/data/aerodromes.json' with { type: 'json' };
import { createAerodromeCatalog } from '../src/lib/aerodrome-catalog.js';
import { DEFAULT_AERODROMES } from '../src/lib/defaults.js';

test('SBPJ usa as coordenadas oficiais na consulta, busca e cálculo de RDL', async () => {
  const official = officialAerodromes.find((ad) => ad.icao === 'SBPJ');
  const expectedSummary = {
    icao_code: official.icao,
    name: official.name,
    city: official.city,
    state: official.uf,
  };
  const details = await getAerodromeInfo('sbpj');
  assert.equal(details.arp_lat, official.lat);
  assert.equal(details.arp_lon, official.lon);
  assert.equal(details.elevation_ft, official.elevation_ft);
  assert.deepEqual(await searchAerodrome('sbpj'), [expectedSummary]);

  const point = await lookupPoint('SBPJ');
  assert.equal(point.magnetic_variation, -22);
  assert.equal(point.lat, official.lat);
  assert.equal(point.lon, official.lon);

  const rdl = await calculateRdl('SBPJ', official.lat, official.lon);
  assert.equal(rdl.aerodrome_lat, official.lat);
  assert.equal(rdl.aerodrome_lon, official.lon);
  assert.equal(rdl.distance_nm, 0);
  assert.equal(rdl.magnetic_declination, -22);
});

test('os dez cadastros fixos preservam os campos oficiais e completam a declinação', () => {
  const localAerodromes = Object.values(DEFAULT_AERODROMES);
  assert.equal(localAerodromes.length, 10);

  const officialRecords = localAerodromes.map((ad) => ({
    icao: ad.icao_code.toLowerCase(),
    name: 'Nome oficial',
    city: 'Município oficial',
    uf: 'UF',
    lat: -1,
    lon: -2,
    elevation_ft: 100,
    type: 'HP',
    use: 'Público',
    operation: 'VFR',
    fir: 'SBAZ',
    amendment: 'Emenda oficial',
  }));
  const catalog = createAerodromeCatalog(officialRecords);

  for (const local of localAerodromes) {
    assert.deepEqual(catalog.get(local.icao_code), {
      icao_code: local.icao_code,
      name: 'Nome oficial',
      city: 'Município oficial',
      state: 'UF',
      arp_lat: -1,
      arp_lon: -2,
      elevation_ft: 100,
      magnetic_variation: local.magnetic_variation,
      type: 'HP',
      use: 'Público',
      operation: 'VFR',
      fir: 'SBAZ',
      amendment: 'Emenda oficial',
    }, local.icao_code);
  }
});

test('valores oficiais iguais a zero prevalecem no cadastro', () => {
  const catalog = createAerodromeCatalog([
    { icao: 'SBPJ', lat: 0, lon: 0, elevation_ft: 0, magnetic_variation: 0 },
  ]);
  const ad = catalog.get('SBPJ');

  assert.equal(ad.arp_lat, 0);
  assert.equal(ad.arp_lon, 0);
  assert.equal(ad.elevation_ft, 0);
  assert.equal(ad.magnetic_variation, 0);
});

test('o cadastro fixo completa apenas os campos ausentes de um registro oficial', () => {
  const catalog = createAerodromeCatalog([
    { icao: 'SBPJ', name: '', city: 'Município oficial', uf: '', lat: null, elevation_ft: null },
  ]);
  const ad = catalog.get('SBPJ');
  const local = DEFAULT_AERODROMES.SBPJ;

  assert.equal(ad.name, local.name);
  assert.equal(ad.city, 'Município oficial');
  assert.equal(ad.state, local.state);
  assert.equal(ad.arp_lat, local.arp_lat);
  assert.equal(ad.arp_lon, local.arp_lon);
  assert.equal(ad.elevation_ft, local.elevation_ft);
  assert.equal(ad.magnetic_variation, local.magnetic_variation);
});

test('uma atualização que retira um ICAO oficial também o retira do catálogo', () => {
  const removed = { icao: 'SBPJ', name: 'Palmas', lat: -10.29, lon: -48.357778 };
  const retained = { icao: 'SBAA', name: 'Conceição do Araguaia', lat: -8.35, lon: -49.3 };

  assert.equal(createAerodromeCatalog([removed, retained]).has('SBPJ'), true);
  const catalog = createAerodromeCatalog([retained]);

  assert.deepEqual([...catalog.keys()], ['SBAA']);
  assert.equal(catalog.get('SBAA').magnetic_variation, null);
});

test('uma base oficial vazia produz um catálogo vazio', () => {
  assert.equal(createAerodromeCatalog([]).size, 0);
});
