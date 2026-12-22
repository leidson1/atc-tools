import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editRoute, emptyRoute, freePointName, insertionIndex, routeCoordinate, routeText, touchesAirway } from '../src/lib/route-edit.js';
import { createRouteParser, parseRoute } from '../src/lib/route-parser.js';

const free = { lat: -10.25, lon: -48.5 };
const read = value => parseRoute(value.text, value);
const edit = (v, i, act, pos) => editRoute(v, read(v), i, act, pos);
const ids = value => read(value).points.map(p => p.id);

test('adding a point to a route with repeated contextual endpoints keeps it before the destination', () => {
  for (const text of ['SBPJ 10S048W SBBR', '10S048W', 'SBPJ 10S048W', '10S048W SBBR']) {
    const value = { ...emptyRoute(), text, from: 'SBPJ', to: 'SBBR' };
    const i = insertionIndex(value, read(value));
    assert.equal(i, 2);
    const next = edit(value, i, 'insert', free);
    assert.deepEqual(ids(next), ['SBPJ', '10S048W', 'P01', 'SBBR']);
    assert.equal(next.from, 'SBPJ');
    assert.equal(next.to, 'SBBR');
    assert.equal(routeText(next, read(next)), 'SBPJ 10S048W 101500S0483000W SBBR');
    assert.deepEqual(value.custom, {});
  }
});

test('a single destination stays last and a single origin stays first', () => {
  const target = { ...emptyRoute(), to: 'SBBR' };
  const origin = { ...emptyRoute(), from: 'SBPJ' };
  for (const [v, expected] of [[target, ['P01','SBBR']], [origin, ['SBPJ','P01']]]) {
    const after = edit(v, insertionIndex(v, read(v)), 'insert', free);
    assert.deepEqual(ids(after), expected);
    assert.deepEqual(ids(edit(after, expected.indexOf('P01'), 'remove')), ids(v));
  }
});

test('dragging a free point keeps its name, except when another vertex uses the same point', () => {
  const p = edit(emptyRoute(), 0, 'insert', free);
  const moved = edit(p, 0, 'replace', { lat: -11, lon: -48 });
  assert.equal(moved.text, 'P01');
  assert.equal(p.custom.P01.lat, -10.25);
  assert.equal(moved.custom.P01.lat, -11);
  const loop = { ...p, text: 'P01 SBPJ P01' };
  const next = edit(loop, 2, 'replace', { lat: -12, lon: -48 });
  assert.deepEqual(ids(next), ['P01','SBPJ','P02']);
  assert.equal(freePointName(next), 'P03');
  assert.equal(next.custom.P01.lat, -10.25);
});

test('editing a published point preserves speed, level and flight rules and copies coordinates', () => {
  const v = { ...emptyRoute(), text: 'N0450F350 SBPJ/N0400F310 VFR DCT SBBR', from: 'SBPJ', to: 'SBBR' };
  const moved = edit(v, 0, 'replace', free);
  assert.equal(moved.from, 'P01');
  assert.equal(routeText(moved, read(moved)), 'N0450F350 101500S0483000W/N0400F310 VFR DCT SBBR');
  assert.deepEqual(ids(moved), ['P01','SBBR']);
  assert.deepEqual(read(moved).issues, []);
  assert.equal(routeCoordinate({ lat: 10.99999999, lon: -47.9999999 }), '110000N0480000W');
});

const parse = createRouteParser({
  points: Object.fromEntries(['XXAAA','XXBBB','XXCCC','XXDDD','XXEEE'].map((id, i) => [id, { lat: -9-i, lon: -47 }])),
  airways: { A1: [{from:'XXAAA',to:'XXBBB',direction:'BOTH'},{from:'XXBBB',to:'XXCCC',direction:'BOTH'}],
    B2: [{from:'XXCCC',to:'XXDDD',direction:'BOTH'},{from:'XXDDD',to:'XXEEE',direction:'BOTH'}] },
});

test('only the touched airway becomes explicit after inserting a free point', () => {
  const value = { ...emptyRoute(), text: 'XXAAA A1 XXCCC B2 XXEEE' };
  const parsed = parse(value.text);
  assert.equal(touchesAirway(parsed.points, 2, 'insert'), 'A1');
  const next = editRoute(value, parsed, 2, 'insert', free);
  assert.equal(next.text, 'XXAAA XXBBB P01 XXCCC B2 XXEEE');
  assert.deepEqual(parse(next.text, next).issues, []);
  assert.equal(touchesAirway(parsed.points, 2, 'remove'), 'A1 / B2');
  assert.equal(editRoute(value, parsed, 2, 'remove').text, 'XXAAA XXBBB XXDDD XXEEE');
  assert.equal(editRoute(value, parsed, 1, 'replace', free).text, 'XXAAA P01 XXCCC B2 XXEEE');
});
