// The canvas, layer switches and reset action use the same starting view.
export const mapLayers = {
  rings: 'Anéis de distância',
  rose: 'Rosa magnética',
  cities: 'Cidades',
  fx: 'Fixos',
  ad: 'Aeródromos',
  names: 'Nomes',
  tma: 'Terminal (TMA)',
  terminalName: 'Nome da TMA',
  fir: 'FIR',
  ctr: 'CTR',
};

export const defaultLayers = Object.freeze({
  rings: true, rose: false, cities: true, fx: false, ad: true,
  names: true, tma: true, terminalName: false, fir: true, ctr: true,
});

export function readLayers(saved) {
  const layers = { ...defaultLayers };
  for (const key of Object.keys(layers)) {
    if (typeof saved?.[key] === 'boolean') layers[key] = saved[key];
  }
  return layers;
}
