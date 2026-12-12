import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const wrapper = fileURLToPath(new URL('../custom-server.js', import.meta.url));
function loadWrapper(overrides = {}) {
  const env = { ...process.env };
  for (const key of ['SERVER_PORT', 'PORT', 'BIND_HOST', 'HOSTNAME']) delete env[key];
  Object.assign(env, overrides);
  const result = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(wrapper)}); console.log(JSON.stringify({port:process.env.PORT, hostname:process.env.HOSTNAME}));`], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('panel SERVER_PORT takes precedence over PORT and container HOSTNAME', () => {
  assert.deepEqual(loadWrapper({ SERVER_PORT: '43452', PORT: '1337', HOSTNAME: 'container-id' }), { port: '43452', hostname: '0.0.0.0' });
});

test('ordinary PORT, default port, and dedicated bind override remain supported', () => {
  assert.deepEqual(loadWrapper({ PORT: '42424', BIND_HOST: '127.0.0.1' }), { port: '42424', hostname: '127.0.0.1' });
  assert.deepEqual(loadWrapper(), { port: '1337', hostname: '0.0.0.0' });
});

function standaloneFixture(t, nested) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'router-startup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const app = nested ? path.join(dir, '.next', 'standalone') : dir;
  fs.mkdirSync(app, { recursive: true });
  fs.copyFileSync(wrapper, path.join(dir, 'custom-server.js'));
  if (nested) fs.copyFileSync(wrapper, path.join(app, 'custom-server.js'));
  fs.writeFileSync(path.join(app, 'server.js'), `console.log(JSON.stringify({ entry: 'standalone', port: process.env.PORT, hostname: process.env.HOSTNAME, hooked: require('http').createServer.toString().includes('x-9r-peer-token') }));`);
  return { dir, app };
}

test('npm start does not force the development port', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(pkg.scripts.start, 'node custom-server.js');
});

test('missing standalone build fails with rebuild guidance instead of next start', t => {
  const { dir, app } = standaloneFixture(t, false);
  fs.unlinkSync(path.join(app, 'server.js'));
  const result = spawnSync(process.execPath, [path.join(dir, 'custom-server.js')], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /npm run build/);
  assert.doesNotMatch(result.stderr, /Cannot find module|next start/);
});

test('standalone entry serves real HTTP through peer sanitization and starts background hooks', async t => {
  const { dir, app } = standaloneFixture(t, false);
  // A minimal generated-entry seam: real Node HTTP server, no Next/network dependencies.
  fs.writeFileSync(path.join(app, 'server.js'), `
    const http = require('http');
    http.createServer((req, res) => res.end(JSON.stringify({
      headers: req.headers, trusted: req.headers['x-9r-peer-token'] === process.env.NINEROUTER_PEER_TOKEN
    }))).listen(Number(process.env.PORT), process.env.HOSTNAME, function () {
      console.log(JSON.stringify({ port: this.address().port, address: this.address().address, background: !!global.__appBootstrapped }));
    });
  `);
  const child = spawn(process.execPath, [path.join(dir, 'custom-server.js')], {
    env: { ...process.env, SERVER_PORT: '0', BIND_HOST: '127.0.0.1', DISABLE_SOLANA_BRIDGE: '1', DISABLE_FREEPI_BRIDGE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => child.kill('SIGKILL'));
  const address = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not listen')), 5000);
    child.stdout.once('data', data => { clearTimeout(timer); resolve(JSON.parse(data.toString().trim())); });
    child.once('error', reject);
  });
  assert.equal(address.address, '127.0.0.1');
  assert.equal(address.background, true);
  const response = await fetch(`http://127.0.0.1:${address.port}/`, { headers: { 'x-9r-real-ip': 'spoofed', 'x-9r-peer-token': 'forged' } });
  const body = await response.json();
  assert.equal(body.trusted, true);
  assert.equal(body.headers['x-9r-real-ip'], '127.0.0.1');
  assert.notEqual(body.headers['x-9r-peer-token'], 'forged');
});

for (const nested of [false, true]) {
  test(`starts generated standalone server with hooks (${nested ? 'repository delegation' : 'published package'})`, t => {
    const { dir } = standaloneFixture(t, nested);
    const result = spawnSync(process.execPath, [path.join(dir, 'custom-server.js')], {
      env: { ...process.env, SERVER_PORT: '43452', PORT: '1337', HOSTNAME: 'container-id' }, encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { entry: 'standalone', port: '43452', hostname: '0.0.0.0', hooked: true });
    assert.doesNotMatch(result.stderr, /next start/);
  });
}
