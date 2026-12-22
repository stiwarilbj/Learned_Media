/**
 * Rewrites Wikipedia sentences in plainer English with fixed rules, so it is
 * instant and needs no model or key. A rule may reword a phrase or leave out an
 * aside. It never adds a claim. Citations keep the original sentence.
 */

const phrases: [RegExp, string][] = [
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
  [/\bin the vicinity of\b/gi, "near"],
  [/\bin spite of the fact that\b/gi, "although"],
  [/\bon a daily basis\b/gi, "every day"],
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
  [/\b(is|are|was|were) (?:located|situated) (?=(?:in|on|at|near|along|between|within|off)\b)/gi, "$1 "],
  [/\bwas established (?=in\b)/gi, "was set up "],
  [/\bfor a period of (?=\w+ (?:years?|months?|weeks?|days?|hours?|minutes?))/gi, "for "],
  [/\bin the (?:year|month) (?:of )?(?=\d{4}|[A-Z])/g, "in "],
  [/\b(?:primarily|predominantly|principally)\b/gi, "mainly"],
  [/\bfrequently\b/gi, "often"],
  [/\bowing to\b/gi, "because of"],
  [/\bwhilst\b/gi, "while"],
  [/\bwhereas\b/gi, "while"],
  [/\bamongst\b/gi, "among"],
  [/\bbased upon\b/gi, "based on"],
  [/\bcomprises\b/gi, "is made up of"],
  [/\bcommences\b/gi, "begins"],
  [/\bperished\b/gi, "died"],
  [/\bresides in\b/gi, "lives in"],
  [/\breside in\b/gi, "live in"],
  [/\bresided in\b/gi, "lived in"],
  [/\brenowned for\b/gi, "famous for"],
  [/\b(was|were) unable to\b/gi, "$1n't able to"],
  [/\b(?:is|are) unable to\b/gi, "can't"],
  [/\ba considerable (?:number|amount) of\b/gi, "a lot of"],
  [/\bsufficient (?=to\b)/gi, "enough "],
  [/\bin conjunction with\b/gi, "together with"],
  [/\bwith regards? to\b/gi, "about"],
  [/\b(?:possesses)\b/gi, "has"],
  [/\bconstitutes (?=(?:about |around |over |nearly |more than |less than )?\d)/gi, "makes up "],
  [/\bconstitute (?=(?:about |around |over |nearly |more than |less than )?\d)/gi, "make up "],
  [/\bceased to exist\b/gi, "disappeared"],
  [/\band\/or\b/gi, "or"],
  [/\band (?:thus|therefore|hence|consequently)\b/gi, "and so"],
  [/\bper annum\b/gi, "a year"],
  [/\bindividuals (?=(?:who|with|in|from|are|were|can|have)\b)/gi, "people "],
  [/^nevertheless, /i, "still, "],
  [/^(?:consequently|therefore|thus|hence|accordingly), /i, "so "],
  [/\ba number of (?=(?:[a-z-]+ ){0,2}[a-z]+s\b)/gi, "several "],
  [/^however, /i, "but "]
];

const contractions: [RegExp, string][] = [
  [/\b(did|does|do|is|are|was|were|has|have|had|could|would|should) not\b(?! only\b)/g, "$1n't"],
  [/\bcannot\b/g, "can't"],
  [/^It is (?=\w)/, "It's "],
  [/^They are (?=\w)/, "They're "]
];

const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December";
const FINITE = "is|are|was|were|has|have|had|can|could|will|would|may|might|must|does|do|did|became|began|made|took|led|lost|won|gave|grew|ran|held|kept|came|went|saw|found|left|wrote|built|spent|lives?|uses?|eats?|contains?|provides?|produces?|remains?|appears?|includes?|shows?|makes?|means?|seems?|needs?|allows?|helps?|takes?|gives?|works?|comes?|goes?|becomes?|begins?|occurs?|moves?|grows?|carry|carries|lies|connects?|stands?|covers?|reach|reaches|consists?|depends?|belongs?|exists?|refers?|[a-z]{3,}ed";
const finite = new RegExp(`\\b(?:${FINITE})\\b`);
// Splitting or cutting next to these could change who said something or when it applies.
const conditional = /\b(?:that|if|whether|unless|when|although|though|because|while|since|until|neither|either|both|between|not only|claim\w*|said|says?|stat(?:ed|es)|argu\w+|believ\w+|suggest\w*|according|report\w*|hypothes\w+|thought|alleg\w+|suppos\w+|may|might|would|rumou?r\w*)\b/i;
const correction = /\b(?:not|n't|never|false\w*|incorrect\w*|wrong\w*|myth|disprov\w*|debunk\w*|disput\w*|retract\w*|withdrawn|overturned|revers\w+|however|only|except\w*|unless|without)\b/i;
const explanation = /^(?:means?|meant|is why|allows?|allowed|enables?|enabled|helps?|helped|lets?|makes?|made|causes?|caused|prevents?|prevented|gives?|gave|led)\b/i;
const famousDays = /\b(?:11 September|September 11|4 July|July 4|6 June 1944|June 6, 1944|25 December|December 25|1 January|January 1|7 December 1941|December 7, 1941)\b/;

const wordCount = (text: string) => text.split(" ").length;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const hasQuotedText = (text: string) => /["“”‘]/.test(text) || /(?:^| )'[^']+'/.test(text);

/** Change only text outside quotation marks. */
function outsideQuotes(text: string, edit: (part: string, start: boolean) => string) {
  let first = true;
  return text.split(/("[^"]*"|“[^”]*”|‘[^’]*’(?!\p{L}))/u).map(part => {
    const start = first;
    if (part) first = false;
    return /^["“‘]/.test(part) ? part : edit(part, start);
  }).join("");
}

function removeMarkup(text: string) {
  return text.replace(/[\u00ad\u200b-\u200f\ufeff]/g, "")
    .replace(/&(?:nbsp|thinsp|#160|#xA0);/gi, " ").replace(/&amp;/g, "&")
    .replace(/\[(?:\d+(?:[–, -]+\d+)*|[a-z]|(?:nb|note|fn) \d+|citation needed|clarification needed|when\?|update)\]/gi, "");
}

/** Drop asides in parentheses. Keep limits, list markers and an abbreviation the paragraph uses again. */
function removeAsides(text: string, paragraph: string) {
  return outsideQuotes(text, part => part.replace(/\s+\(([^()]*)\)/g, (whole, aside: string) => {
    if (/^(?:\d|[a-z]|[ivx]+)$/.test(aside) || /\b(?:not|except|excluding|only|if|unless|without)\b/i.test(aside)) return whole;
    if (/^[A-Z][A-Za-z0-9&-]{1,9}$/.test(aside) && paragraph.split(aside).length > 2) return whole;
    return "";
  }));
}

function removeMinorDetail(text: string) {
  text = text.replace(/^(?:It (?:should be|is) (?:also )?(?:worth noting|noted|worth mentioning) that |(?:Notably|Interestingly|Importantly|Additionally|Furthermore|Moreover|Indeed|In addition), )(?=\w)/, "");
  // Another name for the subject, when the sentence goes straight on to its verb.
  text = text.replace(new RegExp(`, (?:(?:also|formerly|commonly|sometimes|often|originally|previously|better) (?:known|called|spelled|written|referred to)(?: as| simply as)?|abbreviated(?: as| to)?|or simply|born) [^,;:]{2,60}, (?=(?:${FINITE})\\b)`), " ");
  text = text.replace(new RegExp(`\\b(On|on) (?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,? )?(?:\\d{1,2} (${MONTH}),? (\\d{4})|(${MONTH}) \\d{1,2}, (\\d{4}))(?!\\d)`, "g"),
    (whole, on: string, m1, y1, m2, y2) => famousDays.test(whole) || (text.match(new RegExp(`\\d{1,2} (?:${MONTH})|(?:${MONTH}) \\d{1,2}\\b`, "g"))?.length ?? 0) > 1
      ? whole : `${on === "On" ? "In" : "in"} ${m1 ?? m2} ${y1 ?? y2}`);
  if (wordCount(text) > 20) {
    // Extra information about the subject: "The bridge, which opened in 1890, carries ..."
    text = text.replace(new RegExp(`^([^,;:]{3,70}), (?:who|which|whose) ([^,;:]{5,110}), (?=(?:${FINITE})\\b)`), (whole, subject: string, aside: string) =>
      conditional.test(subject) || correction.test(aside) ? whole : subject + " ");
    // The same at the end of a sentence.
    const ending = text.match(/^(.{45,}), (?:(?:\w+ )?(?:of|in|from|to|with|for|by|on) )?(?:which|whom|who|whose|where) ([^,;:]{12,})\.$/);
    if (ending && !explanation.test(ending[2]) && wordCount(text) > 24 && !correction.test(ending[2]) && !/\b(?:neither|either|not only)\b/i.test(ending[1]) && finite.test(ending[1])) text = ending[1] + ".";
  }
  // Two examples are enough when a sentence ends with a list of four or more short ones.
  const item = "[\\p{L}\\d'’-]+(?: [\\p{L}\\d'’-]+){0,2}";
  const list = text.match(new RegExp(`^(.{20,},? (?:such as|including)) (${item}), (${item}), (?:${item}, )*(?:${item},? )?(?:and|or) ${item}\\.$`, "u"));
  return list && finite.test(list[1]) ? `${list[1]} ${list[2]} and ${list[3]}.` : text;
}

/** "1,234,567 people" becomes "about 1.2 million people". Only for a sentence with one such figure. */
function roundFigures(text: string) {
  const figures = text.match(/\d[\d,]*(?:\.\d+)?/g)?.filter(value => !/^(?:1\d{3}|20\d\d)$/.test(value)) ?? [];
  if (figures.length !== 1) return text;
  return text.replace(/(^|[\w)] )([$€£]?)(\d{2,3}(?:,\d{3})+|\d{1,3}(?:,\d{3}){2,}|\d{2}\.\d+(?=%| percent| per cent))(?![\d-])/, (whole, before: string, currency: string, figure: string, at: number) => {
    const previous = text.slice(0, at + before.length).trim().split(" ").at(-1)!;
    if (/^(?:about|around|approximately|roughly|nearly|almost|over|under|than|exactly|least|most|the|these|those|all|its|their|his|her|some|only|other|every|first|last|next|an?|another|No\.|number|to|and)$/i.test(previous)) return whole;
    const value = Number(figure.replace(/,/g, ""));
    if (value >= 1_000_000 ? value % 100_000 === 0 : figure.includes(".") ? false : value % 1_000 === 0) return whole;
    const rounded = figure.includes(".") ? String(Math.round(value))
      : value >= 1_000_000_000 ? `${Number((value / 1e9).toFixed(1))} billion`
        : value >= 1_000_000 ? `${Number((value / 1e6).toFixed(1))} million`
          : (Math.round(value / 1000) * 1000).toLocaleString("en-US");
    return `${before}${before ? "about" : "About"} ${currency}${rounded}`;
  });
}

const links: Record<string, string> = { however: "But ", but: "But ", yet: "But ", so: "So ", therefore: "So ", thus: "So ", consequently: "So ", hence: "So ", nevertheless: "Still, ", instead: "Instead, ", "for example": "For example, " };

/** Turn one long sentence into two when both halves can stand alone. */
function splitSentence(text: string): string[] {
  if (wordCount(text) < 18) return [text];
  const halves = (first: string, link: string, second: string) => {
    // The second half needs its own subject and verb before any comma. "it is said" only comments on the first half.
    const clause = second.replace(/^(?:in|by|at|after|before|during|for|from|on|with|next|later|today) [^,]{2,45}, /i, "").split(",")[0];
    if (wordCount(first) < 5 || wordCount(second) < 5 || !finite.test(clause) || new RegExp(`^(?:${FINITE})\\b`, "i").test(clause)
      || /^it (?:is|was) (?:said|believed|thought|claimed)\b|^it (?:seems?|appears?|appeared)\b/i.test(second)) return;
    const opener = links[link.toLowerCase()];
    return [first + ".", opener ? opener + (/^(?:The|An?|It|They|He|She|This|These|Its|Their|In|There) /.test(second) ? second.charAt(0).toLowerCase() + second.slice(1) : second) : capitalize(second)];
  };
  const semicolon = text.match(/^([^;:]+); (?:(however|therefore|thus|consequently|hence|nevertheless|instead|for example|moreover|furthermore|in addition),? )?([^;:]+\.)$/i);
  if (semicolon) return halves(semicolon[1], semicolon[2] ?? "", semicolon[3]) ?? [text];
  const reason = text.match(/^([^;:]{25,}), which ((?:means?|meant|is why|allows?|allowed|enables?|enabled|helps?|helped|lets?|makes?|made|causes?|caused|prevents?|prevented) [^;:]{12,}\.)$/);
  if (reason && !conditional.test(reason[1])) return [reason[1] + ".", (/^(?:mean|is why)/.test(reason[2]) ? "That " : "This ") + reason[2]
    .replace(/^(?:mean|means) (?:that )?/, "means ").replace(/^meant (?:that )?/, "meant ").replace(/^(allow|enable|help|let|make|cause|prevent) /, "$1s ")];
  const joined = text.match(new RegExp(`^([^;:]+?), (and|but|so|yet) ((?:(?:it|he|she|they|there)|(?:the|its|his|her|their|this|these) (?:[\\w'’-]+ ){0,2}[\\w'’-]+) (?:${FINITE}) [^;:]+\\.)$`));
  if (joined && !conditional.test(joined[1])) return halves(joined[1], joined[2], joined[3]) ?? [text];
  return [text];
}

/** Returns one sentence, or two when a long one was split. */
export function plainSentences(quote: string, paragraph = quote): string[] {
  let text = removeAsides(removeMarkup(quote), removeMarkup(paragraph)).replace(/\s+/g, " ").replace(/\s+([,.!?;:])/g, "$1").trim()
    .replace(/(?<!\.)\.\.$/, ".");
  let sentences = [text];
  // Rules that move or cut whole clauses need a sentence without direct speech or quoted names.
  if (!hasQuotedText(text)) {
    text = removeMinorDetail(text).replace(/\bto bind (the [\p{L} -]{2,25}) together\b/gu, "to hold $1 together");
    // Only invert complete passive clauses with an explicit date and named actor.
    const event = text.match(/^(The [^,;:.]{2,65}) was (discovered|invented|designed|built|founded|published|observed) in (\d{4}) by ((?:\p{Lu}[\p{L}’-]+ ){1,3}(?:[a-z]+ )?\p{Lu}[\p{L}’-]+(?: \p{Lu}[\p{L}’-]+){0,2})\.$/u);
    if (event) text = `In ${event[3]}, ${event[4]} ${event[2]} the ${event[1].slice(4)}.`;
    sentences = splitSentence(roundFigures(capitalize(text)));
  }
  return sentences.map(sentence => outsideQuotes(sentence, (part, start) => {
    for (const [pattern, replacement] of [...phrases, ...contractions]) {
      part = part.replace(pattern, (match: string, ...rest: unknown[]) => {
        const at = rest.find(value => typeof value === "number") as number;
        const capital = /^[A-Z]/.test(match);
        // A capital in the middle of a sentence is a name or title.
        if (capital && !(start && at === 0)) return match;
        const group = typeof rest[0] === "string" ? rest[0] : "";
        const words = replacement.replace("$1", group);
        return capital ? capitalize(words) : words;
      });
    }
    return start ? capitalize(part) : part;
  }));
}
