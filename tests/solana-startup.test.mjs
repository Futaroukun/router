import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../custom-server.js', import.meta.url), 'utf8');
function harness(status) {
  const start = source.indexOf('async function spawnSolanaBridge()');
  const end = source.indexOf('\nasync function startSolanaBridgeSupervisor()', start);
  const calls = [];
  const warnings = [];
  const context = {
    solanaBridgeConfig: () => ({python:'/usr/bin/python3',script:'/app/solana2api.py',cwd:'/app'}),
    fs: {existsSync: () => true}, process: {env:{SOLANA2API_HEADLESS:'1'}},
    spawnSync: (...args) => {calls.push(['preflight',...args]); return {status,stderr:'missing dependency'};},
    spawn: (...args) => {calls.push(['spawn',...args]); return {pid:1,on(){}};},
    console: {log(){},error: (...a) => warnings.push(a.join(' ')),warn(){}},
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start,end),context);
  return {context,calls,warnings};
}
test('missing Python prerequisites skip Solana instead of entering the restart loop', async () => {
  const h = harness(1);
  await h.context.spawnSolanaBridge();
  assert.equal(h.calls.filter(c => c[0] === 'preflight').length,1);
  assert.equal(h.calls.filter(c => c[0] === 'spawn').length,0);
  assert.match(h.warnings.join(' '), /missing dependency/);
});
test('ready Solana bridge exposes stderr for diagnosis', async () => {
  const h = harness(0);
  await h.context.spawnSolanaBridge();
  const call = h.calls.find(c => c[0] === 'spawn');
  assert.ok(call);
  assert.equal(call[3].stdio[2], 'inherit');
});
