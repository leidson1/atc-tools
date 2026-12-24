import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import { amendmentDate, assertCurrentAmendments } from './amendments.mjs';

export const AIRWAYS_PATH = 'src/data/airways.json';
export const AIRWAY_LAYERS = [
  { layer: 'ICA:vw_aerovia_baixa_v2', level: 'LOWER' },
  { layer: 'ICA:vw_aerovia_alta_v2', level: 'UPPER' },
];
export const AIRWAY_PAGE_LIMIT = 5000;

const DIRECTIONS = new Map([
  ['BOTH', 'BOTH'],
  ['FORWARD', 'FORWARD'],
  ['BACKWARD', 'REVERSE'],
]);
const POINT_TYPES = new Set(['WAYPOINT', 'VOR', 'DVOR', 'NDB']);
const POINT_ID = /^[A-Z0-9]{2,5}$/;
const AIRWAY_ID = /^[A-Z][A-Z0-9]{1,7}$/;

function invalid(detail) {
  return new Error(`GeoAISWEB aerovias: ${detail}`);
}

function collectionFeatures(collection, layer) {
  const features = collection?.features;
  if (collection?.type !== 'FeatureCollection' || !Array.isArray(features) || !features.length) {
    throw invalid(`${layer}: resposta sem trechos`);
  }

  const reported = ['numberMatched', 'totalFeatures', 'numberReturned']
    .filter((field) => collection[field] != null && collection[field] !== 'unknown');
  if (!reported.some((field) => field !== 'numberReturned')) {
    throw invalid(`${layer}: resposta sem total de trechos`);
  }
  for (const field of reported) {
    const value = collection[field];
    const validCount = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value));
    if (!validCount || Number(value) !== features.length) {
      throw invalid(`${layer}: resposta incompleta (${field}=${collection[field]}, features=${features.length})`);
    }
  }
  if (features.length >= AIRWAY_PAGE_LIMIT) {
    throw invalid(`${layer}: resposta atingiu o limite de ${AIRWAY_PAGE_LIMIT} trechos`);
  }
  if (collection.crs?.properties?.name !== 'urn:ogc:def:crs:EPSG::4326') {
    throw invalid(`${layer}: sistema de coordenadas diferente de EPSG:4326`);
  }
  return features;
}

function coordinate(geometry, identifier) {
  if (!Array.isArray(geometry) || geometry.length < 2) {
    throw invalid(`${identifier}: coordenadas ausentes`);
  }
  const [lon, lat] = geometry;
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
    throw invalid(`${identifier}: coordenadas invalidas`);
  }
  return { lat, lon };
}

function bearing(from, to) {
  const rad = Math.PI / 180;
  const firstLat = from.lat * rad;
  const lastLat = to.lat * rad;
  const deltaLon = (to.lon - from.lon) * rad;
  const y = Math.sin(deltaLon) * Math.cos(lastLat);
  const x = Math.cos(firstLat) * Math.sin(lastLat) - Math.sin(firstLat) * Math.cos(lastLat) * Math.cos(deltaLon);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

function pointFor(points, id, type, position) {
  if (typeof id !== 'string' || !POINT_ID.test(id) || !POINT_TYPES.has(type)) {
    throw invalid(`extremo invalido: ${id} (${type})`);
  }
  const point = { ...position, type };
  const previous = points.get(id);
  if (previous && !isDeepStrictEqual(previous, point)) {
    throw invalid(`extremo ambiguo: ${id} (${JSON.stringify(previous)} / ${JSON.stringify(point)})`);
  }
  points.set(id, point);
}

function segmentFromFeature(feature, points) {
  const p = feature?.properties;
  const coordinates = feature?.geometry?.coordinates;
  if (!p || feature.type !== 'Feature' || feature.geometry?.type !== 'LineString'
    || !Array.isArray(coordinates) || coordinates.length < 2) {
    throw invalid(`${feature?.id}: geometria de trecho invalida`);
  }

  const { from_fix_ident: from, to_fix_ident: to, sequence: seq } = p;
  const direction = DIRECTIONS.get(p.direction);
  if (!Number.isSafeInteger(seq) || seq <= 0 || !direction || from === to) {
    throw invalid(`${feature.id}: sequencia, direcao ou extremos invalidos`);
  }

  const first = coordinate(coordinates[0], from);
  const last = coordinate(coordinates.at(-1), to);
  const track = p.initial_true_track;
  const difference = Math.abs((bearing(first, last) - track + 540) % 360 - 180);
  // O sentido da geometria deve coincidir com o rumo verdadeiro de from_fix
  // para to_fix. A margem so verifica orientacao, nao a precisao do rumo.
  if (isDeepStrictEqual(first, last) || !Number.isFinite(track)
    || track < 0 || track > 360 || difference > 45) {
    throw invalid(`${feature.id}: geometria incompativel com o rumo verdadeiro inicial`);
  }

  pointFor(points, from, p.from_fix_type, first);
  pointFor(points, to, p.to_fix_type, last);
  return { from, to, seq, direction };
}

function sortedObject(entries) {
  return Object.fromEntries([...entries].sort(([a], [b]) => a.localeCompare(b)));
}

// Cada aerovia e indexada por designador, e cada extremo tem uma unica
// localizacao. Uma mudanca da fonte que torne isso ambiguo requer revisao.
export function parseAirways(lower, upper, { asOf = new Date().toISOString().slice(0, 10) } = {}) {
  const points = new Map();
  const airways = new Map();
  const officialSegmentIds = new Set();
  let amendment;

  for (const [index, collection] of [lower, upper].entries()) {
    const { layer, level } = AIRWAY_LAYERS[index];
    for (const feature of collectionFeatures(collection, layer)) {
      const p = feature?.properties;
      const date = amendmentDate(p?.emenda);
      const id = p.text_designator;
      if (amendment && amendment !== date) throw invalid('camadas com emendas vigentes diferentes');
      amendment = date;
      if (p.level !== level || typeof id !== 'string' || !AIRWAY_ID.test(id)
        || !Number.isSafeInteger(p.airway_pk) || !Number.isSafeInteger(p.airwayseg_pk)) {
        throw invalid(`${feature.id}: aerovia ou camada invalida`);
      }
      if (officialSegmentIds.has(p.airwayseg_pk)) throw invalid(`trecho duplicado: ${p.airwayseg_pk}`);
      officialSegmentIds.add(p.airwayseg_pk);

      // A camada pertence ao trecho. A mesma aerovia pode aparecer nas
      // duas consultas (UZ44, UM654 e UN741 em 24/12/2026). Só agrupamos
      // pelo mesmo designador + chave oficial, sem inferir ligações.
      if (!airways.has(id)) airways.set(id, { pk: p.airway_pk, segments: [] });
      const airway = airways.get(id);
      if (airway.pk !== p.airway_pk) {
        throw invalid(`designador ambiguo: ${id}`);
      }
      airway.segments.push(segmentFromFeature(feature, points));
    }
  }

  const segmentsByAirway = new Map();
  for (const [id, { segments }] of airways) {
    segments.sort((a, b) => a.seq - b.seq);
    for (const [index, segment] of segments.entries()) {
      const previous = segments[index - 1];
      if (previous?.seq === segment.seq) throw invalid(`${id}: sequencia duplicada ${segment.seq}`);
      // A fonte pode omitir numeros intermediarios na sequencia. O que
      // importa e que os segmentos recebidos compartilhem o extremo.
      if (previous && previous.to !== segment.from) {
        throw invalid(`${id}: cadeia interrompida entre ${previous.to} e ${segment.from}`);
      }
    }
    segmentsByAirway.set(id, segments);
  }

  // Uma data de amanhã só representa espera depois de validar as duas
  // camadas por inteiro, inclusive emenda única e continuidade dos trechos.
  assertCurrentAmendments([amendment], asOf);
  return { amendment, points: sortedObject(points), airways: sortedObject(segmentsByAirway) };
}

export function airwaysMatch(local, official) {
  return isDeepStrictEqual(local, official);
}

export function readLocalAirways(path, asOf = new Date().toISOString().slice(0, 10)) {
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('GeoAISWEB: nao foi possivel ler a base local de aerovias', { cause: error });
  }
  if (!Object.keys(data?.points ?? {}).length || !Object.keys(data?.airways ?? {}).length
      || Object.values(data.airways).some(segments => !Array.isArray(segments) || !segments.length)) {
    throw invalid('base local de aerovias invalida');
  }
  if (amendmentDate(data.amendment) > asOf) throw invalid('base local com emenda futura');
  return data;
}

export function assertSafeAirwaysReplacement(previous, candidate) {
  if (!previous) return;
  const oldDate = amendmentDate(previous.amendment);
  if (candidate.amendment < oldDate) {
    throw invalid(`emenda recebida ${candidate.amendment} anterior a local ${oldDate}`);
  }

  // Para uma mesma emenda, perder trechos ja incorporados contradiz a base
  // conhecida, mesmo quando o servidor informa contagens menores coerentes.
  if (candidate.amendment === oldDate) {
    for (const [id, segments] of Object.entries(previous.airways)) {
      if ((candidate.airways[id]?.length ?? 0) < segments.length) {
        throw invalid(`${id}: reducao de trechos dentro da mesma emenda`);
      }
    }
  }
}
