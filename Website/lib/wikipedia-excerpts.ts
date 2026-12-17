import type { FactAngle } from "./fact-angle";
import { completeSentences, normalizedText, SENTENCE_LENGTH_OPTIONS } from "./fact-quality";
import type { FactCard, WikipediaSource } from "./types";
import { resolveWikipediaArticle, wikipediaBusyMessage, wikipediaEvidenceLink } from "./wikipedia";

export const CARD_MODEL_TIMEOUT_MS = 4_000;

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
  [/\butili[sz]es\b/gi, "uses"],
  [/\butili[sz]ing\b/gi, "using"],
  [/\butili[sz]e\b/gi, "use"],
  [/\bwith the aid of\b/gi, "with help from"],
  [/\bdespite the fact that\b/gi, "even though"],
  [/\bas a consequence of\b/gi, "because of"],
  [/\bas a means of propulsion\b/gi, "for propulsion"],
  [/\battempted to\b/gi, "tried to"],
  [/\bcontinues to be\b/gi, "is still"],
  [/\bin comparison with\b/gi, "compared with"],
  [/\brelative to the size of\b/gi, "compared with the size of"],
  [/\bin the absence of\b/gi, "without"],
  [/\b(?:as a result of|on account of)\b/gi, "because of"],
  [/\bare dependent on\b/gi, "depend on"],
  [/\bis dependent on\b/gi, "depends on"],
  [/\bare able to\b/gi, "can"],
  [/\bso as to\b/gi, "to"],
  [/\bthe vast majority of\b/gi, "most of"],
  [/\b(?:a number of different|a variety of different)\b/gi, "several"],
  [/\b(?:in the course of|over the course of)\b/gi, "during"],
  [/\bsubsequently\b/gi, "later"],
  [/\bare the principal means of\b/gi, "are the main form of"],
  [/\bis able to\b/gi, "can"],
  [/\ba very small number of\b/gi, "very few"],
  [/\ba small number of\b/gi, "a few"],
  [/\bto transmit power to\b/gi, "to send power to"],
  [/\ba wide variety of\b/gi, "many different"],
  [/\bis composed of and built by\b/gi, "is the work of"],
  [/\bfor feeding, shelter and mating\b/gi, "to find food, shelter and mates"],
  [/\bcommonly known as\b/gi, "often called"],
  [/\bin the northern part of\b/gi, "in northern"],
  [/\bare in operation\b/gi, "operate"],
  [/^nevertheless, /i, "still, "],
  [/^however, /i, "but "]
];

export function editExcerpt(quote: string) {
  let text = quote.replace(/[\u00ad\u200b-\u200f\ufeff]/g, "")
    .replace(/&(?:nbsp|thinsp|#160|#xA0);/gi, " ").replace(/&amp;/g, "&")
    .replace(/\[(?:\d+(?:[–, -]+\d+)*|[a-z]|(?:nb|note|fn) \d+|citation needed|clarification needed|when\?|update)\]/gi, "")
    .replace(/\s*\((?:[^()]*?(?:[ˈˌəɪʃ]|pronounced |listen\b|IPA:|\/[^()]+\/)[^()]*|(?:born |c\. )?\d{4}\s*[–—]\s*\d{4}|[\d,. ]+\s*(?:ft|mi|km|kg|lb|m|in|mph|km\/h|°[CF]))\)/gi, "")
    .replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
  // Avoid paraphrasing direct speech, names in quotes or attributed wording.
  if (!/["“”‘]/.test(text) && !/(?:^| )'[^']+'/.test(text)) {
    // Omit short aliases and redundant unit conversions, keeping the primary name and value.
    text = text.replace(/, (?:also known as|abbreviated as) [\p{L} .’-]{2,35}, (?=(?:is|are|was|were|has|have|can) )/gu, " ")
      .replace(/(\d) (km|m|mi|kg|lb|°[CF]) \([\d,. ]+ (?:miles?|kilometres?|meters?|metres?|feet|pounds?|kilograms?)\)/gi, "$1 $2");
    text = text.replace(/\bto bind (the [\p{L} -]{2,25}) together\b/gu, "to hold $1 together");
    // Only invert complete passive clauses with an explicit date and named actor.
    const event = text.match(/^(The [^,;:.]{2,65}) was (discovered|invented|designed|built|founded|published|observed) in (\d{4}) by ((?:\p{Lu}[\p{L}’-]+ ){1,3}(?:[a-z]+ )?\p{Lu}[\p{L}’-]+(?: \p{Lu}[\p{L}’-]+){0,2})\.$/u);
    if (event) text = "In " + event[3] + ", " + event[4] + " " + event[2] + " the " + event[1].slice(4) + ".";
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
const dependent = /^(?:He|She|His|Her|They|Their|These|Those|This|Its?|There|We|Such|Both|Another|But|Still|However|By then|As a result|In addition|In contrast|For example|The latter|The former|(?:The \w+|One|Some|Many|Most|Each|All) of (?:these|those|them)|(?:When|While|At|By|During|In|After|Before|Following|Despite|With|For|On) (?:this|that|these|those|it|its|he|his|she|her|they|their|the same|the following|the previous))\b/;
const missingContext = /\b(?:the (?:incident|aforementioned|latter|former)|(?:earlier|later) (?:that|the same) (?:day|month|year)|(?:this|that) (?:project|period|plan|time|event|incident|idea|year|era))\b/i;
const discovery = /\b(?:can|allows?|enables?|because|instead|unlike|despite|helps?|uses?|makes?|built|invented|discovered|found that|revealed|prevents?|produces?|survives?|creates?)\b/i;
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
  // Redirects may use a different last name or spelling than the text of the article.
  const focus = normalizedText(topic).split(" ").filter(word => word.length > 3 && !/^(?:with|that|from|into|their|about|history)$/.test(word));
  const subject = normalizedText(source.title).split(" ").filter(word => word.length > 3);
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
      const size = sizes.find(n => {
        if (n > run.length) return false;
        const opening = run[run.length - n].text;
        return !dependent.test(opening) && !missingContext.test(opening);
      });
      if (!size) continue;
      const lines = run.slice(-size);
      const body = lines.map(line => line.text).join(" ");
      const terms = new Set(normalizedText(section + " " + body).split(" "));
      const relevance = Math.max(focus.filter(term => terms.has(term)).length,
        exclude.length ? 0 : subject.filter(term => terms.has(term)).length);
      const complexity = lines.reduce((sum, line) => sum + Math.max(0, line.text.length - 95) / 20
        + Math.max(0, line.text.split(" ").length - 22) * .5
        + (line.text.match(/[,;()]/g)?.length ?? 0) * .65 + (line.text.match(/\b[a-z]{11,}\b/gi)?.length ?? 0) * .8, 0);
      // Prefer a self-contained explanation over a timeline, a list of initials or a digression.
      const years = body.match(/\b(?:1\d{3}|20\d\d)\b/g)?.length ?? 0;
      const clutter = (body.match(/\b[A-Z]{3,}\b/g)?.length ?? 0) + Math.max(0, years - 1)
        + Math.max(0, (body.match(/\d+(?:[,.]\d+)*/g)?.length ?? 0) - size);
      const opening = lines[0].text;
      const explains = /\b(?:because|so that|enabling|allowing|uses?|allows?|helps?|prevents?|releases?|accounts for|instead of)\b/i.test(opening);
      const firstWords = new Set(normalizedText(opening).split(" "));
      const score = relevance * 3 + (angles[angle].test(body) ? angle === "varied" ? 2 : 6 : 0)
        + (section === "Introduction" ? difficulty <= 4 ? 3 : difficulty <= 6 ? 0 : -2 : 1)
        + (lines[0].text.length < 110 ? 1 : 0)
        + (paragraph.startsWith(lines[0].quote) ? 1 : 0)
        + (subject.some(term => firstWords.has(term)) ? 2 : 0)
        + (exclude.length && topic === section ? 4 : 0)
        + (discovery.test(lines[0].text) ? 3 : discovery.test(body) ? 1 : 0)
        - (/\b(?:marriages?|children|personal life|family|tourism)\b/i.test(section) && !focus.some(term => normalizedText(section).includes(term)) ? 3 : 0)
        + (explains ? 2.5 : 0)
        - (/\b(?:are those with|is defined as|are known to date)\b/i.test(body) ? 3 : 0)
        - (/^(?:At least |About |Approximately )?[\d,]+ (?:were|are|have)\b|, [A-Z][a-z]+ [a-z]+ (?:are|were) /u.test(opening) ? 3 : 0)
        - clutter * 1.6 - complexity / size - (count - size) * 5;
      choices.push({ lines, section, score });
    }
  }
  return choices.sort((a,b) => b.score - a.score);
}

function excerptHook(section: string, first: string, title: string) {
  // Form a question only when the subject is unambiguous. Keep the answer in the body.
  const discoveryDate = first.match(/^In \d{4}, .{3,50} discovered (the .{2,60})\.$/);
  if (discoveryDate) return "Who discovered " + discoveryDate[1] + "?";
  if (/\b(?:nest|nests|nesting)\b/i.test(first)) return "A look inside the nest";
  const ability = first.match(/^([\p{Lu}][\p{L}’'-]*(?: [\p{L}’'-]+){0,3}) can (?!be |also be |not |only )(?:also )?[a-z]+ /u);
  if (ability) return "What can " + ability[1].replace(/^(The|An?) /, word => word.toLowerCase()) + " do?";
  const mechanism = first.match(/^((?:Most |Many |Some )[a-z-]+) use [a-z -]{2,35}? to ((?:send|move|find|get|make|keep|catch|store|build|produce|protect|create|carry|hold) [a-z -]{2,38})\.$/);
  if (mechanism) return "How do " + mechanism[1].toLowerCase() + " " + mechanism[2] + "?";
  const share = first.match(/^(.{3,45}) accounts for [\d.]+% of (.{3,55})\.$/);
  if (share) return "How much of " + share[2] + " comes from " + share[1].replace(/^The /, "the ") + "?";
  const person = first.match(/^([A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+){0,3}) (?:first )?met ([A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+){0,3}) (?:in|on|through) /u);
  if (person) return "How " + person[1] + " met " + person[2];
  const stages = first.match(/^([A-Z][\p{L} -]{2,30}) (?:occurs|takes place) in (\w+) stages\./u);
  if (stages) return "The " + stages[2] + " stages of " + stages[1];
  const proportion = first.match(/^[\w -]+ percent of (?:the )?world[’']s population (watched|saw) (.{5,55}?)\.$/i);
  if (proportion) return "How many people " + proportion[1] + " " + proportion[2] + "?";
  const date = first.match(/^(?:In|By|During|On) (\d{4}|the \d{4}s|[A-Z][a-z]+ \d{4})[, ]/);
  if (date) return first.startsWith("By ") ? "What had changed by " + date[1] + "?" : "What happened in " + date[1] + "?";
  if (/\bwas born\b/.test(first)) return "Where the story began";
  if (/\bwas invented in [A-Z]/.test(first)) return "Where did it all start?";
  if (/\bcan be seen from\b/.test(first)) return "How far away can you see it from?";
  if (/\b(unlike|instead|only)\b/i.test(first)) return "What sets it apart?";
  if (/\bwas discovered in \d{4}\b/.test(first)) return "When was it discovered?";
  if (/\b(?:larvae|hatch|young|nest|offspring)\b/i.test(first) && /reproduction|life cycle/i.test(section)) return "How the life cycle begins";
  if (/^(the )?(aftermath|consequences) of /i.test(section)) return section.replace(/^(the )?(aftermath|consequences) of /i, "What followed ");
  if (section !== "Overview" && section !== "Introduction" && section.length <= 46) return section;
  return title + " in focus";
}

export function excerptCard(source: WikipediaSource, excerpt: Excerpt, slot: { path: readonly string[]; target: FactCard["difficulty"]; index: number }): FactCard {
  const {section, lines} = excerpt;
  const sentences = lines.map(line => line.text);
  const generatedAt = new Date().toISOString();
  const canonicalUrl = source.canonicalUrl ?? source.url;
  return {
    id: "wiki-" + Date.now() + "-" + slot.index + "-" + Math.random().toString(36).slice(2, 8),
    hook: excerptHook(section, sentences[0], source.title), title: source.title, body: sentences.join(" "), sentences,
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
  const source = card.sources[0] && await resolveWikipediaArticle(card.sources[0].title, signal, undefined, true);
  if (!source) throw new Error(wikipediaBusyMessage() ?? "The source article is unavailable. Try again later.");
  const [excerpt] = excerptChoices(source, card.evidence?.[0]?.section || card.title, 3, card.difficulty, "varied",
    [card.body, ...(card.evidence ?? []).map(item => item.quote)]);
  if (!excerpt) throw new Error("There’s no other clear passage here. Open the source to read the full article.");
  const extra = excerptCard(source, excerpt, {path: card.topicPath, target: card.difficulty, index: 0});
  return { answer: extra.body, citations: extra.sources };
}

type Details = { answer: string; citations: WikipediaSource[] };

/** Only the model has a short deadline. Stopping the whole operation cancels both paths. */
export async function cardDetails(card: FactCard, signal: AbortSignal, model?: (signal: AbortSignal) => Promise<Details>, onFailure?: (error: unknown) => void) {
  signal.throwIfAborted();
  if (model && card.provenance?.provider !== "wikipedia") {
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener("abort", stop, { once: true });
    const deadline = setTimeout(stop, CARD_MODEL_TIMEOUT_MS);
    try {
      const result = await model(controller.signal);
      if (!controller.signal.aborted && result.answer.trim()) return { ...result, provider: "gemini" as const };
    } catch (error) {
      if (!controller.signal.aborted) onFailure?.(error);
    } finally {
      clearTimeout(deadline);
      signal.removeEventListener("abort", stop);
    }
  }
  signal.throwIfAborted();
  return { ...await moreFromWikipedia(card, signal), provider: "wikipedia" as const };
}
