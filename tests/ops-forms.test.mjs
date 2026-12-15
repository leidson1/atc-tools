import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { flattenProtocol, fieldLabels } from '../src/lib/ops-items.js';
import { dataGroup, primaryGroup, copyGroupValues, commitGroup } from '../src/lib/ops-forms.js';

const read = id => JSON.parse(readFileSync(new URL(`../src/data/protocols/${id}.json`, import.meta.url)));
const make = id => flattenProtocol(read(id));
const find = (steps, key) => steps.find(step => step.key === key);
const group = (steps, key) => dataGroup(steps, find(steps, key));

const cases = [
  ['app-emerg-assistencia', ['a', 'b', 'b2.2']],
  ['app-emerg-bomba', ['1.b']],
  ['app-acidente', ['6']],
];

test('grupos abrangem apenas o pai definido e seus filhos diretos com campos', () => {
  for (const [id, parents] of cases) {
    const steps = make(id);
    for (const key of parents) {
      const parent = find(steps, key);
      const result = dataGroup(steps, parent);
      assert.ok(result, `${id} ${key}`);
      assert.equal(result.parent, parent);
      const expected = steps.filter(s => s.protocolId === id && s.parent === key && fieldLabels(s).length);
      assert.deepEqual(result.items, expected);
      assert.ok(typeof result.title === 'string' && result.title.trim());
      assert.deepEqual(dataGroup(steps, expected[0]), result);
      const widths = result.spans;
      assert.equal(widths.length, expected.reduce((n, s) => n + fieldLabels(s).length, 0));
      let row = 0;
      for (const width of widths) {
        assert.ok(Number.isInteger(width) && width >= 1 && width <= 12);
        row += width;
        assert.ok(row <= 12, `${id} ${key}: linha ultrapassa 12`);
        if (row === 12) row = 0;
      }
      assert.equal(row, 0);
    }
    for (const s of steps.filter(s => !parents.includes(s.key) && !fieldLabels(s).length)) {
      assert.equal(dataGroup(steps, s), null, `${id} ${s.key}`);
    }
    assert.equal(primaryGroup(steps, id).parent.key, parents[0]);
  }
  const medical = make('app-emerg-medica');
  for (const step of medical) assert.equal(dataGroup(medical, step), null);
  assert.equal(primaryGroup(medical, 'app-emerg-medica'), null);
});

test('cópia para assistência preenche somente vazios e não altera os itens salvos', () => {
  const steps = make('app-emerg-assistencia');
  find(steps, 'a.i').values['Tipo de aeronave'] = 'Modelo A';
  find(steps, 'a.ii').values['Tipo de emergência'] = 'Exemplo A';
  const target = group(steps, 'b');
  const drafts = new Map([
    ['b.i', { 'Tipo de aeronave': 'Já preenchido' }],
    ['b.ii', { 'Tipo de emergência': '' }],
  ]);
  const before = structuredClone(steps);
  assert.equal(copyGroupValues(steps, target, drafts), 1);
  assert.equal(drafts.get('b.i')['Tipo de aeronave'], 'Já preenchido');
  assert.equal(drafts.get('b.ii')['Tipo de emergência'], 'Exemplo A');
  assert.deepEqual(steps, before);
  assert.equal(copyGroupValues(steps, target, drafts), 0);
});

test('cópia para b2.2 prioriza b e usa a como alternativa; ignora N/A', () => {
  const steps = make('app-emerg-assistencia');
  find(steps, 'a.i').values['Tipo de aeronave'] = 'Origem A';
  find(steps, 'a.ii').values['Tipo de emergência'] = 'Alternativa A';
  find(steps, 'b.i').values['Tipo de aeronave'] = 'Origem B';
  find(steps, 'b.ii').status = 'na';
  find(steps, 'b.ii').values['Tipo de emergência'] = 'Não usar';
  const drafts = new Map();
  assert.equal(copyGroupValues(steps, group(steps, 'b2.2'), drafts), 2);
  assert.equal(drafts.get('b2.2.i')['Tipo de aeronave'], 'Origem B');
  assert.equal(drafts.get('b2.2.ii')['Tipo de emergência'], 'Alternativa A');
  find(steps, 'b2.2.i').status = 'na';
  const empty = new Map();
  assert.equal(copyGroupValues(steps, group(steps, 'b2.2'), empty), 1);
  assert.ok(!empty.get('b2.2.i')?.['Tipo de aeronave']);
});

test('gravar grupo aplica somente alterações, preserva N/A, estados e rascunhos externos', () => {
  const steps = make('app-emerg-assistencia');
  const selected = group(steps, 'a');
  const changed = find(steps, 'a.i');
  const unchanged = find(steps, 'a.ii');
  const unavailable = find(steps, 'a.iii');
  changed.values['Tipo de aeronave'] = 'Anterior';
  changed.valuesAt = 1;
  changed.status = 'done';
  unchanged.values['Tipo de emergência'] = 'Igual';
  unchanged.valuesAt = 2;
  unavailable.status = 'na';
  unavailable.values['Intenções da tripulação'] = 'Preservado';
  const statuses = steps.map(s => s.status);
  const drafts = new Map([
    ['a.i', { 'Tipo de aeronave': 'Novo' }],
    ['a.ii', { 'Tipo de emergência': 'Igual' }],
    ['a.iii', { 'Intenções da tripulação': 'Descartar' }],
    ['b.i', { 'Tipo de aeronave': 'Externo' }],
  ]);
  commitGroup(selected, drafts, 1234);
  assert.equal(changed.values['Tipo de aeronave'], 'Novo');
  assert.equal(changed.valuesAt, 1234);
  assert.equal(unchanged.valuesAt, 2);
  assert.equal(unavailable.values['Intenções da tripulação'], 'Preservado');
  assert.deepEqual(steps.map(s => s.status), statuses);
  assert.equal(drafts.has('a.i'), false);
  assert.equal(drafts.has('a.ii'), false);
  assert.equal(drafts.has('a.iii'), false);
  assert.deepEqual(drafts.get('b.i'), { 'Tipo de aeronave': 'Externo' });
});
