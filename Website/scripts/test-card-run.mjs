import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
require("node:module")._extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename);
const { runCardsOneByOne } = require("../lib/card-run.ts");

const topicsFrom = names => limit => names.map(name => ({ path: ["Root", name] })).slice(0, limit);
const nameOf = topic => topic.path.at(-1);

/** Record what the loop does. `fails` names the topics that cannot produce a card. */
async function run({ count = 7, topics = topicsFrom(["A", "B", "C"]), fails = [], ...options } = {}) {
  const log = [];
  let writing = 0;
  const controller = new AbortController();
  const promise = runCardsOneByOne({
    count, topics, signal: controller.signal,
    async write(topic) {
      assert.equal(++writing, 1, "never write two cards at the same time");
      log.push(`write ${nameOf(topic)}`);
      await new Promise(resolve => setTimeout(resolve, 1));
      writing--;
      if (fails.includes(nameOf(topic))) throw new Error(`${nameOf(topic)} failed`);
      return nameOf(topic);
    },
    show(card) { log.push(`show ${card}`); options.onShow?.(card, controller); return !options.repeated; },
    pause: options.pause
  });
  const outcome = await promise.then(shown => ({ shown }), error => ({ error: error.message }));
  return { ...outcome, log };
}

test("shows each card before the next one is requested", async () => {
  const { shown, log } = await run({ count: 3 });
  assert.equal(shown, 3);
  assert.deepEqual(log, ["write A", "show A", "write B", "show B", "write C", "show C"]);
});

test("every topic gets a turn before one repeats", async () => {
  const { log } = await run({ count: 7 });
  assert.deepEqual(log.filter(line => line.startsWith("show")).map(line => line.at(-1)), ["A", "B", "C", "A", "B", "C", "A"]);
  assert.equal((await run({ count: 4, topics: topicsFrom(["Only"]) })).shown, 4, "one topic can fill a whole run");
});

test("the last topic is not repeated when a new round starts", async () => {
  let call = 0;
  // The weighted choice puts the topic that was just shown first in the second round.
  const topics = limit => (call++ < 2 ? topicsFrom(["A", "B"]) : topicsFrom(["B", "A"]))(limit);
  const { log } = await run({ count: 3, topics });
  assert.deepEqual(log.filter(line => line.startsWith("show")), ["show A", "show B", "show A"]);
});

test("a failed topic is skipped and never holds back the other cards", async () => {
  const { shown, log } = await run({ count: 4, fails: ["A"] });
  assert.equal(shown, 4);
  assert.equal(log.filter(line => line === "write A").length, 1);
});

test("three failures in a row stop the run with the last reason", async () => {
  const { error, log } = await run({ topics: topicsFrom(["A", "B", "C", "D"]), fails: ["A", "B", "C", "D"] });
  assert.equal(error, "C failed");
  assert.equal(log.length, 3);
});

test("the run stops as soon as no other topic is left to try", async () => {
  assert.deepEqual(await run({ topics: topicsFrom(["A"]), fails: ["A"] }), { error: "A failed", log: ["write A"] });
});

test("a card the reader has already seen counts as a miss", async () => {
  const { error, log } = await run({ repeated: true });
  assert.match(error, /No new facts/);
  assert.equal(log.filter(line => line.startsWith("write")).length, 3);
});

test("a long wait without a card stops the run early", async t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const waited = [];
  await assert.rejects(runCardsOneByOne({
    count: 7, signal: new AbortController().signal, topics: topicsFrom(["A", "B", "C"]),
    async write(topic) { waited.push(nameOf(topic)); now += 12_000; throw new Error("slow"); },
    show: () => true
  }), /slow/);
  assert.deepEqual(waited, ["A", "B"]);
});

test("Stop ends the run without starting another card", async () => {
  const { shown, log } = await run({ onShow: (_, controller) => controller.abort() });
  assert.equal(shown, 1);
  assert.deepEqual(log, ["write A", "show A"]);
});

test("Stop during a card discards it quietly", async () => {
  const controller = new AbortController();
  const shown = await runCardsOneByOne({
    count: 7, signal: controller.signal, topics: topicsFrom(["A"]),
    async write() { controller.abort(); throw new Error("canceled"); },
    show: () => assert.fail("a stopped card must not appear")
  });
  assert.equal(shown, 0);
});

test("a waiting request for one topic pauses the feed after the current card", async () => {
  let queued = false;
  const { shown, log } = await run({ onShow: card => { queued = card === "B"; }, pause: () => queued });
  assert.equal(shown, 2);
  assert.equal(log.at(-1), "show B");
});

test("topic changes apply to the next card, and removing every topic ends the run", async () => {
  let names = ["A"];
  const { shown, log, error } = await run({ topics: limit => topicsFrom(names)(limit), onShow: card => { names = card === "A" ? ["Z"] : []; } });
  assert.equal(error, undefined);
  assert.equal(shown, 2);
  assert.deepEqual(log, ["write A", "show A", "write Z", "show Z"]);
});
