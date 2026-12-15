import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultLayers, mapLayers, readLayers } from '../src/lib/map-layers.js';

test('mapa inicial mostra as referências de área sem rosa, fixos ou nome da TMA', () => {
  assert.deepEqual(Object.keys(mapLayers).sort(), Object.keys(defaultLayers).sort());
  const initial = readLayers();
  assert.deepEqual(initial, {
    rings: true, cities: true, ad: true, names: true, fir: true, tma: true, ctr: true,
    rose: false, fx: false, terminalName: false,
  });
  initial.ad = false;
  assert.equal(readLayers().ad, true);
});

test('opções antigas de nome da TMA e anéis continuam válidas com as novas camadas', () => {
  assert.deepEqual(readLayers({ rings: false, terminalName: true, aircraftLabel: 'inline' }),
    { ...defaultLayers, rings: false, terminalName: true });
});

test('só valores booleanos de camadas conhecidas podem substituir o padrão', () => {
  assert.deepEqual(readLayers(null), defaultLayers);
  assert.deepEqual(readLayers({ fx: 'false', ad: false, tiles: true, ctr: 0, rose: true, names: null }),
    { ...defaultLayers, ad: false, rose: true });
});
