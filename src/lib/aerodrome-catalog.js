import { DEFAULT_AERODROMES } from './defaults.js';

export function createAerodromeCatalog(officialAerodromes) {
  const aerodromes = new Map();

  // O cadastro fixo só complementa aeródromos presentes na base oficial.
  for (const ad of officialAerodromes) {
    const icao = ad.icao.toUpperCase();
    const local = DEFAULT_AERODROMES[icao];
    aerodromes.set(icao, {
      icao_code: icao,
      name: ad.name || local?.name || icao,
      city: ad.city || local?.city || '',
      state: ad.uf || local?.state || '',
      arp_lat: ad.lat ?? local?.arp_lat,
      arp_lon: ad.lon ?? local?.arp_lon,
      elevation_ft: ad.elevation_ft ?? local?.elevation_ft ?? null,
      magnetic_variation: ad.magnetic_variation ?? local?.magnetic_variation ?? null,
      type: ad.type || 'AD',
      use: ad.use || '',
      operation: ad.operation || '',
      fir: ad.fir || '',
      amendment: ad.amendment || '',
    });
  }

  return aerodromes;
}
