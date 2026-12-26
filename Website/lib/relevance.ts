import { normalizedText } from "./fact-quality";
import { canonicalWikipediaUrl } from "./source-spotlight";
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

/** What a general label asks for. "Treaties and Outcomes" means the part of a war's article about how it ended. */
const MEANINGS: readonly (readonly [RegExp, RegExp])[] = [
  [/^Origins and Causes$/, /\b(?:background|origins?|causes? of|prelude|run-up|tensions?|outbreak|led to (?:the )?war|grievances?|provoked)\b/i],
  [/^Participants and Alliances$/, /\b(?:participants?|belligerents?|alliances?|allies|allied|combatants|coalition|joined|sided with|intervention|support(?:ed)? (?:for|from|by))\b/i],
  [/^Major Battles and Campaigns$/, /\b(?:battles?|campaigns?|sieges?|besieged|offensives?|invasions?|invaded|fighting|defeated|captured|landings?|attack(?:s|ed)?)\b/i],
  [/^Civilian Life and Home Fronts$/, /\b(?:civilians?|home fronts?|population|refugees?|famine|rationing|women|children|atrocit(?:y|ies)|massacres?|economy|casualties|villagers?|townspeople)\b/i],
  [/^Treaties and Outcomes$/, /\b(?:treat(?:y|ies)|peace|aftermath|armistice|ceasefire|truce|outcomes?|consequences|surrender(?:ed)?|settlement|end of (?:the )?war|ceded|restoration|agreement)\b/i],
  [/^Memory and Legacy$/, /\b(?:legacy|memory|memorials?|commemorat\w+|historiography|historians?|monuments?|remembered|popular culture|anniversary|significance)\b/i],
  [/^(?:Founding|Early|Expansion|Associate|Original)\b|^Early Test Cricket$|^Professional Expansion$/, /\b(?:found(?:ed|ing|ation|er|ers)|origins?|early|beginnings?|inaugural|established|formation|formed|expansion|first (?:season|game|match|test|season's|coach|president)|created|joined the league)\b/i],
  [/^Test Status$/, /\bTest (?:status|match|cricket|nation|debut|team)/i],
  [/^Greatest /, /\b(?:greatest|best|records?|most|awards?|hall of fame|notable|legends?|mvp|champions?|all-time)\b/i]
];
/** "Ancient Korea" is a part of "History of Korea". "Classical Mechanics" has nothing to do with it. */
const ANCIENT = /^(?:Ancient|Prehistoric) |^Classical (?:Antiquity|Greece|Athens|Rome|India|China|Japan|Korea|Maya|World|Civilizations?)\b/;
const ancient = /\b(?:ancient|prehistor\w+|antiquity|neolithic|pal(?:a)?eolithic|mesolithic|stone age|bronze age|iron age|BCE?|(?:first|second|third|fourth|fifth|sixth|seventh|[1-7](?:st|nd|rd|th)) (?:century|millennium)|earliest|archaeolog\w+)\b|\b(?:[Ii]n|[Bb]y|[Ff]rom|[Uu]ntil|[Ss]ince|AD) [1-9]\d\d?(?=,| (?:CE|AD|and|to|until)\b)/i;
const plural = String.raw`(?:people|men|women|children|k?m|(?!was\b|onwards|afterwards|always|perhaps|besides|across|towards|\p{Ll}*(?:ss|us|is)\b)\p{Ll}{3,}s)(?!\p{L})`;
const amount = new RegExp(`^(?: ?(?:[–-]|to|or|and) ?\\d{4})? ${plural}`, "u"), longerAmount = new RegExp(`^ (?!(?:and|or|as|when|while|with|by|to|in|on|at|for|after|before|but|where|because|if|the|that|which|until|from|of)\\b)\\p{Ll}+ ${plural}`, "u");
const month = "(?:January|February|March|April|May|June|July|August|September|October|November|December)(?: \\d{1,2},)?";
const dateBefore = new RegExp(`(?:^(?:In|By|Since|Until|During|After|Before|From)|\\b[Tt]he|${month}) $`), looseDateBefore = /\b(?:in|by|since|until|during|after|before|from|early|late|mid) $/;
/** Years from 1000 on that a text gives as dates. "1200 soldiers", "1,200" and "1200–1150 BC" are something else. */
function yearsIn(text: string) {
  return [...text.matchAll(/(?<![\d,.])(?:1\d|20)\d\d(?![\d,.]\d|(?: ?(?:[–-]|to|and) ?\d{3,4})? ?(?:BCE?|years)\b)/g)].filter(match => {
    const before = text.slice(0, match.index), after = text.slice(match.index + 4);
    return dateBefore.test(before) || !amount.test(after) && (looseDateBefore.test(before) || !longerAmount.test(after));
  }).map(match => +match[0]);
}

/** Labels about a time say which years they cover: "Modern Era" is about this century, and "WHA 41" met in 1988. */
function yearsOf(label: string, extract: string): readonly [number, number] | undefined {
  const session = label.match(/^WHA (\d{1,3})$/)?.[1];
  if (session) return [1947 + +session, 1947 + +session];
  if (/^Modern\b/.test(label)) return [2000, 9999];
  if (/^\d{4}s\b/.test(label)) return [+label.slice(0, 4), +label.slice(0, 4) + 9];
  if (!/^(?:Founding|Early|Expansion|Original)\b/.test(label)) return;
  // An article's first dated heading shows when its subject began.
  const first = Math.min(...[...extract.matchAll(/^==+ .*?\b((?:1[5-9]|20)\d\d)\b.*==+$/gm)].map(match => +match[1]));
  return Number.isFinite(first) ? [first, first + 12] : undefined;
}

/** Scores passages of one article for one topic, from 0 to 100. Up to 60 points are for the article and 40 for the passage. */
export function relevanceTo(path: readonly string[], source: Pick<WikipediaSource, "title" | "extract">) {
  // The topic "History" under "Japan" means the article "History of Japan".
  // "Economy" under "Belgium" is only a part of the article "Belgium", so the passage has to be about the economy as well.
  const label = path.at(-1)?.trim() ?? "", part = Boolean(path.length && subtopicSubject(path)), old = ANCIENT.test(label) && !/\b(?:ancient|prehistoric|classical|antiquity)\b/i.test(source.title),
    meaning = part ? MEANINGS.find(([name]) => name.test(label))?.[1] : old ? ancient : undefined, span = part ? yearsOf(label, source.extract ?? "") : undefined;
  const assigned = path.length ? wordsOf(articleForTopic(path)) : [];
  // The "Era" of "Soviet Era" and the "Ancient" of "Ancient Korea" are not what the article is about.
  const session = part && span && /^WHA /.test(label) ? String(span[0]) : "", plain = session || (old ? label.replace(/^\S+ /, "") : label).replace(part ? /(?<=\S) (?:Era|Period|Years)$/ : /(?<=\S) (?:Era|Period)$/, "");
  const names = [wordsOf(plain), ...(part ? [] : [assigned])].filter((name, at, all) => name.length && all.findIndex(other => other.join() === name.join()) === at);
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
  const modern = (text: string) => yearsIn(text).length > 0 || /\b(?:1[1-9]|2[01])(?:th|st) century(?! BC)/.test(text);
  const years = [...new Set(names.flat())].filter(word => /^(?:1\d|20)\d\d$/.test(word));
  // "Japan next clashed with Russia" gives no date, but the rest of its section is about 1904.
  const later = new Set<string>();
  if (old) for (const part of (source.extract ?? "").split(/\n(?===+ )/)) {
    const heading = part.match(/^==+ (.*?) ==+/)?.[1];
    if (heading && modern(part) && !ancient.test(part)) later.add(heading);
  }
  return (section: string, sentences: readonly string[]) => {
    // A section called "2015–2019" covers a topic from 2017.
    const [, from, to] = section.match(/((?:1\d|20)\d\d) ?[–-] ?((?:1\d|20)\d\d|\d\d\b|present)/) ?? [];
    const until = to === "present" ? 9999 : to?.length === 2 ? +(from.slice(0, 2) + to) : +to, all = [section, ...sentences];
    // How much of the passage is about what a general label means. The heading counts for all of it.
    const dated = span && (from ? +from <= span[1] && until >= span[0] : all.some(text => yearsIn(text).some(year => year >= span[0] && year <= span[1])));
    const otherYears = !dated && span && (from || all.some(text => modern(text)));
    const fits = dated || meaning?.test(section) ? 1 : meaning && !otherYears ? Math.min(1, sentences.filter(sentence => meaning.test(sentence)).length / Math.max(1, sentences.length) * 1.5) : 0, covered = from ? years.filter(year => +year >= +from && +year <= until) : [];
    const heading = read(section), everything = [...heading, ...covered, ...sentences.flatMap(read)];
    const named = Math.max(fits, ...terms.map(name => shareOf(name, everything))), inHeading = Math.max(fits, ...names.map(name => shareOf(name, heading)));
    let on = false;
    const focused = sentences.filter(sentence => {
      const words = read(sentence);
      return on = terms.some(name => shareOf(name, words) >= .5) || on && carriesOn.test(sentence);
    }).length / Math.max(1, sentences.length);
    // The section "Economy" of the article "Belgium" is as good as an article of its own.
    const wrongAge = !old ? 0 : later.has(section) || modern(section) || sentences.some(sentence => modern(sentence)) ? 70 : fits ? 0 : 45;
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

/** The score next to a source under an answer, an explanation or a glossary entry. The card's own article keeps its score. Any other article gets the share of the text's words that its passages contain. */
export function answerRelevance(card: Pick<FactCard, "topicPath" | "evidence" | "body" | "sources">, source: WikipediaSource, text: string) {
  const own = card.sources.findIndex(item => canonicalWikipediaUrl(item) === canonicalWikipediaUrl(source));
  if (text && typeof source.relevance !== "number" && own >= 0) return sourceRelevance(card, card.sources[own], own);
  const wanted = [...new Set(wordsOf(text))].filter(word => word.length > 2);
  if (typeof source.relevance === "number" || !source.extract || !wanted.length) return sourceRelevance(card, source);
  return Math.round(100 * shareOf(wanted, [...new Set(wordsOf(source.title + " " + source.extract))]));
}
