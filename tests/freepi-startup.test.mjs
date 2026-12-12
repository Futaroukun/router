import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../custom-server.js', import.meta.url), 'utf8');
function harness() {
  const logs = [], spawned = [];
  let now = 120000, token = false;
  const context = {
    process: {env: {}}, path: {dirname: () => '/bridge', join: (...p) => p.join('/')},
    os: {homedir: () => '/home/test'}, fs: {existsSync: () => token},
    freepiBridgeConfig: () => ({healthUrl: 'http://localhost/health', binary: '/bridge/freepi'}),
    isBridgeHealthy: async () => false,
    freepiBridgeStopping: false, freepiBridgeChild: null, freepiBridgeLastLogAt: 0,
    freepiBridgeStatus: null, freepiBridgeStarting: false,
    Date: {now: () => now},
    console: Object.fromEntries(['log','warn','error'].map(k => [k, (...a) => logs.push(a.join(' '))])),
    spawn: (...args) => { spawned.push(args); return {pid: 123, on(){}}; },
  };
  vm.createContext(context);
  const start = source.indexOf('async function spawnFreepiBridge()');
  const end = source.indexOf('\nfunction stopFreepiBridgeSupervisor()', start);
  vm.runInContext(source.slice(start, end), context);
  return {context, logs, spawned, advance() { now += 61000; }, signIn() {token = true;} };
}

test('FreePi waiting status is one-time while late sign-in still starts the bridge', async () => {
  const h = harness();
  await h.context.startFreepiBridgeSupervisor();
  for (let i = 0; i < 5; i++) { h.advance(); await h.context.startFreepiBridgeSupervisor(); }
  assert.equal(h.logs.filter(l => /sign-in/.test(l)).length, 1);
  assert.equal(h.spawned.length, 0);
  h.signIn();
  await h.context.startFreepiBridgeSupervisor();
  assert.equal(h.spawned.length, 1);
});

test('FreePi does not spawn duplicate children while health is warming up', async () => {
  const h = harness();
  h.signIn();
  await h.context.startFreepiBridgeSupervisor();
  await h.context.startFreepiBridgeSupervisor();
  assert.equal(h.spawned.length, 1);
});

test('FreePi healthy status is emitted only on transition', async () => {
  const h = harness();
  h.context.isBridgeHealthy = async () => true;
  await h.context.startFreepiBridgeSupervisor();
  h.advance();
  await h.context.startFreepiBridgeSupervisor();
  assert.equal(h.logs.length, 1);
  assert.match(h.logs[0], /healthy/);
  assert.equal(h.spawned.length, 0);
});

test('disabled FreePi does not check health or spawn', async () => {
  const h = harness();
  h.context.process.env.DISABLE_FREEPI_BRIDGE = '1';
  h.context.isBridgeHealthy = async () => { throw new Error('unexpected health request'); };
  await h.context.startFreepiBridgeSupervisor();
  assert.equal(h.logs.length, 0);
  assert.equal(h.spawned.length, 0);
});

test('FreePi missing binary is actionable once, not repeated each poll', async () => {
  const h = harness();
  h.signIn();
  h.context.freepiBridgeConfig = () => ({healthUrl:'http://localhost/health',binary:null});
  await h.context.startFreepiBridgeSupervisor();
  await h.context.startFreepiBridgeSupervisor();
  assert.equal(h.logs.length, 1);
  assert.match(h.logs[0], /install-freepi-bridge/);
});
