#!/usr/bin/env node
// Cross-platform wrapper for the single-file Vite build.
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Invoke Node directly so Windows does not split project paths containing spaces.
const command = process.execPath;
const args = [resolve(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', 'dist-single'];

let child;
try {
  child = spawn(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, SINGLE_FILE: '1' },
  });
} catch (err) {
  console.error(err);
  process.exit(1);
}

child.on('error', (err) => {
  console.error(err);
  process.exit(1);
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
