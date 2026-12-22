// Edits use the expanded points. Never move a published fix or keep an
// airway designator across a hand-drawn deviation.
export const emptyRoute = () => ({ from: '', to: '', text: '', custom: {} });

export function routeCoordinate({ lat, lon }) {
  function dms(value, n) {
    const s = Math.round(Math.abs(value) * 3600);
    const pad = (v, w = 2) => String(v).padStart(w, '0');
    return pad(Math.floor(s / 3600), n) + pad(Math.floor(s / 60) % 60) + pad(s % 60);
  }
  return dms(lat, 2) + (lat < 0 ? 'S' : 'N') + dms(lon, 3) + (lon < 0 ? 'W' : 'E');
}

export function freePointName({ custom }) {
  let n = 1;
  while (Object.hasOwn(custom, 'P' + String(n).padStart(2, '0'))) n++;
  return 'P' + String(n).padStart(2, '0');
}

// Keep a pasted route's speed/level and the explicit endpoints in their places.
export function routeText(value, parsed) {
  const words = parsed.tokens.map(t => t.text);
  if (parsed.points[0]?.tokenIndex === -1) words.splice(parsed.tokens[0]?.kind === 'cruise' ? 1 : 0, 0, value.from);
  if (parsed.points.at(-1)?.tokenIndex === parsed.tokens.length) words.push(value.to);
  return words.join(' ').toUpperCase().replace(/\bP\d+\b/g,
    name => Object.hasOwn(value.custom, name) ? routeCoordinate(value.custom[name]) : name);
}

export function touchesAirway(points, index, action) {
  const affected = [points[index]?.via];
  if (action !== 'insert') affected.push(points[index + 1]?.via);
  return [...new Set(affected.filter(Boolean))].join(' / ');
}

export function insertionIndex(value, parsed) {
  const last = parsed.points.at(-1);
  return parsed.points.length - (value.to && last?.id === value.to.trim().toUpperCase() ? 1 : 0);
}

// index is the destination of the leg to split, or the point to remove/replace.
// Adjacency is tracked by point index, never by name (a route may revisit a fix).
export function editRoute(value, parsed, index, action, position = null) {
  const { points, tokens } = parsed;
  const next = { ...value, custom: { ...value.custom } };
  const nodes = points.map((p, i) => {
    const t = tokens[p.tokenIndex];
    const suffix = !p.implicit && t?.speedLevel ? '/' + t.speedLevel : '';
    const external = i === 0 && p.id === value.from.trim().toUpperCase() ? 'from'
      : i === points.length - 1 && p.id === value.to.trim().toUpperCase() ? 'to' : '';
    const rules = !p.implicit && p.tokenIndex >= 0 && tokens[p.tokenIndex + 1]?.kind === 'rules'
      ? ' ' + tokens[p.tokenIndex + 1].text : '';
    return { id: p.id, via: p.via, implicit: p.implicit, suffix: suffix + rules, external, original: i };
  });
  const altered = new Set();
  function split(i) {
    const via = nodes[i]?.via;
    if (!via) return;
    while (i > 0 && nodes[i - 1].implicit && nodes[i - 1].via === via) i--;
    while (nodes[i]?.via === via) {
      altered.add(i);
      if (!nodes[i].implicit) break;
      i++;
    }
  }
  split(index);
  if (action !== 'insert') split(index + 1);
  for (const i of altered) {
    nodes[i].implicit = false;
    nodes[i].via = null;
  }
  const current = nodes[index];
  if (action === 'remove') {
    nodes.splice(index, 1);
  } else {
    const moving = action === 'replace';
    let id = position.id;
    if (!id) {
      const reusable = moving && current && Object.hasOwn(value.custom, current.id) &&
        nodes.filter(n => n.id === current.id).length === 1;
      id = reusable ? current.id : freePointName(value);
      next.custom[id] = { lat: position.lat, lon: position.lon };
    }
    nodes.splice(index, moving ? 1 : 0, {
      id, suffix: moving ? current.suffix : '', external: moving ? current.external : '',
      original: moving ? current.original : undefined,
    });
  }
  next.from = '';
  next.to = '';
  const words = tokens[0]?.kind === 'cruise' ? [tokens[0].text] : [];
  for (const [i, node] of nodes.entries()) {
    if (node.implicit) continue;
    if (node.via) words.push(node.via);
    else if (i > 0) {
      const tokenIndex = points[node.original]?.tokenIndex ?? -1;
      if (tokens[tokenIndex - 1]?.kind === 'direct' && node.original === nodes[i - 1].original + 1) words.push('DCT');
    }
    if (node.external) next[node.external] = node.id;
    if (!node.external || node.suffix) words.push(node.id + node.suffix);
  }
  next.text = words.join(' ');
  return next;
}
