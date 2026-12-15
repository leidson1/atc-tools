import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { itemTitle } from '../src/lib/ops-titles.js';
import { confirmRelay, relayContact, reopenStep, flattenProtocol, restoreSteps, serializeSession, toggleContact, fieldEntries, fieldLabels } from '../src/lib/ops-items.js';

const read = name => JSON.parse(readFileSync(new URL(`../src/data/protocols/${name}.json`, import.meta.url)));
const protocols = read('catalog').groups.flatMap(g => g.protocols).map(read);
const manifest = read('fichas');
const medical = read('app-emerg-medica');

test('a navegação cobre todos os itens sem substituir as instruções', () => {
  for (const protocol of protocols) {
    for (const step of flattenProtocol(protocol)) {
      const original = step.text;
      const title = itemTitle(step);
      assert.ok(title.trim() && title.length <= 42, protocol.id + ' ' + step.key);
      assert.equal(itemTitle({ ...step, text: 'outra instrução' }), title);
      assert.equal(step.text, original);
    }
  }
  assert.equal(itemTitle({ protocolId: 'nova', key: '1', text: 'Instrução **integral**' }), 'Instrução integral');
});

test('cada ficha do catálogo tem PDF próprio e fonte local', () => {
  const paths = new Set();
  for (const protocol of protocols) {
    const item = manifest[protocol.id];
    assert.equal(item.source, protocol.pdf.file);
    assert.equal(item.file, 'pdfs/fichas/' + protocol.id + '.pdf');
    assert.ok(item.pages.length && item.pages.every(n => Number.isInteger(n) && n >= 1));
    for (const file of [item.file, 'pdfs/' + item.source]) {
      const pdf = readFileSync(new URL('../public/' + file, import.meta.url));
      assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    }
    paths.add(item.file);
  }
  assert.equal(paths.size, protocols.length);
  assert.deepEqual(manifest[medical.id].pages, [2, 3]);
});

test('cada item tem chave própria inclusive ao anexar o checklist referido', () => {
  for (const protocol of protocols) {
    const steps = flattenProtocol(protocol);
    for (const step of steps.filter(s => s.redirectTo)) {
      assert.ok(manifest[step.redirectTo]);
      steps.push(...flattenProtocol(read(step.redirectTo)));
    }
    assert.equal(new Set(steps.map(s => s.key)).size, steps.length, protocol.id);
    for (const step of steps) {
      if (step.parent) assert.ok(steps.some(p => p.key === step.parent));
      assert.ok(step.text);
    }
  }
});

test('combustível conserva a referência e o registro separado de assistência', () => {
  const fuel = read('app-emerg-combustivel');
  const first = flattenProtocol(fuel)[0];
  assert.equal(first.redirectTo, 'app-emerg-assistencia');
  const linked = read(first.redirectTo);
  const steps = [first, ...flattenProtocol(linked)];
  const type = steps.find(item => item.key === 'a.i');
  type.values['Tipo de aeronave'] = 'Exemplo';
  type.valuesAt = 123;
  type.status = 'done';
  const loaded = restoreSteps(linked, steps).find(item => item.key === type.key);
  assert.deepEqual(fieldEntries(loaded), [['Tipo de aeronave', 'Exemplo']]);
  assert.equal(loaded.valuesAt, 123);
  assert.equal(loaded.status, 'done');
  assert.equal(restoreSteps(fuel, steps)[0].status, 'pending');
});

test('registros avulsos da versão anterior preservam contatos independentes', () => {
  const [, tower, direct] = flattenProtocol(medical);
  assert.equal(tower.relay, true);
  assert.deepEqual(tower.contacts, ['TWR-PJ']);
  assert.deepEqual(direct.contacts, ['APOC']);
  toggleContact(direct, 'APOC', 41);
  assert.deepEqual(tower.contactedWith, []);
  toggleContact(tower, 'TWR-PJ', 42);
  assert.equal(tower.status, 'pending');
  assert.equal(direct.status, 'pending');
  assert.deepEqual(tower.contactedWith, [{ tag: 'TWR-PJ', when: 42 }]);
  toggleContact(tower, 'TWR-PJ', 43);
  assert.deepEqual(tower.contactedWith, []);
  assert.deepEqual(direct.contactedWith, [{ tag: 'APOC', when: 41 }]);
});

test('uma sessão anterior não inventa a confirmação da torre ao restaurar o subitem AFIS', () => {
  const saved = flattenProtocol(medical);
  saved[1].status = saved[2].status = 'done';
  saved[1].completedAt = saved[2].completedAt = 200;
  saved[1].notes.push({ text: 'Teste', ts: 10 });
  const [, tower, direct] = restoreSteps(medical, saved, true);
  assert.equal(tower.status, 'pending');
  assert.equal(tower.completedAt, null);
  assert.equal(tower.notes[0].text, 'Teste');
  assert.equal(direct.status, 'done');
  assert.equal(restoreSteps(medical, saved)[1].status, 'done');
});

test('os campos médicos ficam fora do armazenamento permanente', () => {
  const steps = flattenProtocol(medical);
  assert.equal(fieldLabels(steps[0]).length, 7);
  steps[0].values.Nome = 'Nome de teste';
  steps[0].values.Sintomas = 'Texto de teste';
  const json = serializeSession({ steps });
  assert.doesNotMatch(json, /Nome de teste|Texto de teste/);
  assert.equal(fieldEntries(steps[0]).length, 2);
});

test('as páginas e os destaques cobrem todos os itens do catálogo', () => {
  const pages = read('previas');
  const marks = { ...read('trechos-app'), ...read('trechos-avsec') };
  for (const protocol of protocols) {
    const id = protocol.id;
    const keys = flattenProtocol(protocol).map(s => s.key);
    assert.deepEqual(Object.keys(marks[id]).sort(), keys.sort(), id);
    // One source page can yield two sections in the extracted PDF.
    assert.ok(pages[id].length >= manifest[id].pages.length);
    assert.deepEqual(pages[id].map(page => page.file),
      pages[id].map((_, index) => `pdfs/previas/${id}-p${index + 1}.png`));
    for (const { file, width, height } of pages[id]) {
      const png = readFileSync(new URL('../public/' + file, import.meta.url));
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
      assert.equal(png.readUInt32BE(16), width, file);
      assert.equal(png.readUInt32BE(20), height, file);
    }
    for (const key of keys) {
      assert.ok(marks[id][key].length > 0, `${id} ${key}`);
      for (const [page, top, size] of marks[id][key]) {
        assert.ok(Number.isInteger(page) && pages[id][page]);
        assert.ok(Number.isFinite(top) && top >= 0 && Number.isFinite(size) && size > 0 && top + size <= 1.0001);
      }
    }
  }
});

test('a confirmação médica conclui só o contato escolhido e pode ser desfeita após retomar', () => {
  const steps = flattenProtocol(medical);
  const [, tower, direct] = steps;
  assert.equal(relayContact(tower), 'TWR-PJ');
  assert.equal(relayContact(direct), 'APOC');
  assert.equal(confirmRelay(tower, 10), true);
  assert.equal(tower.completedAt, 10);
  assert.equal(tower.status, 'done');
  assert.deepEqual(tower.contactedWith, [{ tag: 'TWR-PJ', when: 10, combined: true }]);
  assert.equal(confirmRelay(tower, 11), false);
  assert.equal(direct.status, 'pending');
  assert.equal(confirmRelay(direct, 12), true);
  const [, a, b] = restoreSteps(medical, JSON.parse(serializeSession({ steps })).steps);
  reopenStep(a);
  assert.equal(a.status, 'pending');
  assert.equal(a.completedAt, null);
  assert.deepEqual(a.contactedWith, []);
  assert.equal(b.status, 'done');
  assert.deepEqual(b.contactedWith, [{ tag: 'APOC', when: 12, combined: true }]);
});

test('desfazer preserva contatos antigos e a confirmação conjunta não se estende às demais etapas', () => {
  const [, tower, direct] = flattenProtocol(medical);
  toggleContact(tower, 'TWR-PJ', 1);
  assert.ok(confirmRelay(tower, 2));
  reopenStep(tower);
  assert.deepEqual(tower.contactedWith, [{ tag: 'TWR-PJ', when: 1 }]);
  direct.status = 'na';
  assert.equal(confirmRelay(direct, 3), false);
  for (const protocol of protocols) {
    for (const step of flattenProtocol(protocol)) {
      if (protocol.id === medical.id && ['b', 'b.i'].includes(step.key)) continue;
      assert.equal(confirmRelay(step, 3), false);
      assert.equal(step.status, 'pending');
    }
  }
});
