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

test('rumo a SJ11 usa a coordenada do catálogo e parte da posição do reporte', () => {
  const pos = destination(base, 80, 50, decl);
  const initial = { ...pos };
  const catalogue = lookupNamedPoint('SJ11');
  const result = courseToPoint(pos, ' sj11 ', decl);
  const expected = measure(pos, catalogue, decl);
  assert.equal(result.courseTo, 'SJ11');
  assert.deepEqual(result.target, { lat: catalogue.lat, lon: catalogue.lon, id: 'SJ11' });
  close(result.dir, expected.mag);
  assert.notEqual(result.dir, measure(base, catalogue, decl).mag);
  assert.deepEqual(pos, initial);
  close(courseToPoint(pos, 'SJ11', 0).dir + 22, result.dir);
});

test('posição inválida, base coincidente e destino coincidente não produzem um vetor', () => {
  const { pos } = namedPosition(base, 'ANDOG', decl);
  assert.throws(() => namedPosition(base, 'ZZINVALID', decl), /não encontrado/);
  assert.throws(() => namedPosition(base, 'SBPJ', decl), /centro da base/);
  assert.throws(() => courseToPoint(pos, 'ANDOG', decl), /coincide/);
  assert.throws(() => courseToPoint(pos, 'ZZINVALID', decl), /não encontrado/);
  assert.ok(Number.isFinite(courseToPoint(pos, 'SBPJ', decl).dir));
});

test('o vetor chega a SJ11 e um novo reporte sem proa conserva o ângulo por 20 NM', () => {
  const pos = destination(base, 80, 50, decl);
  const { courseTo, dir, target } = courseToPoint(pos, 'SJ11', decl);
  const mark = updatePosition({ pos }, { pos, decl, heading: dir, courseTo, target });
  assert.strictEqual(mark.end, target);
  assert.ok(measure(pos, mark.end, decl).nm > 20);

  const same = updatePosition(mark, { pos: { ...pos }, decl });
  assert.strictEqual(same.end, target);
  assert.equal(same.courseTo, 'SJ11');

  const next = namedPosition(base, 'DIDAS', decl).pos;
  const kept = updatePosition(mark, { pos: next, decl });
  close(headingOf(kept, decl), dir);
  close(measure(next, kept.end, decl).nm, 20);
  assert.equal(kept.keptCourse, true);
  assert.equal(kept.courseTo, undefined);
  assert.strictEqual(kept.previous.end, target);
  assert.equal(mark.courseTo, 'SJ11');

  const replacement = courseToPoint(next, 'ANDOG', decl);
  const direct = updatePosition(kept, { pos: next, decl, heading: replacement.dir,
    courseTo: replacement.courseTo, target: replacement.target });
  close(headingOf(direct, decl), replacement.dir);
  assert.strictEqual(direct.end, replacement.target);
  assert.equal(direct.courseTo, 'ANDOG');
  assert.equal(direct.keptCourse, undefined);
  const numeric = updatePosition(direct, { pos: next, decl, heading: 0 });
  close(headingOf(numeric, decl), 0);
  close(measure(next, numeric.end, decl).nm, 20);
  assert.equal(numeric.courseTo, undefined);
  assert.equal(numeric.keptCourse, undefined);
});
