// One Leaflet map per base. Keep the view the user chose for their aircraft
// across any number of searches, route calculations and history lookups.
export function createPlotViewport(map, canFrameQuickSearch = () => false) {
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
    if (activePane === 'consult' || (activePane === 'aircraft' && canFrameQuickSearch())) {
      map.fitBounds(bounds, { ...fitOptions(map, options), animate: false });
    }
  }

  return { switchPane, fitConsultation };
}

// Account for a movable overlay without changing the saved aircraft viewport.
export const floatingPanel = map => overlayBounds(map, '.pl-side');
export const floatingTools = map => overlayBounds(map, '.pl-tools');

function overlayBounds(map, selector) {
  const stage = map.getContainer?.().closest('.pl-stage');
  const panel = stage?.querySelector(selector)?.getBoundingClientRect();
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

export function fitOptions(map, options) {
  const panel = floatingPanel(map);
  const tools = floatingTools(map);
  if (!panel && !tools) return options;
  const size = map.getSize();
  const area = freeArea(size, panel);
  const [left, top] = options?.paddingTopLeft || options?.padding || [32, 32];
  const [right, bottom] = options?.paddingBottomRight || options?.padding || [32, 32];
  return {
    ...options,
    paddingTopLeft: [area.left + left, Math.max(area.top + top, tools ? tools.bottom + 24 : 0)],
    paddingBottomRight: [size.x - area.right + Math.max(66, right), size.y - area.bottom + bottom],
  };
}

// The hint can intersect the panel even when the toolbar fits above it.
// Reserve separate horizontal spans so both remain usable as the panel moves.
export function toolLayout(width, panel) {
  let left = 0, right = width;
  if (panel && panel.top < 220) {
    if (panel.left > width - panel.right) right = panel.left;
    else left = panel.right;
  }
  const clampCenter = halfWidth => {
    const inset = Math.min((right - left) / 2, halfWidth + 10);
    return Math.min(right - inset, Math.max(left + inset, width / 2));
  };
  const tipWidth = Math.min(510, Math.max(0, right - left - 16));
  const tipCenter = clampCenter(tipWidth / 2);
  if (panel && panel.top >= 74) {
    left = 0;
    right = width;
  }
  const room = right - left;
  const spacing = room < 312 ? 'icons' : (width < 1100 || room < 420) ? 'compact' : 'wide';
  const center = clampCenter({ icons: 74, compact: 146, wide: 200 }[spacing]);
  return { center, spacing, tipCenter, tipWidth };
}
