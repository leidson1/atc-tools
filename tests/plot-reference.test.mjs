import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupNamedPoint, lookupPoint } from '../src/api.js';
import { magneticDeclination } from '../src/lib/magnetic.js';
import { namedPosition, courseToPoint, legOrigin, measureLeg } from '../src/lib/plot-reference.js';
import { measure, destination } from '../src/lib/plot-geometry.js';
import { headingOf, updatePosition } from '../src/lib/plot-position.js';

const base = lookupNamedPoint('SBPJ');
const decl = -22;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);

test('consulta, régua e traçado usam a mesma origem, inclusive ao inverter o trecho', () => {
  for (const [from, to] of [['SWEJ', 'ANDOG'], ['ANDOG', 'SWEJ'], ['SBPJ', 'ANDOG'], ['SBBR', 'SBPJ']]) {
    const a = lookupNamedPoint(from), b = lookupNamedPoint(to);
    const snapped = { lat: a.lat, lon: a.lon, id: from };
    const expected = measure(a, b, a.magnetic_variation ?? magneticDeclination(a.lat, a.lon));
    assert.deepEqual(measureLeg(legOrigin(a), b), expected);
    assert.deepEqual(measureLeg(legOrigin(snapped), b), expected);
    assert.equal(legOrigin(snapped).estimatedDecl, a.magnetic_variation == null);
  }
});

test('a régua preserva DM zero e não reaproveita um código em coordenadas diferentes', () => {
  const zero = legOrigin({ lat: 10, lon: 0, magnetic_variation: 0 });
  assert.equal(zero.legDecl, 0);
  assert.equal(zero.estimatedDecl, false);
  const free = legOrigin({ id: 'SBPJ', lat: -12, lon: -42 });
  assert.equal(free.estimatedDecl, true);
  assert.equal(free.legDecl, magneticDeclination(-12, -42));
  assert.throws(() => measureLeg(free, free), /rumo único/);
});

test('posição por código usa a mesma coordenada da Consulta e aceita letras e números', async () => {
  for (const id of ['ANDOG', 'AA001', 'SBBR']) {
    const point = await lookupPoint(id);
    const { pos, mag, nm } = namedPosition(base, ' ' + id.toLowerCase() + ' ', decl);
    assert.deepEqual(pos, { id, lat: point.lat, lon: point.lon });
    assert.deepEqual({ mag, nm }, measure(base, point, decl));
  }
});

test('um destino distante calcula o rumo a partir do reporte, preservando a posição', () => {
  const pos = destination(base, 80, 50, decl);
  const initial = { ...pos };
  const result = courseToPoint(pos, 'sbbr', decl);
  const expected = measure(pos, lookupNamedPoint('SBBR'), decl);
  assert.equal(result.courseTo, 'SBBR');
  close(result.dir, expected.mag);
  assert.notEqual(result.dir, measure(base, lookupNamedPoint('SBBR'), decl).mag);
  assert.deepEqual(pos, initial);
  close(courseToPoint(pos, 'SBBR', 0).dir + 22, result.dir);
});

test('posição inválida, base coincidente e destino coincidente não produzem um vetor', () => {
  const { pos } = namedPosition(base, 'ANDOG', decl);
  assert.throws(() => namedPosition(base, 'ZZINVALID', decl), /não encontrado/);
  assert.throws(() => namedPosition(base, 'SBPJ', decl), /centro da base/);
  assert.throws(() => courseToPoint(pos, 'ANDOG', decl), /coincide/);
  assert.throws(() => courseToPoint(pos, 'ZZINVALID', decl), /não encontrado/);
  assert.ok(Number.isFinite(courseToPoint(pos, 'SBPJ', decl).dir));
});

test('atualizar sem novo destino conserva o ângulo e não atribui um direto ao novo ponto', () => {
  const { pos } = namedPosition(base, 'ANDOG', decl);
  const { courseTo, dir } = courseToPoint(pos, 'SBBR', decl);
  const mark = { pos, end: destination(pos, dir, 20, decl), courseTo };
  const next = namedPosition(base, 'DIDAS', decl).pos;
  const kept = updatePosition(mark, { pos: next, decl });
  close(headingOf(kept, decl), dir);
  assert.equal(kept.keptCourse, true);
  assert.equal(kept.courseTo, undefined);
  assert.equal(mark.courseTo, 'SBBR');
  const replacement = courseToPoint(next, 'ANDOG', decl);
  const direct = updatePosition(kept, { pos: next, decl, heading: replacement.dir, courseTo: replacement.courseTo });
  close(headingOf(direct, decl), replacement.dir);
  assert.equal(direct.courseTo, 'ANDOG');
  assert.equal(direct.keptCourse, undefined);
  const numeric = updatePosition(direct, { pos: next, decl, heading: 0 });
  close(headingOf(numeric, decl), 0);
  assert.equal(numeric.courseTo, undefined);
  assert.equal(numeric.keptCourse, undefined);
});
