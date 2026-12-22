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

/**
 * Write one card, show it, then start the next. Nothing is requested ahead of
 * time, so a slow or failed card never holds back one that is ready.
 *
 * Topics repeat only after every other one had a turn. A topic that fails is
 * skipped for the rest of the run. The run stops with an error when several
 * cards fail in a row, or when no other topic is left to try. When Wikipedia
 * asks for a break, the run waits and then carries on.
 */
export async function runCardsOneByOne<Topic extends { path: readonly string[] }, Card>({ count, signal, topics, write, show, pause, onWait }: {
  count: number;
  signal: AbortSignal;
  /** Topic choices, best first. Read again for each card so changes apply to the next one. */
  topics: (limit: number) => Topic[];
  write: (topic: Topic, position: number) => Promise<Card>;
  /** Return false when the reader has already seen this card. */
  show: (card: Card) => boolean;
  /** Checked between cards. */
  pause?: () => boolean;
  /** Called with the wait in milliseconds when Wikipedia is busy, then with null. */
  onWait?: (ms: number | null) => void;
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
  while (shown < count && !signal.aborted && !pause?.()) {
    const choice = nextTopic();
    if (!choice) {
      if (misses) throw lastError;
      break;
    }
    used.add(choice.key);
    try {
      const card = await write(choice.topic, shown);
      if (signal.aborted) break;
      if (!show(card)) throw new Error("No new facts turned up for these topics. Try again or choose another topic.");
      shown++;
      misses = 0;
      paused = 0;
      lastShownAt = performance.now();
      // Let the page paint this card and handle Stop before the next request.
      if (shown < count) await new Promise(resolve => setTimeout(resolve, 0));
    } catch (error) {
      if (signal.aborted) break;
      if (error instanceof WikipediaBusyError) {
        if (paused + error.retryAfterMs > MAX_PAUSE_MS) throw error;
        // The topic is fine, so keep it available.
        used.delete(choice.key);
        paused += error.retryAfterMs;
        lastShownAt += error.retryAfterMs;
        onWait?.(error.retryAfterMs);
        await sleep(error.retryAfterMs, signal);
        onWait?.(null);
        continue;
      }
      failed.add(choice.key);
      lastError = error;
      if (++misses >= MAX_CONSECUTIVE_MISSES || performance.now() - lastShownAt >= MAX_WAIT_WITHOUT_CARD_MS) throw error;
    }
  }
  return shown;
}
