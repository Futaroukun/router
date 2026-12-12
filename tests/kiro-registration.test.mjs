import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let serial = 0;
async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kiro-registration-"));
  const keys = ["ROUTERMOD_KIRO_REG_DIR", "ROUTERMOD_KIRO_REG_SCRIPT", "ROUTERMOD_KIRO_REG_ARGS", "ROUTERMOD_KIRO_REG_LOCK"];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  process.env.ROUTERMOD_KIRO_REG_LOCK = path.join(dir, "registration.lock");
  t.after(() => {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const hook = await import(`../src/lib/kiroSuspensionHook.js?test=${++serial}`);
  return { dir, hook };
}

test("missing optional registration script does not spawn or repeatedly warn", async t => {
  const { dir, hook } = await fixture(t);
  process.env.ROUTERMOD_KIRO_REG_DIR = path.join(dir, "not-installed");
  let spawns = 0;
  const warnings = [];
  t.mock.method(console, "warn", message => warnings.push(message));
  const runner = () => { spawns++; };
  const deps = { findRunningKrgPids: () => [] };
  assert.equal(hook.runKiroSuspensionHook("empty", runner, deps), false);
  const originalNow = Date.now;
  t.mock.method(Date, "now", () => originalNow() + 120_000);
  assert.equal(hook.runKiroSuspensionHook("empty", runner, deps), false);
  assert.equal(spawns, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /ROUTERMOD_KIRO_REG_SCRIPT/);
  assert.match(warnings[0], /unavailable/i);
  assert.equal(fs.existsSync(process.env.ROUTERMOD_KIRO_REG_LOCK), false);
  // Installing the optional script restores registration without a restart.
  fs.mkdirSync(process.env.ROUTERMOD_KIRO_REG_DIR);
  fs.writeFileSync(path.join(process.env.ROUTERMOD_KIRO_REG_DIR, "krg.js"), "");
  assert.equal(hook.runKiroSuspensionHook("installed", runner, deps), true);
  assert.equal(spawns, 1);
});

test("absolute script override runs with its own directory using the current executable", async t => {
  const { dir, hook } = await fixture(t);
  const script = path.join(dir, "replacement.cjs");
  const result = path.join(dir, "result.json");
  fs.writeFileSync(script, `require('node:fs').writeFileSync('result.json', JSON.stringify({execPath: process.execPath, cwd: process.cwd(), args: process.argv.slice(2), human: process.env.KRG_HUMAN}));`);
  process.env.ROUTERMOD_KIRO_REG_SCRIPT = script;
  process.env.ROUTERMOD_KIRO_REG_ARGS = "2 --fixture";
  assert.equal(hook.runKiroSuspensionHook("test", undefined, { findRunningKrgPids: () => [] }), true);
  for (let i = 0; i < 100 && !fs.existsSync(result); i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(fs.existsSync(result), "registration child should execute from the script directory");
  const output = JSON.parse(fs.readFileSync(result, "utf8"));
  assert.equal(output.execPath, process.execPath);
  assert.equal(output.cwd, dir);
  assert.deepEqual(output.args, ["2", "--fixture"]);
  assert.equal(output.human, process.env.KRG_HUMAN ?? "1");
});

test("relative script and directory overrides resolve from application cwd and preserve singleton", async t => {
  const { dir, hook } = await fixture(t);
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.writeFileSync(path.join(dir, "scripts", "signup.js"), "");
  process.env.ROUTERMOD_KIRO_REG_DIR = path.relative(process.cwd(), dir);
  process.env.ROUTERMOD_KIRO_REG_SCRIPT = "scripts/signup.js";
  let spawns = 0;
  const runner = config => {
    spawns++;
    assert.equal(config.cwd, dir);
    assert.equal(config.script, path.join(dir, "scripts", "signup.js"));
    assert.deepEqual(config.args, ["4"]);
    return { pid: process.pid };
  };
  const deps = { findRunningKrgPids: () => [] };
  assert.equal(hook.runKiroSuspensionHook("first", runner, deps), true);
  assert.equal(hook.runKiroSuspensionHook("second", runner, deps), false);
  assert.equal(spawns, 1);
});

test("health watchdog gates replacement requests on optional script availability (source regression)", () => {
  const source = fs.readFileSync(new URL("../src/sse/services/backgroundConnectionHealth.js", import.meta.url), "utf8");
  assert.match(source, /if \(shouldTopUpKiroPool\(refreshedConnections\) && isKiroRegistrationAvailable\(\)\)/);
});
