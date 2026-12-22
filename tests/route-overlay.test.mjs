import test from 'node:test';
import assert from 'node:assert/strict';
import { routeHit, focusGeometry } from '../src/plot/route-overlay.js';
import { routeStations } from '../src/lib/route-station.js';

const xy = (x, y) => ({ x, y });

test('route ruler picks the nearest drawn arc and snaps to a visible vertex', () => {
  const [a,b,c] = [xy(0,0), xy(110,0), xy(0,80)];
  const hit = p => routeHit(p, [a,b,c], [[], [a,xy(55,20),b], [b,c]]);
  assert.equal(hit(xy(55,0)), null);
  assert.deepEqual(hit(xy(55,21)), { leg: 1 });
  assert.deepEqual(hit(xy(55,40)), { leg: 2 });
  assert.deepEqual(hit(xy(106,4)), { vertex: 1 });
  assert.equal(routeHit(a, [a], [[]]), null);
});

test('a repeated crossing is measured along the chosen leg and not the direct distance', () => {
  const points = [xy(0,0),xy(100,100),xy(100,0),xy(0,100)];
  const paths = [[],[points[0],points[1]],[points[1],points[2]],[points[2],points[3]]];
  assert.deepEqual(routeHit(xy(60,60), points, paths), { leg: 1 });
  assert.deepEqual(routeHit(xy(60,40), points, paths), { leg: 3 });
  assert.equal(routeHit(xy(111,50), points, paths), null);
  assert.deepEqual(routeHit(xy(111,50), points, paths, 14), { leg: 2 });
});

test('focus overlay preserves turns within each passage and leaves gaps between passages', () => {
  const points = [{lat:-9,lon:-48},{lat:-10,lon:-48},{lat:-10,lon:-49}];
  const stations = routeStations(points);
  const span = (start, end) => ({start:stations.at(start),end:stations.at(end)});
  const intervals = [span(43,77),span(90,115)];
  const { segments } = focusGeometry({type:'TMA',ids:[],intervals},stations);
  assert.deepEqual(segments.map(s=>s[0]),intervals.map(i=>i.start));
  assert.deepEqual(segments.map(s=>s.at(-1)),intervals.map(i=>i.end));
  assert.ok(segments[0].some(p=>p.lat === -10 && p.lon === -48));
  assert.ok(segments[1].every(p=>p.nm >= 90));
});
