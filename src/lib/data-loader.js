import rawAerodromes from '../data/aerodromes.json' with { type: 'json' };
import rawWaypoints from '../data/waypoints.json' with { type: 'json' };
import { createAerodromeCatalog } from './aerodrome-catalog.js';

const aerodromes = createAerodromeCatalog(rawAerodromes);
const waypoints = new Map();

for (const wpt of rawWaypoints) {
  const id = wpt.id.toUpperCase();
  waypoints.set(id, {
    identifier: id,
    point_type: 'WPT',
    name: id,
    lat: wpt.lat,
    lon: wpt.lon,
    info: '',
  });
}

export function getAerodrome(icao) {
  return aerodromes.get(icao.toUpperCase()) || null;
}

export function getWaypoint(id) {
  return waypoints.get(id.toUpperCase()) || null;
}

export function listAerodromes() {
  return Array.from(aerodromes.values());
}

export function searchAerodromes(query, limit = 20) {
  const q = query.toUpperCase();
  const out = [];
  for (const a of aerodromes.values()) {
    if (
      a.icao_code.includes(q) ||
      a.name.toUpperCase().includes(q) ||
      a.city.toUpperCase().includes(q)
    ) {
      out.push({
        icao_code: a.icao_code,
        name: a.name,
        city: a.city,
        state: a.state,
      });
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function getStats() {
  return {
    total_ads: aerodromes.size,
    waypoints: waypoints.size,
  };
}
