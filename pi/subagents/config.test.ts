import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  clearAgentModel,
  filterModels,
  globalConfigPath,
  localConfigPath,
  readConfig,
  resolveAgentModel,
  setAgentModel,
  writeConfig,
} from "./config.ts";

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "subagents-config-"));
}

test("caminhos global e local", () => {
  assert.equal(globalConfigPath("/home/x/.pi/agent"), "/home/x/.pi/agent/subagents.json");
  assert.equal(localConfigPath("/proj"), "/proj/.pi/subagents.json");
});

test("precedência: tool > local > global > frontmatter > nenhum", () => {
  const local = { models: { worker: "local/modelo" } };
  const global = { models: { worker: "global/modelo", scout: "global/scout" } };

  assert.deepEqual(
    resolveAgentModel({
      paramsModel: "param/modelo",
      agent: "worker",
      frontmatterModel: "fm/modelo",
      local,
      global,
    }),
    { model: "param/modelo", source: "param" },
  );
  assert.deepEqual(
    resolveAgentModel({ agent: "worker", frontmatterModel: "fm/modelo", local, global }),
    { model: "local/modelo", source: "local" },
  );
  assert.deepEqual(
    resolveAgentModel({ agent: "scout", frontmatterModel: "fm/modelo", local, global }),
    { model: "global/scout", source: "global" },
  );
  assert.deepEqual(
    resolveAgentModel({
      agent: "outro",
      frontmatterModel: "fm/modelo",
      local,
      global,
    }),
    { model: "fm/modelo", source: "frontmatter" },
  );
  assert.deepEqual(resolveAgentModel({ agent: "outro", local: { models: {} }, global: { models: {} } }), {
    source: "none",
  });
});

test("readConfig: arquivo ausente vira config vazia sem erro", () => {
  const dir = tempDir();
  const result = readConfig(join(dir, "subagents.json"));
  assert.deepEqual(result, { config: { models: {} } });
});

test("readConfig: JSON inválido e models não-string viram vazio com erro", () => {
  const dir = tempDir();
  const broken = join(dir, "broken.json");
  writeFileSync(broken, "{ nope", "utf8");
  const r1 = readConfig(broken);
  assert.deepEqual(r1.config, { models: {} });
  assert.match(r1.error ?? "", /JSON inválido/);

  const badModels = join(dir, "bad.json");
  writeFileSync(badModels, JSON.stringify({ keep: 1, models: { worker: 42 } }), "utf8");
  const r2 = readConfig(badModels);
  assert.deepEqual(r2.config, { keep: 1, models: {} });
  assert.match(r2.error ?? "", /worker/);

  const badShape = join(dir, "shape.json");
  writeFileSync(badShape, JSON.stringify({ models: [] }), "utf8");
  const r3 = readConfig(badShape);
  assert.deepEqual(r3.config, { models: {} });
  assert.match(r3.error ?? "", /"models"/);
});

test("writeConfig cria diretório e preserva chave desconhecida", () => {
  const dir = tempDir();
  const path = join(dir, "sub", "subagents.json");
  assert.equal(existsSync(path), false);
  writeConfig(path, { models: { worker: "provider/modelo" }, outraChave: true });
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {
    models: { worker: "provider/modelo" },
    outraChave: true,
  });

  const roundTrip = readConfig(path);
  assert.equal(roundTrip.error, undefined);
  assert.deepEqual(roundTrip.config, { models: { worker: "provider/modelo" }, outraChave: true });
});

test("setAgentModel e clearAgentModel mexem só no agent indicado", () => {
  const base = { models: { scout: "a/b" }, keep: 1 };
  const set = setAgentModel(base, "worker", "c/d");
  assert.deepEqual(set, { models: { scout: "a/b", worker: "c/d" }, keep: 1 });
  assert.deepEqual(base, { models: { scout: "a/b" }, keep: 1 });

  const cleared = clearAgentModel(set, "scout");
  assert.deepEqual(cleared, { models: { worker: "c/d" }, keep: 1 });
});

test("filterModels: substring case-insensitive, ordem preservada e sem duplicatas", () => {
  assert.deepEqual(
    filterModels(["opencode-go/deepseek-v4.1-flash", "anthropic/claude", "opencode-go/deepseek-v3"], "DEEPSEEK"),
    ["opencode-go/deepseek-v4.1-flash", "opencode-go/deepseek-v3"],
  );
  assert.deepEqual(filterModels(["a", "b", "a"], ""), ["a", "b"]);
  assert.deepEqual(filterModels(["a"], "zzz"), []);
});
