import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeEntries } from '../src/lib/geo-trajectory.js';

test('ingressos da consulta e da linha do tempo respeitam a origem e a sequência do trecho', () => {
  const firs = [{ id: 'F1', distNm: 0 }, { id: 'F2', distNm: 12 }];
  const tmas = [{ id: 'T1', distNm: 2.99 }, { id: 'T2', distNm: 16 }, { id: 'T3', distNm: 3 }];
  const { events, tmaEntries } = routeEntries(firs, tmas);
  assert.deepEqual(events.map(e => [e.kind, e.id]), [['TMA', 'T3'], ['FIR', 'F2'], ['TMA', 'T2']]);
  assert.deepEqual(tmaEntries.map(e => e.id), ['T2', 'T3']);
  assert.equal(events[0], tmaEntries[1]);
  assert.equal(tmas[2].kind, undefined);
  assert.equal(firs[1].kind, undefined);
});

test('sem novos ingressos a consulta não inclui a FIR de partida nem a TMA de origem', () => {
  assert.deepEqual(routeEntries([{ distNm: 0 }], [{ distNm: 0 }]).events, []);
  assert.deepEqual(routeEntries([], []).events, []);
});
