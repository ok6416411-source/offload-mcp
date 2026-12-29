import { test } from "node:test";
import assert from "node:assert/strict";
import { complete } from "../src/router.js";
import { activeProviders } from "../src/providers.js";

const ok = (text) => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ choices: [{ message: { content: text } }] }) });
const limited = () => ({ ok: false, status: 429, headers: new Headers({ "retry-after": "30" }), text: async () => "" });

test("only providers with keys are active, respecting OFFLOAD_ORDER", () => {
  const list = activeProviders({ GROQ_API_KEY: "a", GEMINI_API_KEY: "b", OFFLOAD_ORDER: "gemini,groq" });
  assert.deepEqual(list.map((p) => p.id), ["gemini", "groq"]);
});

test("model override via env", () => {
  const [p] = activeProviders({ GROQ_API_KEY: "a", OFFLOAD_GROQ_MODEL: "x-model" });
  assert.equal(p.model, "x-model");
});

test("falls back to the next provider on 429", async () => {
  const calls = [];
  const fetch = async (url) => { calls.push(url); return url.includes("groq") ? limited() : ok("hi"); };
  const r = await complete({ prompt: "x" }, { fetch, env: { GROQ_API_KEY: "a", MISTRAL_API_KEY: "b" } });
  assert.equal(r.provider, "mistral");
  assert.equal(r.text, "hi");
  assert.equal(calls.length, 2);
});

test("clear error without keys", async () => {
  await assert.rejects(complete({ prompt: "x" }, { env: {} }), /No provider configured/);
});

test("setup keeps other MCP servers when adding offload", async () => {
  const { mergeConfig } = await import("../src/setup.js");
  const out = mergeConfig({ theme: "dark", mcpServers: { other: { command: "x" } } }, { GEMINI_API_KEY: "k" });
  assert.equal(out.mcpServers.other.command, "x");
  assert.equal(out.theme, "dark");
  assert.deepEqual(out.mcpServers.offload.env, { GEMINI_API_KEY: "k" });
});

test("discovers a new model when the configured one is gone", async () => {
  process.env.OFFLOAD_HOME = (await import("node:os")).tmpdir() + "/offload-test-" + Date.now();
  const fetch = async (url, opts) => {
    if (url.endsWith("/models")) return { ok: true, json: async () => ({ data: [
      { id: "whisper-large-v3" }, { id: "llama-4-maverick-17b-128e-instruct" }, { id: "llama-3.1-8b-instant" }, { id: "openai/gpt-oss-120b" } ] }) };
    const model = JSON.parse(opts.body).model;
    if (model === "llama-3.3-70b-versatile")
      return { ok: false, status: 400, headers: new Headers(), text: async () => '{"error":{"message":"The model `llama-3.3-70b-versatile` has been decommissioned"}}' };
    return ok("worked with " + model);
  };
  const r = await complete({ prompt: "x" }, { fetch, env: { GROQ_API_KEY: "a" } });
  assert.match(r.text, /worked with/);
  assert.notEqual(r.model, "llama-3.3-70b-versatile");
  assert.ok(!/whisper|8b/.test(r.model));
});

test("openrouter only picks :free models", async () => {
  const { pickModel } = await import("../src/models.js");
  assert.equal(pickModel(["meta-llama/llama-3.3-70b-instruct", "qwen/qwen3-235b-a22b:free"], "openrouter"), "qwen/qwen3-235b-a22b:free");
});

test("FreeAI is last by default and uses its own key for the selected Auto route", async () => {
  assert.deepEqual(activeProviders({ FREEAI_API_KEY: "another-client" }), []);
  const env = { OFFLOAD_FREEAI_API_KEY: "freeai-test", OPENROUTER_API_KEY: "other-test" };
  assert.deepEqual(activeProviders(env).map((p) => p.id), ["openrouter", "freeai"]);
  const calls = [];
  const fetch = async (url, opts) => {
    calls.push([url, opts.headers.authorization, JSON.parse(opts.body).model]);
    return ok("done");
  };
  const task = { prompt: "x", provider: "freeai" };
  const result = await complete(task, { env, fetch });
  assert.equal(result.text, "done");
  await complete(task, { env: { ...env, OFFLOAD_FREEAI_MODEL: "auto/coding:free" }, fetch });
  assert.deepEqual(calls, [
    ["https://www.freeai.com/api/v1/chat/completions", "Bearer freeai-test", "auto/chat:free"],
    ["https://www.freeai.com/api/v1/chat/completions", "Bearer freeai-test", "auto/coding:free"],
  ]);
});

test("FreeAI does not replace a stable Auto route after a model error", async () => {
  const calls = [];
  const fetch = async (url) => {
    calls.push(url);
    return { ok: false, status: 404, text: async () => "model unavailable" };
  };
  await assert.rejects(complete({ prompt: "x" }, { env: { OFFLOAD_FREEAI_API_KEY: "test" }, fetch }), /model unavailable/);
  assert.deepEqual(calls, ["https://www.freeai.com/api/v1/chat/completions"]);
});

test("Offload Cloud sync skips FreeAI keys from the config and environment", async () => {
  const { collectLocalKeys } = await import("../src/cloud.js");
  const cfg = { mcpServers: { offload: { env: { OFFLOAD_FREEAI_API_KEY: "config-test", GROQ_API_KEY: "groq-test" } } } };
  assert.deepEqual(collectLocalKeys(cfg, {}), { groq: "groq-test" });
  assert.deepEqual(collectLocalKeys({}, { OFFLOAD_FREEAI_API_KEY: "env-test" }), {});
});
