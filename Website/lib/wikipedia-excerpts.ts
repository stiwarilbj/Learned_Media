import type { FactAngle } from "./fact-angle";
import { completeSentences, normalizedText, SENTENCE_LENGTH_OPTIONS } from "./fact-quality";
import { originalArticle, sourceSite } from "./card-sources";
import type { FactCard, WikipediaSource } from "./types";
import { contentWords, flowScore, polishCard, sentenceInterest, type ProseLine } from "./card-prose";
import { capitalize, choose, FINITE, plainSentences, uncapitalize, wordCount } from "./plain-english";
import { wikipediaBusyMessage, wikipediaEvidenceLink } from "./wikipedia";

const DETAILS_MODEL_TIMEOUT_MS = 8_000;

/** The display copy of one original sentence. */
export function editExcerpt(quote: string) {
  return plainSentences(quote).join(" ");
}

const angles: Record<FactAngle, RegExp> = {
  varied: /\b(first|only|unlike|instead|yet|discovered|revealed|surprisingly|despite|rarely)\b/i,
  "unusual-decision": /\b(chose|agreed|decided|rejected|refused|voted|ordered|opted)\b/i,
  "unexpected-mechanism": /\b(allows?|enables?|because|instead|prevents?|causes?|triggers?)\b/i,
  "failed-experiment": /\b(failed|failure|abandoned|unsuccessful|did not work)\b/i,
  "overlooked-detail": /\b(rarely|also|only|unusual|lesser.known|contains?|includes?)\b/i
};

type Line = { text: string; quote: string; dependent: boolean; interest: number; words: string[]; plain: string };
type Excerpt = { lines: ProseLine[]; section: string; score: number };
const dependent = /^(?:(?:At first|Initially|Originally),? only (?:one|two|three|some|a few),|An example of (?:such|this|these)\b|(?:A|The) similar\b|The same\b|(?:Some|Others|Many|Most|Several|Few)(?:,| (?:are|were|have|had|also|still|now|can|could|will|would|do|did|may|might)) |And|Or|Yet|Besides|Meanwhile|Eventually|Soon|Next|Alternatively|Conversely|For instance|In particular|Particularly|Specifically|In turn|In other words|In fact|Overall|Finally|Lastly|Subsequently|Ultimately|Again|Otherwise|Similar|Others?|Second|Third|Even (?:after |before |with |without |in )?(?:this|that|these|those|so|then)\b|Additionally|Furthermore|Moreover|Indeed|Consequently|Therefore|Thus|Hence|Accordingly|Nevertheless|Instead|Similarly|Likewise|So|That (?=[a-z]+(?:ed|s|n't)? )|Later,|Then,?|Afterwards?,?|After that,?|He|She|His|Her|They|They're|It's|Their|These|Those|This|Its?|There|We|Such|Both|Another|But|Still|However|By then|As a result|In addition|In contrast|In comparison|By comparison|By contrast|As such|On the other hand|For example|The latter|The former|(?:The \w+|One|Some|Many|Most|Each|All) of (?:these|those|them)|(?:When|While|At|By|During|In|After|Before|Following|Despite|With|For|On) (?:this|that|these|those|it|its|he|his|she|her|they|their|the same|the following|the previous))\b/;
/** "In parts of the region, they ..." and "Scholars argue that it ..." name nobody. */
const unnamed = /^Because of [^,]*\b(?:they|it|he|she)\b|(?:^| )(?:go|live|work|moved|went|arrived|stayed|settled|lived|worked) there\.$|^(?:(?:Known|Born|Built|Made|Found|Set|Held|Shot|Cut|Kept|Sent|Sold|[A-Z][a-z]*(?:ed|en|wn|ing))\b[^,]*, (?:it|they|he|she)\b)|^(?:Like|Unlike|In|On|At|By|During|After|Before|From|For|With|Since|Until|Under|Around|To|Here|Then|Today|Later|Eventually|Soon) ?[^,]*, (?:they|their|he|she|these|this|those|it(?! (?:is|was|has been) (?:\w+ )?(?:estimated|believed|thought|possible|said|clear|unclear|common|easy|difficult|hard|not|necessary)\b))\b|^(?:Scholars|Historians|Some|Many|Others|Critics|Experts|Researchers|Scientists|Several|It)\b[^,]{0,40} that (?:it|they|he|she|this|these|the latter)\b|^(?:In|On|By|At|As of|Since|During) [^,]*, (?:about|over|around|nearly|almost|more than|at least|up to|many|some|most|several|\d)(?:[^,]|,(?=\d))*\b(?:its|it|them)\b|^(?:Often|Sometimes|Usually|Soon|Here|There|Once|Again|Perhaps|Maybe|Now|Today) (?:they|he|she|it|these|this)\b|^(?:From|Under|Through|Until|Since|Among|Within|According to|Because of|Due to|Of|To) (?:his|her|its|their|this|these|that|those|the same)\b|^The (?:last|first|second|third|fourth|others?|same|two|three|largest|smallest|biggest|rest|remainder) (?:is|are|was|were|can|could|has|had|have|may|will|would)\b|^(?:The|An?|Little|Few|Much|No|Some|Many|Most|Several|All|Evidence|Traces|Details|Part|One|Two|Three|Other) (?:(?!(?:is|are|was|were|has|had|have|can|may|would|could|will|[a-z]+ed)\b)[a-z-]+ ){0,3}(?:of|about|to|for|from|by|behind|against) (?:their|his|her|its|them|him|it|these|this|those)\b/;
const pointsBack = /^(?:\S+ ){1,7}(?:this|these|those) (?!(?:day|days|year|years|century|planet)\b)/i;
const missingContext = /\b(?:the (?:incident|aforementioned|latter|former)|(?:earlier|later) (?:that|the same) (?:day|month|year)|(?:this|that) (?:project|period|plan|time|event|incident|idea|year|era))\b|\b(?:by|of|to|after|with|about|for|despite|from|do|did|does|doing) (?:this|that)(?=[,.;]| and\b| but\b)/i;
/** A first sentence can't lean on something the reader hasn't seen. */
const poorOpening = /\b(?:resulting|ensuing|subsequent|also|another|other|further|again|as well|similarly|the same|such|then|later|former|respectively|these|those)\b/i;
const drySection = /^(?:etymology|terminology|classification|taxonomy|nomenclature|historiography|scholarship|methodology|definitions?|administrat\w+|governance|government|politics|demographics|economy|administrative .+|awards.*|honou?rs.*|reception|critical .+|legacy|in popular culture|popular culture|research|theor(?:y|ies).*|education|overview|geography|cast.*|ratings|soundtrack|release|home (?:media|video).*|accolades|marketing|box office|members|discography|tenure|cabinet|foreign relations|transport\w*|infrastructure|sports?|media|models?|types?|mathematic\w*|formula\w*|see also|gallery|tracks?.*|statistics)$/i;
const ignore = /^(?:references|notes|citations|sources|bibliography|external links|further reading|see also|related (?:pages|articles|websites)|other (?:websites|pages)|more reading|works cited|footnotes|publications|selected works|discography|filmography|awards and nominations)\b/i;

/** Flesch reading ease: about 70 is plain English, below 40 is academic. The subject's own name doesn't count. */
function readingEase(lines: readonly ProseLine[], subject: string[]) {
  const words = lines.flatMap(line => line.text.toLowerCase().match(/\p{L}+/gu) ?? []);
  const syllables = words.reduce((sum, word) => sum + (subject.some(term => word.startsWith(term.slice(0, 6))) ? 1.5
    : word.replace(/e$/, "").match(/[aeiouy]+/g)?.length ?? 1), 0);
  return 206.8 - 1.015 * words.length / lines.length - 84.6 * syllables / words.length;
}

export function* originalSentences(paragraph: string) {
  let pending = "";
  for (const piece of completeSentences(paragraph)) {
    const sentence = pending + piece;
    if (/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Gen|Jr|Sr|vs?|No|Mt|c|ca|cf|fl|r|approx|Capt|Col|Lt|Sgt|Gov|Sen|Rev|Inc|Ltd|Bros|e\.g|i\.e|et al|Ph|Messrs|Hon|Fr|Ft)|\b[A-Z]|\b(?:[A-Z]\.)+[A-Z])\.$/.test(sentence)) {
      pending = sentence + " ";
      continue;
    }
    pending = "";
    yield sentence;
  }
}

/** Encyclopedias rarely speak to the reader, so these words mark a quotation or a how-to. */
const toReader = /\b(?:[Yy]ou|[Yy]ours?|[Yy]ourself)\b/;
/** MedlinePlus does speak to the reader. Explaining is fine, but a fact card shouldn't give medical advice. */
const advice = /^(?:If|Ask|Call|Talk|Tell|Get|See|Make|Take|Try|Use|Avoid|Wash|Don['’]t|Do not|Check|Keep|Learn|Find|Contact|Eat|Be|Stay|Wear|Work|Follow|Remember|Know|Practice|Cook|Clean|Cover|Limit|Choose|Stop|Quit|Go|Seek) (?!.*\b(?:causes?|happens?)\b)|\byou(?:['’]ll| (?:should|must|need|may need|might need|will need|may want|can (?:do|take|help|try|also|use|reduce|lower|prevent)|have to))\b|\b[Yy]our (?:(?:health ?care )?(?:provider|professional|doctor|team)|child|baby)\b|\b(?:talk|speak) (?:to|with)\b|\bshould\b/;
const badText = /\b(?:I|[Mm]y|me|[Ww]e|[Oo]ur|us)\b|[{}\[\]|<>\\;—]|^(?:January|February|March|April|May|June|July|August|September|October|November|December|\d{4}s?)(?: \d{1,2})?: |\b(?:ISBN|doi:|Retrieved|Archived from|listen to|citation needed|et al)\b|https?:|\.{3}|…|\b(?:[A-Z][a-z]?\d+){2,}|\b(?:[a-z]\.){2,}|\s[–-]\s|\bc\.|:$|^(?:Where|Which|Whose) [^,?]*\.$|^(?:Is|Are|Was|Were) [^?]*\.$|×\s?10\d|\/(?:cm|m|km|s)[23]\b|\b(?:table|list|count|chart|map|figure|diagram|image|section|article)s? (?:below|above)\b|\bthe following (?:table|list|section)\b|[a-z]{3}\.[A-Z][a-z]|\b[Tt]heir (?:is|are|was|were)\b|\b[Mm]ost recent(?:ly)?\b|\bas (?:such\.$|follows\b)|^(?:[A-Z][\w.'’-]+ ){1,4}as (?:the |an? )?(?:[A-Z][\w.'’-]+ ?){1,4}[,:] |\b[Tt]he (?:is|was|are|were|has|had|takes)\b|\b(?:but|and|or|nor|because|although|the|an?|if|while|whose)\.$/;

const past = /\b(?:was|were|had|did|became|began|made|took|led|lost|won|gave|grew|ran|held|kept|came|went|saw|found|left|wrote|built|spent|sent|sold|shot|told|[a-z]{3,}ed)\b/;
const mainVerb = new RegExp(`\\b(?:${FINITE})\\b`);
/** Wide on purpose: it only has to catch headings and lists without any verb. */
const hasVerb = new RegExp(`\\b(?:${FINITE}|(?:feed|hunt|live|swim|fly|eat|drink|sleep|breed|nest|hatch|call|play|speak|hold|turn|shift|form|store|carry|send|receive|reflect|absorb|release|react|differ|vary|range|extend|run|lead|connect|protect|support|control|measure|describe|explain|argue|claim|state|suggest|believe|study|teach|learn|write|read|sing|build|sell|buy|pay|cost|open|close|start|stop|end|change|increase|decrease|expand|shrink|melt|freeze|boil|burn|erupt|explode|spread|cause|create|destroy|kill|attack|defend|rule|govern|elect|vote|serve|join|leave|enter|reach|cross|orbit|spin|rotate|shine|emit|detect|attract|repel|mean|refer|represent|express|tend|help|try|want|like|love|hate|fear|feel|look|sound|taste|smell|touch|push|pull|lift|drop|throw|catch|hit|cut|break|fix|search|compare|match|skip|scan|check|process|compute|encode|convert|combine|mix|separate|split|fill|cover|surround|border|face|celebrate|mark|honou?r|remember|forget|keep|trap|wrap|bring|get|find|know|think|tell|ask|say|feed|average|arrive|involve|correspond|define|account for|dominate|attack|surrender|disappear|survive|replace|refuse|prefer|deserve|weigh|resemble)s?|var(?:y|ies)|undergo(?:es)?|brought|put|bought|caught|felt|wore|shook|struck|swept|swam|slept|sang|rode|hid|dug|bred|bore|lay|laid|meant|hung|woke|stole|tore|understood|(?:[a-z]+(?:ches|shes|sses|fies|izes|ises|ates)))\\b`);

/** The usable sentences of one paragraph, already in plain English. A gap ends a run. */
function* paragraphRuns(paragraph: string, subject: string[], exclude: string[], unusable: (text: string) => boolean) {
  let run: Line[] = [];
  for (const quote of originalSentences(paragraph)) {
    const edited = plainSentences(quote, paragraph);
    if (edited.join(" ").split(" ").length < 5 || edited.some(text => {
      const words = wordCount(text);
      return words < 4 || words > 34 || text.length > 230 || !/^[\p{Lu}0-9].*[.!?][”"']?$/u.test(text) || badText.test(text) || unusable(text) || !hasVerb.test(text) || !hasVerb.test(text.replace(/, (?:which|who|whose|where) [^,]*/g, "")) || !mainVerb.test(text) && /^(?:With|In|On|At|After|Before|During|By|From|For|Of|Including|Such)\b[^,]*$/.test(text)
        || (text.match(/"/g)?.length ?? 0) % 2 || text.includes("“") !== text.includes("”")
        || (text.match(/\(/g)?.length ?? 0) !== (text.match(/\)/g)?.length ?? 0) || exclude.some(old => old.includes(quote) || old.includes(text));
    })) {
      if (run.length) yield run;
      run = [];
      continue;
    }
    // Only the start of an original sentence can open a card.
    for (const [part, text] of edited.entries()) run.push({ quote, text, interest: sentenceInterest(text, subject), words: contentWords(text), plain: normalizedText(text),
      dependent: part > 0 || dependent.test(quote) || dependent.test(text) || pointsBack.test(text) || missingContext.test(text) || unnamed.test(text) || text.endsWith("?") || /^(?:\S+ ){1,5}(?:then|therefore|thus|likewise|accordingly)\b/.test(text)
        || /^.[^\p{Lu}]*\b(?:he|she|his|her|him)\b/u.test(text) && !/^(?!(?:The|An?|In|On|At|Had|If|When|As|After|Before|While|Because|Since|Despite|Although|During|For|From|With|By|Once|Only|Even|Soon|Then|There|Some|Many|Most|One|Both|All) )\p{Lu}[\p{L}’'-]+ /u.test(text) });
  }
  if (run.length) yield run;
}

const reference = /\b(?:it|its|itself|they|their|them|themselves|he|his|him|himself|she|her|hers|herself|this|these|those|such|both|others?|another|either|neither|latter|former|same|ones?)\b|\bthat (?:year|time|day|month|period|war|point|era|century|event)\b|^(?:In other words|In turn|In fact|In particular|Particularly|In contrast|By contrast|Conversely|Instead|Similarly|Likewise|Meanwhile|However|But|Still|Even so|So|Thus|Then|Hence|Therefore|As a result|As such|For example|For instance|That|Also|Further|Finally|Later|Afterwards?|Soon|Eventually|Again|Nevertheless|Otherwise|Consequently|Accordingly)\b|^(?:An? |The )?(?:smaller|greater|larger|bigger|higher|lower|later|earlier|newer|older|further|more|fewer|less|additional|extra|similar|different|comparable|equivalent|corresponding|subsequent|next|second|third|fourth|last|remaining|resulting)\b/i;
/** Whether a line needs one of the lines left out before it: "Led by Haftar, it controls ..." says nothing about the army named earlier. */
function leansOn(text: string, skipped: readonly Line[], known: ReadonlySet<string>, subject: readonly string[]) {
  if (reference.test(text)) return true;
  // "The work was ..." needs its introduction, unless it is the topic itself.
  const opening = text.match(/^The (\p{Ll}[\p{Ll}-]*(?: \p{Ll}+)?)/u);
  if (opening && !subject.some(term => opening[1].includes(term.slice(0, 5)))) return true;
  const missing = new Set(skipped.flatMap(line => line.words).filter(word => !known.has(word)));
  // "The trade" or "Zara", when only the missing line told the reader about them.
  const named = text.match(/\b[Tt]he (?:[\p{Ll}-]+ ){0,2}[\p{Ll}-]+|\p{Lu}[\p{L}’'-]+/gu) ?? [];
  return contentWords(named.join(" ")).some(word => missing.has(word));
}

/** Sentences for one card, starting at a line that needs no introduction. A dull line in the middle may be left out. */
function* passagesFrom(run: Line[], start: number, count: number, subject: readonly string[]) {
  let paths = [{ picked: [start], total: run[start].interest }];
  yield paths[0].picked;
  // One more than asked for, because two short sentences may be joined.
  for (let size = 2; size <= count + 1; size++) {
    const longer: typeof paths = [];
    for (const { picked, total } of paths) {
      const last = picked.at(-1)!, known = new Set(picked.flatMap(index => run[index].words));
      for (let next = last + 1; next <= Math.min(last + 3, run.length - 1); next++) {
        const line = run[next];
        // "This landmass", when the card doesn't show the words that introduced the landmass.
        const before = picked.map(index => run[index]);
        if ([...line.text.matchAll(/\b(?:[Tt]his|[Tt]hese|[Tt]hat|[Tt]hose) ([a-z]{4,})/g)].some(([, noun]) => run.slice(0, next).some(part => part.quote.toLowerCase().includes(noun)) && !before.some(part => part.text.toLowerCase().includes(noun)))) continue;
        // Keep both halves of a split sentence, and leave nothing out that the next line leans on.
        if (next > last + 1 && (line.dependent || run.slice(next).some(part => part.quote === line.quote && leansOn(part.text, run.slice(last + 1, next), known, subject)) || !line.words.some(word => known.has(word)) || run[last + 1].quote === run[last].quote)) continue;
        longer.push({ picked: [...picked, next], total: total + line.interest - (next - last - 1) * .4 });
      }
    }
    paths = longer.sort((a, b) => b.total - a.total).slice(0, 3);
    if (!paths.length) return;
    for (const path of paths.slice(0, 2)) yield path.picked;
  }
}

const shared = /^(?:world|sun|moon|sea|ocean|sky|earth|air|ground|country|river|city|region|government|war|king|queen|public|population|people|end|start|beginning|middle|top|bottom|surface|body|brain|heart|same|most|least|way|time|past|future|first|second|third|only|last|north|south|east|west|northern|southern|eastern|western|early|late|mid|idea|rest|whole|entire|number|amount|age|term|word|name|need|use|animal|male|female|human|universe|atmosphere|climate|internet|church|state|police|poor|rich|night|day|year|summer|winter|century|[a-z]+est)$/;
/** True and important, but not what a card on a broad topic should open with. */
const graphic = /\b(?:rap(?:ed|es?|ing|ists?)|molest\w*|incest\w*|sexual(?:ly)? (?:assault|abuse|violence|slave)\w*|mutilat\w*|dismember\w*|genital\w*|masturbat\w*)\b/i;
/** How often a sentence says "the clay" as if the reader already knew which clay. */
function unexplained(text: string, subject: string[]) {
  return [...text.matchAll(/\b[Tt]he ((?:[a-z-]+ )?)([a-z-]+)\b(?! (?:of|in|on|for|to|that|who|which|at|from|where|between|with|behind)\b)/g)]
    .filter(([, first, noun]) => !shared.test(noun) && !shared.test(first.trim() || "-") && !subject.some(term => (first + noun).includes(term.slice(0, 5)))).length;
}

const notFirstName = /^(?:The|In|On|At|By|An?|And|But|As|When|For|From|After|Before|With|While|Although|Both|Since|North|South|East|West|New|Great|Upper|Lower|Central|Old|Saint|San|Mount|Lake|Greater|Northern|Southern|Eastern|Western|Imperial|Soviet|Nazi|Ancient|Modern|Early|Late|Then|His|Her|Their|Its|Like|Unlike|Under|To|Of|If|Even|Only|Some|Many|However|Later|Also|This|That|These|University|House|[A-Z][a-z]+(?:an|ish|ese|ern))$/;
/** The full name of someone the passage calls by surname only: "Henson" becomes "Jim Henson". */
function fullName(text: string, article: string, title: string, known: Map<string, string>) {
  const match = text.match(/^(?:[A-Z][a-z]+ [^,]{2,40}, )?(\p{Lu}[\p{Ll}’-]{2,}) (?:was|had|also|first|later|then|himself|herself|[a-z]+ed|wrote|said|told|took|led|made|found|began|became|won|lost|left|gave|saw|thought|knew)\b/u);
  const surname = match?.[1];
  if (!surname || title.includes(surname) || notFirstName.test(surname) || !new RegExp(`\\b(?:[Hh]e|[Hh]is|[Ss]he|[Hh]er|who|said|wrote|told|argued|himself|herself)\\b`).test(text)) return text;
  const seen = known.get(surname);
  if (seen !== undefined) return text.replace(surname, seen);
  const full = article.match(new RegExp(`(?:^|[^\\p{L}])((?:\\p{Lu}[\\p{Ll}’-]+ |\\p{Lu}\\. ){1,2}${surname})(?!\\p{L})`, "u"))?.[1].split(" ");
  while (full && full.length > 2 && notFirstName.test(full[0])) full.shift();
  known.set(surname, full && full.length > 1 && !full.some(word => notFirstName.test(word)) ? full.join(" ") : surname);
  return text.replace(surname, known.get(surname)!);
}

/** Passages of neighboring sentences, best first: on the topic, interesting, and pleasant to read as a whole. */
export function excerptChoices(source: WikipediaSource, topic: string, count: number, difficulty: number, angle: FactAngle, exclude: string[] = []) {
  if (!source.extract || /may (?:also )?refer to:/i.test(source.extract.slice(0, 250))) return [];
  // Redirects may use a different last name or spelling than the text of the article.
  const focus = normalizedText(topic).split(" ").filter(word => word.length > 3 && !/^(?:with|that|from|into|their|about|history)$/.test(word));
  const subject = normalizedText(source.title).split(" ").filter(word => word.length > 3);
  const sizes: readonly number[] = SENTENCE_LENGTH_OPTIONS.filter(size => size <= count);
  const choices: Excerpt[] = [], names = new Map<string, string>();
  const spoken = sourceSite(source).id === "medlineplus" ? advice : toReader;
  // Plain text drops the raised digits of powers, so "10⁸" arrives as "108". Once an article has written one, no such number is safe.
  const powers = /[×x]\s?10[−–-]?\d/.test(source.extract);
  const unusable = (text: string) => spoken.test(text) || powers && /(?<![\d.,]|\b[Ii]n )10(?!00?\b)[−–-]?\d{1,2}(?![\d%]|[.,]\d)/.test(text);
  let section = "Introduction", plot = false;
  for (const part of source.extract.split(/\n+/)) {
    const heading = part.trim().match(/^=+\s*(.*?)\s*=+$/);
    if (heading) {
      section = heading[1];
      // "Part 1" under "Plot" is still the plot.
      if (/^==[^=]/.test(part.trim())) plot = false;
      plot ||= /^(?:plot|synopsis|story|premise|summary|episodes?)\b|storylines?\b/i.test(section);
      continue;
    }
    const paragraph = part.trim();
    if (!paragraph || ignore.test(section) || /[{}<>|]/.test(section)) continue;
    const sectionWords = normalizedText(section);
    const sectionScore = (section === "Introduction" ? difficulty <= 4 ? 3 : difficulty <= 6 ? 0 : -2 : 1)
      + (exclude.length && topic === section ? 4 : 0) - (drySection.test(section) ? 1.5 : 0)
      // Don't give away the ending.
      - (plot ? 40 : 0)
      - (/\b(?:marriages?|children|personal life|family|tourism)\b/i.test(section) && !focus.some(term => sectionWords.includes(term)) ? 3 : 0);
    for (const run of paragraphRuns(paragraph, subject, exclude, unusable)) {
      for (const [start, opener] of run.entries()) {
        if (opener.dependent) continue;
        const introduced = fullName(opener.text, source.extract, source.title, names);
        for (const picked of passagesFrom(run, start, count, subject)) {
          const lines = polishCard(picked.map((index, at) => ({ text: at ? run[index].text : introduced, quotes: [run[index].quote] })), paragraph);
          if (!sizes.includes(lines.length)) continue;
          const sentences = lines.map(line => line.text), body = sentences.join(" ");
          const terms = new Set([sectionWords, ...picked.map(index => run[index].plain)].join(" ").split(" "));
          const relevance = Math.max(focus.filter(term => terms.has(term)).length, exclude.length ? 0 : subject.filter(term => terms.has(term)).length);
          const interests = picked.map(index => run[index].interest);
          // One dull sentence is enough to spoil a card.
          const interest = interests.reduce((sum, value) => sum + value, 0) / picked.length * .7 + Math.min(...interests) * .3;
          const story = sentences.every(text => past.test(text)) && /\b(?:he|she|they|\p{Lu}[\p{Ll}’'-]+) (?:\w+ed|made|took|led|built|wrote|won|lost|found|sent|gave|told|went|came|shot|sold)\b/u.test(body) ? 1.2 : 0;
          const first = sentences[0], firstWords = new Set(opener.plain.split(" "));
          const opening = (subject.some(term => firstWords.has(term)) ? 1.2 : 0) + (first.length < 110 ? 1 : first.length > 150 ? -1.5 : 0) + run[picked[0]].interest * .5
            - (poorOpening.test(first) ? 3 : 0) - (paragraph.startsWith(opener.quote) ? 0 : 1.2)
            // "The plan" needs an introduction, unless the article is about it.
            - Math.min(3, unexplained(first, subject) * 1.1 + (/^The [a-z]/.test(first) && unexplained(first.split(" ").slice(0, 4).join(" "), subject) ? 1 : 0));
          const close = run[picked.at(-1)!].interest * .25 - (/\b(?:is|are) (?:also )?(?:known|called|named|listed)\b/.test(sentences.at(-1)!) ? 1 : 0);
          const years = new Set(body.match(/\b(?:1\d{3}|20\d\d)\b/g) ?? []).size;
          const harsh = graphic.test(body) && !graphic.test(source.title) ? 8 : 0;
          const score = Math.min(1, relevance) * 2.5 + Math.min(3, relevance) * .4 + sectionScore + opening + close + story + interest * 3 + (lines.length > 1 ? flowScore(sentences) * 1.6 : 0)
            + (angles[angle].test(body) ? angle === "varied" ? 1 : 6 : 0) - harsh - Math.max(0, years - 1) * 1.2
            - Math.min(10, Math.max(0, 78 - difficulty * 4 - readingEase(lines, subject)) / 4) - (count - lines.length) * (count > 4 ? 6 : 10);
          choices.push({ lines, section, score });
        }
      }
    }
  }
  return choices.sort((a,b) => b.score - a.score);
}

// Plain section names say little on a card. These fit after any title.
const sectionHooks: [RegExp, string][] = [
  [/^(?:etymology|name|names|naming|terminology|etymology and .+)$/i, "where the name comes from"],
  [/^(?:history|background|origins?|early history|historical background)$/i, "the story behind it"],
  [/^(?:discovery|discovery and .+)$/i, "how it was found"],
  [/^(?:causes?|cause and .+|aetiology|etiology)$/i, "what causes it"],
  [/^(?:signs and symptoms|symptoms)$/i, "what it does to the body"],
  [/^(?:diagnosis)$/i, "how doctors spot it"],
  [/^(?:treatments?|management|treatment and .+)$/i, "how it’s treated"],
  [/^(?:prevention)$/i, "how to prevent it"],
  [/^(?:uses?|applications?|usage)$/i, "what it’s used for"],
  [/^(?:distribution|habitat|range|distribution and habitat|habitat and .+)$/i, "where it’s found"],
  [/^(?:diet|feeding|food and feeding)$/i, "what’s on the menu"],
  [/^(?:legacy|impact|influence|aftermath|significance)$/i, "the lasting mark"],
  [/^(?:construction|building)$/i, "how it was built"],
  [/^(?:mechanism|mechanism of action|operation|function|how it works|principles?)$/i, "how it works"],
  [/^(?:description|characteristics|features|properties|anatomy|anatomy and .+|morphology)$/i, "a closer look"],
  [/^(?:reaction|reactions|reception|response)$/i, "how people reacted"],
  [/^(?:risks?|risk factors|dangers|safety)$/i, "what the risks are"]
];

const linking = new RegExp(`^(?:${FINITE}|of|to|in|and|or|as|for|be|been|than|not|on|at|by|from|with|who|which|that|where|when|while|why|how|if|but|so|soon|then|also|it|its)$`);
const pronoun = /\b(?:it|its|they|their|them|he|his|him|she|her|this|these|that|those|which|who|we|our|us|you|former|latter)\b/i;
const dullPhrase = /\b(?:vast|age|number|variety|range|part|form|kind|type|result|series|set|group|member|example|way|lot|term|name|list|period|process|system|role|case|means|factor|aspect|basis|view|sense|level|degree|time|year|century|decade|day|month|study|report|article|section|version|combination|majority|total|average|percentage|similar|different|particular|certain|specific|significant|important|major|main|general|various|new|same|other|single|given|large|small|great|high|low|strong|good|proper|key|common|separate|total|only|first|second|relatively|very|more|less|most|few|further)\b/i;
const titleLength = (text: string) => { const words = wordCount(text); return words >= 3 && words <= 11 && text.length <= 72; };
const clean = (text: string) => capitalize(text.trim().replace(/[.,;:]+$/, "").replace(/ (?:in|on|at|of|for|to|by|with|from|and|or|as|than|also)$/, ""));

/** Words that make a claim less than certain, or less than general. A title may not drop them. */
const hedge = /\b(?:probably|possibly|perhaps|maybe|likely|unlikely|may|might|could|would|arguably|reportedly|allegedly|supposedly|apparently|said|thought|believed?s?|considered|claim(?:s|ed)?|regarded|seen as|rumou?red|disputed|legend|myth|sometimes|formerly|once|never|not|nearly|almost|if|whether|suggest(?:s|ed)?|argued?|proposed|estimat(?:ed|es?)|seem(?:s|ed)?|appear(?:s|ed)?)\b|n't\b/i;
const limited = /\b(?:until|before|after|when|where|while|since|that|which|who|whose|at the time|at that time|at (?:its|the) (?:height|peak)|outside|except|excluding|besides|apart from|other than|according to|by some|if|as of|so far|then|with)\b/i;

/** "The smallest yet the most populous", "one of the fastest growing in the world" and "the largest economy in the region" leave out what they are about. */
const vague = /\b(?:also|still|however|but|yet|then|thus|too|again|now|today|later|soon|eventually|instead|therefore|finally|another|others?|such|both|same|similar|respectively|former|latter|here|there|above|below|first|last|only|most|least|as well|[a-z]{3,}est|this|that|these|those|which|who|it|they|them|him|he|she)\b/i;
const vagueRecord = /(?:\bmost [a-z]+|[a-z]{3,}est|\b(?:first|last|only|best|worst))(?: growing)? (?:yet|and|at|in|on|by|for|of all|among)\b|\b(?:in|of) the (?:region|country|city|area|state|province|district|group|family|series|season|league|company|school|university|town|village|island)$/i;

const gerund = (verb: string) => /(?:^|[^aeiou])[aeiou](?:[bdgmnpt]|ll?)$/.test(verb) && verb.length < 5 ? verb + verb.at(-1) + "ing" : /[^aeiou]ie$/.test(verb) ? verb.slice(0, -2) + "ying" : /[^eoy]e$/.test(verb) ? verb.slice(0, -1) + "ing" : verb + "ing";

/** Titles made from the fact itself, best first. Each one is checked against the wording it came from. */
function factHooks(sentences: readonly string[], title: string) {
  const hooks: { text: string; value: number }[] = [], start = normalizedText(sentences[0] ?? "");
  const add = (text: string, value: number) => {
    const hook = clean(text), words = normalizedText(hook).split(" ");
    if (titleLength(hook) && !pronoun.test(hook) && !/["“”()\[\]]/.test(hook) && normalizedText(hook) !== normalizedText(title)
      && !words.every(word => normalizedText(title).includes(word))) hooks.push({ text: hook, value: value - (start.startsWith(words.join(" ")) ? 1.2 : 0) });
  };
  for (const [at, text] of sentences.entries()) {
    const later = at * .3;
    // "Bhutan was the first nation in the world to ban tobacco."
    const best = text.match(/\b(?:is|are|was|were|became|remains?|made it|makes it) (?:also |still |now )?((?:one of )?the (?:(?:world|country|region|continent)[’']s )?(?:second-|third-|fourth-)?(?:first|only|last|largest|smallest|oldest|longest|shortest|fastest|slowest|deadliest|tallest|deepest|heaviest|strongest|hottest|coldest|brightest|biggest|highest|lowest|earliest|worst|best|richest|rarest|driest|wettest|busiest|most [a-z]+) (?:[^,;:.]|[,.](?=\d)){6,90}?)(?=[,;:.]|$| (?:because|and) )(?!\.\d)/i);
    const top = best?.[1], ahead = best ? text.slice(0, best.index) : "", behind = best ? text.slice(best.index! + best[0].length) : "";
    // "Probably the oldest", "the largest before the flood" and "in 1950, the tallest" claim less than the title would.
    if (top && wordCount(top) > 3 && !hedge.test(ahead) && !hedge.test(top) && !limited.test(top) && !limited.test(behind.slice(0, 40)) && (!/^[^,]*,/.test(ahead) || /^(?:one of )?the (?:first|last)\b/i.test(top))
      && !/\b(?:time|ones?|thing|kind|type|example|way|problem|reason)$|\bsuch\b|\bknown of\b|^the \S+ to (?:be|have done) /i.test(top) && !vagueRecord.test(top) && !/\b(?:this|that)$/i.test(ahead.trim()))
      add(top.replace(/^((?:one of )?the first .* to .*) (?:in|on) (?:[A-Z][a-z]+ )?\d{4}$/, "$1"), 6 + later);
    // "He was only the second prime minister to die in office."
    const place = text.match(/\b(?:is|was|became) (?:only )?(the (?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th)) [^,;:.]{8,60}?)(?=[,;:.]|$| (?:because|and|from|until) )/);
    if (place && wordCount(place[1]) > 3 && !hedge.test(text) && !limited.test(place[1]) && !vagueRecord.test(place[1]) && !vague.test(place[1].slice(4)) && !/^the \S+ (?:time|one|day|year|century|half|part|volume|season|episode|album|single|book)\b/.test(place[1])) add(place[1], 4.8 + later);
    // "People leave the hills because ..." The card then gives the reason.
    const because = text.match(/^([^,;:]{12,75}?) because /), next = /^That's because /.test(sentences[at + 1] ?? "") && text.match(/^([^,;:]{12,75})\.$/);
    const claim = because || next;
    if (claim && !/^(?:In|On|At|By|During|After|Before|When|But|Still|Even|So|There|Some|One|What) /.test(claim[1]) && !/\b(?:not|n't|may|might|partly|mainly|largely|only|probably|perhaps|and)$|n't\b/.test(claim[1])) {
      const rest = uncapitalize(claim[1], sentences.join(" "));
      if (rest) add("Why " + rest, 5.5 + later);
    }
    // "Beavers build dams by dragging branches ..."
    const method = text.match(/^([^,;:]{10,60}?) by (?!the |an? )[a-z]+ing /);
    if (method && !/^(?:In|On|At|By|During|After|Before|When|But|Still|Even|So|There|What|How) /.test(method[1]) && !/\b(?:is|was|can|could|may|be)\b.*\b(?:not|only)\b|n't\b/.test(method[1])) {
      const rest = uncapitalize(method[1], sentences.join(" "));
      if (rest) add("How " + rest, 5 + later);
    }
    const toll = text.match(/\b((?:(?:more than|over|about|nearly|almost|at least|up to) )?\d[\d,.]*(?: (?:million|billion))? (?:active volcanoes|volcanoes|ships|homes|houses|languages|species|islands|bees|birds|bottles|coins|books|letters|paintings|kilometres (?:long|deep|wide|high)|kilometers (?:long|deep|wide|high)|miles (?:long|deep|wide|high)|met(?:er|re)s (?:long|deep|wide|high|tall))|(?:more than |over |about |nearly |almost |at least )?\d[\d,.]*(?: (?:million|billion))? people (?:died|drowned|starved|were killed|were left homeless|lost their homes))\b/i);
    // "Fewer than 100 people died" and "between 10 and 20 ships" are not about 100 people or 20 ships.
    if (toll && wordCount(toll[1]) > 2 && !hedge.test(text) && !/(?:\b(?:than|and|to|or|as|another|further|additional|estimated|around|roughly|some|least|most|only|of)|[–-]|\d) ?$/i.test(text.slice(0, toll.index))) add(toll[1], 3.4 + later);
    // "Because sea ice is less dense than water, it floats ..."
    const reason = text.match(/^Because ((?:[\p{L}’'-]+ ){1,4}?)(?:is|are|was|were|has|have|had|can|lacks?|[a-z]+s|[a-z]+ed) [^,]{4,80}, (?:it|they|he|she) ([^,;:.]{6,60})\.$/u);
    if (reason && !/^(?:there|it|they|he|she|of) /.test(reason[1])) add(`Why ${reason[1]}${reason[2]}`, 5.6 + later);
    // "That led to the capture of Sidhu." The sentence before it gives the cause.
    const outcome = at ? text.match(/^(?:That|This) (?:later |eventually |in turn )?(led to|leads to|caused|causes|sparked|ended) ([^,;:.]{8,60}?)(?=[,.]| (?:by|in|on|from|after|during|when|where|who|which|that|and) )/) : null;
    if (outcome && !vague.test(outcome[2])) add(`What ${outcome[1]} ${outcome[2]}`, 4.6 + later);
    // "To deal with the famine, the government started relief kitchens."
    const aim = text.match(/^To ([a-z]{3,}) ([^,;:.]{6,45}), /);
    if (aim && !vague.test(aim[2]) && !/^(?:this|date|some|many|all)$/.test(aim[1])) add(`${gerund(aim[1])} ${aim[2]}`, 4.4 + later);
    if (/\b(?:named (?:after|for|in honou?r of)|(?:gets|got|takes|took) its name|name (?:comes?|came|derives?|is derived|was derived|means|meant))\b/.test(text) && !/\b(?:was|were) (?:later )?renamed\b/.test(text)
      && normalizedText(title).split(" ").some(word => word.length > 3 && normalizedText(text).includes(word) || /^(?:The|Its) name\b/.test(text))) add("Where the name comes from", 4.2 + later);
    // "The first railroad bridge across the Mississippi was built in 1856."
    const named = text.match(new RegExp(`^((?:The|One of the) (?:first|last|only|oldest|largest|longest|tallest|deepest|worst|deadliest|earliest|biggest|smallest|fastest) [^,;:.]{6,60}?) (?:is|are|was|were|became|has|have|had)\\b`));
    if (named && !/\b(?:that|which|who|and|problem|thing|reason|question|way|difference|exception|ones?|such)\b/.test(named[1])) add(named[1], 5.2 + later);
    // "When the crops failed, ..." and "In 1944, the army captured the island."
    const moment = text.match(/(?:^|, |[a-z] )([Ww]hen (?:the|an?|\p{Lu}[\p{L}’'-]+) [^,;:.]{6,50})(?=[,.])/u);
    if (moment && hasVerb.test(moment[1]) && !/\b(?:and|or|but|which|that)\b/.test(moment[1])) add(moment[1], 4 + later);
    const event = text.match(/^(?:In|On|By|During) [^,]{3,45}, ([^,;:]{12,70})\.$/) ?? (at ? text.match(/^([^,;:]{12,70})\.$/) : null);
    const action = event && !/^(?:Soon|Then|Later|Eventually|Finally|Today|Now|Once|Here|There|It|They|He|She)\b/i.test(event[1]) && event[1].match(new RegExp(`^((?:the |an? )?(?:[\\p{L}\\d.’'-]+ ){1,5}?)([a-z]+ed|took|led|won|lost|became|began|built|wrote|made|broke|fell|sent|sold|found|struck|left|gave|came|went) (?!by |in |as |to be |with )[^ ]+`, "u"));
    if (action && past.test(event![1]) && !/\b(?:and|or|but|which|that|who|not|only|also|later|is|are|was|were|had|been|would|could|then|each|every|most|many|some|all|both)\b|n't/i.test(event![1])) {
      const rest = at && !/^(?:In|On|By|During) /.test(text) ? uncapitalize(event![1], sentences.join(" ")) : event![1];
      if (rest) add("When " + rest, 3.6 + later);
    }
    const setting = text.match(/^((?:After|Before|During|Without|Despite) (?:the|an?) (?:[a-z’'-]+ ){0,3}[a-z’'-]+), /);
    if (setting && wordCount(setting[1]) > 3 && !dullPhrase.test(setting[1]) && !/\b(?:years|months|weeks|days|hours|minutes|decades|centuries)$/.test(setting[1])) add(setting[1], 2.8 + later);
    // "Belgium is a small country. It's a founding member of the European Union and is home to ..."
    const role = text.match(roleOf);
    // The topic itself has to hold the role, not somebody else in its article.
    const holder = role && (/^(?:It|He|She|They)$/.test(role[1]) ? sentences.slice(0, at).every((line, place) => /^(?:It|He|She|They)\b/.test(line) && place > 0 || opensWith(line, title) || normalizedText(line).endsWith(" " + normalizedText(title))) && at > 0 : opensWith(role[1], title));
    if (role && holder && wordCount(role[2]) > 3 && wordCount(role[2]) < 11 && !hedge.test(text) && !limited.test(role[2]) && !vague.test(role[2].replace(/^an? /, "")) && !roleOfNothing.test(role[2]) && !linking.test(role[2].split(" ").at(-1)!)) add(role[2], 2.6 + later);
    // The most telling thing in a sentence often makes the best title: "a custom electronic drum kit".
    for (const { 1: article, 2: thing, index } of text.matchAll(/ (an?) ((?:[a-z][a-z’'-]+ ){1,3}[a-z][a-z’'-]+)(?=[,.]| (?:in|on|at|from|to|for|with|near|under|that|which|who|when|by|after|during|because|inside|across|over)\b)/g)) {
      const words = thing.split(" ");
      // "Unlike a sand storm" is not about a sand storm. "A baby sleeps" is a sentence.
      if (/\b(?:never|always|often|usually|rarely|is|are|was|were)\b/.test(thing) || /\b(?:unlike|not|never|than|without|no|instead of)\b[^,.]*$|n't\b[^,.]*$/i.test(text.slice(0, index)) || /[^sui]s$/.test(thing) || dullPhrase.test(thing) || words.some((word, place) => place > 0 && /(?:ly|ing|ed|n't)$/.test(word) || linking.test(word) || place < words.length - 1 && /[a-z]{3}s$/.test(word)) || /(?:tion|ment|ity|ism|ance|ence|ness)$/.test(words.at(-1)!)) continue;
      const interest = sentenceInterest(`${article} ${thing}`, []) + .6;
      // "A stinging letter" or "a custom electronic drum kit", but not "a strong candidate".
      if (words.length > 2 && interest > -.6 || interest > .3 || /(?:ing|ious|less|ful|den|en|y)$/.test(words[0]) && interest >= 0) add(`${article} ${thing}`, 2.8 + later + (words.length > 2 ? .6 : 0) + Math.min(1.5, interest) * .6);
    }
  }
  return hooks.sort((a, b) => b.value - a.value);
}

const roleOf = /^(It|He|She|They|[^,;:.]{3,45}?)(?: (?:is|was|became|remains)|'s) (?:also |still |now |once )?(an? (?:[\p{L}\d’'-]+ ){1,4}(?:of|for|to|in|from|with|against) [^,;:.]{3,45}?)(?=\.$|,? (?:and|but) (?:is|was|has|had|an?|the|its|his|her|home|one)\b|,? (?:who|which|that|because|since|where|while|until|after|before|as|by|so)\b)/u;
/** "A type of bird" or "a town in Ohio" is no more telling than the topic's own name. */
const roleOfNothing = /^an? (?:\S+ ){0,3}(?:number|variety|range|part|form|kind|type|result|series|set|group|example|instance|way|lot|lack|difference|term|name|list|period|process|system|case|matter|bit|combination|collection|subset|genus|species|family|class|province|(?:sub-?)?region|area|city|town|village|municipality|district|country|state|county|community|commune|river|peninsula|island|islands|atoll|archipelago|mountain|lake|ocean|sea|body|person|man|woman|word|unit|measure|mixture|(?:sub-?)?branch|field|method|function|property|concept|theory|science|study|place|one|few|film|movie|band|album|song|novel|book|singer|writer|poet|actor|actress|politician|player|team|club|company|website|game|program|programme|war|battle|disease|infection|animal|bird|mammal|plant|element|event|tournament) (?:of|for|to|in|from|with|against|by) /i;
/** "The Danube flows ..." and "Bellow wrote ..." are about the Danube and Saul Bellow. "Danube Island is ..." is not. */
function opensWith(line: string, title: string) {
  const start = normalizedText(line).replace(/^the /, "") + " ", name = normalizedText(title.replace(/ \([^()]*\)$/, "")).replace(/^the /, ""), last = name.split(" ").at(-1)!;
  return [name, last].some(word => word.length > 2 && start.startsWith(word + " ") && (start === word + " " || /^(?:is|was|are|were|has|have|had|can|does|did|[a-z]+s|[a-z]+ed|began|became|made|grew|went|took|won|led|left|wrote|built)\b/.test(start.slice(word.length + 1))));
}
const purpose = /^.*\b(?:formed|built|founded|created|established|launched|set up|signed|passed|opened|sent|hired|bought|sold|invented|developed|introduced|wrote|published|dug|joined|left|raised|crossed|gathered|invaded|attacked|moved|travelled|traveled) .*?(?= to (?!the |an? |all |two |three |several |many |his |her |its |their )[a-z]+ )/;
const date = /(?:early|late|mid|the|\d{1,2}(?:st|nd|rd|th)?|January|February|March|April|May|June|July|August|September|October|November|December|spring|summer|autumn|winter|century|\d{4}s?)/.source;
const endDate = new RegExp(` (?:in|on|by|from|until|since|around|about) ${date}(?:[ -]${date})*$`);
/** "In 1886," or "Because of various armed conflicts,". "At first," and "In the film," stay, since they change what is claimed. */
const setting = /^(?!At (?:first|least|most|best|times)\b|In (?:theory|principle|practice|general|some|many|most|one|other|his|her|its|their|this|that|the (?:film|movie|novel|book|story|play|game|episode|series|show))\b|On (?:paper|average)\b)(?:In|On|At|By|During|Around|Since|After|Before|Following|Because of|Despite|Throughout|Over) (?![^,]*\b(?:his|her|its|their|my|accounts?|opinion|view)\b)[^,]{2,60}, (?=\p{Lu}|the |an? |\d)/u;
/**
 * A headline cut from a longer sentence: "France ceded nearly all of its colonies in North America". It leaves out
 * a date, a purpose or an aside, but never a condition, so it claims nothing the sentence doesn't.
 */
function headline(sentences: readonly string[], subject: string[]) {
  let best: { text: string; value: number } | undefined;
  for (const sentence of sentences) {
    if (/[“”()\[\]:;?]/.test(sentence)) continue;
    const text = sentence.replace(/\.$/, "").replace(setting, ""), happened = past.test(text) && !/\b(?:is|are|has|have|can)\b/.test(text);
    // "The lake freezes in winter" needs its last two words. "The lake froze in 1963" still holds without them.
    if (!happened && text.length < sentence.length - 1) continue;
    const asides = text.replace(/, (?:which|who|where|and|with|including|such as|like|[a-z]+ing) .*$/, "");
    const firstAct = asides.replace(/ and (?:then |later )?(?:was|were|had|took|led|won|lost|became|began|built|wrote|made|found|left|gave|came|went|held|kept|sold|sent|brought|[a-z]{2,}ed)\b.*$/, "");
    for (const cut of happened ? [text, asides, firstAct, firstAct.replace(endDate, ""), asides.replace(endDate, ""), asides.match(purpose)?.[0] ?? "", asides.replace(/ (?:after|before|because|when|while|during|following) [^,]*$/, "").replace(endDate, "")] : [asides]) {
      const words = wordCount(cut);
      // A doubt has to stay in the title.
      if (hedge.test(sentence.replace(cut, ""))) continue;
      if (words < 4 || words > 10 || cut.length > 70 || words > wordCount(sentence) - 2 || cut.includes(",") || (cut.split('"').length - 1) % 2 || vague.test(cut) || !(happened ? past : mainVerb).test(cut) || !hasVerb.test(cut)
        || linking.test(cut.split(" ").at(-1)!) || /^(?:Its|Their|His|Her|What|How|While|When|If|As|After|Before|Although|Because|With|Without|Despite) /.test(cut) || unexplained(cut, subject)) continue;
      const value = sentenceInterest(cut + ".", subject) + (/\p{Lu}/u.test(cut.slice(1)) ? .4 : 0);
      if (!best || value > best.value) best = { text: capitalize(cut), value };
    }
  }
  return best && best.value > 0 ? best.text : undefined;
}

/** Headings that say nothing about the passage below them. */
const plainSection = /^(?:introduction|overview|background|description|history|(?:early |later |personal )?(?:life|career|years|history)(?: and .+)?|biography|characteristics|features|general|summary|other.*|\d.*)$/i;
const ofPlace = /^(?:geography|climate|economy|geology|history|culture|demographics|population|government|politics|government and politics|ecology|cuisine|architecture|etymology|art|structure|composition)$/i;
const inPlace = /^(?:religions?|sports?|languages?|transport\w*|infrastructure|education|health\w*|media|film|music|dance|tourism|agriculture|farming|mining|fishing|forestry|wildlife|biodiversity|fauna|flora|energy|crime|food|festivals?|literature|theatre|television|science|climate change|women|slavery|trade|industry|hospitality|textiles|telecommunications?|nature)\b/i;
/** The film "In Bruges" would give "What is in Bruges?" */
const preposition = /^(?:in|on|at|from|of|to|with|by|for|after|before|under|over) /i;
/** "Mining in the Andes" or "The climate of Myanmar": the section with the title, if the article itself says "in the Andes". */
function sectionTitle(section: string, title: string, article: string) {
  if (!/^[A-Z][a-z]+(?: (?:and )?[a-z]+){0,3}$/.test(section) || section.toLowerCase().includes(title.toLowerCase()) || wordCount(title) > 4) return;
  if (!ofPlace.test(section) && !inPlace.test(section) || /^(?:The|An?) /.test(title)) return;
  const count = (words: RegExp) => article.match(words)?.length ?? 0;
  // People and films have sections too, but nothing happens "in" them.
  if (count(/\b(?:he|she|his|her)\b/gi) > count(/\b(?:it|its|they|their)\b/gi)) return;
  const name = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const withArticle = count(new RegExp(`\\bin the ${name}\\b`, "g")), without = count(new RegExp(`\\bin ${name}\\b`, "g"));
  if (withArticle + without < 3) return;
  const place = (withArticle > without ? "the " : "") + title;
  return ofPlace.test(section) ? `The ${section.toLowerCase()} of ${place}` : `${section} in ${place}`;
}

export function excerptHook(heading: string, body: string | readonly string[], fullTitle: string, article = "") {
  // "2001–2004: Laundry Service" is about the album, and the card already gives the years that matter.
  const section = heading.replace(/ \([^()]*\)$/, "").replace(/^\d{3,4}(?:s|[–-](?:\d{2,4}|present))?: (?=.{4})/, "");
  const title = capitalize(fullTitle.replace(/ \([^()]*\)$/, "").replace(/^List of /, ""));
  const sentences = typeof body === "string" ? [body] : body, first = sentences[0] ?? "";
  // MedlinePlus headings already ask what a reader would.
  if (section.endsWith("?") && titleLength(section)) return section;
  const best = factHooks(sentences, title)[0];
  if (best && best.value >= 5) return best.text;
  const discoveryDate = first.match(/^In \d{4}, .{3,50} discovered (the .{2,60})\.$/);
  if (discoveryDate) return "Who discovered " + discoveryDate[1] + "?";
  const ability = first.match(/^([\p{Lu}][\p{L}’'-]*(?: [\p{L}’'-]+){0,3}) can (?!be |also be |not |only |lead |result |occur |happen )(?:also )?[a-z]+ /u);
  const able = ability && !/^(?:It|They|He|She|This|These) ?$|\b(?:people|person|users?|players?|anyone|someone|members?|visitors?|citizens?) ?\b| of /i.test(ability[1]) && uncapitalize(ability[1] + " ", first)?.trim();
  if (able) return "What can " + able + " do?";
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
  if (best) return best.text;
  const terms = normalizedText(fullTitle).split(" ").filter(word => word.length > 3);
  // Later sentences come first, so the title doesn't simply repeat the opening.
  const news = headline(sentences.slice(1), terms) ?? (plainSection.test(section) ? headline(sentences.slice(0, 1), terms) : undefined);
  if (news) return news;
  if (/\b(?:nest|nests|nesting)\b/i.test(first)) return "A look inside the nest";
  if (/\bcan be seen from\b/.test(first)) return "How far away can you see it from?";
  if (/^(the )?(aftermath|consequences) of /i.test(section)) return section.replace(/^(the )?(aftermath|consequences) of /i, "What followed ");
  const topic = first.match(/^(?:The |An? )?(.{3,40}?) (is|are) /);
  const asked = topic && topic[1].toLowerCase() === section.toLowerCase() && uncapitalize(topic[1] + " ", article)?.trim();
  // "What is the Mission Extension Vehicle?"
  if (asked && !preposition.test(asked)) return `What ${topic![2]} ${first.match(/^(?:The|An?) /)?.[0].toLowerCase() ?? ""}${asked}?`;
  const angle = sectionHooks.find(([pattern]) => pattern.test(section))?.[1];
  if (angle && title.length <= 34) return title + ": " + angle;
  const placed = / \([^()]*\)$/.test(fullTitle) ? undefined : sectionTitle(section, title, article);
  if (placed && titleLength(placed)) return placed;
  if (section !== "Overview" && section !== "Introduction" && section.length <= 60 && !normalizedText(title).includes(normalizedText(section))) return wordCount(section) > 2 || title.length > 34 ? section : `${title}: ${section}`;
  if (/\bwas born\b/.test(first)) return "Where the story began";
  const definition = first.match(/^((?:The |An? )?.{3,40}?) (is|are) (?:an? |the |one of |any |[a-z]+s (?:that|whose|which|defined|used|made|found|of) |[a-z]+ [a-z]+s (?:that|whose|which|defined|used|made|found|of) )/);
  const defined = definition && normalizedText(definition[1]).includes(normalizedText(title)) && uncapitalize(definition[1] + " ", article)?.trim();
  if (defined && (wordCount(defined) > 1 || /^\p{Ll}/u.test(defined)) && !preposition.test(defined)) return `What ${definition[2]} ${defined}?`;
  // "neutron stars", if that is what the article calls them.
  const lower = title.charAt(0).toLowerCase() + title.slice(1);
  const times = (name: string) => article.match(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"))?.length ?? 0;
  const common = times(lower) > 2 && times(title) < times(lower);
  const plural = times(lower + "s") > 2;
  const name = plural ? lower + "s" : common ? title : times("the " + title) * 2 > times(title) ? "the " + title : title;
  // "Famines in Ethiopia", "Manufacturing" and "1796 election" read well only at the start.
  if (common && !plural || /^\p{Lu}\p{Ll}.* \p{Ll}|^\d/u.test(name)) return choose(first, [`${name} in a nutshell`, `${name}: a closer look`, `${name}: the short version`]);
  return choose(first, [`${name.startsWith("the ") ? title : capitalize(name)} in a nutshell`, `A quick look at ${name}`, `Getting to know ${name}`]);
}

export function excerptCard(source: WikipediaSource, excerpt: Excerpt, slot: { path: readonly string[]; target: FactCard["difficulty"]; index: number }): FactCard {
  const {section, lines} = excerpt;
  const sentences = lines.map(line => line.text);
  const generatedAt = new Date().toISOString();
  const canonicalUrl = source.canonicalUrl ?? source.url;
  return {
    id: "wiki-" + Date.now() + "-" + slot.index + "-" + Math.random().toString(36).slice(2, 8),
    hook: excerptHook(section, sentences, source.title, source.extract), title: source.title, body: sentences.join(" "), sentences,
    sentenceCount: sentences.length as FactCard["sentenceCount"], claim: sentences[0], topicPath: [...slot.path],
    evidence: lines.flatMap(({quotes}, sentence) => quotes.map(quote => ({sentence, quote, section, sourceIndex: 0}))),
    sources: [{...source, canonicalUrl, url: wikipediaEvidenceLink(canonicalUrl, lines[0].quotes[0]),
      extract: "[Section: " + section + "]\n" + [...new Set(lines.flatMap(line => line.quotes))].join(" ")}],
    difficulty: slot.target, obscurity: slot.target,
    accent: (["blue", "lilac", "mint", "sand", "coral"] as const)[slot.index % 5],
    createdAt: generatedAt, provenance: { provider: "wikipedia", generatedAt }
  };
}

export async function moreFromWikipedia(card: FactCard, signal: AbortSignal) {
  const source = card.sources[0] && await originalArticle(card.sources[0], signal, true);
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
    const deadline = setTimeout(stop, DETAILS_MODEL_TIMEOUT_MS);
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
