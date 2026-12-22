const MAX_CONSECUTIVE_MISSES = 3;
const MAX_WAIT_WITHOUT_CARD_MS = 20_000;

/**
 * Write one card, show it, then start the next. Nothing is requested ahead of
 * time, so a slow or failed card never holds back one that is ready.
 *
 * Topics repeat only after every other one had a turn. A topic that fails is
 * skipped for the rest of the run. The run stops with an error when several
 * cards fail in a row, or when no other topic is left to try.
 */
export async function runCardsOneByOne<Topic extends { path: readonly string[] }, Card>({ count, signal, topics, write, show, pause }: {
  count: number;
  signal: AbortSignal;
  /** Topic choices, best first. Read again for each card so changes apply to the next one. */
  topics: (limit: number) => Topic[];
  write: (topic: Topic, position: number) => Promise<Card>;
  /** Return false when the reader has already seen this card. */
  show: (card: Card) => boolean;
  /** Checked between cards. */
  pause?: () => boolean;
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
      lastShownAt = performance.now();
      // Let the page paint this card and handle Stop before the next request.
      if (shown < count) await new Promise(resolve => setTimeout(resolve, 0));
    } catch (error) {
      if (signal.aborted) break;
      failed.add(choice.key);
      lastError = error;
      if (++misses >= MAX_CONSECUTIVE_MISSES || performance.now() - lastShownAt >= MAX_WAIT_WITHOUT_CARD_MS) throw error;
    }
  }
  return shown;
}
