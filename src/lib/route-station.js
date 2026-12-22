import { distanceNm } from './haversine.js';

const TO_RAD = Math.PI / 180;
const EARTH_RADIUS_NM = distanceNm(0, 0, 0, 180) / Math.PI;
const ANGLE_EPS = 1e-14;
const DISTANCE_EPS_NM = 1e-9;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = v => Math.hypot(...v);
const unit = v => {
  const size = norm(v);
  return v.map(x => x / size);
};

function vector({ lat, lon }) {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 ||
      !Number.isFinite(lon) || Math.abs(lon) > 180) {
    throw new RangeError('Coordenada inválida.');
  }
  const phi = lat * TO_RAD;
  const lambda = lon * TO_RAD;
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

function coordinate([x, y, z]) {
  return {
    lat: Math.atan2(z, Math.hypot(x, y)) / TO_RAD,
    lon: Math.atan2(y, x) / TO_RAD,
  };
}

function angleBetween(a, b) {
  return Math.atan2(norm(cross(a, b)), dot(a, b));
}

function createLeg(start, end) {
  const normal = cross(start, end);
  const normalSize = norm(normal);
  const alignment = dot(start, end);
  if (normalSize <= ANGLE_EPS && alignment > 0) {
    return { start, length: 0, angle: 0 };
  }
  let angle = Math.atan2(normalSize, alignment);
  let tangent;
  if (normalSize <= ANGLE_EPS) {
    // Exactly antipodal endpoints admit infinitely many semicircles. Choose
    // a stable tangent by projecting a nonparallel Cartesian axis onto the plane.
    const axis = Math.abs(start[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    tangent = unit(cross(cross(start, axis), start));
    angle = Math.PI;
  } else {
    tangent = unit(cross(normal, start));
  }
  return { start, tangent, angle, length: angle * EARTH_RADIUS_NM };
}

function interpolate({ start, tangent }, angle) {
  return start.map((x, i) => x * Math.cos(angle) + tangent[i] * Math.sin(angle));
}

/**
 * Ruler along the route's minor great-circle arcs, in nautical miles.
 * The leg index is the index of its arrival vertex (1..points.length-1).
 * A lone or disconnected vertex can have no leg (null). At a shared vertex,
 * the earliest eligible leg wins, except when explicitly selecting a leg.
 */
export function routeStations(points = []) {
  const coords = points.map(({ lat, lon }) => ({ lat, lon }));
  const vectors = coords.map(vector);
  const legs = new Array(points.length).fill(null);
  const offsets = points.map(() => 0);
  for (let i = 1; i < points.length; i++) {
    // The parser may return isolated pieces when an airway could not be resolved.
    if (!points[i].breakBefore) legs[i] = createLeg(vectors[i - 1], vectors[i]);
    offsets[i] = offsets[i - 1] + (legs[i]?.length ?? 0);
  }
  const totalNm = offsets.at(-1) ?? 0;

  function station(point, nm, legIndex) {
    return { ...point, nm, remainingNm: totalNm - nm, legIndex };
  }

  function vertex(i) {
    const legIndex = legs[i] ? i : legs[i + 1] ? i + 1 : null;
    return station(coords[i], offsets[i], legIndex);
  }

  function onLeg(i, angle) {
    const leg = legs[i];
    if (angle <= 0 || leg.length === 0) return station(coords[i - 1], offsets[i - 1], i);
    if (angle >= leg.angle) return station(coords[i], offsets[i], i);
    return station(coordinate(interpolate(leg, angle)), offsets[i - 1] + angle * EARTH_RADIUS_NM, i);
  }

  function at(nm) {
    if (!coords.length || !Number.isFinite(nm)) return null;
    const clamped = Math.max(0, Math.min(nm, totalNm));
    if (clamped === 0) return vertex(0);
    for (let i = 1; i < legs.length; i++) {
      if (!legs[i] || clamped > offsets[i]) continue;
      // Preserve endpoint coordinates exactly and avoid roundoff on vertex stations.
      return clamped === offsets[i]
        ? station(coords[i], offsets[i], i)
        : onLeg(i, (clamped - offsets[i - 1]) / EARTH_RADIUS_NM);
    }
    return vertex(coords.length - 1);
  }

  function nearest(target, legIndex) {
    if (!coords.length) return null;
    const restricted = legIndex != null;
    if (restricted && (!Number.isInteger(legIndex) || !legs[legIndex])) return null;
    const targetVector = vector(target);
    let best = null;

    function consider(candidate) {
      const separationNm = angleBetween(targetVector, vector(candidate)) * EARTH_RADIUS_NM;
      if (!best || separationNm < best.distanceNm - DISTANCE_EPS_NM) {
        best = { ...candidate, distanceNm: separationNm };
      }
    }

    function considerLeg(i) {
      const leg = legs[i];
      consider(onLeg(i, 0));
      if (leg.length === 0) return;
      // Dot product with p(t)=A*cos(t)+T*sin(t) is maximized at this phase.
      // The maximum belongs to the finite minor arc only when 0 < t < length;
      // otherwise one of the endpoints is the closest point.
      const x = dot(targetVector, leg.start);
      const y = dot(targetVector, leg.tangent);
      if (Math.hypot(x, y) > ANGLE_EPS) {
        const phase = Math.atan2(y, x);
        if (phase > 0 && phase < leg.angle) consider(onLeg(i, phase));
      }
      consider(onLeg(i, leg.angle));
    }

    if (restricted) {
      considerLeg(legIndex);
    } else {
      for (let i = 0; i < coords.length; i++) {
        if (legs[i]) considerLeg(i);
        else consider(vertex(i));
      }
    }
    return best;
  }

  return { totalNm, offsets: [...offsets], nearest, at };
}
