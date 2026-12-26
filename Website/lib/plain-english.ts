/**
 * Rewrites Wikipedia sentences in plainer English with fixed rules, so it is
 * instant and needs no model or key. A rule may reword a phrase or leave out an
 * aside. It never adds a claim. Citations keep the original sentence.
 */
import { isEveryday } from "./everyday-words";
import { contractions, phrases } from "./plain-phrases";

const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December";
export const FINITE = "is|are|was|were|has|have|had|can|cannot|[a-z]+n't|could|will|would|may|might|must|does|do|did|became|began|made|took|led|lost|won|gave|grew|ran|held|kept|came|went|saw|found|left|wrote|built|spent|lives?|uses?|eats?|contains?|provides?|produces?|remains?|appears?|includes?|shows?|makes?|means?|seems?|needs?|allows?|helps?|takes?|gives?|works?|comes?|goes?|becomes?|begins?|occurs?|happens?|moves?|follows?|flows?|passes|travels?|falls?|rises?|sits?|sank|fell|rose|broke|drew|drove|flew|fought|grew|knew|met|paid|sent|set|sold|spoke|stood|taught|thought|told|threw|went|won|grows?|carry|carries|lies|connects?|stands?|covers?|reach|reaches|consists?|depends?|belongs?|exists?|refers?|[a-z]{3,}ed";
const finite = new RegExp(`\\b(?:${FINITE})\\b`);
// Splitting or cutting next to these could change who said something or when it applies.
const conditional = /\b(?:that|if|whether|unless|when|although|though|because|while|since|until|neither|either|both|between|not only|claim\w*|said|says?|stat(?:ed|es)|argu\w+|believ\w+|suggest\w*|according|report\w*|hypothes\w+|thought|alleg\w+|suppos\w+|may|might|would|rumou?r\w*)\b/i;
const correction = /\b(?:not|n't|never|false\w*|incorrect\w*|wrong\w*|myth|disprov\w*|debunk\w*|disput\w*|retract\w*|withdrawn|overturned|revers\w+|however|only|except\w*|unless|without)\b/i;
const explanation = /^(?:means?|meant|is why|allows?|allowed|enables?|enabled|helps?|helped|lets?|makes?|made|causes?|caused|prevents?|prevented|gives?|gave|led)\b/i;
const famousDays = /\b(?:11 September|September 11|4 July|July 4|6 June 1944|June 6, 1944|25 December|December 25|1 January|January 1|7 December 1941|December 7, 1941)\b/;

export const wordCount = (text: string) => text.split(" ").length;
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const hasQuotedText = (text: string) => /["“”‘]/.test(text) || /(?:^| )'[^']+'/.test(text);

/** The same sentence always gets the same wording, but neighbors differ. */
export const choose = <T,>(seed: string, options: readonly T[]) => options[[...seed].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7) % options.length];
const openers = /^(?:The|An?|It|They|He|She|This|That|These|Those|Its|Their|His|Her|In|On|At|By|From|To|With|Of|There|Some|Many|Most|One|Two|Three|After|Before|During|When|While|As|For|Both|All|No|Only|Other|Each|More|Such|Since|Under|Until|Because|If|[A-Z][a-z]+ly) /;
/** "Trumpeter Miles Davis" opens a sentence with a job, not with a name. */
const job = /^(?:Trumpeter|Guitarist|Drummer|Bassist|Pianist|Violinist|Keyboardist|Singer|Songwriter|Composer|Rapper|Actor|Actress|Comedian|Director|Producer|Writer|Screenwriter|Author|Novelist|Poet|Playwright|Journalist|Critic|Painter|Sculptor|Artist|Architect|Engineer|Inventor|Scientist|Physicist|Chemist|Biologist|Botanist|Astronomer|Mathematician|Geologist|Archaeologist|Psychologist|Economist|Historian|Philosopher|Explorer|Navigator|Merchant|Politician|Activist|Lawyer|Quarterback|Pitcher|Coach|Manager|Founder)$/;
/** Lowercase a word that was only capitalized because it opened a sentence. Undefined when it may be a name. */
export function uncapitalize(text: string, paragraph = text): string | undefined {
  const lower = text.charAt(0).toLowerCase() + text.slice(1);
  if (lower === text || openers.test(text)) return lower;
  const [word, next = ""] = text.split(" ");
  if (/^\p{Lu}/u.test(next)) return job.test(word) && next !== "General" ? lower : text;
  if (new RegExp(`(?:^|[ (])${word.charAt(0).toLowerCase() + word.slice(1).replace(/[^\p{L}’'-]/gu, "")}(?![\\p{L}-])`, "u").test(paragraph)) return lower;
  if (new RegExp(`[\\p{Ll},] ${word.replace(/[^\p{L}’'-]/gu, "")}(?![\\p{L}-])`, "u").test(paragraph)) return text;
}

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
  // "One astronomical unit (AU), is ..." has a comma that belongs to nothing once the aside is gone.
  return outsideQuotes(text, part => part.replace(/^([^,]{3,60} \([^()]*\)), (?=(?:is|are|was|were|has|have|had)\b)/, "$1 ").replace(/,(?= \([^()]*\)[.!?]$)/, "").replace(/\s+\(([^()]*)\)/g, (whole, aside: string) => {
    if (/^(?:\d|[a-z]|[ivx]+)$/.test(aside) || /\b(?:not|except|excluding|only|if|unless|without)\b/i.test(aside)) return whole;
    // "The largest lake (by volume)" and "open to cars (when dry)" claim less than the words around them.
    if (/^(?:when|until|depending|provided|assuming|by (?:total |land |surface )?(?:area|volume|population|mass|weight|length|size|height|depth|number|revenue|value|sales|discharge|flow))\b/i.test(aside) && wordCount(aside) < 6) return whole;
    if (/^[A-Z][A-Za-z0-9&-]{1,9}$/.test(aside) && paragraph.split(aside).length > 2) return whole;
    return "";
  }));
}

function removeMinorDetail(text: string) {
  // "An annual battle, called the Chiaraje is still fought" leaves out the second comma.
  text = text.replace(new RegExp(`^([^,;:]{3,60}, (?:also )?(?:called|named|known as) [^,;:]{2,40}?) (?=(?:is|are|was|were|has|have|had) )`), "$1, ");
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

const units: Record<string, string> = { km: "kilometer", m: "meter", cm: "centimeter", mm: "millimeter", kg: "kilogram", mi: "mile", lb: "pound", ft: "foot" };

/** "5.2 million km2" becomes "5.2 million square kilometers", in the spelling the paragraph uses. */
function spellUnits(text: string, paragraph: string) {
  if (!/\d ?(?:(?:[kcm]?m|mi|ft)[23]?|kg|lb|mph|km\/h|[MG]a|[Mmk]ya)\b|illion (?:km|m|mi)2|~\d|\bcirca \d/.test(text)) return text;
  const british = /metre|colour|centre|harbour/.test(paragraph);
  const spell = (word: string) => british ? word.replace(/meter$/, "metre") : word;
  return text.replace(/~(?=\d)|\bcirca (?=\d)/g, "about ")
    .replace(/(?<![\d,.])(?<!\b(?:for|lasted|lasting|every|within|another) (?:about |around |nearly |over )?)(\d{1,3}(?:,\d{3})?(?:\.\d+)?) (?:([MG])a|([Mm])ya|kya)\b(?: ago\b|(?! ago\b| \p{Lu}))/gu, (match, value: string, size?: string, mya?: string) => `${value} ${size === "G" ? "billion" : size || mya ? "million" : "thousand"} years ago`)
    .replace(/\b(?:In|in) (?=[\d.,]+ (?:[mb]illion|thousand) years ago)/g, "").replace(/\b(\d) ft (\d+) in\b/g, "$1 feet $2 inches")
    // "The 100 m" is a race and "a 28 m tower" is already easy to read.
    .replace(/(?<![\d,.$€£])(?<!\b(?:[Aa]n?|[Tt]he) )([$€£]?)(\d[\d,.]*(?: (?:million|billion|thousand))?) ?(km\/h|mph|(?:km|cm|mm|m|mi|ft)[23]?|kg|lb)(?=[.,;:)!?]|$| (?:tall|high|wide|long|deep|thick|across|away|apart|below|above|beneath|under|over|of|in|on|at|from|to|and|or|per|by|between|with|for|than|as|while|but|before|after|during|into|off|out|up|down|along|around|inland|upstream|downstream|upriver|north\w*|south\w*|east\w*|west\w*|is|are|was|were|has|had|each|every|a|an|the|larger|smaller|longer|shorter|higher|lower|taller|deeper|wider|more|less)\b)/g, (whole, currency: string, value: string, unit: string) => {
      if (currency) return whole;
      if (unit === "mph" || unit === "km/h") return `${value} ${unit === "mph" ? "miles" : spell("kilometer") + "s"} per hour`;
      const power = unit.match(/[23]$/)?.[0], word = spell(units[unit.replace(/[23]$/, "")]);
      return `${value} ${power ? power === "2" ? "square " : "cubic " : ""}${value === "1" ? word : word === "foot" ? "feet" : word + "s"}`;
    });
}

const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];

/** Dashes, clipped notes and digits that read like a reference book. */
function tidyNotation(text: string) {
  text = text.replace(/\bc(?:a|irca)?\. ?(?=\d)/g, "about ").replace(/\bthe about (?=\d)/g, "about the ");
  // A century takes a moment to work out, so "the 19th century" becomes "the 1800s". "The 1900s" could also mean ten years, so that one needs "early" or "late".
  if (text.match(/\b\d{1,2}(?:st|nd|rd|th)\b/g)?.length === 1) text = text.replace(/\bthe (early |late |mid-)?(1[4-9]|20)th century\b(?! (?:BC|AD|CE)|[’'])/g,
    (whole, part: string | undefined, century: string) => century === "20" && !part ? whole : `the ${part ?? ""}${Number(century) - 1}00s`);
  // Keep "between the 5th and the 15th century" in one style.
  if (!/\d\d(?:st|nd|rd|th)\b|\d(?:st|nd|rd|th)[–-]\d/.test(text)) text = text.replace(/\b([1-9])(?:st|nd|rd|th)(?=[ -][a-z])/g, (_, digit: string) => ordinals[Number(digit) - 1]);
  const pieces = text.split(/\s*—\s*|\s+(?:--|[–-])\s+/);
  if (pieces.length === 3 && !/[,;]/.test(pieces[1]) && wordCount(pieces[1]) < 12) return `${pieces[0]}, ${pieces[1]}, ${pieces[2]}`;
  if (pieces.length !== 2 || wordCount(pieces[0]) < 4) return text;
  return pieces[0] + (wordCount(pieces[1]) > 3 && standsAlone(pieces[1]) ? "; " : ", ") + pieces[1];
}

const participles: Record<string, string> = { built: "built", written: "wrote", made: "made", held: "held", found: "found", led: "led", shot: "shot", sold: "sold", taken: "took", given: "gave", chosen: "chose", stolen: "stole", drawn: "drew", driven: "drove", broken: "broke", beaten: "beat", overthrown: "overthrew", won: "won", sent: "sent", bought: "bought", brought: "brought", caught: "caught", taught: "taught", struck: "struck" };
const caused = /^(?:caused|destroyed|damaged|inspired|influenced|killed|defeated|replaced|sparked|triggered|captured|conquered|influenced|banned|funded|rejected|approved)$/;
const pronouns: Record<string, string> = { he: "him", she: "her", they: "them", it: "it" };

/** "The novel was written by Johanna Spyri." becomes "Johanna Spyri wrote the novel." */
function makeActive(text: string, paragraph: string) {
  const name = "(?:\\p{Lu}[\\p{L}’'-]+ ){1,3}(?:(?:de|da|van|von|bin|al) )?\\p{Lu}[\\p{L}’'-]+";
  const match = text.match(new RegExp(`^((?:The|An?|It|He|She|They|\\p{Lu}[\\p{L}’'-]+)(?: [\\p{L}\\d’'-]+){0,7}?) (?:was|were) ([a-z]{3,}) (?:in (\\d{4}) )?by (${name}|(?:the|an?) [\\p{L}’' -]{3,40}?)(?: in (\\d{4}))?\\.$`, "u"));
  if (!match) return text;
  const [, object, participle, early, actor, late] = match;
  const verb = participles[participle] ?? (/ed$/.test(participle) ? participle : undefined);
  const named = /^\p{Lu}/u.test(actor);
  if (!verb || early && late || finite.test(object) || !(named || caused.test(verb)) || /\b(?:who|which|that|and|or)\b/.test(object + " " + actor)
    || / (?:in|on|at|from|until|after|before|during|with|for|to|as)\b/.test(actor)) return text;
  const year = early ?? late;
  const receiver = pronouns[object.toLowerCase()] ?? uncapitalize(object + " ", paragraph)?.trim();
  if (!receiver) return text;
  return year && named ? `In ${year}, ${actor} ${verb} ${receiver}.` : `${named ? actor : capitalize(actor)} ${verb} ${receiver}${year ? " in " + year : ""}.`;
}

const links: Record<string, string> = { however: "But ", but: "But ", yet: "But ", so: "So ", therefore: "So ", thus: "So ", consequently: "So ", hence: "So ", nevertheless: "Still, ", instead: "Instead, ", "for example": "For example, " };

/** Turn one long sentence into two when both halves can stand alone. */
function splitSentence(text: string): string[] {
  if (wordCount(text) < 18 && !text.includes(";")) return [text];
  const halves = (first: string, link: string, second: string) => {
    // The second half needs its own subject and verb. "it is said" only comments on the first half.
    if (wordCount(first) < 4 || wordCount(second) < 4 || !finite.test(first) || !standsAlone(second)
      || /^it (?:is|was) (?:said|believed|thought|claimed)\b|^it (?:seems?|appears?|appeared)\b/i.test(second)) return;
    const opener = links[link.toLowerCase()];
    return [first + ".", opener ? opener + (uncapitalize(second) ?? second) : capitalize(second)];
  };
  const semicolon = text.match(/^([^;:]+); (?:(however|therefore|thus|consequently|hence|nevertheless|instead|for example|moreover|furthermore|in addition),? )?([^;:]+\.)$/i);
  if (semicolon) return halves(semicolon[1], semicolon[2] ?? "", semicolon[3]) ?? [text];
  const reason = text.match(/^([^;:]{25,}), which ((?:means|meant|is why|allows|allowed|enables|enabled|helps|helped|lets|makes|made|causes|caused|prevents|prevented) [^;:]{12,}\.)$/);
  if (reason && !conditional.test(reason[1])) return [reason[1] + ".", (/^(?:mean|is why)/.test(reason[2]) ? "That " : "This ") + reason[2].replace(/^(means|meant) that /, "$1 ")];
  const joined = text.match(new RegExp(`^([^;:]+?), (and|but|so|yet) ((?:(?:it|he|she|they|there)|(?:the|its|his|her|their|this|these) (?:[\\w'’-]+ ){0,2}[\\w'’-]+) (?:${FINITE}) [^;:]+\\.)$`));
  // "Taranto, Pearl Harbor, and the Coral Sea" is a list, not two sentences.
  if (joined && !conditional.test(joined[1]) && (joined[2] !== "and" || !joined[1].includes(",") || standsAlone(joined[1].split(", ").at(-1)!))) return halves(joined[1], joined[2], joined[3]) ?? [text];
  return [text];
}

/** What an "-ing" ending says when it becomes a sentence of its own: past, then present. */
const endings: Record<string, [string, string]> = { making: ["made", "makes"], causing: ["caused", "causes"], leaving: ["left", "leaves"], giving: ["gave", "gives"], forcing: ["forced", "forces"], prompting: ["prompted", "prompts"], triggering: ["triggered", "triggers"], sparking: ["sparked", "sparks"], "leading to": ["led to", "leads to"], "resulting in": ["led to", "leads to"], creating: ["created", "creates"], preventing: ["prevented", "prevents"], turning: ["turned", "turns"], "meaning that": ["meant", "means"], meaning: ["meant", "means"], allowing: ["let", "lets"], enabling: ["let", "lets"], helping: ["helped", "helps"], ending: ["ended", "ends"], raising: ["raised", "raises"], reducing: ["reduced", "reduces"], increasing: ["increased", "increases"] };

const linkingVerb = /^(?:is|are|was|were|has|have|had|can|cannot|[a-z]+n't|could|will|would|may|might|must|does|do|did)$/;
/** Whether these words have their own subject and verb, so they can stand as a sentence. */
function standsAlone(text: string) {
  const words = text.replace(/^(?:in|by|at|after|before|during|for|from|on|with|next|later|today|now|since|under|like|unlike) [^,]{2,45}, /i, "").split(",")[0].replace(/[.!?]$/, "").split(" ");
  // "Hesitant to make a commitment" has only the "make" that follows "to".
  const verb = words.findIndex((word, at) => words[at - 1] !== "to" && new RegExp(`^(?:${FINITE})$`).test(word));
  if (verb < 1 || /^(?:in|on|at|by|with|without|from|to|of|for|as|than|like|not|only|including|such|which|who|whose|where|when|and|or|but|also|often|usually|never|being|[a-z]+ing|[a-z]+ly|followed|based|compared|known|called|named|located|used|made|given|led|given)$/i.test(words[0])) return false;
  // "species found in caves" has no verb of its own. A linking verb settles it.
  return linkingVerb.test(words[verb]) || !/ed$|^(?:found|made|built|held|led|left|kept|lost|won|written)$/.test(words[verb]) || words.some(word => linkingVerb.test(word))
    || verb < 5 && !/^(?:by|in|as|for|from|on|at|with)$/.test(words[verb + 1] ?? "by");
}

/** Past or present, or neither when the clause mixes them. */
function tense(clause: string) {
  const present = /\b(?:is|are|has|have|can|does|do|will|may|contains?|remains?|makes?|takes?|gives?|grows?|begins?|becomes?|covers|carries|carry|eats?|flows?|happens?|occurs?|tends?|exists?|depends?|varies|vary|includes?|consists?|refers?|requires?|allows?|provides?|produces?|affects?|lies|belongs?|involves?)\b/.test(clause);
  const past = /\b(?:was|were|had|did|became|began|made|took|led|lost|won|gave|grew|ran|held|kept|came|went|saw|found|left|wrote|built|fell|rose|broke|sank|struck|sent|spent|sold)\b/.test(clause) || !present && /[a-z]{3}ed\b/.test(clause);
  return present === past ? undefined : past ? "past" : "present";
}

/** Rebuild a sentence around its main point. Every part of the original claim stays. */
function reshape(text: string, paragraph: string): string[] {
  // "The first tram, however, failed." and "There are many frogs that sing."
  text = text.replace(/^([^,;:]{3,60})(?:, however,| however) (?=\w)/, (whole, start: string) => {
    const rest = uncapitalize(start + " ", paragraph)?.trim();
    return rest ? `But ${rest}${/^(?:in|on|at|by|as|for|from|with|during|after|before|when|under|since|until|[a-z]+ly) /.test(rest + " ") ? "," : ""} ` : whole;
  })
    .replace(/^There (?:are|were) ((?:many|several|some|over|about|around|nearly|at least|two|three|four|five|six|seven|eight|nine|ten|\d)[\w, -]{4,40}?) that (?=[a-z]+ )/, (_, start: string) => capitalize(start) + " ")
    .replace(/^In addition to ([^,;:]{4,50}), (?=\w)/, "Besides $1, ");
  const words = wordCount(text);

  // "Although A, B." says that A and B are both true.
  const contrast = text.match(/^(?:Although|Even though|Though) ([^,;:]+), ([^;:]+\.)$/);
  if (contrast && standsAlone(contrast[1]) && standsAlone(contrast[2]) && !/^(?:it|he|she|they|its|his|her|their|this|these|not|both|neither)\b/i.test(contrast[1])) {
    const [, a, b] = contrast;
    // "Although the area is small, the Alps ...": only the second half says whose area.
    if (/^the \p{Ll}/u.test(a) && /^(?:the )?\p{Lu}/u.test(b)) return [text];
    if (words < 17 || wordCount(a) < 5 || wordCount(b) < 5) return [`${capitalize(a)}, but ${b}`];
    return [capitalize(a) + ".", (/\bstill\b/.test(b) ? "Even so, " : choose(text, ["Even so, ", "Still, "])) + b];
  }
  const although = text.match(/^([^;:]{30,}?), (?:although|even though|though) ([^,;:]+(?:, [^;:]+)?\.)$/);
  if (although && words > 19 && finite.test(although[1]) && standsAlone(although[2]) && !/^(?:As|When|If|Since|While|Because|Whether)\b[^,]*$/.test(although[1]) && wordCount(although[2]) > 4 && !conditional.test(although[1]))
    return [although[1] + ".", choose(text, ["Still, ", "Even so, "]) + although[2]];

  if (words > 16) {
    // "This" and "That" stand for everything the first half says.
    const ending = text.match(new RegExp(`^([^;:]{35,}?),? (?:and )?(?:thus |thereby |therefore |eventually |effectively )?(${Object.keys(endings).join("|")}) ([^;:]{12,}\\.)$`));
    const when = ending && tense(ending[1]);
    if (ending && when && text.charAt(ending[1].length) === "," && !conditional.test(ending[1])
      // "Changes include higher seas, increasing aridity, and a shift in currents" is one list.
      && !(/\b(?:include[sd]?|including|such as)\b.*,/.test(ending[1] + ",") && /, (?:and|or) /.test(ending[3]))
      // "New Orleans, which had been flooded, resulting in ...": "This" would point at the wrong half.
      && !/, (?:which|who|whose|whom|where|when)\b/.test(ending[1]) && !/^(?:up|out|sense|use|rise|when|in|with|at|on|by|after|before|as|from|for|off|down|away|behind|only)\b/.test(ending[3])
      && !/, [^,]*$/.test(ending[1].slice(-12)) && !/(?:,| and) (?:and )?[a-z]+ing |,.*,/.test(ending[3])) {
      const verb = endings[ending[2]][when === "past" ? 0 : 1];
      let rest = ending[3];
      if (/^(?:allowing|enabling)$/.test(ending[2])) {
        const permitted = rest.match(/^((?:[\w’'-]+ ){1,6}?)to (?=(?!the |an? |its |his |her |their |any|all |other |some |more |most |both |each |every)[a-z]+)/);
        // "allowing access to clean water" has no verb after "to".
        if (!permitted || /\b(?:access|entry|travel|transport\w*|passage|exposure|movement|connections?|links?|migration|responses?|adaptations?|changes?|comparisons?|resistance|trade|sales|exports|delivery|approach|return|upgrades?|routes?|ease)\b/.test(permitted[1])) return [ending[1] + ".", `That ${when === "past" ? "allowed" : "allows"} ${rest}`];
        rest = permitted[1] + rest.slice(permitted[0].length);
      }
      // "The rebellion was the bloodiest of the century. It led to ..."
      const event = /^(?:The )?[^,]{0,40}\b(?:War(?: I+)?|Rebellion|Revolution|Uprising|Battle|Famine|Earthquake|Eruption|Storm|Hurricane|Flood|Plague|Epidemic|Pandemic|Crisis|Disaster|Treaty) (?:was|is) (?:the|an?|one of) [^,]+$/i.test(ending[1]);
      return [ending[1] + ".", `${event ? "It" : choose(ending[1], ["That", "This"])} ${verb} ${rest}`];
    }
    // "... by Joan Cooney, who wanted to teach children." The person opens the next sentence.
    const person = words > 24 && text.match(/^([^;:]{25,}?\p{Lu}[\p{Ll}’'-]+ (\p{Lu}[\p{Ll}’'-]{2,}[^s\W])), who ([^,;:]{15,}\.)$/u);
    if (person && !/^(?:University|College|Council|Party|Company|Society|Museum|Empire|Dynasty)$/.test(person[2]) && standsAlone(person[1]) && finite.test(person[3]) && !conditional.test(person[1]) && !/^(?:is|are|was|were) /.test(person[3])
      && !/^(?:in|with|at) /.test(person[3]) && !/\b(?:and|the) [^ ]+$/.test(person[1])
      && !person[1].slice(0, -person[2].length).includes(person[2])) return [person[1] + ".", person[2] + " " + person[3]];
    // "... in the San Salvador Treaty, which created a union." The treaty opens the next sentence.
    const thing = words > 20 && text.match(/^([^;:]{25,}? (?:the (?:\p{Lu}[\p{L}’'-]+ ){1,4}(Treaty|Agreement|River|Sea|War|Act|Council|Empire|Bridge|Party|Museum|University|Constitution|Canal|Museum|Army|Church|Company|Plan|Revolution|Battle|Dynasty|Kingdom|League|Project|Society|Institute|Tower|Temple|Theatre|Islands?|Valley|Desert)|an? (?:[a-z-]+ )?([a-z-]{3,}))), which ([^,;:]{15,}(?:, [^;:]+)?\.)$/u);
    if (thing && !explanation.test(thing[4]) && finite.test(thing[4].split(" ").slice(0, 3).join(" ")) && finite.test(thing[1]) && !conditional.test(thing[1]) && !/\b(?:and|or|of an?)\b/.test(thing[1].slice(-32)))
      return [thing[1] + ".", `The ${(thing[2] ?? thing[3]).toLowerCase()} ${thing[4]}`];
  }
  const reason = words > 23 && text.match(/^([^;:]{45,}?),? because (?!of )([^;:]{30,}\.)$/);
  if (reason && finite.test(reason[1]) && !conditional.test(reason[1]) && !correction.test(reason[1]) && !/\b(?:[a-z]+ly|just|perhaps|part|and|or|but|so|yet|if|not|even|when|while|which|that)$/.test(reason[1])) return [reason[1] + ".", "That's because " + reason[2]];
  return [text];
}

const rules = [...phrases, ...contractions];
// Most sentences need none of these, and one test is quicker than two hundred.
const anyRule = new RegExp(rules.map(([pattern]) => `(?:${pattern.source})`).join("|"), "i");

/** Returns one sentence, or a few when a long one was split. */
export function plainSentences(quote: string, paragraph = quote): string[] {
  return editedSentences(quote, paragraph).map(sentence => fixArticles(sentence, quote));
}

/** "An extremely cold climate" becomes "a very cold climate", and "an (acidic) film" becomes "a film". Only edited words are touched, and "vitamin A" isn't an article. */
function fixArticles(text: string, quote: string) {
  const edited = (words: string) => !quote.toLowerCase().includes(words.toLowerCase());
  return text
    .replace(/(?<![\p{L}\p{M}’'-])(^A|a)n (?!h(?:our|onest|onou?r|eir))[bcdfghjklmnpqrstvwxyz][\p{L}-]*/gu, (match, a) => edited(match) ? a + match.slice(2) : match)
    .replace(/(?<![\p{L}\p{M}’'-])(^A|a) (?!one\b|one-|once|eu|and\b|are\b)[aeio][\p{L}-]{2,}(?![’'])/gu, (match, a) => edited(match) ? a + "n" + match.slice(1) : match);
}

function editedSentences(quote: string, paragraph: string): string[] {
  let text = removeAsides(removeMarkup(quote), removeMarkup(paragraph)).replace(/\s+/g, " ").replace(/\s+([,!?;:]|\.(?!\d))/g, "$1").trim()
    .replace(/(?<!\.)\.\.$/, ".");
  let sentences = [text];
  // Rules that move or cut whole clauses need a sentence without direct speech or quoted names.
  if (!hasQuotedText(text)) {
    // A timeline: "186: Soldiers led by Maternus raid some towns."
    text = text.replace(/^(1?\d{3}|20\d\d): (?=\p{Lu}[\p{L}’'-]* )(.*)$/u, (whole, year: string, rest: string) => { const [word, next = ""] = rest.split(" "), event = uncapitalize(rest, paragraph) ?? (word.length > 5 && isEveryday(word.toLowerCase()) && /^\p{Ll}/u.test(next) ? rest.charAt(0).toLowerCase() + rest.slice(1) : undefined); return event && !/[:;]/.test(rest) && standsAlone(event) ? `In ${year}, ${event}` : whole; });
    text = removeMinorDetail(tidyNotation(text)).replace(/\bto bind (the [\p{L} -]{2,25}) together\b/gu, "to hold $1 together");
    text = makeActive(spellUnits(roundFigures(capitalize(text)), paragraph), paragraph);
    sentences = reshape(text, paragraph).flatMap(splitSentence).flatMap(splitSentence);
  }
  return sentences.map(sentence => outsideQuotes(sentence, (part, start) => {
    if (anyRule.test(part)) for (const [pattern, replacement] of rules) {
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
  }).replace(/([^.])\.\.$/, "$1.").replace(/^Still, (?=.*\bstill\b)/, "Even so, ").replace(/(\bbecause of .*)\bbecause of\b/, "$1due to"));
}
