#!/usr/bin/env node
// Run all official data syncs sequentially.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataRoot } from './lib/sync.mjs';
import { WAIT_FOR_AMENDMENT } from './lib/amendments.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const files = [
  'src/data/aerodromes.json', 'src/data/waypoints.json', 'src/data/airways.json',
  'src/fir-boundaries.json', 'src/tma-boundaries.json', 'src/ctr-boundaries.json',
  'src/data/metadata.json',
];

// Não misture ciclos se a fonte trocar de emenda durante a sincronização.
// A nova base só sai da pasta temporária após a conferência dos metadados.
function sync(stage) {
  mkdirSync(resolve(stage, 'src/data'), { recursive: true });
  const previous = 'src/data/airways.json';
  if (existsSync(resolve(dataRoot, previous))) {
    copyFileSync(resolve(dataRoot, previous), resolve(stage, previous));
  }

  for (const [script, ...args] of [
    ['sync-airways.mjs'], ['sync-aerodromes.mjs'], ['sync-waypoints.mjs'],
    ['sync-airspace.mjs'], ['check-data.mjs', '--write-metadata'],
  ]) {
    const result = spawnSync(process.execPath, [resolve(__dirname, script), ...args], {
      stdio: 'inherit', env: { ...process.env, ATC_SYNC_ROOT: stage },
    });
    if (result.error) throw result.error;
    if (result.status === WAIT_FOR_AMENDMENT) {
      console.log('Atualizacao adiada. Arquivos locais preservados.');
      return WAIT_FOR_AMENDMENT;
    }
    if (result.status !== 0) throw new Error(`${script} exited with code ${result.status}`);
  }

  mkdirSync(resolve(dataRoot, 'src/data'), { recursive: true });
  for (const file of files) copyFileSync(resolve(stage, file), resolve(dataRoot, file));
  console.log('\nSync completo. Use `git diff src/` para revisar as mudancas.');
  return 0;
}

const stage = mkdtempSync(resolve(tmpdir(), 'atc-sync-'));
try {
  process.exitCode = sync(stage);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
