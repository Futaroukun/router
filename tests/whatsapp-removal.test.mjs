import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

test("removed bot cannot be launched or called by the application", () => {
  for (const path of [
    "whatsapp-bot.mjs",
    "src/lib/wa-service.js",
    "src/lib/automate/botSupervisor.js",
    "src/lib/automate/whatsappControl.js",
    "src/lib/automate/whatsappQueue.js",
    "src/app/api/automate/whatsapp/route.js",
    "src/app/api/automate/test-whatsapp/route.js",
    "src/app/api/automate/key-usage/route.js",
  ]) assert.equal(existsSync(new URL(path, root)), false, `${path} must be removed`);
  for (const path of ["src/instrumentation.js", "src/lib/automate/failureTracker.js", "src/app/api/automate/config/route.js", "src/app/(dashboard)/dashboard/automate/page.js"]) {
    assert.doesNotMatch(read(path), /whatsapp|zapo|botSupervisor|testingWa|waState|handlePair/i, path);
  }
  const deps = JSON.parse(read("package.json")).dependencies;
  assert.equal(deps["zapo-js"], undefined);
  assert.equal(deps["@zapo-js/store-sqlite"], undefined);
  assert.equal(deps.express, undefined);
  assert.match(read("src/lib/automate/failureTracker.js"), /api\.telegram\.org/);
  assert.match(read("src/app/(dashboard)/dashboard/automate/page.js"), /handleTestTelegram/);
  assert.equal(existsSync(new URL("src/app/api/automate/test-telegram/route.js", root)), true);
});
