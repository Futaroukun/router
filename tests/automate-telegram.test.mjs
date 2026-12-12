import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Stub only application persistence boundaries; execute the real tracker and
// notification formatter. No Next server or installed third-party deps needed.
test("failure threshold still disables a connection and delivers a Telegram alert", async (t) => {
  const calls = [];
  const config = { enabled: true, failureThreshold: 2, timeWindowHours: 1, telegramBotToken: "test-token", telegramChatId: "test-chat" };
  const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
  const stateKey = `__telegramRemovalTest${Date.now()}`;
  globalThis[stateKey] = {
    getAutomateConfig: async () => config,
    recordFailure: async (...args) => calls.push({ failure: args }),
    getRecentFailures: async () => [{}, {}],
    updateProviderConnection: async (...args) => calls.push({ update: args }),
  };
  const boundary = stub(`export const { getAutomateConfig, recordFailure, getRecentFailures, updateProviderConnection } = globalThis[${JSON.stringify(stateKey)}];`);
  let source = readFileSync(new URL("../src/lib/automate/failureTracker.js", import.meta.url), "utf8");
  source = source.replaceAll('"@/lib/db/repos/automateRepo"', JSON.stringify(boundary))
    .replaceAll('"@/lib/localDb"', JSON.stringify(boundary))
    .replaceAll('"./notificationFormat.js"', JSON.stringify(new URL("../src/lib/automate/notificationFormat.js", import.meta.url).href))
    .replaceAll('"@/shared/constants/providers.js"', JSON.stringify(stub('export const resolveProviderId = (provider) => provider;')))
    .replaceAll('"open-sse/config/errorConfig.js"', JSON.stringify(new URL("../open-sse/config/errorConfig.js", import.meta.url).href));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return Response.json({ ok: true });
  };
  t.after(() => { globalThis.fetch = originalFetch; delete globalThis[stateKey]; });
  const { trackModelFailure } = await import(stub(source));
  await trackModelFailure("provider", "model", "connection", "upstream failure");
  assert.deepEqual(calls.find((call) => call.update)?.update, ["connection", { isActive: false }]);
  const alert = calls.find((call) => call.url);
  assert.equal(alert.url, "https://api.telegram.org/bottest-token/sendMessage");
  assert.equal(alert.body.chat_id, "test-chat");
  assert.match(alert.body.text, /RouterMod Auto-Disable/);
  assert.equal(calls.filter((call) => call.url).length, 1);
  await trackModelFailure("provider", "model", "connection", "upstream failure");
  assert.equal(calls.filter((call) => call.url).length, 1, "cooldown prevents duplicate alerts");
  config.enabled = false;
  await trackModelFailure("provider", "other-model", "other-connection", "error");
  assert.equal(calls.filter((call) => call.failure).length, 2);
});
