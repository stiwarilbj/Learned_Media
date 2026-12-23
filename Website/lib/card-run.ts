import { WikipediaBusyError } from "./wikipedia";

const MAX_CONSECUTIVE_MISSES = 3;
const MAX_WAIT_WITHOUT_CARD_MS = 20_000;
// Wikipedia's limits reset every minute.
const MAX_PAUSE_MS = 75_000;

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const done = () => { clearTimeout(timer); signal.removeEventListener("abort", done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

async function settlesWithin(result: Promise<unknown>, ms: number, signal: AbortSignal) {
  const turn = new AbortController();
  const stop = () => turn.abort();
  signal.addEventListener("abort", stop, { once: true });
  const settled = await Promise.race([result.then(() => true), sleep(ms, turn.signal).then(() => false)]);
  signal.removeEventListener("abort", stop);
  stop(); // Clears the timer.
  return settled;
}

/**
 * Write one card, show it, then start the next. A slow or failed card never
 * holds back one that is ready.
 *
 * The first card is a quick one, so there is something to read right away. When a
 * later card needs longer than `patienceMs`, a quick card about the next topic goes
 * first. The slow card then takes the next turn, so its request is not wasted.
 *
 * Topics repeat only after every other one had a turn. A topic that fails is
 * skipped for the rest of the run. The run stops with an error when several
 * cards fail in a row, or when no other topic is left to try. When Wikipedia
 * asks for a break, the run waits and then carries on.
 */
export async function runCardsOneByOne<Topic extends { path: readonly string[] }, Card>({ count, signal, topics, write, show, pause, onWait, patienceMs }: {
  count: number;
  signal: AbortSignal;
  /** Topic choices, best first. Read again for each card so changes apply to the next one. */
  topics: (limit: number) => Topic[];
  /** A quick card doesn't wait for a model. */
  write: (topic: Topic, position: number, quick: boolean) => Promise<Card>;
  /** Return false when the reader has already seen this card. */
  show: (card: Card) => boolean;
  /** Checked between cards. */
  pause?: () => boolean;
  /** Called with the wait in milliseconds when Wikipedia is busy, then with null. */
  onWait?: (ms: number | null) => void;
  /** How long a turn waits for a slow card. Leave it out when every card is quick. */
  patienceMs?: number;
}) {
  const used = new Set<string>();
  const failed = new Set<string>();
  const nextTopic = () => {
    const choices = topics(new Set([...used, ...failed]).size + 1)
      .map(topic => ({ topic, key: topic.path.join("\u0000") }))
      .filter(choice => !failed.has(choice.key));
    const unused = choices.find(choice => !used.has(choice.key));
    if (unused) return unused;
    // Every topic had a turn. Start over, without repeating the last one if possible.
    const last = [...used].at(-1);
    used.clear();
    return choices.find(choice => choice.key !== last) ?? choices[0];
  };

  let shown = 0;
  let misses = 0;
  let paused = 0;
  let lastError: unknown;
  let lastShownAt = performance.now();
  /** The card being written, and whether a quick card has gone ahead of it. */
  let current: { key: string; result: Promise<{ card: Card } | { error: unknown }>; overtaken: boolean; patient: boolean } | undefined;
  const start = (choice: NonNullable<ReturnType<typeof nextTopic>>, quick: boolean) => {
    used.add(choice.key);
    const result = write(choice.topic, shown, quick).then(card => ({ card }), (error: unknown) => ({ error }));
    return { key: choice.key, result, overtaken: false, patient: patienceMs === undefined || quick };
  };
  const published = async () => {
    shown++;
    misses = 0;
    paused = 0;
    lastShownAt = performance.now();
    // Let the page paint this card and handle Stop before the next request.
    if (shown < count) await new Promise(resolve => setTimeout(resolve, 0));
  };
  while (shown < count && !signal.aborted && !pause?.()) {
    if (!current) {
      const choice = nextTopic();
      if (!choice) {
        if (misses) throw lastError;
        break;
      }
      current = start(choice, patienceMs !== undefined && !shown && count > 1);
    }
    // The last turn waits for the slow card, so none is left behind.
    if (!current.patient && shown < count - 1 && !await settlesWithin(current.result, patienceMs!, signal)) {
      if (signal.aborted) break;
      const choice = nextTopic();
      const quick = choice && await start(choice, true).result;
      if (signal.aborted) break;
      if (quick && "card" in quick && show(quick.card)) {
        current.overtaken = true;
        await published();
      } else current.patient = true;
      continue;
    }
    const { key, overtaken, result } = current;
    const written = await result;
    current = undefined;
    if (signal.aborted) break;
    let error: unknown;
    if ("card" in written) {
      if (show(written.card)) {
        await published();
        continue;
      }
      // A quick card said the same thing first. The topic itself is fine.
      if (overtaken) continue;
      error = new Error("No new facts turned up for these topics. Try again or choose another topic.");
    } else error = written.error;
    if (error instanceof WikipediaBusyError) {
      if (paused + error.retryAfterMs > MAX_PAUSE_MS) throw error;
      // The topic is fine, so keep it available.
      used.delete(key);
      paused += error.retryAfterMs;
      lastShownAt += error.retryAfterMs;
      onWait?.(error.retryAfterMs);
      await sleep(error.retryAfterMs, signal);
      onWait?.(null);
      continue;
    }
    failed.add(key);
    lastError = error;
    if (++misses >= MAX_CONSECUTIVE_MISSES || performance.now() - lastShownAt >= MAX_WAIT_WITHOUT_CARD_MS) throw error;
  }
  return shown;
}
