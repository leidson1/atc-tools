#!/usr/bin/env node
// Sync FIR, TMA, and CTR boundaries from the official DECEA GeoAISWEB WFS.

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataRoot as ROOT, reportSyncError, checkedFeatures } from './lib/sync.mjs';
import { assertCurrentAmendments } from './lib/amendments.mjs';
import { fetchWfs } from './lib/decea-fetch.mjs';

const LAYERS = [
  { type: 'fir', layer: 'ICA:fir', path: 'src/fir-boundaries.json' },
  { type: 'tma', layer: 'ICA:TMA', path: 'src/tma-boundaries.json' },
  { type: 'ctr', layer: 'ICA:CTR', path: 'src/ctr-boundaries.json' },
];

function wfsParams(layer) {
  return new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: layer,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
  });
}

function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function formatLimit(value, unit, lower = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  if (lower && n === 0) return 'SFC';
  if (unit === 'FL') return `FL${n}`;
  if (unit === 'FT') return `${n} ft`;
  if (unit === 'M') return `${n} m`;
  return String(n);
}

function featureId(type, props) {
  if (type === 'fir') return props.ident || props.nam || '';
  const name = props.nam || props.ident || type.toUpperCase();
  return `${type.toUpperCase()}-${String(name).toUpperCase()}`;
}

function transformFeature(type, feature) {
  const p = feature.properties || {};
  const name = titleCase(p.nam || p.ident || type.toUpperCase());
  const props = {
    id: featureId(type, p),
    name,
  };

  if (type !== 'fir') {
    props.upper = formatLimit(p.upperlimit, p.uplimituni || p.uomdistver);
    props.lower = formatLimit(p.lowerlimi1, p.lowerlimit, true);
    props.related_fir = p.relatedfir || '';
  }

  return {
    type: 'Feature',
    properties: props,
    geometry: feature.geometry,
  };
}

async function fetchLayer(layer) {
  const { res, base } = await fetchWfs(wfsParams(layer));
  console.log(`  ${layer} via ${new URL(base).host}`);
  if (!res.ok) throw new Error(`${layer} HTTP ${res.status}`);
  const data = await res.json();
  return checkedFeatures(data, layer);
}

async function main() {
  console.log('Sincronizando espacos aereos do GeoAISWEB...');

  const files = [];
  for (const item of LAYERS) {
    const features = await fetchLayer(item.layer);
    assertCurrentAmendments(features.map(f => f.properties?.emenda));
    const out = {
      type: 'FeatureCollection',
      features: features
        .map((feature) => transformFeature(item.type, feature))
        .sort((a, b) => a.properties.id.localeCompare(b.properties.id)),
    };

    files.push({ item, out });
  }

  for (const { item, out } of files) {
    const path = resolve(ROOT, item.path);
    writeFileSync(path, JSON.stringify(out) + '\n');
    console.log(`  ${item.type}: ${out.features.length} poligonos -> ${path}`);
  }

  console.log('Concluido.');
}

main().catch(reportSyncError);
