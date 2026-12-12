import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function evaluate(file, pattern, env = {}) {
  const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
  const expression = source.match(pattern)?.[1];
  assert.ok(expression, `Path expression missing in ${file}`);
  return vm.runInNewContext(expression, {
    process: { env }, DATA_DIR: '/home/container/.routermod',
    BASE: env.ROUTERMOD_WA_DIR || '/home/container/.routermod/whatsapp',
    path, join: path.join,
  });
}

test('WhatsApp worker and dashboard use the same non-root data paths', () => {
  assert.equal(evaluate('../whatsapp-bot.mjs', /const BASE = ([^;]+);/), '/home/container/.routermod/whatsapp');
  assert.equal(evaluate('../whatsapp-bot.mjs', /const DB_PATH = ([^;]+);/), '/home/container/.routermod/db/whatsapp.sqlite');
  assert.equal(evaluate('../src/lib/automate/whatsappQueue.js', /export const WHATSAPP_DB_PATH =\s*([^;]+);/), '/home/container/.routermod/db/whatsapp.sqlite');
  assert.equal(evaluate('../src/lib/automate/whatsappControl.js', /socketPath: (.+),/), '/home/container/.routermod/whatsapp/control.sock');
});

test('explicit WhatsApp path overrides remain supported', () => {
  assert.equal(evaluate('../whatsapp-bot.mjs', /const BASE = ([^;]+);/, {ROUTERMOD_WA_DIR:'/custom/wa'}), '/custom/wa');
  assert.equal(evaluate('../whatsapp-bot.mjs', /const DB_PATH = ([^;]+);/, {ROUTERMOD_WA_DB:'/custom/wa.sqlite'}), '/custom/wa.sqlite');
  assert.equal(evaluate('../src/lib/automate/whatsappControl.js', /socketPath: (.+),/, {ROUTERMOD_WA_DIR:'/custom/wa'}), '/custom/wa/control.sock');
  assert.equal(evaluate('../src/lib/automate/whatsappControl.js', /socketPath: (.+),/, {ROUTERMOD_WA_SOCKET:'/custom/control.sock'}), '/custom/control.sock');
});
