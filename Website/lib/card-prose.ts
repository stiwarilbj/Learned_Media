import { isEveryday } from "./everyday-words";
import { capitalize, choose, FINITE, uncapitalize, wordCount } from "./plain-english";

/**
 * Edits a short run of plain sentences as one piece of writing: who the pronouns stand
 * for, how the sentences open and connect, and how well the result reads. Like the
 * sentence rules, it only rearranges what the article says.
 */
export type ProseLine = { text: string; quotes: string[] };

const verb = new RegExp(`^(?:${FINITE})$`);
const firstWord = (text: string) => text.split(/[ ,]/, 1)[0];
/** The year an event happened in, if the sentence says so plainly: "In 1986, ..." or "... was built in 1856." */
function eventYear(text: string) {
  if (/\bBCE?\b/.test(text) || (text.match(/\b(?:1\d{3}|20[0-3]\d)\b/g)?.length ?? 0) !== 1) return;
  const month = "(?:(?:early|late|mid|January|February|March|April|May|June|July|August|September|October|November|December) )?";
  const opening = text.match(new RegExp(`^In ${month}(\\d{4}), `));
  if (opening) return Number(opening[1]);
  const closing = text.match(new RegExp(`^[^,;:]+ in ${month}(\\d{4})\\.$`));
  // "It replaced a bridge built in 1990" and "a law that passed in 1990" date something else.
  const verbs = text.match(/\b(?:[a-z]{2,}ed|built|made|held|born|found|written|won|lost|took|taken|gave|given|began|begun|became|sold|sent|led|left|set|put|shot|fell|broke|broken)\b/g) ?? [];
  if (closing && verbs.length < 2 && !/\b(?:that|which|who|whose|when|where|since|until|before|after|by \d|than|not)\b|n't|\b[a-z]+ing\b/.test(text)) return Number(closing[1]);
}

const numbers = ["", "", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** The words before the verb, when the sentence starts with a simple subject. */
function openingSubject(text: string) {
  const words = text.split(" ");
  const at = words.findIndex((word, index) => index > 0 && verb.test(word));
  if (at < 1 || at > 7 || words.slice(0, at).some(word => /[,;:]$/.test(word) || /^(?:in|on|by|when|after|before|that|which|who|as|if|and|or|there)$/i.test(word))) return;
  return { text: words.slice(0, at).join(" "), verb: words[at], rest: words.slice(at).join(" ") };
}

const personal = /^(?:(?:had|has|have|also|later|first|then|once|soon|never|even|often) ){0,2}(?:propos|travel|writ|wrot|argu|believ|thought|think|said|says|stat|not(?:ed|es)\b|claim|suggest|describ|explain|remark|recall|marri|met\b|born|died|dies|learn|studi|taught|teach|discover|explor|sail|walk|visit|return|retir|resign|join|paint|compos|sang|sing|direct|invent|observ|conclud|comment|call|nam|refer|recogni|decid|want|tr(?:y|ied|ies)|ask|told|tell|spoke|speak|play)/;

/** It, They, He or She for a subject the previous sentence just named. */
function pronounFor(subject: { text: string; verb: string }, other: { verb: string }, card: string, sentences: readonly string[], article: string) {
  if (/^(?:I|It|They|He|She|This|That|These|Those|There|Some|Many|Most|One|Both|All|Another|Each)\b/.test(subject.text)) return;
  const verbs = subject.verb + " " + other.verb, plural = /\b(?:are|were|have|do)\b/.test(verbs);
  if (/^\p{Lu}/u.test(subject.text) && !/^(?:The|An?) /.test(subject.text) && !plural) {
    // "Shafak spent her teenage years" says who "she" is. A "his" after another name could be anyone's.
    const own = (words: string) => sentences.some(text => text.startsWith(subject.text + " ") && new RegExp(`^[^\\p{Lu}]*\\b(?:${words})\\b`, "u").test(text.slice(subject.text.length)));
    const he = own("he|his|himself"), she = own("she|her|herself"), it = own("its|itself") && !/\b(?:he|she|his|her|him)\b/i.test(article)
      // "Marquette proposed calling it the River ...": that "it" is the river, and only people propose, travel or write.
      && !sentences.some(text => text.startsWith(subject.text + " ") && personal.test(text.slice(subject.text.length + 1)));
    // Without that proof the name stays: "Einstein ... It" would be wrong, and "Austria ... He" too.
    return Number(he) + Number(she) + Number(it) === 1 ? he ? "He" : she ? "She" : "It" : undefined;
  }
  // "The president is ..." needs a he or a she that the text may not give.
  if (/(?:er|or|ist|ian|dent|ant|king|queen|man|woman|child|chief|people|prince|princess|monk|judge|pope|baby|wife|husband|son|hero|assassin|captain|poet|boy|girl|bride|groom|widow|thief|athlete|pilot|cook|chef|nurse|patient|victim|champion|saint|general|sultan|shah|tsar|count|duke|duchess|knight|bishop|priest|expert|guest|host|guard|scribe|secretary|friend|deputy|clerk|critic|mechanic|architect|representative|private|sergeant|major|colonel|suspect|native|slave|nun|lord|lady|mother|sibling|twin|spy|maid|crew|couple|family|team|band)$/i.test(subject.text) && !/(?:river|water|tower|paper|number|layer|power|letter|weather|winter|summer|order|chapter|plant|continent|elephant|spider|tiger|computer|motor|factor|sector|reactor|labor|colou?r|harbou?r|flower|copper|silver|crater|glacier|border|corridor)$/i.test(subject.text)) return;
  if (plural) return /\b(?:is|was|has|does)\b/.test(verbs) ? undefined : "They";
  // "A sajal would be lord of a town": the word is new, but the role belongs to a person.
  if (sentences.some(text => /\b(?:is|was|be|became|been|as) (?:an? |the )?(?:[a-z-]+ )?(?:lord|ruler|king|queen|leader|governor|noble\w*|priest\w*|born|married|appointed|crowned|hired|jailed|imprisoned|sentenced|executed|buried)\b/.test(text) && text.startsWith(subject.text + " "))) return;
  if (/\b(?:is|was|has|does)\b/.test(verbs)) return /\b(?:he|she|his|her)\b/i.test(card) ? undefined : "It";
}

/** Move a closing time phrase to the front: "The plan was approved in 1990." */
function openWithTime(text: string, article: string) {
  const match = text.match(/^([^,;:]{15,110}) (in (?:\d{4}|the \d{4}s|the (?:early |late |mid-)?(?:\d+th|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth) century|[A-Z][a-z]+ \d{4}))\.$/);
  if (!match || /\b(?:that|which|who|when|because|and|but|or|if|not|\d{4}|since|until|to|from|between|by)\b|n't/.test(match[1])) return;
  const rest = uncapitalize(match[1] + " ", article)?.trim();
  return rest && `${capitalize(match[2])}, ${rest}.`;
}

/** The opposite, for a short sentence. */
function closeWithTime(text: string) {
  const match = text.match(/^In (\d{4}|the \d{4}s|[A-Z][a-z]+ \d{4}), ([^,;:]{12,80})\.$/);
  if (match && !/\b(?:that|which|who|when|because|and|but|or|if|in|since|until|\d{4})\b/.test(match[2])) return `${capitalize(match[2])} in ${match[1]}.`;
}

export function polishCard(input: readonly ProseLine[], article: string): ProseLine[] {
  const lines = input.map(line => ({ ...line }));
  // Nothing comes before the first sentence, so it can't add to anything.
  lines[0].text = lines[0].text.replace(/ (?:also|likewise) (?!known|called|be )(?=[a-z])/, " ");
  let seenAlso = false;
  for (let i = 1; i < lines.length; i++) {
    const card = lines.map(line => line.text).join(" ");
    const previous = lines[i - 1].text;
    let text = lines[i].text;
    if (/ also /.test(text)) {
      if (seenAlso) text = text.replace(/ also (?!known|called|be )(?=[a-z])/, " ");
      seenAlso = true;
    }
    // "In 1990, ... In 1992, ..." reads like a table. Count the years instead.
    // "In 2014, Albania is a candidate" needs its year.
    const year = /^In \d{4}, [^,]*? (?:is|are|has|have) /.test(text) ? null : text.match(/^In (\d{4}), (?=\S)/);
    const earlier = eventYear(previous);
    if (year && earlier) {
      const gap = Number(year[1]) - earlier;
      const link = gap === 0 ? "That same year, " : gap === 1 ? choose(text, ["A year later, ", "The next year, "]) : gap > 1 && gap <= 10 ? numbers[gap] + " years later, " : "";
      if (link) text = link + text.slice(year[0].length);
    }
    const before = openingSubject(previous), now = openingSubject(text);
    if (before && now && before.text === now.text) {
      const pronoun = pronounFor(now, before, card, [previous, text], article);
      if (pronoun) text = pronoun + " " + now.rest;
    }
    if (firstWord(text) === firstWord(previous)) {
      const moved = /^In /.test(text) ? closeWithTime(text) : openWithTime(text, article);
      if (moved && firstWord(moved) !== firstWord(previous)) text = moved;
    }
    lines[i].text = text;
  }
  // Join two short sentences about the same thing.
  for (let i = 1; i < lines.length; i++) {
    const before = openingSubject(lines[i - 1].text), now = openingSubject(lines[i].text);
    if (!before || !now || wordCount(lines[i - 1].text) + wordCount(lines[i].text) > 18 || /[,;:?!]| and /.test(lines[i - 1].text + lines[i].text)) continue;
    const same = before.text === now.text || /^(?:It|They|He|She)$/.test(now.text) && pronounFor(before, before, lines[i].text + " " + lines[i - 1].text, [lines[i - 1].text, before.text + " " + now.rest], article) === now.text;
    if (!same) continue;
    lines.splice(i - 1, 2, { text: lines[i - 1].text.replace(/\.$/, "") + " and " + now.rest, quotes: [...new Set([...lines[i - 1].quotes, ...lines[i].quotes])] });
  }
  return lines;
}

const vivid = /\b(?:buil[dt]s?|escap\w+|kill\w*|stole|steals?|refus\w+|bann?(?:ed|s)|discover\w*|surviv\w+|hid(?:den|es?)?|burn\w*|sank|sink\w*|crash\w*|invent\w*|fought|fights?|sold|sells?|paid|pays?|ate|eats?|hunt\w*|sleeps?|swims?|dug|digs?|attract\w*|mimic\w*|trap\w*|lur(?:es?|ed)|explod\w*|erupt\w*|flood\w*|froze|freez\w*|melt\w*|swallow\w*|threw|throws?|smuggl\w+|arrest\w*|drown\w*|climb\w*|jump\w*|flew|fl(?:y|ies)|shot|poison\w*|bur(?:y|ied|ies)|swept|wash\w*|destroy\w*|collaps\w+|crack\w*|spill\w*|travel\w*|sail\w*|raced?|chas\w+|carv\w+|paint\w*|wrote|sang|sings?|danc\w+|won|lost|broke|breaks?|grew|grows?|spread\w*|struck|strikes?|hit|cut|glow\w*|shrink\w*|shrank|stretch\w*|squeez\w+|plot\w*|bomb\w*|assassin\w*|kidnap\w*|starv\w+|ramm\w+|store\w*|feed\w*|fed|protect\w*|warn\w*|trick\w*|convinc\w+|ordered|begged|borrow\w*)\b/gi;
const contrast = /\b(?:but|instead|unlike|despite|even though|rather than|yet|still|only|never|even so|surprising\w*|unexpected\w*|accident\w*)\b/i;
const cause = /\b(?:because|so that|led to|leads to|which means|that means|let (?:it|them|him|her)|lets? the|made it|makes it|helps?|allow(?:s|ed)|forced|caus(?:es|ed)|prevent(?:s|ed)|as a result|to (?:avoid|keep|make|find|catch|escape|protect|build|reach|stop))\b/i;
const extreme = /\b(?:first|only|largest|smallest|oldest|longest|shortest|fastest|slowest|deadliest|tallest|deepest|heaviest|strongest|hottest|coldest|brightest|biggest|highest|lowest|earliest|worst|best-selling|richest|rarest|driest|wettest)\b/i;
const concrete = /\b(?:water|sun|moon|fire|ice|stone|wood|gold|iron|salt|blood|skin|bones?|teeth|eyes?|hands?|legs?|heads?|wings?|eggs?|tree|leaves|seeds?|fish|birds?|dogs?|horses?|insects?|children|women|men|people|farmers|workers|soldiers|sailors|king|queen|house|city|village|street|river|island|mountain|sea|ocean|ship|boat|train|car|plane|bridge|wall|door|food|bread|meat|milk|sugar|coffee|wine|money|book|film|song|letter|night|winter|summer|storm|hours?|minutes?|days?|miles?|kilomet\w+|met(?:er|re)s?|feet|tons?|tonnes)\b/gi;
const vague = /\b(?:aspects?|factors?|significant(?:ly)?|importan(?:t|ce)|various|respective(?:ly)?|certain|contexts?|frameworks?|concepts?|notable|notably|relat(?:ion|ive|ed) to|in terms of|associated with|considered|regarded|seen as|scholars?|historians?|argu(?:es?|ed)|suggest(?:s|ed)?|according to|reportedly|generally|typically|characteri[sz]ed|classified|categor\w+|defined|refers? to|term|terminology|approach(?:es)?|perspectives?|theor(?:y|ies|etical)|stud(?:y|ies)|research|development|establishment|implementation|organi[sz]ations?|institutions?|polic(?:y|ies)|administrat\w+|legislati\w+|economic|strateg\w+|initiatives?|sectors?|commission|committee|conference|as of|percent|GDP|respectively|the former|the latter|such as|including|between \d)\b/gi;
const heavy = /\b[a-z]{4,}(?:tion|sion|ment|ity|ism|ance|ence|ology|ization|isation|ations|ments|ities)\b/g;
const empty = /\b(?:plays? an? (?:\w+ )?role|played an? (?:\w+ )?role|is (?:an )?important|isn't to be confused|there (?:are|is|were|was) (?:many|several|some|various|a number)|can be (?:divided|classified|grouped)|many different|has been the subject|is known for its|a variety of|see also|discussed|the following|as follows|listed)\b/i;

/** How much one sentence gives a reader, and how easy it is to read. The subject's own long words are fine. */
export function sentenceInterest(text: string, subject: readonly string[]) {
  const words = text.match(/[\p{L}\d’'-]+/gu) ?? [];
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0;
  const hard = words.filter(word => /^[a-z]{6,}$/.test(word) && !isEveryday(word) && !subject.some(term => word.startsWith(term.slice(0, 6)))).length;
  const names = text.slice(1).match(/(?<=[\p{Ll},\d] )\p{Lu}[\p{L}’'-]+/gu)?.length ?? 0;
  const figures = count(/\d[\d,.]*/g);
  return Math.min(2.8, count(vivid) * 1.4) + (contrast.test(text) ? 1.2 : 0) + (cause.test(text) ? 1.3 : 0) + (extreme.test(text) ? 1 : 0)
    + Math.min(1.5, count(concrete) * .5)
    - Math.min(4, count(vague) * .8) - Math.min(3, count(heavy) * .55) - (empty.test(text) ? 1.8 : 0)
    - Math.min(4, hard * .75) - Math.max(0, names - 2) * .5 - Math.max(0, figures - 1) * .7 - count(/\b[A-Z]{2,}s?\b/g) * .7
    - Math.max(0, count(/,/g) - 1) * .7 - count(/[():]/g) * .6 - count(/["“]/g) * .4
    - (words.length > 20 ? (words.length - 20) * .17 : words.length < 7 ? .6 : 0)
    - (/\b(?:is|are|was|were|been|be) (?:\w+ly )?[a-z]+ed (?:by|as|in|to)\b/.test(text) ? .5 : 0)
    - (/[^\x00-\x7f’‘“”–°£€éèüöäñçíóáãåøō]/.test(text) ? .7 : 0);
}

const stop = new Set("the and that this with from have has had was were are for its his her their they them which when where into over under after before about also than then more most some many only other been being would could there these those what while because between during through such very much both each".split(" "));
export const contentWords = (text: string) => (text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter(word => !stop.has(word)).map(word => word.replace(/(?:ies|es|s|ing|ed|e|y)$/, ""));
const refersBack = /^(?:It|They|He|She|This|That|These|Those|Its|Their|His|Her|But|Still|Even so|So|Instead|Then|Later|After|Another|Both|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|A year later|As a result|For example|By then|Soon|Eventually|In the end|Meanwhile|Today)\b/;
const pronounInside = /\b(?:it|its|they|their|them|he|his|him|she|her|this|these|that)\b/;

/** How the sentences work together: links, rhythm and openings. */
export function flowScore(sentences: readonly string[]) {
  let score = 0;
  const lengths = sentences.map(wordCount);
  const known = new Set(contentWords(sentences[0]));
  for (let i = 1; i < sentences.length; i++) {
    const own = contentWords(sentences[i]);
    const shared = own.filter(word => known.has(word)).length;
    score += refersBack.test(sentences[i]) ? 1 : shared ? .6 : pronounInside.test(sentences[i]) ? -.4 : -2.4;
    for (const word of own) known.add(word);
    if (firstWord(sentences[i]) === firstWord(sentences[i - 1])) score -= /^(?:The|It|They|He|She)$/.test(firstWord(sentences[i])) ? .9 : 1.6;
    if (i > 1 && firstWord(sentences[i]) === firstWord(sentences[i - 2])) score -= .5;
    score += Math.min(.6, Math.abs(lengths[i] - lengths[i - 1]) * .08);
  }
  // "This led to ..." is useful once.
  score -= Math.max(0, sentences.filter(text => /^(?:This|That|These) (?:\w+ed|made|makes|led|leads|lets?|means|meant|gave|gives|left|leaves|allows|causes|forces|helps)\b/.test(text)).length - 1) * 4;
  return score / Math.max(1, sentences.length - 1);
}

export const past = /\b(?:was|were|had|did|became|began|made|took|led|lost|won|gave|grew|ran|held|kept|came|went|saw|found|left|wrote|built|spent|sent|sold|shot|told|laid|fought|taught|stood|fell|rose|drew|flew|spoke|paid|met|bought|brought|knew|[a-z]{3,}ed)\b/;
export const mainVerb = new RegExp(`\\b(?:${FINITE})\\b`);
/** Wide on purpose: it only has to catch headings and lists without any verb. */
export const hasVerb = new RegExp(`\\b(?:${FINITE}|(?:feed|hunt|live|swim|fly|eat|drink|sleep|breed|nest|hatch|call|play|speak|hold|turn|shift|form|store|carry|send|receive|reflect|absorb|release|react|differ|vary|range|extend|run|lead|connect|protect|support|control|measure|describe|explain|argue|claim|state|suggest|believe|study|teach|learn|write|read|sing|build|sell|buy|pay|cost|open|close|start|stop|end|change|increase|decrease|expand|shrink|melt|freeze|boil|burn|erupt|explode|spread|cause|create|destroy|kill|attack|defend|rule|govern|elect|vote|serve|join|leave|enter|reach|cross|orbit|spin|rotate|shine|emit|detect|attract|repel|mean|refer|represent|express|tend|help|try|want|like|love|hate|fear|feel|look|sound|taste|smell|touch|push|pull|lift|drop|throw|catch|hit|cut|break|fix|search|compare|match|skip|scan|check|process|compute|encode|convert|combine|mix|separate|split|fill|cover|surround|border|face|celebrate|mark|honou?r|remember|forget|keep|trap|wrap|bring|get|find|know|think|tell|ask|say|feed|average|arrive|involve|correspond|define|account for|dominate|attack|surrender|disappear|survive|replace|refuse|prefer|deserve|weigh|resemble|portray|depict|examine|introduce|originate|emerge|illustrate|demonstrate|reveal|indicate|imply|acquire|engage|contribute|participate|develop|report|obtain|provide)s?|var(?:y|ies)|undergo(?:es)?|brought|put|bought|caught|felt|wore|shook|struck|swept|swam|slept|sang|rode|hid|dug|bred|bore|lay|laid|meant|hung|woke|stole|tore|understood|(?:[a-z]+(?:ches|shes|sses|fies|izes|ises|ates)))\\b`);


const shared = /^(?:world|sun|moon|sea|ocean|sky|earth|air|ground|country|river|city|region|government|war|king|queen|public|population|people|end|start|beginning|middle|top|bottom|surface|body|brain|heart|same|most|least|way|time|past|future|first|second|third|only|last|north|south|east|west|northern|southern|eastern|western|early|late|mid|idea|rest|whole|entire|number|amount|age|term|word|name|need|use|animal|male|female|human|universe|atmosphere|climate|internet|church|state|police|poor|rich|skin|blood|lungs|liver|stomach|eyes|nose|throat|mouth|economy|environment|weather|wind|soil|coast|equator|planet|poles|tropics|army|navy|military|press|media|law|market|countryside|wild|seabed|horizon|night|day|year|summer|winter|century|solar|[a-z-]+est)$/;
/** How often a sentence says "the clay" as if the reader already knew which clay. */
export function unexplained(text: string, subject: string[]) {
  return [...text.matchAll(/\b[Tt]he ((?:[a-z-]+ )?)([a-z-]+)\b(?! (?:of|in|on|for|to|that|who|which|at|from|where|between|with|about|behind)\b)/g)]
    .filter(([, first, noun]) => !shared.test(noun) && !shared.test(first.trim() || "-") && !subject.some(term => (first + noun).includes(term.slice(0, 5)))).length;
}
