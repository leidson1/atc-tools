import { normalizeBearing } from './bearing.js';
import { distanceNm } from './haversine.js';
import { destination, measure } from './plot-geometry.js';
import { headingOf } from './plot-position.js';

const TO_RADIANS = Math.PI / 180;
const NM_PER_RADIAN = distanceNm(0, 0, 0, 180) / Math.PI;
const ANGLE_TOLERANCE = 1e-12;
const DISTANCE_TOLERANCE_NM = ANGLE_TOLERANCE * NM_PER_RADIAN;
const MIN_DISTANCE_NM = 0.01;
const MAX_DISTANCE_NM = 1000;

function unitVector({ lat, lon }) {
  const latitude = lat * TO_RADIANS;
  const longitude = lon * TO_RADIANS;
  return [
    Math.cos(latitude) * Math.cos(longitude),
    Math.cos(latitude) * Math.sin(longitude),
    Math.sin(latitude),
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function courseFrom(pos, heading, decl) {
  const start = unitVector(pos);
  // A 90° de arco, o vetor da posição projetada é tangente à origem.
  const tangent = unitVector(destination(pos, heading, NM_PER_RADIAN * Math.PI / 2, decl));
  return { start, tangent, normal: cross(start, tangent) };
}

function signedArc(point, { start, tangent }) {
  return Math.atan2(dot(point, tangent), dot(point, start));
}

function radialArcs(course, radial) {
  const intersection = cross(course.normal, radial.normal);
  const length = Math.hypot(...intersection);
  if (length <= ANGLE_TOLERANCE) {
    throw new RangeError('A proa e a radial são colineares.');
  }

  const crossing = intersection.map((value) => value / length);
  // Os dois círculos máximos se cruzam em pontos antípodas. Só um pertence à radial.
  const radialArc = signedArc(crossing, radial);
  const onRadial = radialArc < 0 ? crossing.map((value) => -value) : crossing;
  const distance = Math.abs(signedArc(onRadial, radial)) * NM_PER_RADIAN;
  if (distance < MIN_DISTANCE_NM - DISTANCE_TOLERANCE_NM ||
      distance > MAX_DISTANCE_NM + DISTANCE_TOLERANCE_NM) {
    throw new RangeError('A interseção fica fora de 0,01 a 1000 NM da base.');
  }

  return [signedArc(onRadial, course)];
}

function circleArcs({ start, tangent, normal }, base, radius) {
  const alongStart = dot(base, start);
  const alongTangent = dot(base, tangent);
  const closest = Math.atan2(alongTangent, alongStart);
  const crossTrack = Math.atan2(Math.abs(dot(base, normal)), Math.hypot(alongStart, alongTangent));

  if (crossTrack > radius + ANGLE_TOLERANCE) return [];
  if (Math.abs(crossTrack - radius) <= ANGLE_TOLERANCE) return [closest];

  // Esta forma evita subtrair cossenos quase iguais em círculos pequenos.
  const offset = Math.atan2(
    Math.sqrt(Math.sin(radius + crossTrack) * Math.sin(radius - crossTrack)),
    Math.cos(radius),
  );
  return [closest - offset, closest + offset]
    .map((arc) => Math.atan2(Math.sin(arc), Math.cos(arc)));
}

/**
 * Cruza a proa da marca com uma radial magnética ou uma distância da base.
 * Considera apenas o arco futuro antes do antípoda da última posição.
 */
export function projectReport(base, mark, decl, observation) {
  const { mag, nm } = observation ?? {};
  if ((mag == null) === (nm == null)) {
    throw new RangeError('Informe apenas a radial ou a distância da base.');
  }
  if (mag != null && (!Number.isFinite(mag) || mag < 0 || mag > 360)) {
    throw new RangeError('Informe uma radial de 000° a 360°.');
  }
  if (nm != null && (!Number.isFinite(nm) || nm < MIN_DISTANCE_NM || nm > MAX_DISTANCE_NM)) {
    throw new RangeError('Informe uma distância de 0,01 a 1000 NM.');
  }

  const basePos = destination(base, 0, 0, decl);
  const previousPos = destination(mark?.pos, 0, 0, decl);
  const heading = headingOf(mark, decl);
  if (heading == null) {
    throw new RangeError('A última marca precisa ter uma proa definida.');
  }

  const course = courseFrom(previousPos, heading, decl);
  const arcs = mag != null
    ? radialArcs(course, courseFrom(basePos, mag, decl))
    : circleArcs(course, unitVector(basePos), nm / NM_PER_RADIAN);
  const future = arcs.filter((arc) => arc > ANGLE_TOLERANCE && arc < Math.PI - ANGLE_TOLERANCE);
  if (future.length === 0) {
    throw new RangeError('Sem interseção à frente da última posição.');
  }
  if (future.length > 1) {
    throw new RangeError('A distância tem duas interseções à frente.');
  }

  const alongNm = future[0] * NM_PER_RADIAN;
  const pos = destination(previousPos, heading, alongNm, decl);
  const measured = measure(basePos, pos, decl);
  return {
    pos,
    mag: mag == null ? measured.mag : normalizeBearing(mag),
    nm: nm ?? Math.max(MIN_DISTANCE_NM, Math.min(MAX_DISTANCE_NM, measured.nm)),
    alongNm,
  };
}
