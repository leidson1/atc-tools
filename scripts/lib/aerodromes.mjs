export const AERODROMES_LAYER = 'ICA:airport_heliport';
export const AERODROMES_PATH = 'src/data/aerodromes.json';

function asNumber(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function coordinate(value, limit) {
  const number = asNumber(value);
  return number !== null && Math.abs(number) <= limit ? number : null;
}

function firstPoint(geometry) {
  const coordinates = geometry?.coordinates;
  if (!Array.isArray(coordinates)) return null;
  if (geometry.type === 'Point') return coordinates;
  if (geometry.type === 'MultiPoint' && Array.isArray(coordinates[0])) return coordinates[0];
  return null;
}

function elevationInFeet(properties, icao) {
  const { elevacao, elev_uom } = properties;
  if (elevacao == null && elev_uom == null) return null;
  if (elev_uom !== 'M' && elev_uom !== 'FT') {
    throw invalidResponse(`localidade ${icao} com unidade de elevacao invalida`);
  }
  if (elevacao == null) return null;

  const elevation = asNumber(elevacao);
  const feet = elev_uom === 'M' && elevation !== null ? Math.round(elevation * 3.28084) : elevation;
  if (!Number.isFinite(feet)) throw invalidResponse(`localidade ${icao} com elevacao invalida`);
  return feet;
}

function featureToAerodrome(feature) {
  const properties = feature?.properties;
  if (!properties || typeof properties.localidade_id !== 'string') return null;
  const icao = properties.localidade_id.trim().toUpperCase();
  if (!icao) return null;

  const point = firstPoint(feature.geometry);
  const lon = coordinate(properties.longitude_dec, 180) ?? coordinate(point?.[0], 180);
  const lat = coordinate(properties.latitude_dec, 90) ?? coordinate(point?.[1], 90);
  if (lat === null || lon === null) return null;

  return {
    icao,
    name: String(properties.nome || icao).trim(),
    city: String(properties.cidade || '').trim(),
    uf: String(properties.uf || '').trim(),
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lon: Math.round(lon * 1_000_000) / 1_000_000,
    type: String(properties.tipo || '').trim(),
    fir: String(properties.fir || '').trim(),
    elevation_ft: elevationInFeet(properties, icao),
  };
}

function invalidResponse(detail) {
  return new Error(`GeoAISWEB ${AERODROMES_LAYER}: ${detail}`);
}

export function parseAerodromes(collection) {
  const features = collection?.features;
  if (collection?.type !== 'FeatureCollection' || !Array.isArray(features) || !features.length) {
    throw invalidResponse('resposta sem localidades');
  }

  // Um GetFeature sem paginacao so pode ser usado se trouxer o total encontrado.
  // numberReturned confirma o tamanho da pagina, nao o tamanho da camada.
  const reported = ['numberMatched', 'totalFeatures', 'numberReturned']
    .filter((field) => collection[field] != null && collection[field] !== 'unknown');
  if (!reported.some((field) => field !== 'numberReturned')) {
    throw invalidResponse('resposta sem total de localidades');
  }
  for (const field of reported) {
    if (asNumber(collection[field]) !== features.length) {
      throw invalidResponse(`resposta incompleta: ${field}=${collection[field]}, features=${features.length}`);
    }
  }

  const aerodromes = new Map();
  for (const [index, feature] of features.entries()) {
    const item = featureToAerodrome(feature);
    if (!item) {
      throw invalidResponse(`localidade sem codigo ou coordenadas validas na linha ${index + 1}`);
    }
    if (aerodromes.has(item.icao)) {
      throw invalidResponse(`localidade duplicada: ${item.icao}`);
    }
    aerodromes.set(item.icao, item);
  }

  return Array.from(aerodromes.values()).sort((a, b) => a.icao.localeCompare(b.icao));
}

export function aerodromesMatch(local, official) {
  if (!Array.isArray(local) || local.length !== official.length) return false;
  const localByIcao = new Map(local.map((item) => [item?.icao, item]));
  if (localByIcao.size !== local.length) return false;

  return official.every((item) => {
    const localItem = localByIcao.get(item.icao);
    return Object.entries(item).every(([field, value]) => localItem?.[field] === value);
  });
}
