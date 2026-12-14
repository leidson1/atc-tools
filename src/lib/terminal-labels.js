import terminals from '../tma-boundaries.json';

const outlines = terminals.features.flatMap(({ geometry, properties }) => {
  if (!geometry) return [];
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.map(([ring]) => {
    const xs = ring.map((p) => p[0]),
      ys = ring.map((p) => p[1]);
    return {
      ring,
      name: 'TMA ' + properties.name,
      west: Math.min(...xs),
      east: Math.max(...xs),
      north: Math.max(...ys),
      south: Math.min(...ys),
    };
  });
});

// Pin the label to an actual vertex of the visible boundary. Never place a
// made-up center inside an irregular region, or a label far from the line.
export function terminalLabels(map, blocked = () => false) {
  const bounds = map.getBounds(),
    size = map.getSize();
  const result = [];
  for (const t of outlines) {
    if (
      t.east < bounds.getWest() ||
      t.west > bounds.getEast() ||
      t.north < bounds.getSouth() ||
      t.south > bounds.getNorth()
    )
      continue;
    const p = (lon, lat) => map.latLngToContainerPoint([lat, lon]);
    const tl = p(t.west, t.north),
      br = p(t.east, t.south);
    const width = Math.ceil(t.name.length * 8.3 + 24);
    if (br.x - tl.x < width + 12 || br.y - tl.y < 65) continue;
    let best = null,
      score = Infinity;
    for (const [lon, lat] of t.ring) {
      const { x, y } = p(lon, lat);
      if (
        x < width / 2 + 7 ||
        y < 22 ||
        x > size.x - width / 2 - 7 ||
        y > size.y - 24 ||
        blocked(x, y, width, 28)
      )
        continue;
      if (result.some((r) => Math.abs(r.x - x) < (r.width + width) / 2 + 12 && Math.abs(r.y - y) < 48))
        continue;
      const d = Math.hypot(x - (tl.x * 0.62 + br.x * 0.38), y - tl.y);
      if (d < score) {
        score = d;
        best = { x, y, width, name: t.name };
      }
    }
    if (best) result.push(best);
  }
  return result;
}
