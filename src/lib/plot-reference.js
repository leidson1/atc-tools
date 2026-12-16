import { lookupNamedPoint } from '../api.js';
import { measure } from './plot-geometry.js';
import { magneticDeclination } from './magnetic.js';

// A route and a ruler/trace leg use the same starting point as their reference.
// Resolve it once per vertex, never on every mouse movement. Reported positions
// and heading vectors remain referenced to the selected base.
export function legOrigin(point) {
  const named = typeof point.id === 'string' ? lookupNamedPoint(point.id) : null;
  const match = named && named.lat === point.lat && named.lon === point.lon;
  const decl = point.magnetic_variation ?? (match ? named.magnetic_variation : null);
  return { ...point, legDecl: decl ?? magneticDeclination(point.lat, point.lon), estimatedDecl: decl == null };
}

export function measureLeg(origin, destination) {
  return measure(origin, destination, origin.legDecl);
}

// Use the catalogue coordinates, not the rounded radial/distance in the readout.
export function namedPosition(base, code, decl) {
  const point = lookupNamedPoint(code);
  if (!point) throw new RangeError('Fixo ou aeródromo não encontrado.');
  const pos = { id: point.identifier, lat: point.lat, lon: point.lon };
  if (pos.lat === base.lat && pos.lon === base.lon) {
    throw new RangeError('Escolha uma posição fora do centro da base.');
  }
  return { pos, ...measure(base, pos, decl) };
}

// Keep the catalogue coordinates as the vector endpoint for this report.
export function courseToPoint(pos, code, decl) {
  const point = lookupNamedPoint(code);
  if (!point) throw new RangeError('Destino não encontrado. Confira o código.');
  const target = { lat: point.lat, lon: point.lon, id: point.identifier };
  if (pos.lat === target.lat && pos.lon === target.lon) {
    throw new RangeError('O destino coincide com a posição.');
  }
  const { mag } = measure(pos, target, decl);
  return { dir: mag, courseTo: target.id, target };
}
