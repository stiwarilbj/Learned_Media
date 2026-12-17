import type { FactAngle } from "./fact-angle";
import { completeSentences, normalizedText, SENTENCE_LENGTH_OPTIONS } from "./fact-quality";
import type { FactCard, WikipediaSource } from "./types";
import { resolveWikipediaArticle, wikipediaEvidenceLink } from "./wikipedia";

// Edit only the display copy. Citations and text fragments always use the original.
const plainEnglish: [RegExp, string][] = [
  [/\bdue to the fact that\b/gi, "because"],
  [/\bin order to\b/gi, "to"],
  [/\bfor the purpose of\b/gi, "for"],
  [/\bthe majority of the\b/gi, "most of the"],
  [/\bis geared towards?\b/gi, "aims at"],
  [/\bvia the use of\b/gi, "using"],
  [/\bwas instrumental in\b/gi, "played a key role in"],
  [/\bis comprised of\b/gi, "is made up of"],
  [/\bconsists primarily of\b/gi, "is mostly made up of"],
  [/\bhas the ability to\b/gi, "can"],
  [/\bhave the ability to\b/gi, "can"],
  [/\bin an effort to\b/gi, "to try to"],
  [/\bthroughout the entirety of\b/gi, "throughout"],
  [/\bat the present time\b/gi, "now"],
  [/\bfor the first time ever\b/gi, "for the first time"],
  [/\bat that point in time\b/gi, "then"],
  [/\bprior to\b/gi, "before"],
  [/\bsubsequent to\b/gi, "after"],
  [/\bin close proximity to\b/gi, "near"],
  [/\bis situated in\b/gi, "is in"],
  [/\bwas situated in\b/gi, "was in"],
  [/\bis located in\b/gi, "is in"],
  [/\bwas located in\b/gi, "was in"],
  [/\bin the vicinity of\b/gi, "near"],
  [/\bin spite of the fact that\b/gi, "although"],
  [/\bon a daily basis\b/gi, "every day"],
  [/\bfor a period of (?!time)/gi, "for "],
  [/\ba total of (?=\d)/gi, ""],
  [/\ba large number of\b/gi, "many"],
  [/\bat the age of (?=\d)/gi, "at "],
  [/\bduring the course of\b/gi, "during"],
  [/\bin the event that\b/gi, "if"],
  [/\bwith the exception of\b/gi, "except for"],
  [/\bin excess of (?=\d)/gi, "more than "],
  [/\bis referred to as\b/gi, "is called"],
  [/\bare referred to as\b/gi, "are called"],
  [/\butili[sz]ed\b/gi, "used"],
  [/\bapproximately\b/gi, "about"],
  [/\bnumerous\b/gi, "many"],
  [/\bcommenced\b/gi, "began"],
  [/\bwas established in\b/gi, "was set up in"],
  [/^nevertheless, /i, "still, "],
  [/^however, /i, "but "]
];

export function editExcerpt(quote: string) {
  let text = quote.replace(/[\u00ad\u200b-\u200f\ufeff]/g, "")
    .replace(/\[(?:\d+(?:[–, -]+\d+)*|[a-z]|note \d+|citation needed|clarification needed|when\?|update)\]/gi, "")
    .replace(/\s*\((?:[^()]*?(?:[ˈˌəɪʃ]|pronounced |listen\b|IPA:|\/[^()]+\/)[^()]*|(?:born |c\. )?\d{4}\s*[–—]\s*\d{4}|[\d,. ]+\s*(?:ft|mi|km|kg|lb|m|in|mph|km\/h|°[CF]))\)/gi, "")
    .replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
  // Avoid paraphrasing direct speech, names in quotes or attributed wording.
  if (!/["“”]/.test(text)) {
    for (const [pattern, replacement] of plainEnglish) {
      text = text.replace(pattern, match => replacement && /^[A-Z]/.test(match) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement);
    }
  }
  return text;
}

const angles: Record<FactAngle, RegExp> = {
  varied: /\b(first|only|unlike|instead|yet|discovered|revealed|surprisingly|despite|rarely)\b/i,
  "unusual-decision": /\b(chose|agreed|decided|rejected|refused|voted|ordered|opted)\b/i,
  "unexpected-mechanism": /\b(allows?|enables?|because|instead|prevents?|causes?|triggers?)\b/i,
  "failed-experiment": /\b(failed|failure|abandoned|unsuccessful|did not work)\b/i,
  "overlooked-detail": /\b(rarely|also|only|unusual|lesser.known|contains?|includes?)\b/i
};

type Line = { text: string; quote: string };
type Excerpt = { lines: Line[]; section: string; score: number };
const dependent = /^(?:He|She|His|Her|They|Their|These|Those|This|Its?|There|We|Such|Both|Another|But|Still|However|By then|As a result|The latter|The former)\b/;
const ignore = /^(?:references|notes|citations|sources|bibliography|external links|further reading|see also|works cited|footnotes|publications|selected works|discography|filmography|awards and nominations)\b/i;

function* originalSentences(paragraph: string) {
  let pending = "";
  for (const piece of completeSentences(paragraph)) {
    const sentence = pending + piece;
    if (/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Gen|Jr|Sr|vs|No|Mt)|\b[A-Z]|\b(?:[A-Z]\.)+[A-Z])\.$/.test(sentence)) {
      pending = sentence + " ";
      continue;
    }
    pending = "";
    yield sentence;
  }
}

/** Prefer a coherent run of neighboring sentences, never stitch unrelated fragments together. */
export function excerptChoices(source: WikipediaSource, topic: string, count: number, difficulty: number, angle: FactAngle, exclude: string[] = []) {
  if (!source.extract || /may (?:also )?refer to:/i.test(source.extract.slice(0, 250))) return [];
  const focus = normalizedText(topic).split(" ").filter(word => word.length > 3 && !/^(?:with|that|from|into|their|about|history)$/.test(word));
  const choices: Excerpt[] = [];
  let section = "Introduction";
  const sizes = SENTENCE_LENGTH_OPTIONS.filter(size => size <= count).reverse();
  for (const part of source.extract.split(/\n+/)) {
    const heading = part.trim().match(/^=+\s*(.*?)\s*=+$/);
    if (heading) { section = heading[1]; continue; }
    let run: Line[] = [];
    const paragraph = part.trim();
    if (!paragraph || ignore.test(section) || /[{}<>|]/.test(section)) continue;
    for (const quote of originalSentences(paragraph)) {
      const text = editExcerpt(quote);
      const words = text.split(" ").length;
      if (words < 5 || words > 38 || text.length > 245 || !/^[\p{Lu}0-9].*[.!?][”"']?$/u.test(text)
        || /[{}\[\]|<>\\]|\b(?:ISBN|doi:|Retrieved|Archived from|listen to|citation needed)\b|https?:|\.{3}|…|;.*;/.test(text)
        || (text.match(/"/g)?.length ?? 0) % 2 || text.includes("“") !== text.includes("”")
        || (text.match(/\(/g)?.length ?? 0) !== (text.match(/\)/g)?.length ?? 0) || exclude.some(old => old.includes(quote) || old.includes(text))) {
        run = [];
        continue;
      }
      run.push({ quote, text });
      if (run.length > count) run.shift();
      const size = sizes.find(n => n <= run.length && !dependent.test(run[run.length - n].text));
      if (!size) continue;
      const lines = run.slice(-size);
      const body = lines.map(line => line.text).join(" ");
      const terms = new Set(normalizedText(section + " " + body).split(" "));
      const relevance = focus.filter(term => terms.has(term)).length;
      const complexity = lines.reduce((sum, line) => sum + Math.max(0, line.text.length - 100) / 25
        + (line.text.match(/[,;()]/g)?.length ?? 0) * .65 + (line.text.match(/\b[a-z]{11,}\b/gi)?.length ?? 0) * .8, 0);
      const score = relevance * 3 + (angles[angle].test(body) ? angle === "varied" ? 2 : 6 : 0)
        + (section === "Introduction" ? difficulty <= 4 ? 3 : difficulty <= 6 ? 0 : -2 : 1)
        + (lines[0].text.length < 110 ? 1 : 0)
        + (paragraph.startsWith(lines[0].quote) ? 1 : 0)
        + (lines[0].text.toLowerCase().includes(source.title.toLowerCase()) ? 1 : 0)
        - complexity / size - (count - size) * 5;
      choices.push({ lines, section, score });
    }
  }
  return choices.sort((a,b) => b.score - a.score);
}

function excerptHook(section: string, first: string) {
  // Form a question only when the subject is unambiguous. Keep the answer in the body.
  const person = first.match(/^([A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+){0,3}) (?:first )?met ([A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+){0,3}) (?:in|on|through) /u);
  if (person) return "How " + person[1] + " met " + person[2];
  const stages = first.match(/^([A-Z][\p{L} -]{2,30}) (?:occurs|takes place) in (\w+) stages\./u);
  if (stages) return "The " + stages[2] + " stages of " + stages[1];
  const proportion = first.match(/^[\w -]+ percent of (?:the )?world[’']s population (watched|saw) (.{5,55}?)\.$/i);
  if (proportion) return "How many people " + proportion[1] + " " + proportion[2] + "?";
  const date = first.match(/^(?:In|By|During|On) (\d{4}|the \d{4}s|[A-Z][a-z]+ \d{4})[, ]/);
  if (date) return first.startsWith("By ") ? "What had changed by " + date[1] + "?" : "What happened in " + date[1] + "?";
  if (/\bwas born\b/.test(first)) return "Where the story began";
  if (/\b(invented|developed|designed|built)\b/i.test(first)) return "How it came together";
  if (/\b(unlike|instead|only)\b/i.test(first)) return "What sets it apart?";
  if (/\b(discovered|revealed|found that)\b/i.test(first)) return "What the evidence revealed";
  if (/\b(?:larvae|hatch|young|nest|offspring)\b/i.test(first) && /reproduction|life cycle/i.test(section)) return "How the life cycle begins";
  if (/^(the )?(aftermath|consequences) of /i.test(section)) return section.replace(/^(the )?(aftermath|consequences) of /i, "What followed ");
  if (section !== "Introduction" && section.length <= 46) return "A closer look at " + section;
  return "One detail worth knowing";
}

export function excerptCard(source: WikipediaSource, excerpt: Excerpt, slot: { path: readonly string[]; target: FactCard["difficulty"]; index: number }): FactCard {
  const {section, lines} = excerpt;
  const sentences = lines.map(line => line.text);
  const generatedAt = new Date().toISOString();
  const canonicalUrl = source.canonicalUrl ?? source.url;
  return {
    id: "wiki-" + Date.now() + "-" + slot.index + "-" + Math.random().toString(36).slice(2, 8),
    hook: excerptHook(section, sentences[0]), title: source.title, body: sentences.join(" "), sentences,
    sentenceCount: sentences.length as FactCard["sentenceCount"], claim: sentences[0], topicPath: [...slot.path],
    evidence: lines.map(({quote}, sentence) => ({sentence, quote, section, sourceIndex: 0})),
    sources: [{...source, canonicalUrl, url: wikipediaEvidenceLink(canonicalUrl, lines[0].quote),
      extract: "[Section: " + section + "]\n" + lines.map(line => line.quote).join(" ")}],
    difficulty: slot.target, obscurity: slot.target,
    accent: (["blue", "lilac", "mint", "sand", "coral"] as const)[slot.index % 5],
    createdAt: generatedAt, provenance: { provider: "wikipedia", generatedAt }
  };
}

export async function moreFromWikipedia(card: FactCard, signal: AbortSignal) {
  const source = card.sources[0] && await resolveWikipediaArticle(card.sources[0].title, signal);
  if (!source) throw new Error("The source article is unavailable. Try again later.");
  const [excerpt] = excerptChoices(source, card.evidence?.[0]?.section || card.title, 3, card.difficulty, "varied",
    [card.body, ...(card.evidence ?? []).map(item => item.quote)]);
  if (!excerpt) throw new Error("There’s no other clear passage here. Open the source to read the full article.");
  const extra = excerptCard(source, excerpt, {path: card.topicPath, target: card.difficulty, index: 0});
  return { answer: extra.body, citations: extra.sources };
}
