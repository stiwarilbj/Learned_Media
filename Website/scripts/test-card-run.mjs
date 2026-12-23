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
const { WikipediaBusyError, resolveWikipediaArticle, wikipediaBusyError } = require("../lib/wikipedia.ts");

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

/** Run with a mocked clock. `busy` lists the waits Wikipedia asks for, in order. */
async function runBusy(t, busy, { count = 2, stopWhileWaiting = false } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const controller = new AbortController();
  const waits = [], cards = [];
  let writes = 0, done = false;
  const pending = runCardsOneByOne({
    count, signal: controller.signal, topics: topicsFrom(["A", "B"]),
    async write(topic) { writes++; if (busy.length) throw new WikipediaBusyError(busy.shift()); return nameOf(topic); },
    show(card) { cards.push(card); return true; },
    onWait(ms) { waits.push(ms); if (ms && stopWhileWaiting) controller.abort(); }
  }).then(shown => ({ shown }), error => ({ error: error.message })).finally(() => { done = true; });
  while (!done) {
    await new Promise(setImmediate);
    t.mock.timers.tick(5_000);
  }
  t.mock.timers.reset();
  return { ...await pending, waits, cards, writes };
}

test("the run waits when Wikipedia is busy, then carries on with the same topics", async t => {
  const result = await runBusy(t, [20_000, 30_000]);
  assert.deepEqual(result, { shown: 2, waits: [20_000, null, 30_000, null], cards: ["A", "B"], writes: 4 });
});

test("a long limit stops the run with the time to try again", async t => {
  assert.deepEqual(await runBusy(t, [25 * 60_000]), { error: "Wikipedia is busy. Try again in 25 minutes.", waits: [], cards: [], writes: 1 });
});

test("Stop works while the run is waiting for Wikipedia", async t => {
  const { shown, writes } = await runBusy(t, [20_000], { stopWhileWaiting: true });
  assert.equal(shown, 0);
  assert.equal(writes, 1);
});

test("a limit the browser hides still counts as busy, with longer waits each time", async t => {
  let now = 1_000, reply = () => { throw new TypeError("Failed to fetch"); };
  t.mock.method(performance, "now", () => now);
  t.mock.method(globalThis, "fetch", async () => reply());
  const waitAfter = async title => {
    assert.equal(await resolveWikipediaArticle(title), undefined);
    const wait = wikipediaBusyError()?.retryAfterMs;
    now += (wait ?? 0) + 1;
    return wait;
  };
  assert.equal(await waitAfter("Server"), undefined, "a server can read the real status");
  globalThis.window = {};
  try {
    for (const expected of [2_000, 6_000, 18_000, 40_000, 40_000]) assert.equal(await waitAfter(`After ${now}`), expected);
    reply = () => new Response(JSON.stringify({ query: { pages: {} } }));
    assert.equal(await waitAfter("Recovered"), undefined);
    reply = () => { throw new TypeError("Failed to fetch"); };
    assert.equal(await waitAfter("Busy again"), 2_000, "a reply starts the backoff over");
  } finally {
    delete globalThis.window;
  }
});

/** Run with a slow card for some topics. Each write logs whether it was a quick one. */
async function runWithSlowCards({ slow, count = 4, patienceMs = 10, show = () => true, topics = topicsFrom(["A", "B", "C", "D"]) }) {
  const log = [], controller = new AbortController();
  const shown = await runCardsOneByOne({
    count, patienceMs, topics, signal: controller.signal,
    async write(topic, _, quick) {
      log.push(`${quick ? "quick" : "write"} ${nameOf(topic)}`);
      if (!quick && slow[nameOf(topic)]) return slow[nameOf(topic)](controller);
      return nameOf(topic) + (quick ? "" : "*");
    },
    show(card) { const accepted = show(card, controller); if (accepted) log.push(`show ${card}`); return accepted; }
  });
  return { shown, log };
}
const after = (ms, value) => () => new Promise(resolve => setTimeout(resolve, ms, value));

test("a run with a model opens with a quick card", async () => {
  assert.deepEqual((await runWithSlowCards({ slow: {}, count: 3 })).log, ["quick A", "show A", "write B", "show B*", "write C", "show C*"]);
  assert.deepEqual((await runWithSlowCards({ slow: {}, count: 1 })).log, ["write A", "show A*"], "a single card is worth the wait");
});

test("a slow card lets the next topic go first, then takes its turn", async () => {
  const { shown, log } = await runWithSlowCards({ slow: { B: after(30, "B*") }, patienceMs: 20 });
  assert.equal(shown, 4);
  assert.deepEqual(log, ["quick A", "show A", "write B", "quick C", "show C", "show B*", "write D", "show D*"]);
});

test("the last turn waits for a slow card, so its answer is never wasted", async () => {
  const { log } = await runWithSlowCards({ slow: { B: after(40, "B*") }, count: 2, patienceMs: 1 });
  assert.deepEqual(log, ["quick A", "show A", "write B", "show B*"]);
});

test("a slow card that repeats a quick one is dropped without giving up its topic", async () => {
  const seen = new Set();
  const { shown } = await runWithSlowCards({
    slow: { Only: after(20, "first") }, count: 3, patienceMs: 5, topics: () => [{ path: ["Only"] }],
    show(card) { const isNew = !seen.has(card) || card === "Only"; seen.add(card); return isNew; }
  });
  assert.equal(shown, 3);
});

test("Stop ends the wait for a slow card", async () => {
  const { shown } = await runWithSlowCards({
    slow: { B: () => new Promise(() => {}) }, patienceMs: 60_000,
    show(card, controller) { setTimeout(() => controller.abort(), 5); return true; }
  });
  assert.equal(shown, 1);
});
