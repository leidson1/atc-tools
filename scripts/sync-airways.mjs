#!/usr/bin/env node
// Sync lower and upper airways and their endpoints from DECEA GeoAISWEB.

import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIRWAY_LAYERS, AIRWAY_PAGE_LIMIT, AIRWAYS_PATH, airwaysMatch, assertSafeAirwaysReplacement, parseAirways } from './lib/airways.mjs';
import { fetchWfs } from './lib/decea-fetch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function fetchLayer({ layer }) {
  const params = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: layer,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
    count: String(AIRWAY_PAGE_LIMIT),
  });
  const { res, base } = await fetchWfs(params);
  if (!res.ok) throw new Error(`GeoAISWEB ${layer} HTTP ${res.status}`);
  const collection = await res.json();
  console.log(`  ${layer}: ${collection.features?.length} trechos via ${new URL(base).host}`);
  return collection;
}

async function main() {
  console.log('Sincronizando aerovias do GeoAISWEB...');
  const layers = [];
  for (const item of AIRWAY_LAYERS) layers.push(await fetchLayer(item));
  const airways = parseAirways(...layers);
  const output = resolve(ROOT, AIRWAYS_PATH);
  const previous = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : null;
  assertSafeAirwaysReplacement(previous, airways);

  const count = Object.values(airways.airways).reduce((total, segments) => total + segments.length, 0);
  const summary = `${count} trechos, ${Object.keys(airways.airways).length} aerovias, ${Object.keys(airways.points).length} extremos; emenda ${airways.amendment}`;
  if (process.argv.includes('--check')) {
    if (!airwaysMatch(previous, airways)) {
      console.log(`Dados locais diferentes dos oficiais (${summary}).`);
      process.exitCode = 2;
    } else {
      console.log(`Dados locais conferidos (${summary}).`);
    }
    return;
  }

  // O arquivo publicado permanece intacto ate que as duas camadas tenham
  // passado por todas as validacoes e o novo JSON esteja pronto para troca.
  const temporary = `${output}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(airways) + '\n', { flag: 'wx' });
    renameSync(temporary, output);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
  console.log(`Gravado em ${output}: ${summary}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
