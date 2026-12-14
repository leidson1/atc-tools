import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatAmendment, formatSyncDate, publicationStatus } from '../src/lib/data-status.js';
import { declinationForBase, formatDeclination, magneticDeclination } from '../src/lib/magnetic.js';

const hash = '0123456789ab';
const sync = '2026-12-13T03:12:34.801Z';
const last = Date.parse(sync);
const day = 86400000;

test('a emenda mantém o dia e a hora da sincronização segue Brasília', () => {
  assert.equal(formatAmendment('2026-11-26'), '26/11/2026');
  assert.equal(formatAmendment('2026-02-30'), '');
  assert.equal(formatAmendment('<script>'), '');
  assert.equal(formatSyncDate('2026-12-14T02:36:33.000Z'), '13/12/2026 · 23:36 BRT');
  assert.equal(formatSyncDate(null), 'Indisponível');
});

test('só confirma a publicação quando identifica o conteúdo e uma sincronização recente', () => {
  const sameData = { data_hash: hash, data_synced_at: sync };
  assert.equal(publicationStatus(hash, sync, sameData, last + day).state, 'same');
  for (const remote of [null, {}, { data_hash: 'quebrado' }]) {
    assert.equal(publicationStatus(hash, sync, remote, last + day).state, 'unknown');
  }
  assert.equal(publicationStatus(hash, sync, sameData, last + 7 * day).state, 'stale');
  assert.equal(publicationStatus(hash, sync, sameData, last - day).state, 'unknown');
  assert.equal(publicationStatus(null, sync, sameData, last + day).state, 'unknown');
});

test('uma nova sincronização só vale para uma cópia com os mesmos dados', () => {
  const recent = new Date(last + 8 * day).toISOString();
  const pub = { data_hash: hash, data_synced_at: recent };
  assert.deepEqual(publicationStatus(hash, sync, pub, last + 9 * day), { state: 'same', syncedAt: recent });
  assert.deepEqual(publicationStatus('000000000000', sync, pub, last + 9 * day), { state: 'different', syncedAt: sync });
  assert.deepEqual(publicationStatus(hash, recent, { data_hash: hash, data_synced_at: sync }, last + 9 * day),
    { state: 'same', syncedAt: recent });
});

test('declinação zero é válida e uma estimativa é identificada como tal', () => {
  assert.equal(declinationForBase({ magnetic_variation: 0 }), 0);
  assert.equal(formatDeclination(0), '0°');
  assert.equal(formatDeclination(-22), '22° W');
  const base = { arp_lat: -10, arp_lon: -48, magnetic_variation: null };
  const estimate = declinationForBase(base);
  assert.equal(estimate, magneticDeclination(base.arp_lat, base.arp_lon));
  assert.match(formatDeclination(estimate, true), /\(est\.\)/);
});
