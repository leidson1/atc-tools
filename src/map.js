import L from 'leaflet';
import { coveredByPanel, floatingPanel, floatingTools } from './plot/viewport.js';
import 'leaflet/dist/leaflet.css';
import { addRadialLabel, radialMapLeftInset } from './lib/radial-label.js';

let map = null;
let fitConsultation = null;
let pointMarker = null;
let radialLine = null;
let radialLabel = null;
let trajectoryLayers = [];
let routeBounds = null;
let radialPoints = [];
let routePoints = [];

// Leaflet marker clicks normally open popups. While measuring or tracing,
// snap to the visible coordinates themselves, even with chart fixes off.
export function nearestConsultationPoint(cursor, radius) {
  let closest;
  for (const point of radialPoints.length ? radialPoints : routePoints) {
    const distance = map.latLngToContainerPoint([point.lat, point.lon]).distanceTo(cursor);
    if (distance <= radius && (!closest || distance < radius)) {
      closest = point;
      radius = distance;
    }
  }
  return closest;
}

export function attachConsultationMap(workspace) {
  clearRdlVisuals();
  clearTrajectory();
  map = workspace?.map ?? null;
  fitConsultation = workspace?.fitConsultation ?? null;
}

// Custom point icon (red)
const pointIcon = L.divIcon({
  className: 'rdl-point-marker',
  html: '<div class="rdl-point-dot"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const tmaEntryIcon = L.divIcon({
  className: 'route-entry-marker',
  html: '<div class="tma-entry-dot"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export function showRdlOnMap(result, { reframe = true } = {}) {
  if (!map) return;

  clearRdlVisuals();

  const aeroPos = [result.aerodrome_lat, result.aerodrome_lon];
  const pointPos = [result.point_lat, result.point_lon];

  radialPoints = [
    { lat: result.aerodrome_lat, lon: result.aerodrome_lon, id: result.aerodrome_icao, label: result.aerodrome_icao },
    { lat: result.point_lat, lon: result.point_lon, id: result.target_icao === 'MAP' ? undefined : result.target_icao,
      label: result.target_icao === 'MAP' ? result.target_name : result.target_icao, estimated: result.estimated },
  ];

  // Draw radial line
  radialLine = L.polyline([aeroPos, pointPos], {
    interactive: false,
    color: '#dc2626',
    weight: 2,
    opacity: 0.8,
    dashArray: '8 4',
  }).addTo(map);

  pointMarker = L.marker(pointPos, {
    icon: pointIcon,
    keyboard: false,
    interactive: false,
  }).addTo(map);

  const size = map.getSize();
  const inset = radialMapLeftInset(map);
  const panel = floatingPanel(map);
  const tools = floatingTools(map);
  const obscured = pos => {
    const point = map.latLngToContainerPoint(pos);
    return point.x < inset + 12 || point.x > size.x - 12 || point.y < 12 || point.y > size.y - 12 ||
      coveredByPanel(point, panel) || coveredByPanel(point, tools);
  };
  if (reframe && (obscured(pointPos) || obscured(aeroPos))) {
    fitConsultation(L.latLngBounds([aeroPos, pointPos]), {
      paddingTopLeft: [inset + 32, 32],
      paddingBottomRight: [32, 32],
      maxZoom: 10,
    });
  }
  radialLabel = addRadialLabel(map, aeroPos, pointPos, result);
}

export function clearRdlVisuals() {
  radialPoints = [];
  radialLabel?.remove();
  radialLabel = null;
  if (radialLine) {
    map.removeLayer(radialLine);
    radialLine = null;
  }
  if (pointMarker) {
    map.removeLayer(pointMarker);
    pointMarker = null;
  }
}

// Custom trajectory endpoint icon (green)
const trajIcon = L.divIcon({
  className: 'route-end-marker',
  html: `<div style="width:13px;height:13px;background:#0a7d2c;border:2px solid #fff;border-radius:50%;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>`,
  iconSize: [13, 13],
  iconAnchor: [6.5, 6.5],
});

const pad3 = (v) => String(Math.round(v) % 360).padStart(3, '0');

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function routePopupHtml(dest, details) {
  const mag = Number.isFinite(details.magBearing) ? pad3(details.magBearing) : '---';
  const tru = Number.isFinite(details.trueBearing) ? pad3(details.trueBearing) : '---';
  const dist = Number.isFinite(details.distanceNm) ? `${details.distanceNm.toFixed(1)} NM` : '-- NM';
  const destName = dest.name && dest.name !== dest.identifier ? ` ${escapeHtml(dest.name)}` : '';
  const destInfo = dest.info ? `<span class="loc">${escapeHtml(dest.info)}</span>` : '';

  return `<div class="popup-rdl popup-route">
    <span class="detail">${escapeHtml(dest.identifier || '')}${destName}</span>
    ${destInfo}
    <span class="rdl">Rumo mag. ${mag}°</span>
    <span class="detail">True: ${tru}° | ${dist}</span>
  </div>`;
}

function tmaEntryPopupHtml(entry) {
  const name = entry.name || entry.id || 'TMA';
  const heading = Number.isFinite(entry.headingMag) ? pad3(entry.headingMag) : '---';
  const routeDist = Number.isFinite(entry.distNm) ? `≈ ${entry.distNm.toFixed(0)} NM desde a origem` : '';

  return `<div class="popup-rdl">
    <span class="detail">INGRESSO ${escapeHtml(entry.id || 'TMA')}</span>
    <span class="loc">${escapeHtml(name)}</span>
    <span class="rdl">${escapeHtml(entry.baseIcao || '')} RDL ${escapeHtml(entry.rdl || '---/--.-')}</span>
    <span class="detail">Rumo inicial ${heading}°${routeDist ? ` | ${routeDist}` : ''}</span>
  </div>`;
}

function routeArrowIcon(details) {
  const mag = Number.isFinite(details.magBearing) ? pad3(details.magBearing) : '---';
  const trueBearing = Number.isFinite(details.trueBearing) ? details.trueBearing : details.magBearing || 90;
  const rotation = trueBearing - 90;

  return L.divIcon({
    className: 'route-arrow-marker',
    html: `<div class="route-arrow-pill">
      <span class="route-arrow-head" style="transform:rotate(${rotation}deg)"></span>
      <b>Rumo ${mag}°</b>
    </div>`,
    iconSize: [92, 26],
    iconAnchor: [46, 13],
  });
}

export function showTrajectory(a, b, traj, crossed, details = {}) {
  if (!map) return;
  clearTrajectory();

  const latlngs = traj.map((p) => [p.lat, p.lon]);

  // Highlight crossed TMA polygons first (under the line)
  if (crossed.length) {
    const layer = L.geoJSON(
      { type: 'FeatureCollection', features: crossed.map((c) => c.feature) },
      {
        interactive: false,
        style: {
          color: '#9b5de5',
          weight: 2,
          opacity: 0.9,
          fillColor: '#9b5de5',
          fillOpacity: 0.18,
          dashArray: '4 3',
        },
      }
    ).addTo(map);
    trajectoryLayers.push(layer);
  }

  routePoints = [a, b].map(({ lat, lon, identifier }) => ({ lat, lon, id: identifier, label: identifier }));
  const line = L.polyline(latlngs, {
    interactive: false,
    color: '#0a7d2c',
    weight: 3,
    opacity: 0.9,
  }).addTo(map);
  trajectoryLayers.push(line);

  const midpoint = latlngs[Math.floor(latlngs.length / 2)];
  if (midpoint) {
    const arrow = L.marker(midpoint, {
      icon: routeArrowIcon(details),
      interactive: false,
      keyboard: false,
    }).addTo(map);
    if (details.compact) {
      // On a short leg the midpoint badge can cover both endpoints.
      // The heading stays available in the panel at every zoom level.
      const updateBadge = () => {
        const start = map.latLngToLayerPoint(latlngs[0]);
        const end = map.latLngToLayerPoint(latlngs.at(-1));
        arrow.getElement().hidden = start.distanceTo(end) < 120;
      };
      map.on('zoomend', updateBadge);
      arrow.once('remove', () => map.off('zoomend', updateBadge));
      updateBadge();
    }
    trajectoryLayers.push(arrow);
  }

  const mk = (pt, label) =>
    L.marker([pt.lat, pt.lon], { icon: trajIcon })
      .addTo(map)
      .bindTooltip(label, { direction: 'top', className: 'distance-label', offset: [0, -10] });

  let openedTmaEntry = false;
  for (const entry of details.tmaEntries || []) {
    if (!Number.isFinite(entry.lat) || !Number.isFinite(entry.lon)) continue;
    routePoints.push({ lat: entry.lat, lon: entry.lon, label: 'Ingresso · ' + (entry.name || entry.id || 'TMA') });
    const marker = L.marker([entry.lat, entry.lon], { icon: tmaEntryIcon })
      .addTo(map)
      .bindPopup(tmaEntryPopupHtml(entry), { className: 'dark-popup', autoPan: false });
    if (!details.compact && !openedTmaEntry) {
      marker.openPopup();
      openedTmaEntry = true;
    }
    trajectoryLayers.push(marker);
  }

  const originMarker = mk(a, a.identifier || 'A');
  const destMarker = mk(b, b.identifier || 'B')
    .bindPopup(routePopupHtml(b, details), { className: 'dark-popup', autoPan: false });
  if (!details.compact && !openedTmaEntry) destMarker.openPopup();
  trajectoryLayers.push(originMarker, destMarker);

  routeBounds = line.getBounds();
  fitConsultation(routeBounds, { padding: [60, 60], maxZoom: 10 });
}

// Revisit a result without repeating a lookup or adding another history entry.
export function focusConsultation() {
  const bounds = radialLine?.getBounds() ?? routeBounds;
  if (bounds) fitConsultation(bounds, { paddingTopLeft: [56, 94], paddingBottomRight: [56, 52], maxZoom: 10 });
}

export function clearTrajectory() {
  routePoints = [];
  routeBounds = null;
  trajectoryLayers.forEach((l) => map.removeLayer(l));
  trajectoryLayers = [];
}
