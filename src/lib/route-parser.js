import { lookupNamedPoint } from '../api.js';
import rawAirways from '../data/airways.json' with { type: 'json' };

const SPEED_LEVEL = /^(?:[NK]\d{4}|M\d{3})(?:[FA]\d{3}|[SM]\d{4}|VFR)$/;
const AIRWAY_DESIGNATOR = /^[A-Z]{1,2}[1-9]\d{0,2}[A-Z]?$/;

function hasCoordinates(point) {
  return Number.isFinite(point?.lat) && Number.isFinite(point?.lon)
    && Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180;
}

// Decode the compact ICAO format without guessing a hemisphere or rolling
// invalid minutes into the next degree. Retain the original precision in id.
function icaoCoordinate(id) {
  const match = id.match(/^(\d{2}|\d{4}|\d{6})([NS])(\d{3}|\d{5}|\d{7})([EW])$/);
  if (!match) return null;
  const [, latitude, northSouth, longitude, eastWest] = match;
  if (longitude.length !== latitude.length + 1) return null;

  function decode(digits, degreeDigits, hemisphere, max) {
    const degrees = Number(digits.slice(0, degreeDigits));
    const minutes = Number(digits.slice(degreeDigits, degreeDigits + 2));
    const seconds = Number(digits.slice(degreeDigits + 2));
    const absolute = degrees + minutes / 60 + seconds / 3600;
    if (minutes >= 60 || seconds >= 60 || absolute > max) return NaN;
    return (hemisphere === 'S' || hemisphere === 'W') ? -absolute : absolute;
  }

  const lat = decode(latitude, 2, northSouth, 90);
  const lon = decode(longitude, 3, eastWest, 180);
  return hasCoordinates({ lat, lon }) ? { lat, lon } : null;
}

function airwayGraph(segments) {
  const next = new Map();
  const vertices = new Set();
  const link = (from, to) => {
    if (!next.has(from)) next.set(from, new Set());
    next.get(from).add(to);
  };

  for (const { from, to, direction } of segments) {
    vertices.add(from);
    vertices.add(to);
    if (direction === 'FORWARD' || direction === 'BOTH') link(from, to);
    if (direction === 'REVERSE' || direction === 'BOTH') link(to, from);
  }
  return { vertices, next };
}

// Follow only published adjacent segments in their permitted direction. Edges
// are explicit in the catalogue, so gaps in sequence numbering are harmless.
function findPath(graph, start, end, blocked) {
  const queue = [start];
  const previous = new Map([[start, null]]);

  for (let index = 0; index < queue.length; index++) {
    const point = queue[index];
    if (point === end) {
      const path = [];
      for (let id = end; id !== null; id = previous.get(id)) path.unshift(id);
      return path;
    }
    for (const next of graph.next.get(point) || []) {
      if (previous.has(next) || (blocked?.[0] === point && blocked[1] === next)) continue;
      previous.set(next, point);
      queue.push(next);
    }
  }
  return null;
}

function expandAirway(graph, start, end) {
  if (start === end) return { error: 'indique dois pontos diferentes' };
  if (!graph.vertices.has(start) || !graph.vertices.has(end)) {
    const missing = [start, end].filter(id => !graph.vertices.has(id));
    return { error: `${missing.join(' e ')} ${missing.length > 1 ? 'não pertencem' : 'não pertence'} à aerovia` };
  }
  const path = findPath(graph, start, end);
  if (!path) return { error: 'não há continuidade no sentido informado' };

  // A second simple path must avoid at least one edge in the first path.
  // Check for alternatives instead of choosing a direction or branch by guess.
  for (let i = 1; i < path.length; i++) {
    if (findPath(graph, start, end, [path[i - 1], path[i]])) {
      return { error: 'mais de um percurso possível; indique um ponto intermediário' };
    }
  }
  return { path };
}

function diagnostic(issues, token, code, message) {
  issues.push({ code, message, tokenIndex: token.tokenIndex, token: token.text });
}

function invalid(token, code, message) {
  return { ...token, kind: 'unknown', code, message };
}

function pointRecord(token, extra = {}) {
  return { id: token.id, lat: token.lat, lon: token.lon, tokenIndex: token.tokenIndex, ...extra };
}

/** Build a synchronous parser backed by a specific offline airway catalogue. */
export function createRouteParser(catalogue) {
  const graphs = new Map(Object.entries(catalogue.airways).map(([id, segments]) => [id, airwayGraph(segments)]));

  function publishedPoint(id) {
    const airwayPoint = Object.hasOwn(catalogue.points, id) ? catalogue.points[id] : null;
    if (catalogue === rawAirways) return lookupNamedPoint(id);
    return hasCoordinates(airwayPoint) ? airwayPoint : lookupNamedPoint(id);
  }

  function classifyPoint(token, custom) {
    const { id } = token;
    if (Object.hasOwn(custom, id)) {
      const free = custom[id];
      if (hasCoordinates(free)) {
        return { ...token, kind: 'point', source: 'custom', lat: free.lat, lon: free.lon };
      }
      return invalid(token, 'custom-coordinate', `O ponto livre ${id} está sem coordenadas válidas.`);
    }

    const published = publishedPoint(id);
    if (hasCoordinates(published)) {
      return { ...token, kind: 'point', source: 'catalogue', lat: published.lat, lon: published.lon };
    }
    const coord = icaoCoordinate(id);
    if (coord) return { ...token, kind: 'point', source: 'coordinate', ...coord };
    if (/^\d+[NS]\d+[EW]$/.test(id)) {
      return invalid(token, 'coordinate-format', `Coordenada ICAO ${id} inválida.`);
    }
    if (AIRWAY_DESIGNATOR.test(id)) {
      return invalid(token, 'unknown-airway', `Aerovia ${id} não encontrada no acervo offline.`);
    }
    return invalid(token, 'unknown-point', `Ponto ${id} não encontrado no acervo offline.`);
  }

  function classify(text, tokenIndex, custom, endpoint = false) {
    const value = text.toUpperCase();
    const base = { text, tokenIndex, id: value };
    if (endpoint) return classifyPoint({ ...base, endpoint: true }, custom);
    if (value === 'DCT') return { ...base, kind: 'direct' };
    if (value === 'VFR' || value === 'IFR') return { ...base, kind: 'rules' };
    if (SPEED_LEVEL.test(value)) return { ...base, kind: 'cruise' };
    if (graphs.has(value) && !Object.hasOwn(custom, value)) return { ...base, kind: 'airway' };

    const [id, speedLevel, ...extra] = value.split('/');
    if (speedLevel !== undefined && (!id || !SPEED_LEVEL.test(speedLevel) || extra.length)) {
      return invalid(base, 'speed-level-format', `Sufixo de velocidade/nível inválido em ${value}.`);
    }
    if (speedLevel && graphs.has(id) && !Object.hasOwn(custom, id)) {
      return invalid(base, 'airway-speed-level', `Informe velocidade/nível junto a um ponto da rota, após a barra.`);
    }
    return classifyPoint({ ...base, id, ...(speedLevel ? { speedLevel } : {}) }, custom);
  }

  return function parse(text, { from = '', to = '', custom = {} } = {}) {
    const issues = [];
    const points = [];
    const words = String(text ?? '').match(/\S+/g) || [];
    const tokens = words.map((word, index) => classify(word, index, custom));

    // Cruise settings and flight-rule changes are metadata, not navigation
    // points. Preserve them in tokens for editing, while validating placement.
    for (const [index, token] of tokens.entries()) {
      if (token.kind === 'cruise' && index !== 0) {
        tokens[index] = invalid(token, 'cruise-position', 'Informe velocidade/nível no início ou junto a um ponto, após a barra.');
      }
      if (token.kind === 'rules' && tokens[index - 1]?.kind !== 'point') {
        tokens[index] = invalid(token, 'rules-position', `Informe ${token.id} logo após um ponto da rota.`);
      }
    }

    const navigation = tokens.filter(token => token.kind !== 'cruise' && token.kind !== 'rules');
    if (String(from).trim()) navigation.unshift(classify(String(from).trim(), -1, custom, true));
    if (String(to).trim()) navigation.push(classify(String(to).trim(), tokens.length, custom, true));

    for (const [index, token] of navigation.entries()) {
      const previous = navigation[index - 1];
      const next = navigation[index + 1];

      if (token.kind === 'unknown') {
        diagnostic(issues, token, token.code, token.message);
        continue;
      }
      if (token.kind === 'airway' || token.kind === 'direct') {
        if (previous?.kind === 'unknown' || next?.kind === 'unknown') continue;
        if (previous?.kind !== 'point' || next?.kind !== 'point') {
          diagnostic(issues, token, 'missing-endpoint', `${token.id} precisa de um ponto de entrada e um ponto de saída válidos.`);
        }
        continue;
      }

      const operator = previous?.kind === 'airway' || previous?.kind === 'direct' ? previous : null;
      const before = operator ? navigation[index - 2] : previous;
      const connected = before?.kind === 'point';

      // Consulta endpoints may be repeated explicitly in the route. Prefer the
      // explicit token so deleting/replacing a point can preserve its suffix.
      if (connected && before.id === token.id && (before.endpoint || token.endpoint) && operator?.kind !== 'airway') {
        if (!token.endpoint) points[points.length - 1] = pointRecord(token);
        continue;
      }

      if (connected && operator?.kind === 'airway') {
        const usesFreePoint = before.source === 'custom' || token.source === 'custom';
        const expansion = usesFreePoint
          ? { error: 'entrada e saída devem ser pontos publicados da aerovia' }
          : expandAirway(graphs.get(operator.id), before.id, token.id);
        if (expansion.error) {
          diagnostic(issues, operator, 'airway-path', `${operator.id}: ${expansion.error} (${before.id} → ${token.id}).`);
          points.push(pointRecord(token, { breakBefore: true }));
          continue;
        }

        const intermediate = expansion.path.slice(1, -1).map(id => ({ id, ...publishedPoint(id) }));
        const missing = intermediate.find(point => !hasCoordinates(point));
        if (missing) {
          diagnostic(issues, operator, 'airway-point', `${operator.id}: faltam coordenadas para ${missing.id}.`);
          points.push(pointRecord(token, { breakBefore: true }));
          continue;
        }
        for (const point of intermediate) {
          points.push(pointRecord({ ...point, tokenIndex: operator.tokenIndex }, { via: operator.id, implicit: true }));
        }
        points.push(pointRecord(token, { via: operator.id }));
        continue;
      }

      points.push(pointRecord(token, !connected && points.length ? { breakBefore: true } : {}));
    }

    return { points, tokens, issues };
  };
}

const parseOfflineRoute = createRouteParser(rawAirways);

export function parseRoute(text, { from = '', to = '', custom = {} } = {}) {
  return parseOfflineRoute(text, { from, to, custom });
}
