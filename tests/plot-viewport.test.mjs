import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coveredByPanel, createPlotViewport, freeArea, toolLayout } from '../src/plot/viewport.js';

function fixture(canFrameQuickSearch) {
  const calls = [];
  const center = { equals(other) { return this === other; } };
  const map = {
    center, zoom: 8.25,
    getCenter() { return this.center; },
    getZoom() { return this.zoom; },
    setView(point, zoom, options) {
      calls.push(['setView', point, zoom, options]);
      this.center = point;
      this.zoom = zoom;
    },
    fitBounds(bounds, options) {
      calls.push(['fitBounds', bounds, options]);
      this.center = { ...center };
      this.zoom = 5;
    },
  };
  return { map, center, calls, ...createPlotViewport(map, canFrameQuickSearch) };
}

test('voltar às aeronaves recupera o centro e o zoom anteriores à primeira consulta', () => {
  const { center, calls, switchPane, fitConsultation } = fixture();
  switchPane('aircraft', true);
  switchPane('consult', true);
  fitConsultation('SBVT', { maxZoom: 10 });
  switchPane('consult', true);
  fitConsultation('histórico');
  switchPane('aircraft', true);
  assert.deepEqual(calls, [
    ['fitBounds', 'SBVT', { maxZoom: 10, animate: false }],
    ['fitBounds', 'histórico', { animate: false }],
    ['setView', center, 8.25, { animate: false }],
  ]);
});

test('um clique local sem mudança de vista e o resultado de uma busca tardia não movem o mapa', () => {
  const { calls, switchPane, fitConsultation } = fixture();
  switchPane('aircraft', true);
  switchPane('consult', true);
  switchPane('aircraft', true);
  fitConsultation('rota');
  assert.deepEqual(calls, []);
});

test('o painel único enquadra a busca livre e confere se surgiram marcações antes de mover o mapa', () => {
  let livre = true;
  const { calls, switchPane, fitConsultation } = fixture(() => livre);
  switchPane('aircraft', false);
  fitConsultation('SWEJ → ANDOG');
  livre = false;
  fitConsultation('resposta tardia');
  switchPane('consult', true);
  fitConsultation('detalhes');
  switchPane('aircraft', true);
  assert.deepEqual(calls.map(c => c[0] === 'fitBounds' ? c[1] : c[0]), ['SWEJ → ANDOG', 'detalhes', 'setView']);
});

test('sem marcações a consulta conserva seu enquadramento, sem herdar a vista de outra base', () => {
  const a = fixture(), b = fixture();
  a.switchPane('aircraft', true);
  a.switchPane('consult', true);
  a.fitConsultation('outra cidade');
  b.switchPane('consult', false);
  b.fitConsultation('destino');
  b.switchPane('aircraft', false);
  assert.deepEqual(b.calls.map(c => c[0]), ['fitBounds']);
  a.switchPane('aircraft', true);
  assert.equal(a.map.center, a.center);
  assert.equal(a.map.zoom, 8.25);
});

test('a próxima consulta guarda o novo zoom manual e descarta a vista se as marcas forem removidas', () => {
  const { map, switchPane } = fixture();
  switchPane('aircraft', true);
  map.zoom = 9.5;
  switchPane('consult', true);
  map.zoom = 7;
  switchPane('aircraft', true);
  assert.equal(map.zoom, 9.5);
  switchPane('consult', true);
  map.zoom = 6;
  switchPane('aircraft', false);
  assert.equal(map.zoom, 6);
});

test('o destino distante fica abaixo das ferramentas, mesmo com o painel recolhido', () => {
  const { map, calls, switchPane, fitConsultation } = fixture(() => true);
  map.getSize = () => ({ x: 1366, y: 660 });
  map.getContainer = () => ({ closest: () => ({
    getBoundingClientRect: () => ({ left: 0, top: 54 }),
    querySelector: selector => selector === '.pl-tools' ? {
      getBoundingClientRect: () => ({ left: 490, top: 68, right: 876, bottom: 118, width: 386, height: 50 }),
    } : null,
  }) });
  switchPane('aircraft', false);
  fitConsultation('SBBR → ANDOG', { padding: [32, 32] });
  assert.deepEqual(calls[0][2].paddingTopLeft, [32, 88]);
});

test('a consulta usa o vão livre do mapa conforme o painel muda de lado', () => {
  const size = { x: 1440, y: 734 };
  const left = { top: 14, bottom: 594, left: 14, right: 350 };
  const right = { top: 34, bottom: 614, left: 994, right: 1330 };
  assert.equal(freeArea(size, left).left, 350);
  assert.equal(freeArea(size, right).right, 994);
  assert.equal(freeArea(size, null).right, size.x);
  assert.ok(coveredByPanel({ x: 140, y: 300 }, left));
  assert.ok(!coveredByPanel({ x: 140, y: 300 }, right));
  assert.ok(!coveredByPanel({ x: 140, y: 710 }, left));
});

test('no tablet vertical, a região livre abaixo do painel também pode receber a consulta', () => {
  const size = { x: 768, y: 858 };
  const panel = { left: 160, right: 490, top: 10, bottom: 395 };
  assert.equal(freeArea(size, panel).top, 395);
});

test('barra fica no centro quando a lateral não cobre as ferramentas', () => {
  assert.equal(toolLayout(1440, { left: 14, right: 350, top: 14 }).center, 720);
  assert.equal(toolLayout(390, null).center, 195);
  const below = toolLayout(1024, { left: 344, right: 680, top: 110 });
  assert.equal(below.center, 512);
  assert.ok(below.tipCenter - below.tipWidth / 2 >= 680);
});

test('barra e instrução ficam no espaço livre ao arrastar o painel', () => {
  for (const width of [761, 820, 1024, 1100, 1280, 1440]) {
    for (let left = 14; left <= width - 414; left += 10) {
      const right = left + 336;
      const { center, spacing, tipCenter, tipWidth } = toolLayout(width, { left, right, top: 14 });
      const half = { wide: 194, compact: 141, icons: 72 }[spacing];
      for (const [x, radius] of [[center, half], [tipCenter, tipWidth / 2]]) {
        assert.ok(x - radius >= 0 && x + radius <= width);
        assert.ok(x + radius <= left || x - radius >= right);
      }
    }
  }
});
