import L from 'leaflet';
import '../styles/radial-label.css';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const nudge = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] };
const coversPoint = (center, half, point, gap) => Math.abs(center.x - point.x) < half.x + gap
  && Math.abs(center.y - point.y) < half.y + gap;

export function radialMapLeftInset(map) {
  if (!window.matchMedia('(min-width: 769px)').matches) return 0;
  const container = map.getContainer();
  const panel = container.closest('main')?.querySelector('#panel');
  return panel ? Math.max(0, panel.getBoundingClientRect().right - container.getBoundingClientRect().left) : 0;
}

function placeTag(anchor, origin, requestedOffset, size, half, left, obstacles) {
  const side = anchor.x < origin.x ? -1 : 1;
  const vertical = anchor.y > origin.y ? 1 : -1;
  const dx = half.x + 44;
  const dy = half.y + 28;
  const preferred = requestedOffset || L.point(side * dx, vertical * dy);
  const candidates = [
    preferred,
    L.point(dx, dy), L.point(dx, -dy), L.point(-dx, dy), L.point(-dx, -dy),
    L.point(dx, 0), L.point(-dx, 0), L.point(0, dy), L.point(0, -dy),
  ];
  let best;
  let bestCost = Infinity;
  for (const candidate of candidates) {
    const center = L.point(
      clamp(anchor.x + candidate.x, left + half.x, size.x - half.x - 12),
      clamp(anchor.y + candidate.y, half.y + 12, size.y - half.y - 34),
    );
    let cost = center.distanceTo(anchor.add(preferred));
    if (coversPoint(center, half, anchor, 20)) cost += 10_000;
    if (!requestedOffset && coversPoint(center, half, origin, 24)) cost += 1_000;
    if (center.x + half.x > size.x - 56 && center.y - half.y < 150) cost += 500;
    for (const rect of obstacles) {
      if (Math.abs(center.x - rect.x) < half.x + rect.hw + 6
        && Math.abs(center.y - rect.y) < half.y + rect.hh + 6) cost += rect.control ? 30_000 : 2_000;
    }
    if (cost < bestCost) {
      best = center;
      bestCost = cost;
    }
  }
  return best.subtract(anchor);
}

function placeDetails(anchor, origin, offset, tagHalf, half, size, left, controls) {
  const tag = anchor.add(offset);
  const gap = tagHalf.y + half.y + 8;
  const preferred = L.point(tag.x, tag.y + Math.sign(offset.y || 1) * gap);
  const centersX = [tag.x, anchor.x - half.x - 14, anchor.x + half.x + 14, origin.x - half.x - 20, origin.x + half.x + 20];
  let best;
  let bestCost = Infinity;
  for (const y of [tag.y + gap, tag.y - gap]) {
    for (const x of centersX) {
      const center = L.point(
        clamp(x, left + half.x, size.x - half.x - 12),
        clamp(y, half.y + 12, size.y - half.y - 34),
      );
      let cost = center.distanceTo(preferred);
      if (coversPoint(center, half, anchor, 14)) cost += 10_000;
      if (Math.abs(center.x - tag.x) < half.x + tagHalf.x
        && Math.abs(center.y - tag.y) < half.y + tagHalf.y) cost += 1_000;
      if (coversPoint(center, half, origin, 18)) cost += 500;
      if (controls && Math.abs(center.x - controls.x) < half.x + controls.hw + 4
        && Math.abs(center.y - controls.y) < half.y + controls.hh + 4) cost += 30_000;
      if (cost < bestCost) {
        best = center;
        bestCost = cost;
      }
    }
  }
  return best.subtract(half).subtract(anchor);
}

function leaderPath(offset, half) {
  // The elbow aims at the nearest face. Leave the point and its halo unobscured.
  const horizontal = Math.abs(offset.x) - half.x > Math.abs(offset.y) - half.y;
  const tail = horizontal
    ? offset.subtract(L.point(Math.sign(offset.x) * (half.x - 1), 0))
    : offset.subtract(L.point(0, Math.sign(offset.y) * (half.y - 1)));
  const elbow = horizontal ? L.point(tail.x * 0.45, 0) : L.point(0, tail.y * 0.45);
  const bend = elbow.distanceTo([0, 0]) > 16 ? elbow : tail;
  const length = bend.distanceTo([0, 0]);
  if (length < 18) return '';
  const unit = bend.divideBy(length);
  const tip = unit.multiplyBy(11);
  const wingBase = unit.multiplyBy(17);
  const wing = L.point(-unit.y, unit.x).multiplyBy(3.5);
  const xy = (p) => `${p.x} ${p.y}`;
  return `M${xy(tip)}L${xy(bend)}L${xy(tail)}
    M${xy(wingBase.add(wing))}L${xy(tip)}L${xy(wingBase.subtract(wing))}`;
}

export function addRadialLabel(map, originPosition, pointPosition, result) {
  const content = document.createElement('div');
  content.innerHTML = `
    <svg class="rdl-map-label-leader" width="1" height="1" aria-hidden="true"><path/><path/></svg>
    <button type="button" class="rdl-map-label-tag" aria-expanded="false" aria-controls="rdl-map-details"
      title="Clique para ver detalhes ou arraste a etiqueta">
      <span class="rdl-map-label-grip" aria-hidden="true"></span>
      <span><small></small><strong></strong></span>
      <span class="rdl-map-label-chevron" aria-hidden="true"></span>
    </button>
    <div class="rdl-map-label-details" id="rdl-map-details" hidden>
      <strong></strong>
      <span class="rdl-map-target-info"></span>
      <dl>
        <div><dt>Mag</dt><dd></dd></div>
        <div><dt>True</dt><dd></dd></div>
        <div><dt>Distância</dt><dd></dd></div>
      </dl>
    </div>`;
  const tag = content.querySelector('button');
  const details = content.querySelector('.rdl-map-label-details');
  const paths = content.querySelectorAll('path');
  tag.querySelector('small').textContent = `${result.aerodrome_icao} RDL`;
  tag.querySelector('strong').textContent = (result.estimated ? '≈ ' : '') + result.formatted;
  const identifier = result.target_icao === 'MAP' ? '' : result.target_icao;
  const target = [...new Set([identifier, result.target_name].filter(Boolean))].join(' ');
  details.querySelector('strong').textContent = target || 'Ponto calculado';
  details.querySelector('.rdl-map-target-info').textContent = result.target_info || '';
  const values = [
    `${result.radial_magnetic.toFixed(1)}°`, `${result.radial_true.toFixed(1)}°`, `${result.distance_nm.toFixed(1)} NM`,
  ];
  details.querySelectorAll('dd').forEach((field, index) => { field.textContent = values[index]; });

  // Render over the aircraft tracks so their lines never cross the lettering.
  const root = content;
  root.className = 'rdl-map-label';
  const stage = map.getContainer().closest('.pl-stage');
  stage.querySelector('.pl-labels').append(root);

  let manualOffset;
  let offset;
  let drag;
  const anchorPoint = () => map.latLngToContainerPoint(pointPosition);
  const notify = () => map.fire('rdllabelmove');

  function render() {
    const anchor = anchorPoint();
    const size = map.getSize();
    root.hidden = !size.x || !size.y || anchor.x < 0 || anchor.x > size.x || anchor.y < 0 || anchor.y > size.y;
    if (root.hidden) return;
    root.style.transform = `translate(${anchor.x}px, ${anchor.y}px)`;
    const origin = map.latLngToContainerPoint(originPosition);
    const half = L.point(tag.offsetWidth / 2, tag.offsetHeight / 2);
    const left = radialMapLeftInset(map) + 12;
    const box = map.getContainer().getBoundingClientRect();
    const selector = manualOffset ? '.pl-tools, .pl-aircraft'
      : '.pl-tools, .pl-aircraft, .pl-tag:not([hidden]), .pl-old, .pl-point, .pl-zoom, .pl-side, .pl-station:not([hidden])';
    const obstacles = Array.from(box.width ? stage.querySelectorAll(selector) : [], node => {
        const r = node.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2,
          hw: r.width / 2, hh: r.height / 2, control: node.matches('.pl-tools, .pl-aircraft') };
      });
    offset = placeTag(anchor, origin, manualOffset, size, half, left, obstacles);
    tag.style.left = `${offset.x}px`;
    tag.style.top = `${offset.y}px`;
    const path = leaderPath(offset, half);
    paths.forEach((stroke) => stroke.setAttribute('d', path));

    if (!details.hidden) {
      const detailsHalf = L.point(details.offsetWidth / 2, details.offsetHeight / 2);
      const position = placeDetails(anchor, origin, offset, half, detailsHalf, size, left, obstacles.find(o => o.control));
      details.style.left = `${position.x}px`;
      details.style.top = `${position.y}px`;
    }
  }

  function setDetails(open) {
    details.hidden = !open;
    tag.setAttribute('aria-expanded', String(open));
    render();
    notify();
  }

  function toggleDetails() {
    setDetails(details.hidden);
  }

  tag.onpointerdown = (event) => {
    if (event.button !== 0 || drag) return;
    event.preventDefault();
    drag = { id: event.pointerId, start: L.point(event.clientX, event.clientY), center: anchorPoint().add(offset) };
    tag.setPointerCapture(event.pointerId);
  };
  tag.onpointermove = (event) => {
    if (drag?.id !== event.pointerId) return;
    const delta = L.point(event.clientX, event.clientY).subtract(drag.start);
    if (!drag.moving && delta.distanceTo([0, 0]) < 4) return;
    drag.moving = true;
    manualOffset = drag.center.add(delta).subtract(anchorPoint());
    render();
  };
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { moving } = drag;
    drag = null;
    if (moving) notify();
    else if (event.type === 'pointerup') toggleDetails();
  }
  tag.onpointerup = tag.onpointercancel = tag.onlostpointercapture = endDrag;
  tag.onclick = (event) => { if (event.detail === 0) toggleDetails(); };
  tag.onkeydown = (event) => {
    if (event.key === 'Escape' && !details.hidden) {
      event.stopPropagation();
      setDetails(false);
    }
    const step = nudge[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    manualOffset = offset.add(step);
    render();
    notify();
  };

  // A new position can land under an existing label without any map movement.
  function onReportsChanged() {
    const before = offset;
    render();
    if (offset && (!before || !offset.equals(before))) notify();
  }
  map.on('plotmarkschange', onReportsChanged);
  map.on('move resize plotpanelmove', render);
  map.on('moveend', notify);
  render();
  notify();
  return {
    toggleDetails,
    remove() {
      drag = null;
      map.off('plotmarkschange', onReportsChanged);
      map.off('move resize plotpanelmove', render);
      map.off('moveend', notify);
      root.remove();
      notify();
    },
  };
}
