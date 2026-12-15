// One shape for the live point and its miniature in Camadas. The outer
// keyline stays white on both map themes. Only the selected mark has a halo.
export function aircraftSymbol(style) {
  const edge = 'fill="#081522" stroke="#fff" stroke-width="1.8"';
  if (style === 'diamond') {
    return `<path d="M0 -13 13 0 0 13 -13 0Z" ${edge}/><path d="M0 -6 6 0 0 6 -6 0Z" fill="var(--bright)" stroke="none"/>`;
  }
  const core = style === 'ring'
    ? '<circle r="6.4" fill="none" stroke="var(--bright)" stroke-width="3"/><circle r="2.2" fill="white" stroke="none"/>'
    : '<circle r="5.3" fill="#ffda32" stroke="none"/>';
  return `<circle r="10.5" ${edge}/>${core}`;
}
