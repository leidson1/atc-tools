#!/usr/bin/env node
// Sync aerodromes and heliports from the official DECEA GeoAISWEB WFS layer.

import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { dataRoot as ROOT, reportSyncError } from './lib/sync.mjs';
import { assertCurrentAmendments } from './lib/amendments.mjs';
import { AERODROMES_LAYER, AERODROMES_PATH, parseAerodromes } from './lib/aerodromes.mjs';
import { fetchWfs } from './lib/decea-fetch.mjs';

async function main() {
  console.log(`Sincronizando aerodromos/helipontos do GeoAISWEB (${AERODROMES_LAYER})...`);
  const params = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: AERODROMES_LAYER,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
  });
  const { res, base } = await fetchWfs(params);
  console.log(`Servidor WFS: ${new URL(base).host}`);
  if (!res.ok) throw new Error(`GeoAISWEB ${AERODROMES_LAYER} returned HTTP ${res.status}`);

  const data = await res.json();
  const aerodromes = parseAerodromes(data);
  assertCurrentAmendments(data.features.map(f => f.properties?.emenda));
  const outPath = resolve(ROOT, AERODROMES_PATH);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(aerodromes) + '\n');

  const amendments = new Map();
  for (const feature of data.features) {
    const amendment = feature.properties?.emenda;
    if (amendment) amendments.set(amendment, (amendments.get(amendment) || 0) + 1);
  }

  console.log(`Gravado ${aerodromes.length} localidades em ${outPath}`);
  if (amendments.size) {
    console.log(
      `Emendas: ${Array.from(amendments.entries())
        .sort()
        .map(([key, count]) => `${key} (${count})`)
        .join(', ')}`
    );
  }
}

main().catch(reportSyncError);
