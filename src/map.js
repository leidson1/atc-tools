import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { attachBasemap, addBasemapControl } from './basemap.js';
import { cursorReadout } from './lib/cursor-readout.js';
import { measure } from './lib/plot-geometry.js';
import { formatDeclination } from './lib/magnetic.js';
import { readout } from './plot/drawing.js';
let reference=null;

let map = null;
let basemap = null;
let aerodromeMarker = null;
let pointMarker = null;
let radialLine = null;
let distanceCircles = [];
let trajectoryLayers = [];
let compassRoseSvg = null;
let onMapClick = null;

// Custom aerodrome icon
const aerodromeIcon = L.divIcon({
  className: 'aerodrome-marker',
  html: '<div class="aerodrome-marker-icon"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

// Custom point icon (red)
const pointIcon = L.divIcon({
  className: '',
  html: `<div style="width:14px;height:14px;background:#dc2626;border:2px solid #fff;border-radius:50%;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const tmaEntryIcon = L.divIcon({
  className: '',
  html: '<div class="tma-entry-dot"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export function initMap(containerId, onClick, baseIcao) {
  onMapClick = onClick;

  map = L.map(containerId, {
    center: [-10.29, -48.357778], // SBPJ default
    zoom: 8,
    zoomControl: false,
    attributionControl: true,
  });

  // Zoom control on the right so the floating panel (top-left) doesn't cover it
  L.control.zoom({ position: 'topright' }).addTo(map);

  // Fundo claro fixo: os rótulos de FIR e os ícones usam halo branco, que
  // some sobre carta escura. Trocar o tema do mapa exigiria revisar aquilo.
  const container=map.getContainer();
  const tip=cursorReadout(container,'.leaflet-control,.leaflet-popup,.rdl-terminal');
  const coords=document.getElementById('cursor-coords');
  let background;
  const credit='<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© contribuidores do OpenStreetMap</a> · Natural Earth';
  // The vector map remains underneath the web tiles if connectivity is lost.
  async function localLayer(){
    if(!background){
      background=import('./plot/basemap.js').then(({createPlotBase})=>{
        map.attributionControl.addAttribution(credit);
        return createPlotBase(map,{lat:0,lon:0,id:''},0,{geographyOnly:true});
      }).catch(err=>{background=null;console.warn('Mapa local indisponível',err);});
    }
    return background;
  }
  // O recorte de Palmas inclui o reservatório e as vias. A escolha salva
  // do usuário sempre prevalece quando há conexão.
  basemap = attachBasemap(map, {
    theme: 'light',
    localLayer,
    initial: baseIcao === 'SBPJ' ? 'local' : null,
  });
  addBasemapControl(map,basemap);
  map.on('mousemove', (e) => {
    if(!reference || e.originalEvent?.target.closest('.leaflet-control,.leaflet-popup') || e.originalEvent?.buttons){
      tip.hide();return;
    }
    const {lat,lng}=e.latlng.wrap(),origin=map.latLngToContainerPoint([reference.lat,reference.lon]);
    if(coords)coords.textContent=`${lat.toFixed(4)}, ${lng.toFixed(4)}   ·   DM ${reference.dm}`;
    let value;
    try{value=readout(measure(reference,{lat,lon:lng},reference.decl));}
    catch{value=origin.distanceTo(e.containerPoint)<1?'— · 0.0 NM':'Rumo indefinido';}
    tip.display(e.containerPoint,'Radial · '+reference.id,value,origin);
  });
  map.on('movestart mouseout mousedown',()=>tip.hide());
  container.addEventListener('pointerleave',()=>tip.hide());
  map.on('click', (e) => {
    tip.hide();
    const {lat,lng}=e.latlng.wrap();
    if (onMapClick) onMapClick(lat,lng);
  });

  return map;
}

export function setAerodrome(lat, lon, name, icao, decl, estimated) {
  reference={lat,lon,id:icao,decl,dm:formatDeclination(decl,estimated)};
  if (!map) return;

  // Remove previous marker
  if (aerodromeMarker) {
    map.removeLayer(aerodromeMarker);
  }

  aerodromeMarker = L.marker([lat, lon], { icon: aerodromeIcon })
    .addTo(map)
    .bindTooltip(`${icao} - ${name}`, {
      permanent: false,
      className: 'distance-label',
      direction: 'top',
      offset: [0, -16],
    });

  const coords=document.getElementById('cursor-coords');
  if(coords)coords.textContent=icao+' · DM '+reference.dm;
  // Leave space for the local terminal on desktop.
  const wide=map.getSize().x>=1100;
  map.setView([lat, lon],wide?9:8,{animate:false});
  if(wide)map.panBy([-172,0],{animate:false});

  // Draw distance circles
  clearDistanceCircles();
  drawDistanceCircles(lat, lon);
}

function drawDistanceCircles(lat, lon) {
  const intervals = [10, 20, 30, 50]; // NM
  const nmToMeters = 1852;

  intervals.forEach((nm) => {
    const circle = L.circle([lat, lon], {
      interactive: false,
      radius: nm * nmToMeters,
      color: 'rgba(0, 119, 182, 0.3)',
      weight: 1,
      fill: false,
      dashArray: '4 6',
    }).addTo(map);

    // Add distance label
    const labelLat = lat - (nm * nmToMeters * .5) / 111320;
    const labelLon = lon - (nm * nmToMeters * Math.sqrt(.75)) / (111320 * Math.cos(lat*Math.PI/180));
    const label = L.marker([labelLat, labelLon], {
      interactive: false,
      icon: L.divIcon({
        className: 'distance-label',
        html: `${nm} NM`,
        iconSize: [40, 14],
        iconAnchor: [20, 7],
      }),
    }).addTo(map);

    distanceCircles.push(circle, label);
  });
}

function clearDistanceCircles() {
  distanceCircles.forEach((layer) => map.removeLayer(layer));
  distanceCircles = [];
}

export function showRdlOnMap(result) {
  if (!map) return;

  clearRdlVisuals();

  const aeroPos = [result.aerodrome_lat, result.aerodrome_lon];
  const pointPos = [result.point_lat, result.point_lon];

  // Draw radial line
  radialLine = L.polyline([aeroPos, pointPos], {
    color: '#dc2626',
    weight: 2,
    opacity: 0.8,
    dashArray: '8 4',
  }).addTo(map);

  // Draw point marker with popup
  pointMarker = L.marker(pointPos, { icon: pointIcon })
    .addTo(map)
    .bindPopup(
      `<div class="popup-rdl">
        ${result.target_name ? `<span class="detail">${result.target_icao || ''} ${result.target_name}</span>` : ''}
        ${result.target_info ? `<span class="loc">${result.target_info}</span>` : ''}
        <span class="rdl">${result.aerodrome_icao} RDL ${result.formatted}</span>
        <span class="detail">Mag: ${result.radial_magnetic.toFixed(1)}° | True: ${result.radial_true.toFixed(1)}°</span>
        <span class="detail">${result.distance_nm.toFixed(1)} NM</span>
      </div>`,
      { className: 'dark-popup' }
    )
    .openPopup();

  // Fit bounds to show both points
  const bounds = L.latLngBounds([aeroPos, pointPos]);
  map.fitBounds(bounds, { padding: [60, 60], maxZoom: 10 });
}

export function clearRdlVisuals() {
  if (radialLine) {
    map.removeLayer(radialLine);
    radialLine = null;
  }
  if (pointMarker) {
    map.removeLayer(pointMarker);
    pointMarker = null;
  }
}

export function getMap() {
  return map;
}

// Custom trajectory endpoint icon (green)
const trajIcon = L.divIcon({
  className: '',
  html: `<div style="width:13px;height:13px;background:#0a7d2c;border:2px solid #fff;border-radius:50%;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>`,
  iconSize: [13, 13],
  iconAnchor: [6.5, 6.5],
});

const pad3 = (v) => String(Math.round(v)).padStart(3, '0');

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
  const dist = Number.isFinite(details.distanceNm) ? `${details.distanceNm.toFixed(0)} NM` : '-- NM';
  const destName = dest.name && dest.name !== dest.identifier ? ` ${escapeHtml(dest.name)}` : '';
  const destInfo = dest.info ? `<span class="loc">${escapeHtml(dest.info)}</span>` : '';

  return `<div class="popup-rdl popup-route">
    <span class="detail">${escapeHtml(dest.identifier || '')}${destName}</span>
    ${destInfo}
    <span class="rdl">HDG ${mag}°</span>
    <span class="detail">True: ${tru}° | ${dist}</span>
  </div>`;
}

function tmaEntryPopupHtml(entry) {
  const name = entry.name || entry.id || 'TMA';
  const heading = Number.isFinite(entry.headingMag) ? pad3(entry.headingMag) : '---';
  const routeDist = Number.isFinite(entry.distNm) ? `@ ${entry.distNm.toFixed(0)} NM na rota` : '';

  return `<div class="popup-rdl">
    <span class="detail">INGRESSO ${escapeHtml(entry.id || 'TMA')}</span>
    <span class="loc">${escapeHtml(name)}</span>
    <span class="rdl">${escapeHtml(entry.baseIcao || '')} RDL ${escapeHtml(entry.rdl || '---/--.-')}</span>
    <span class="detail">HDG ${heading}°${routeDist ? ` | ${routeDist}` : ''}</span>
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
      <b>HDG ${mag}</b>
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

  const line = L.polyline(latlngs, {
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
    trajectoryLayers.push(arrow);
  }

  const mk = (pt, label) =>
    L.marker([pt.lat, pt.lon], { icon: trajIcon })
      .addTo(map)
      .bindTooltip(label, { direction: 'top', className: 'distance-label', offset: [0, -10] });

  let openedTmaEntry = false;
  for (const entry of details.tmaEntries || []) {
    if (!Number.isFinite(entry.lat) || !Number.isFinite(entry.lon)) continue;
    const marker = L.marker([entry.lat, entry.lon], { icon: tmaEntryIcon })
      .addTo(map)
      .bindPopup(tmaEntryPopupHtml(entry), { className: 'dark-popup' });
    if (!openedTmaEntry) {
      marker.openPopup();
      openedTmaEntry = true;
    }
    trajectoryLayers.push(marker);
  }

  const originMarker = mk(a, a.identifier || 'A');
  const destMarker = mk(b, b.identifier || 'B')
    .bindPopup(routePopupHtml(b, details), { className: 'dark-popup' });
  if (!openedTmaEntry) destMarker.openPopup();
  trajectoryLayers.push(originMarker, destMarker);

  map.fitBounds(L.latLngBounds(latlngs), { padding: [60, 60], maxZoom: 10 });
}

export function clearTrajectory() {
  trajectoryLayers.forEach((l) => map.removeLayer(l));
  trajectoryLayers = [];
}
