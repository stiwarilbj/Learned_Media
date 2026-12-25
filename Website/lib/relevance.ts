import { normalizedText } from "./fact-quality";
import { subtopicSubject } from "./topic-articles";
import { articleForTopic } from "./topic-lookup";
import type { FactCard, WikipediaSource } from "./types";

/** The score needs no model: it only counts matches between the topic, the article's title, its section and the sentences used. */
const small = /^(?:the|a|an|of|and|in|on|for|to|from|with|by|at|or|its|s)$/;
const wordsOf = (text: string) => normalizedText(text.replace(/ ?\([^()]*\)/g, " ")).split(" ").filter(word => word && !small.test(word));

/** "Volcano" and "volcanic" count as the same word. "Plant" and "planet" don't. */
function sameWord(a: string, b: string) {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  if (shorter < 4) return a + "s" === b || b + "s" === a;
  let shared = 0;
  while (shared < shorter && a[shared] === b[shared]) shared++;
  return shared >= 4 && shared / shorter >= .83;
}
const shareOf = (wanted: readonly string[], found: readonly string[]) => wanted.length ? wanted.filter(word => found.some(other => sameWord(word, other))).length / wanted.length : 0;
const carriesOn = /^(?:It|Its|He|She|They|His|Her|Their|This|These|The)\b/;

/** Scores passages of one article for one topic, from 0 to 100. Up to 60 points are for the article and 40 for the passage. */
export function relevanceTo(path: readonly string[], source: Pick<WikipediaSource, "title" | "extract">) {
  // The topic "History" under "Japan" means the article "History of Japan".
  // "Economy" under "Belgium" is only a part of the article "Belgium", so the passage has to be about the economy as well.
  const part = Boolean(path.length && subtopicSubject(path)), assigned = path.length ? wordsOf(articleForTopic(path)) : [];
  const names = [wordsOf(path.at(-1) ?? ""), ...(part ? [] : [assigned])].filter((name, at, all) => name.length && all.findIndex(other => other.join() === name.join()) === at);
  const title = wordsOf(source.title);
  // An article can cover the topic under another name: "Myocardial infarction, also known as a heart attack".
  const opening = source.extract && !source.extract.startsWith("[Section:") ? wordsOf(source.extract.slice(0, 500).replace(/[()]/g, ",")) : [];
  const parent = wordsOf(path.at(-2) ?? "");
  const inOrder = (name: readonly string[]) => opening.some((_, at) => name.every((word, index) => opening[at + index] !== undefined && sameWord(word, opening[at + index])));
  const article = Math.max(part && shareOf(assigned, title) === 1 ? 44 : 0, path.length > 1 ? 30 * shareOf(parent, [...title, ...opening]) : 0, ...names.map(name => {
    const covered = shareOf(name, title), extra = title.filter(word => !name.some(other => sameWord(word, other))).length;
    if (covered === 1) return 60 - Math.min(12, extra * 4);
    if (!extra) return 28 + 22 * covered;
    return Math.max(34 * covered, inOrder(name) ? 50 : name.length > 1 && shareOf(name, opening) === 1 ? 46 : 0);
  }));
  const about = article >= 48, terms = about ? [...names, title] : names, seen = new Map<string, string[]>();
  const read = (text: string) => {
    let found = seen.get(text);
    if (!found) seen.set(text, found = wordsOf(text).filter(word => terms.some(name => name.some(term => sameWord(term, word)))));
    return found;
  };
  // A passage about 1945 has little to do with "Ancient Korea", even in the right article.
  const old = /^(?:Ancient|Prehistoric|Classical)\b/i.test(path.at(-1) ?? ""), modern = /\b(?:1[5-9]|20)\d\d\b|\b(?:1[6-9]|2[01])(?:th|st) century\b/;
  const years = [...new Set(names.flat())].filter(word => /^(?:1\d|20)\d\d$/.test(word));
  return (section: string, sentences: readonly string[]) => {
    // A section called "2015–2019" covers a topic from 2017.
    const [, from, to] = section.match(/((?:1\d|20)\d\d) ?[–-] ?((?:1\d|20)\d\d|\d\d\b|present)/) ?? [];
    const until = to === "present" ? 9999 : to?.length === 2 ? +(from.slice(0, 2) + to) : +to, covered = from ? years.filter(year => +year >= +from && +year <= until) : [];
    const heading = read(section), everything = [...heading, ...covered, ...sentences.flatMap(read)];
    const named = Math.max(0, ...terms.map(name => shareOf(name, everything))), inHeading = Math.max(0, ...names.map(name => shareOf(name, heading)));
    let on = false;
    const focused = sentences.filter(sentence => {
      const words = read(sentence);
      return on = terms.some(name => shareOf(name, words) >= .5) || on && carriesOn.test(sentence);
    }).length / Math.max(1, sentences.length);
    // The section "Economy" of the article "Belgium" is as good as an article of its own.
    const wrongAge = old && (modern.test(section) || sentences.some(sentence => modern.test(sentence))) ? 25 : 0;
    return Math.max(0, Math.round((part && inHeading === 1 ? Math.max(article, 58) : article) + Math.max(about ? 16 : 0, 22 * named + 18 * Math.max(focused, inHeading >= .5 ? .8 : 0)) - wrongAge));
  };
}

/** The score shown next to a source. Cards saved before scores existed get theirs from the quotations they kept. */
export function sourceRelevance(card: Pick<FactCard, "topicPath" | "evidence" | "body">, source: WikipediaSource, sourceIndex?: number) {
  if (typeof source.relevance === "number") return Math.max(0, Math.min(100, Math.round(source.relevance)));
  const evidence = sourceIndex === undefined ? [] : (card.evidence ?? []).filter(item => item.sourceIndex === sourceIndex);
  const saved = source.extract?.match(/^\[Section:\s*([^\]]+)\]\s*([^\n]+)/);
  const quotes = evidence.length ? [...new Set(evidence.map(item => item.quote))] : saved ? [saved[2]] : [card.body];
  return relevanceTo(card.topicPath, source)(evidence[0]?.section ?? saved?.[1] ?? "", quotes);
}
