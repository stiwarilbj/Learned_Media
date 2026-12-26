import type { FactCard, WikipediaSource } from "./types";

export type SpotlightEvidence = {
  index: number;
  sentence: number;
  sourceIndex: number;
  quote: string;
  section?: string;
  link?: string;
};

export type SpotlightSourceGroup = {
  sourceIndex: number;
  source: WikipediaSource;
  evidence: SpotlightEvidence[];
};

export type SourceSpotlightModel = {
  mapped: boolean;
  sentences: string[];
  groups: SpotlightSourceGroup[][];
};

export type PassageContext = {
  status: "found" | "missing" | "ambiguous";
  before?: string;
  after?: string;
};

/** Deduplicate canonical article links while keeping saved evidence indexes aligned. */
export function normalizeSpotlightSources<T extends WikipediaSource, E extends { sourceIndex: number }>(sources: T[], evidence: E[], limit = 3) {
  const normalizedSources: T[] = [];
  const indexMap = new Map<number, number>();
  const canonicalIndexes = new Map<string, number>();
  sources.forEach((source, oldIndex) => {
    const canonical = (source.canonicalUrl ?? source.url).split("#", 1)[0];
    if (!source.title || !canonical) return;
    const existing = canonicalIndexes.get(canonical);
    if (existing !== undefined) {
      indexMap.set(oldIndex, existing);
      return;
    }
    if (normalizedSources.length >= limit) return;
    const nextIndex = normalizedSources.length;
    normalizedSources.push(source);
    canonicalIndexes.set(canonical, nextIndex);
    indexMap.set(oldIndex, nextIndex);
  });
  return {
    sources: normalizedSources,
    evidence: evidence.map((item) => ({ ...item, sourceIndex: indexMap.get(item.sourceIndex) ?? -1 }))
  };
}

const meaningfulStopWords = new Set("a an and are as at be been but by for from had has have he her hers him his how i if in into is it its me my of on or our she that the their them they this those through to was we were what when where which who why will with you your".split(" "));

function cleanSpaces(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function punctuationSentenceCount(value: string) {
  return (value.trim().match(/[.!?](?=(?:[\"'”’»)]|\s|$))/g) ?? []).length;
}

type SentenceSegmenter = { segment: (value: string) => Iterable<{ segment: string; index: number }> };
let sentenceSegmenter: SentenceSegmenter | null | undefined;
function getSentenceSegmenter() {
  if (sentenceSegmenter === undefined) {
    const Segmenter = (Intl as typeof Intl & { Segmenter?: new (locale: string, options: { granularity: "sentence" }) => SentenceSegmenter }).Segmenter;
    sentenceSegmenter = Segmenter ? new Segmenter("en", { granularity: "sentence" }) : null;
  }
  return sentenceSegmenter;
}

export function splitSpotlightSentences(text: string) {
  const segmenter = getSentenceSegmenter();
  const pieces = segmenter
    ? Array.from(segmenter.segment(text), item => item.segment.trim()).filter(Boolean)
    : (text.match(/[^.!?]+[.!?]+[”’\"')\]]*(?=\s|$)|[^.!?]+$/g) ?? []).map(item => item.trim()).filter(Boolean);
  return pieces;
}

function validEvidence(card: Pick<FactCard, "evidence" | "sources">) {
  const evidence = card.evidence ?? [];
  return evidence.every(item => Number.isInteger(item.sentence) && item.sentence >= 0
    && Number.isInteger(item.sourceIndex) && item.sourceIndex >= 0
    && item.sourceIndex < card.sources.length && typeof item.quote === "string" && item.quote.trim().length > 0);
}

export function buildSourceSpotlightModel(card: Pick<FactCard, "body" | "sentences" | "sentenceCount" | "evidence" | "sources">): SourceSpotlightModel {
  const body = cleanSpaces(card.body);
  const provided = Array.isArray(card.sentences) ? card.sentences.filter((item): item is string => typeof item === "string").map(item => item.trim()).filter(Boolean) : [];
  const evidence = card.evidence ?? [];
  let sentences: string[] = [];
  let mapped = false;

  if (provided.length > 0
    && cleanSpaces(provided.join(" ")) === body
    && (card.sentenceCount === undefined || provided.length === card.sentenceCount)
    && validEvidence(card)) {
    sentences = provided;
    mapped = true;
  } else if (Number.isInteger(card.sentenceCount) && validEvidence(card)) {
    const reconstructed = splitSpotlightSentences(card.body);
    if (reconstructed.length === card.sentenceCount && cleanSpaces(reconstructed.join(" ")) === body) {
      sentences = reconstructed;
      mapped = true;
    }
  }

  const sentenceGroups: Array<Map<number, SpotlightEvidence[]>> = mapped
    ? Array.from({ length: sentences.length }, () => new Map<number, SpotlightEvidence[]>())
    : [new Map<number, SpotlightEvidence[]>()];
  if (mapped) {
    evidence.forEach((item, index) => {
      if (item.sentence < 0 || item.sentence >= sentences.length || !card.sources[item.sourceIndex]) return;
      const list = sentenceGroups[item.sentence].get(item.sourceIndex) ?? [];
      list.push({ ...item, index });
      sentenceGroups[item.sentence].set(item.sourceIndex, list);
    });
    // A malformed evidence index makes the mapping uncertain as a whole.
    if (evidence.some(item => item.sentence < 0 || item.sentence >= sentences.length || !card.sources[item.sourceIndex])) {
      mapped = false;
      sentences = [];
      sentenceGroups.splice(0, sentenceGroups.length, new Map());
    }
  }
  if (!mapped) {
    for (const [index, item] of evidence.entries()) {
      if (!item.quote?.trim() || !card.sources[item.sourceIndex]) continue;
      const list = sentenceGroups[0].get(item.sourceIndex) ?? [];
      list.push({ ...item, sentence: -1, index });
      sentenceGroups[0].set(item.sourceIndex, list);
    }
    sentences = [card.body];
  }

  const groups = sentenceGroups.map((sourceMap, sentenceIndex) => Array.from(sourceMap.entries()).map(([sourceIndex, entries]) => ({
    sourceIndex,
    source: card.sources[sourceIndex],
    evidence: entries.sort((left, right) => left.index - right.index)
  })).sort((left, right) => left.evidence[0].index - right.evidence[0].index).map(group => ({ ...group, evidence: group.evidence.map(item => mapped ? { ...item, sentence: sentenceIndex } : item) })));
  return { mapped, sentences, groups: mapped ? groups : groups.slice(0, 1) };
}

type WordRange = { value: string; start: number; end: number };
function wordsWithRanges(text: string): WordRange[] {
  const words: WordRange[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const value = match[0].normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
    const start = match.index ?? 0;
    words.push({ value, start, end: start + match[0].length });
  }
  return words;
}

export function longestSharedPhraseRange(quote: string, sentence: string, claim = "") {
  const quoteWords = wordsWithRanges(quote);
  const targets = [sentence, claim].filter(Boolean).map(wordsWithRanges);
  for (const target of targets) {
    let best: { start: number; end: number; length: number; meaningful: number } | undefined;
    for (let left = 0; left < quoteWords.length; left++) {
      for (let right = 0; right < target.length; right++) {
        if (quoteWords[left].value !== target[right].value) continue;
        let count = 0;
        let meaningful = 0;
        while (left + count < quoteWords.length && right + count < target.length
          && quoteWords[left + count].value === target[right + count].value) {
          if (quoteWords[left + count].value.length > 2 && !meaningfulStopWords.has(quoteWords[left + count].value)) meaningful++;
          count++;
        }
        if (meaningful < 2) continue;
        if (!best || count > best.length || count === best.length && meaningful > best.meaningful) {
          best = { start: quoteWords[left].start, end: quoteWords[left + count - 1].end, length: count, meaningful };
        }
      }
    }
    if (best) return { start: best.start, end: best.end };
  }
  return undefined;
}

type SectionText = { name: string; text: string };
function sectionTexts(extract: string): SectionText[] {
  const marked: SectionText[] = [];
  const sectionMarker = /^\[Section:\s*([^\]]+)\]\s*$/gm;
  const markers = Array.from(extract.matchAll(sectionMarker));
  if (markers.length) {
    for (let index = 0; index < markers.length; index++) {
      const current = markers[index];
      const start = (current.index ?? 0) + current[0].length;
      const end = index + 1 < markers.length ? markers[index + 1].index! : extract.length;
      marked.push({ name: current[1].trim(), text: extract.slice(start, end).trim() });
    }
    return marked;
  }
  const headings = Array.from(extract.matchAll(/^={2,6}\s*(.*?)\s*={2,6}\s*$/gm));
  if (!headings.length) return [{ name: "", text: extract }];
  if ((headings[0].index ?? 0) > 0) marked.push({ name: "", text: extract.slice(0, headings[0].index).trim() });
  for (let index = 0; index < headings.length; index++) {
    const current = headings[index];
    const start = (current.index ?? 0) + current[0].length;
    const end = index + 1 < headings.length ? headings[index + 1].index! : extract.length;
    marked.push({ name: current[1].trim(), text: extract.slice(start, end).trim() });
  }
  return marked;
}

type SentenceRange = { text: string; start: number; end: number };
function sentenceRanges(text: string): SentenceRange[] {
  const segmenter = getSentenceSegmenter();
  if (segmenter) return Array.from(segmenter.segment(text), item => ({ text: item.segment.trim(), start: item.index, end: item.index + item.segment.length })).filter(item => item.text);
  const ranges: SentenceRange[] = [];
  const pattern = /[^.!?]+[.!?]+[”’"')\]]*(?=\s|$)|[^.!?]+$/g;
  for (const match of text.matchAll(pattern)) ranges.push({ text: match[0].trim(), start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
  return ranges;
}

export function locatePassageContext(extract: string | undefined, quote: string, section?: string): PassageContext {
  if (!extract || !quote.trim()) return { status: "missing" };
  const sections = sectionTexts(extract);
  const matchingSections = section?.trim()
    ? sections.filter(item => item.name.toLocaleLowerCase() === section.trim().toLocaleLowerCase())
    : sections;
  if (section?.trim() && matchingSections.length !== 1) return { status: "missing" };
  const candidates = matchingSections.length ? matchingSections : sections;
  const matches: Array<{ text: string; start: number; end: number }> = [];
  for (const candidate of candidates) {
    let from = 0;
    while (from <= candidate.text.length) {
      const index = candidate.text.indexOf(quote, from);
      if (index < 0) break;
      matches.push({ text: candidate.text, start: index, end: index + quote.length });
      from = index + Math.max(1, quote.length);
    }
  }
  if (matches.length === 0) return { status: "missing" };
  if (matches.length !== 1) return { status: "ambiguous" };
  const match = matches[0];
  const sentences = sentenceRanges(match.text);
  const first = sentences.findIndex(item => item.start <= match.start && item.end > match.start);
  const last = sentences.findIndex(item => item.start < match.end && item.end >= match.end);
  if (first < 0 || last < 0) return { status: "missing" };
  return { status: "found", before: first > 0 ? sentences[first - 1].text : undefined, after: last + 1 < sentences.length ? sentences[last + 1].text : undefined };
}

export function sourceSpotlightContextKey(evidenceIndex: number) {
  return `evidence-${evidenceIndex}`;
}

/** The parts of a quotation between punctuation marks. Pages put reference marks such as [3] after punctuation, so no part contains one. */
function plainRuns(quote: string) {
  return quote.split(/[.,;:!?]+(?=\s|$)|[()[\]{}<>"“”„«»…—|=]|\s[–-]\s/).map(run => run.trim().split(/\s+/).filter(Boolean)).filter(words => words.length);
}

const encodeWords = (words: readonly string[]) => encodeURIComponent(words.join(" ")).replace(/-/g, "%2D");

/** Where a browser would first find these words: whole words, in any case. */
function firstMatch(text: string, words: string, from: number) {
  const letter = /[\p{L}\p{N}_]/u;
  for (let at = text.indexOf(words, from); at >= 0; at = text.indexOf(words, at + 1))
    if (!(at && letter.test(text[at - 1]) && letter.test(words[0])) && !letter.test(text[at + words.length] ?? " ")) return at;
  return -1;
}

/**
 * The words for a link to this quotation, chosen with the whole article at hand. They are the shortest ones that no earlier
 * part of the article has, because a short search is less likely to run into a reference mark such as [3] on the page.
 */
/** Fewer words than this may also stand in a caption or a table, which the text of an article leaves out. */
const fewest = 6;
export function linkWords(quote: string, article: string): string | undefined {
  const text = article.toLowerCase(), whole = quote.replace(/\s+/g, " ").trim(), from = text.indexOf(whole.toLowerCase()), to = from + whole.length;
  if (from < 0 || whole.toLowerCase().length !== whole.length) return;
  const runs = plainRuns(whole), inside = (at: number) => at >= from && at < to;
  let best: { words: string; run: number; used: number; end: number } | undefined;
  for (let run = 0; run < runs.length && !best; run++) for (let used = Math.min(fewest, runs[run].length); used >= 3 && used <= Math.min(9, runs[run].length); used++) {
    const words = runs[run].slice(0, used), at = firstMatch(text, words.join(" ").toLowerCase(), 0);
    // Four words such as "in the late 1800s" may stand in a caption, which the article's text leaves out.
    if (inside(at) && (used >= fewest || runs[run].length === runs.reduce((most, words) => Math.max(most, Math.min(fewest, words.length)), 0))) { best = { words: encodeWords(words), run, used, end: at + words.join(" ").length }; break; }
  }
  if (!best) for (let run = 1; run < runs.length && !best; run++) {
    // The same words come earlier too, so the ones before them settle which place is meant.
    const words = runs[run].slice(0, 6), start = whole.indexOf(words.join(" ")), before = whole.slice(0, start).trim().split(" ").slice(-4).join(" ");
    const at = words.length >= 3 && start > 0 ? text.indexOf((before + " " + words.join(" ")).toLowerCase()) : -1;
    if (inside(at)) best = { words: encodeWords([before]) + "-," + encodeWords(words), run, used: words.length, end: at + before.length + 1 + words.join(" ").length };
  }
  if (!best) return;
  const { run, used, end } = best;
  // A second search for the end of the sentence takes over if the page has a reference mark in the middle of the first.
  let spare = "";
  for (let last = runs.length - 1; last >= run && !spare; last--) {
    const rest = last === run ? runs[last].slice(used) : runs[last];
    for (let count = 4; count <= Math.min(8, rest.length) && !spare; count++) {
      const words = rest.slice(-count);
      if (firstMatch(text, words.join(" ").toLowerCase(), 0) >= end && inside(firstMatch(text, words.join(" ").toLowerCase(), 0))) spare = "&text=" + encodeWords(words);
    }
  }
  for (let last = runs.length - 1; last >= run; last--) {
    const rest = last === run ? runs[last].slice(used) : runs[last];
    for (let count = 3; count <= Math.min(6, rest.length); count++) {
      const words = rest.slice(-count), at = firstMatch(text, words.join(" ").toLowerCase(), end);
      if (inside(at)) return `${best.words},${encodeWords(words)}${spare}`;
    }
  }
  return best.words + spare;
}

/**
 * The words a browser should look for on the page. A few words from the start and the end of the quotation are enough,
 * and unlike the whole text they still match when the page has reference marks in between.
 */
function textDirective(quote: string) {
  const runs = plainRuns(quote);
  if (runs.reduce((total, words) => total + words.length, 0) < 4) return "";
  // "In the late 1800s" can stand anywhere in an article, so a longer part marks the place if there is one.
  let at = runs.findIndex(words => words.length >= 6);
  if (at < 0) at = runs.reduce((best, words, index) => words.length > runs[best].length ? index : best, 0);
  if (runs[at].length < 3) return "";
  const encode = encodeWords;
  const start = runs[at].slice(0, 8), rest = runs[at].slice(8);
  const last = runs.slice(at + 1).findLast(words => words.length >= 3) ?? (rest.length >= 3 ? rest : undefined);
  if (last) return `${encode(start)},${encode(last.slice(-6))}`;
  return encode(runs[at].slice(0, 10));
}

/** An article address that opens at the sentence behind a fact. If the page no longer has those words, it opens at the section. */
export function evidenceUrl(url: string, quote?: string, section?: string, link?: string) {
  const base = url.split("#", 1)[0];
  const heading = (section ?? quote?.match(/^\[Section:\s*([^\]]+)\]/i)?.[1] ?? "").trim();
  const words = link || textDirective((quote ?? "").replace(/^\[Section:[^\]]+\]\s*/i, "").replace(/\s+/g, " ").trim());
  // Only the wikis name their sections in the address.
  const anchor = heading && !/^Introduction$/i.test(heading) && /^https:\/\/[a-z-]+\.(?:m\.)?(?:wikipedia|wikivoyage)\.org\//.test(base) ? encodeURIComponent(heading.replace(/\s+/g, "_")) : "";
  return anchor || words ? `${base}#${anchor}${words ? `:~:text=${words}` : ""}` : base;
}

/** The sentence of a source that shares the most words with a text. An answer opens its article there. */
export function closestSentence(extract: string, text: string): { quote: string; section?: string } | undefined {
  const words = (value: string) => new Set(wordsWithRanges(value).map(word => word.value).filter(word => word.length > 2 && !meaningfulStopWords.has(word)));
  const wanted = words(text);
  let best: { quote: string; section?: string } | undefined, most = 1;
  for (const { name, text: part } of sectionTexts(extract)) for (const line of part.split(/\n+/)) for (const { text: quote } of sentenceRanges(line)) {
    const own = words(quote), shared = [...own].filter(word => wanted.has(word)).length;
    // A long sentence shares words by chance, so its length counts a little against it.
    const score = shared - own.size / 40;
    if (shared > 1 && score > most) { most = score; best = { quote, section: name || undefined }; }
  }
  return best;
}

/** The passage behind an answer, an explanation or a glossary entry. If the source kept no text, it is the card's own passage from that article. Without a text, the passage saved with the source stands. */
export function passageFor(card: Pick<FactCard, "evidence" | "sources">, source: WikipediaSource, text: string): { quote: string; section?: string; link?: string } | undefined {
  if (!text) return;
  const own = card.sources.findIndex(item => canonicalWikipediaUrl(item) === canonicalWikipediaUrl(source)), evidence = (card.evidence ?? []).filter(item => item.sourceIndex === own);
  const found = source.extract ? closestSentence(source.extract, text) : undefined;
  if (found) return evidence.find(item => item.quote === found.quote) ?? found;
  const match = closestSentence(evidence.map(item => item.quote).join("\n"), text)?.quote;
  return evidence.find(item => match && item.quote.includes(match)) ?? evidence[0];
}

/** Where a source link goes: the exact sentence if the card has one, or else the place saved with the source. */
export function sourceLink(source: WikipediaSource, evidence?: { quote: string; section?: string; link?: string }) {
  const base = canonicalWikipediaUrl(source);
  if (evidence?.quote) return evidenceUrl(base, evidence.quote, evidence.section, evidence.link);
  // "More from Wikipedia" saves its passage with the source.
  if (source.extract?.startsWith("[Section:") && source.extract.lastIndexOf("[Section:") === 0 && source.extract.length < 2500) return evidenceUrl(base, source.extract.split("\n").slice(0, 2).join(" "), undefined, source.link);
  return source.url.includes(":~:text=") ? source.url : base;
}

export function canonicalWikipediaUrl(source: WikipediaSource) {
  return (source.canonicalUrl ?? source.url).split("#", 1)[0];
}

export function normalizeForSpotlightComparison(value: string) {
  return cleanSpaces(value).toLocaleLowerCase();
}
