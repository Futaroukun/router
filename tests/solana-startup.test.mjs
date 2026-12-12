import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFile} from 'node:child_process';

const source = fs.readFileSync(new URL('../custom-server.js', import.meta.url), 'utf8');
function harness(status) {
  const start = source.indexOf('async function spawnSolanaBridge()');
  const end = source.indexOf('\nasync function startSolanaBridgeSupervisor()', start);
  const calls = [], warnings = [];
  const context = {
    solanaBridgeConfig: () => ({python:'/usr/bin/python3',script:'/app/solana2api.py',cwd:'/app'}),
    fs: {existsSync: () => true}, process: {env:{SOLANA2API_HEADLESS:'1'}},
    solanaBridgeStatus: null, solanaBridgeStopping: false,
    require: () => ({execFile: (...args) => {calls.push(['preflight',...args]); args.at(-1)(status ? new Error('failed') : null, '', status ? 'ModuleNotFoundError: fastapi' : '');}}),
    spawnSync: (...args) => {calls.push(['sync',...args]); return {status,stderr:'Traceback: ModuleNotFoundError: fastapi'};},
    spawn: (...args) => {calls.push(['spawn',...args]); return {pid:1,on(){}};},
    console: {log: (...a) => warnings.push(a.join(' ')),error: (...a) => warnings.push(a.join(' ')),warn: (...a) => warnings.push(a.join(' '))},
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start,end),context);
  return {context,calls,warnings};
}
test('missing Solana dependencies produce one actionable status without traceback or blocking startup', async () => {
  const h = harness(1);
  await h.context.spawnSolanaBridge();
  await h.context.spawnSolanaBridge();
  assert.equal(h.calls.filter(c => c[0] === 'sync').length,0);
  assert.equal(h.calls.filter(c => c[0] === 'spawn').length,0);
  assert.equal(h.warnings.length,1);
  assert.match(h.warnings[0], /optional.*unavailable/i);
  assert.match(h.warnings[0], /docs\/optional-bridges\.md/);
  assert.doesNotMatch(h.warnings[0], /Traceback/);
});
test('real Python without site packages reports unavailable once, without a traceback', async () => {
  const h = harness(0);
  h.context.solanaBridgeConfig = () => ({python:'/usr/bin/python3',script:'/bridge.py',cwd:process.cwd()});
  h.context.require = () => ({execFile: (python, args, options, callback) => execFile(python, ['-S', ...args], options, callback)});
  await h.context.spawnSolanaBridge();
  await h.context.spawnSolanaBridge();
  assert.equal(h.warnings.length, 1);
  assert.match(h.warnings[0], /ModuleNotFoundError.*fastapi/);
  assert.doesNotMatch(h.warnings[0], /Traceback/);
  assert.equal(h.calls.filter(c => c[0] === 'spawn').length, 0);
});

test('ready Solana still starts the bridge with diagnostic stderr', async () => {
  const h = harness(0);
  await h.context.spawnSolanaBridge();
  const call = h.calls.find(c => c[0] === 'spawn');
  assert.ok(call);
  assert.equal(call[3].stdio[2], 'inherit');
});
