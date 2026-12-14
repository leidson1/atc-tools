import { normalizeBearing, trueBearing } from './bearing.js';
import { distanceNm } from './haversine.js';

const TO_RADIANS = Math.PI / 180;
const HALF_CIRCUMFERENCE_NM = distanceNm(0, 0, 0, 180);
const CIRCUMFERENCE_NM = 2 * HALF_CIRCUMFERENCE_NM;

function validatePoint(point) {
  if (!Number.isFinite(point?.lat) || Math.abs(point.lat) > 90 ||
      !Number.isFinite(point?.lon) || Math.abs(point.lon) > 180) {
    throw new RangeError('Coordenada inválida.');
  }
}

function validateDeclination(decl) {
  if (!Number.isFinite(decl)) throw new RangeError('Declinação inválida.');
}

/** Distância de círculo máximo e rumo magnético inicial, com declinação leste positiva. */
export function measure(a, b, decl) {
  validatePoint(a);
  validatePoint(b);
  validateDeclination(decl);

  const separation = Math.abs(a.lon - b.lon);
  const meridianDifference = Math.min(separation, 360 - separation);
  const atPole = Math.abs(a.lat) === 90;
  const coincident = a.lat === b.lat && (meridianDifference === 0 || atPole);
  const antipodal = a.lat === -b.lat && (meridianDifference === 180 || atPole);
  const distance = distanceNm(a.lat, a.lon, b.lat, b.lon);
  if (coincident || antipodal || distance === 0) {
    throw new RangeError('Os pontos não definem um rumo único.');
  }

  return {
    // A expressão de Haversine pode passar de 1 por arredondamento perto do antípoda.
    nm: Number.isFinite(distance) ? distance : HALF_CIRCUMFERENCE_NM,
    mag: normalizeBearing(trueBearing(a.lat, a.lon, b.lat, b.lon) - (decl % 360)),
  };
}

/** Projeta um rumo magnético em graus e uma distância em NM a partir de a. */
export function destination(a, mag, nm, decl) {
  validatePoint(a);
  validateDeclination(decl);
  if (!Number.isFinite(mag)) throw new RangeError('Rumo inválido.');
  if (!Number.isFinite(nm) || nm < 0) throw new RangeError('Distância inválida.');

  const traveled = nm % CIRCUMFERENCE_NM;
  if (traveled === 0) return { lat: a.lat, lon: a.lon === 180 ? -180 : a.lon };

  const latitude = a.lat * TO_RADIANS;
  const bearing = normalizeBearing((mag % 360) + (decl % 360)) * TO_RADIANS;
  const arc = (traveled / HALF_CIRCUMFERENCE_NM) * Math.PI;
  const north = Math.sin(arc) * Math.cos(bearing);
  const east = Math.sin(arc) * Math.sin(bearing);
  const origin = Math.cos(arc);

  // Componentes do ponto final em um referencial alinhado ao meridiano de a.
  const horizontal = Math.cos(latitude) * origin - Math.sin(latitude) * north;
  const vertical = Math.sin(latitude) * origin + Math.cos(latitude) * north;
  const lon = a.lon + Math.atan2(east, horizontal) / TO_RADIANS;

  return {
    lat: Math.atan2(vertical, Math.hypot(horizontal, east)) / TO_RADIANS,
    lon: lon < -180 || lon >= 180 ? normalizeBearing(lon + 180) - 180 : lon,
  };
}
