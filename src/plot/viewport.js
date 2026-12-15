// One Leaflet map per base. Keep the view the user chose for their aircraft
// across any number of searches, route calculations and history lookups.
export function createPlotViewport(map) {
  let activePane;
  let aircraftView;

  function switchPane(pane, hasAircraft) {
    if (pane === activePane) return;
    activePane = pane;
    if (pane === 'consult') {
      aircraftView = hasAircraft ? { center: map.getCenter(), zoom: map.getZoom() } : null;
      return;
    }
    if (hasAircraft && aircraftView) {
      const { center, zoom } = aircraftView;
      if (zoom !== map.getZoom() || !map.getCenter().equals(center)) {
        map.setView(center, zoom, { animate: false });
      }
    }
    aircraftView = null;
  }

  function fitConsultation(bounds, options) {
    // A late result must not take the map away from the aircraft pane.
    if (activePane === 'consult') map.fitBounds(bounds, { ...fitOptions(map, options), animate: false });
  }

  return { switchPane, fitConsultation };
}

// Account for a movable overlay without changing the saved aircraft viewport.
export function floatingPanel(map) {
  const stage = map.getContainer?.().closest('.pl-stage');
  const panel = stage?.querySelector('.pl-side')?.getBoundingClientRect();
  if (!panel?.width || !panel.height) return null;
  const box = stage.getBoundingClientRect();
  return { left: panel.left - box.left, right: panel.right - box.left,
    top: panel.top - box.top, bottom: panel.bottom - box.top };
}

export function coveredByPanel(point, panel, gap = 16) {
  return panel && point.x > panel.left - gap && point.x < panel.right + gap &&
    point.y > panel.top - gap && point.y < panel.bottom + gap;
}

export function freeArea({ x: width, y: height }, panel) {
  const full = { left: 0, top: 0, right: width, bottom: height };
  if (!panel) return full;
  const choices = [
    { ...full, left: panel.right }, { ...full, right: panel.left },
    { ...full, top: panel.bottom }, { ...full, bottom: panel.top },
  ];
  const score = r => Math.max(0, r.right - r.left - 80) * Math.max(0, r.bottom - r.top - 80);
  return choices.reduce((best, area) => score(area) > score(best) ? area : best);
}

function fitOptions(map, options) {
  const panel = floatingPanel(map);
  if (!panel) return options;
  const size = map.getSize();
  const area = freeArea(size, panel);
  const [left, top] = options?.paddingTopLeft || options?.padding || [32, 32];
  const [right, bottom] = options?.paddingBottomRight || options?.padding || [32, 32];
  return {
    ...options,
    paddingTopLeft: [area.left + left, area.top + top],
    paddingBottomRight: [size.x - area.right + Math.max(66, right), size.y - area.bottom + bottom],
  };
}
