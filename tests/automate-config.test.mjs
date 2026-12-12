import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { register } from "node:module";
register("./alias-resolver.mjs", import.meta.url);
import { TABLES, buildCreateTableSql } from "../src/lib/db/schema.js";
import automateMigration from "../src/lib/db/migrations/008-add-automate-tables.js";

// Use real, isolated SQLite without starting application backup schedulers.
const db = new DatabaseSync(":memory:");
global._dbAdapter = { instance: {
  get: (sql, params = []) => db.prepare(sql).get(...params),
  run: (sql, params = []) => db.prepare(sql).run(...params),
  all: (sql, params = []) => db.prepare(sql).all(...params),
} };
const { getAutomateConfig, updateAutomateConfig } = await import("../src/lib/db/repos/automateRepo.js");

test("automation config ignores retired bot fields on fresh and upgraded databases", async () => {
  assert.equal(TABLES.automateConfig.columns.whatsappRecipient, undefined);
  db.exec(buildCreateTableSql("automateConfig", TABLES.automateConfig));
  assert.equal("whatsappRecipient" in await getAutomateConfig(), false);
  await updateAutomateConfig({ enabled: true, telegramBotToken: "token", telegramChatId: "chat", timeWindowValue: 30, timeWindowUnit: "minutes", kiroFarmProxy: false, whatsappRecipient: "old", whatsappAdminNumbers: "admins" });
  let config = await getAutomateConfig();
  assert.equal(config.telegramBotToken, "token");
  assert.equal(config.telegramChatId, "chat");
  assert.equal(config.kiroFarmProxy, false);
  assert.equal(config.timeWindowHours, 0.5);
  assert.doesNotMatch(db.prepare("SELECT data FROM automateConfig").get().data, /whatsapp/i);
  assert.equal("whatsappRecipient" in config, false);

  // Historical migration is retained, repeatable, and never drops existing data.
  automateMigration.up(db);
  automateMigration.up(db);
  db.prepare("UPDATE automateConfig SET whatsappRecipient = ?, data = ?").run("legacy", JSON.stringify({ whatsappRecipient: "legacy-json", whatsappAdminNumbers: "admins", notifyOnDisable: false, kiroFarmHuman: false }));
  config = await getAutomateConfig();
  assert.equal(Object.keys(config).some((key) => /^whatsapp/i.test(key)), false);
  assert.equal(config.telegramBotToken, "token");
  assert.equal(config.notifyOnDisable, false);
  assert.equal(config.kiroFarmHuman, false);
  await updateAutomateConfig({ ...config, whatsappRecipient: "ignored", whatsappAdminNumbers: "ignored" });
  assert.doesNotMatch(db.prepare("SELECT data FROM automateConfig").get().data, /whatsapp/i);
  assert.equal(db.prepare("SELECT whatsappRecipient FROM automateConfig").get().whatsappRecipient, "legacy");
  assert.equal((await getAutomateConfig()).telegramChatId, "chat");
  db.close();
});
