import { hasVerb, mainVerb, past, sentenceInterest, unexplained } from "./card-prose";
import { normalizedText } from "./fact-quality";
import { capitalize, FINITE, uncapitalize, wordCount } from "./plain-english";

// Every title is built from the card's own sentences or its section heading. A title that
// would fit any topic, such as "A closer look", tells the reader nothing, so there is none.

const linking = new RegExp(`^(?:${FINITE}|of|to|in|and|or|as|for|be|been|than|not|on|at|by|from|with|who|which|that|where|when|while|why|how|if|but|so|soon|then|also|it|its)$`);
const pronoun = /\b(?:it|its|they|their|them|he|his|him|she|her|this|these|that|those|which|who|we|our|us|you|former|latter)\b/i;
const dullPhrase = /\b(?:interesting|features?|vast|age|number|variety|range|part|form|kind|type|result|series|set|group|member|example|way|lot|term|name|list|period|process|system|role|case|means|factor|aspect|basis|view|sense|level|degree|time|year|century|decade|day|month|study|report|article|section|version|combination|majority|total|average|percentage|similar|different|particular|certain|specific|significant|important|major|main|general|various|new|same|other|single|given|large|small|great|high|low|strong|good|proper|key|common|separate|total|only|first|second|relatively|very|more|less|most|few|further)\b/i;
const titleLength = (text: string) => { const words = wordCount(text); return words >= 3 && words <= 11 && text.length <= 72 && !cutShort.test(text); };
/** "Highways like U" was cut at the first period of "U.S." */
const cutShort = /(?<!\b(?:hepatitis|vitamin|plan|type|group|influenza|class|grade|series|section|malaria|division|league|world war)) (?:[A-Z]|Dr|Mr|Mrs|Ms|St|Jr|Sr|No|Mt|Gen|vs?)$| do(?:ing)? (?:so|this|that|it)$| known to \w+$| (?:all|any|each|even|just|such)$| [\d.]+-[a-z]+$/i;
const clean = (text: string) => capitalize(text.trim().replace(/[.,;:]+$/, "").replace(/^(When .{12,}) (?:at first|as well)$/, "$1").replace(/(?<! comes) (?:in|on|at|of|for|to|by|with|from|and|or|as|than|also|often|soon|later|still|never|always)$/, ""));

/** Words that make a claim less than certain, or less than general. A title may not drop them. */
const hedge = /\b(?:probably|possibly|perhaps|maybe|likely|unlikely|may|might|could|would|arguably|reportedly|allegedly|supposedly|apparently|said|thought|believed?s?|considered|claim(?:s|ed)?|regarded|seen as|rumou?red|disputed|legend|myth|sometimes|formerly|once|never|not|nearly|almost|if|whether|suggest(?:s|ed)?|argued?|proposed|estimat(?:ed|es?)|seem(?:s|ed)?|appear(?:s|ed)?)\b|n't\b/i;
/** "Water is safe to drink, providing it has been boiled" is false without its end, so a title never drops words like these. */
const condition = /\b(?:(?:but|and|or|is|are|was|were) only|only (?:if|when|for|in|on|at|after|with|by|to|as|from|true)|if|unless|until|except\w*|exclud\w+|barring|provid(?:ed|ing) (?:that|it|they|you|he|she|the|there|a|an)|assuming|depend\w*|pending|notwithstanding|without|no|not|never|cannot|must|should|needs?|as long as|so long as|subject to|given|counting|combined|together|otherwise|however|rather|instead)\b|n't\b/i;
/** The rest of the sentence takes the claim back, or says it is only a story: "convicted of fraud and was later cleared". */
const undone = /\b(?:less|fewer|false(?:ly)?|wrong(?:ly)?|mistak\w+|fail\w*|rarely|seldom|hardly|overturned|repealed|reversed|revoked|cancell?ed|annulled|withdrawn|withdrew|denie[sd]|cleared|acquitted|pardoned|debunked|dispro\w+|reject\w*|disput\w*|doubt\w*|question(?:s|ed|able)|contested|controvers\w*|critics|hoax|forged|fakes?|fiction\w*|novels?|stor(?:y|ies)|tradition\w*|folklore|incorrect\w*|others (?:had|have|did|do|say|think|argue|disagree)|some (?:say|think|argue|blame|disagree))\b/i;
/** "In theory, ..." and "In the novel, ..." say that what follows didn't really happen. */
const madeUp = /^(?:In (?:theory|principle|practice|general|fiction|some|many|most|other|[^,]*\b(?:films?|movies?|novels?|books?|story|stories|plays?|games?|episodes?|series|shows?|legends?|myths?|mythology|tales?|poems?|versions?|opinion|view)\b)|On (?:paper|average)\b)[^,]*,/i;
/** What a shortened title leaves out may not change what it claims. */
const changesClaim = (rest: string) => hedge.test(rest) || condition.test(rest) || undone.test(rest);
/** What a sentence says beyond the part used as a title. */
const dropped = (sentence: string, title: string) => sentence.replace(title, "");
/** "York, Pennsylvania" and "Buenos Aires, Argentina" are single places. */
const splitsPlace = (sentence: string, title: string) => / \p{Lu}[\p{L}’'.-]+$/u.test(title) && /^, \p{Lu}/u.test(dropped(sentence, title));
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
    // "1,200 kilometers long" needs a subject the reader can see: the topic itself.
    if (toll && /(?:long|deep|wide|high|tall)$/.test(toll[1]) && !(at === 0 && opensWith(text, title))) continue;
    // "Fewer than 100 people died" and "between 10 and 20 ships" are not about 100 people or 20 ships.
    if (toll && wordCount(toll[1]) > 2 && !hedge.test(text) && !/(?:\b(?:than|and|to|or|as|another|further|additional|estimated|around|roughly|some|least|most|only|of)|[–-]|\d) ?$/i.test(text.slice(0, toll.index))) add(toll[1], 3.4 + later);
    // "Because sea ice is less dense than water, it floats ..."
    const reason = text.match(/^Because ((?:[\p{L}’'-]+ ){1,4}?)(?:is|are|was|were|has|have|had|can|lacks?|[a-z]+s|[a-z]+ed) [^,]{4,80}, (?:it|they|he|she) ([^,;:.]{6,60})\.$/u);
    if (reason && !/^(?:there|it|they|he|she|of) /.test(reason[1])) add(`Why ${reason[1]}${reason[2]}`, 5.6 + later);
    // "That led to the capture of Sidhu." The sentence before it gives the cause.
    const outcome = at ? text.match(/^(?:That|This) (?:later |eventually |in turn )?(led to|leads to|caused|causes|sparked|ended) ([^,;:.]{8,60}?)(?=[,.]| (?:by|in|on|from|after|as|during|when|where|who|which|that|and) )/) : null;
    if (outcome && !vague.test(outcome[2]) && !/^(?:about |over |nearly |around )?\d/.test(outcome[2])) add(`What ${outcome[1]} ${outcome[2]}`, 4.6 + later);
    // "To deal with the famine, the government started relief kitchens."
    const aim = text.match(/^To ([a-z]{3,}) ([^,;:.]{6,45}), /);
    if (aim && !vague.test(aim[2]) && !/^(?:this|date|some|many|all)$/.test(aim[1])) add(`${gerund(aim[1])} ${aim[2]}`, 4.4 + later);
    if (/\b(?:named (?:after|for|in honou?r of)|(?:gets|got|takes|took) its name|name (?:comes?|came|derives?|is derived|was derived|means|meant))\b/.test(text) && !/\b(?:was|were) (?:later )?renamed\b/.test(text)
      && normalizedText(title).split(" ").some(word => word.length > 3 && normalizedText(text).includes(word) || /^(?:The|Its) name\b/.test(text))) add("Where the name comes from", 4.2 + later);
    // "The first railroad bridge across the Mississippi was built in 1856."
    const named = text.match(new RegExp(`^((?:The|One of the) (?:first|last|only|oldest|largest|longest|tallest|deepest|worst|deadliest|earliest|biggest|smallest|fastest) [^,;:.]{6,60}?) (?:is|are|was|were|became|has|have|had)\\b`));
    if (named && !/\b(?:option|step|phase|stage|sentence|chapter|part|half|line|sign|that|which|who|and|problem|thing|reason|question|way|difference|exception|ones?|such)\b/.test(named[1])) add(named[1], 5.2 + later);
    // "When the crops failed, ..." and "In 1944, the army captured the island."
    const moment = text.match(/(?:^|, |[a-z] )([Ww]hen (?:the|an?|\p{Lu}[\p{L}’'-]+) [^,;:.]{6,50})(?=[,.])/u);
    if (moment && hasVerb.test(moment[1]) && !/\b(?:and|or|but|which|that)\b/.test(moment[1])) add(moment[1], 4 + later);
    const event = !madeUp.test(text) && text.match(/^(?:In|On|By|During) [^,]{3,45}, ([^,;:]{12,70})\.$/) || (at ? text.match(/^([^,;:]{12,70})\.$/) : null);
    const action = event && !/^(?:In|On|By|During|Soon|Then|Later|Eventually|Finally|Today|Now|Once|Here|There|It|They|He|She)\b/i.test(event[1]) && event[1].match(new RegExp(`^((?:the |an? )?(?:[\\p{L}\\d.’'-]+ ){1,5}?)([a-z]+ed|took|led|won|lost|became|began|built|wrote|made|broke|fell|sent|sold|found|struck|left|gave|came|went) (?!by |in |as |to be |with )[^ ]+`, "u"));
    if (action && past.test(event![1]) && !/\b(?:and|or|but|which|that|who|not|only|also|later|is|are|was|were|had|been|would|could|then|each|every|most|many|some|all|both)\b|n't/i.test(event![1])) {
      const rest = at && !/^(?:In|On|By|During) /.test(text) ? uncapitalize(event![1], sentences.join(" ")) : event![1];
      if (rest) add("When " + rest.replace(/ (?:soon|then|also|eventually|finally|later) (?=[a-z])/, " "), 3.6 + later);
    }
    const setting = text.match(/^((?:After|Before|During|Without|Despite) (?:the|an?) (?:[a-z’'-]+ ){0,3}[a-z’'-]+), /);
    if (setting && wordCount(setting[1]) > 3 && !/\b(?:has|have|had|is|are|was|were)\b/.test(setting[1]) && !dullPhrase.test(setting[1]) && !/\b(?:years|months|weeks|days|hours|minutes|decades|centuries)$/.test(setting[1])) add(setting[1], 2.8 + later);
    // "Belgium is a small country. It's a founding member of the European Union and is home to ..."
    const role = text.match(roleOf);
    // The topic itself has to hold the role, not somebody else in its article.
    const holder = role && (/^(?:It|He|She|They)$/.test(role[1]) ? sentences.slice(0, at).every((line, place) => /^(?:It|He|She|They)\b/.test(line) && place > 0 || opensWith(line, title) || normalizedText(line).endsWith(" " + normalizedText(title))) && at > 0 : opensWith(role[1], title));
    if (role && holder && wordCount(role[2]) > 3 && wordCount(role[2]) < 11 && !hedge.test(text) && !limited.test(role[2]) && !vague.test(role[2].replace(/^an? /, "")) && !roleOfNothing.test(role[2]) && !linking.test(role[2].split(" ").at(-1)!)) add(role[2], 2.6 + later);
    // The most telling thing in a sentence often makes the best title: "a custom electronic drum kit".
    for (const { 1: article, 2: thing, index } of text.matchAll(/ (an?) ((?:[a-z][a-z’'-]+ ){1,3}[a-z][a-z’'-]+)(?=[,.]| (?:in|on|at|from|to|for|with|near|under|that|which|who|when|by|after|during|because|inside|across|over)\b)/g)) {
      const words = thing.split(" ");
      // "Unlike a sand storm" is not about a sand storm. "A baby sleeps" is a sentence.
      if (/\b(?:never|always|often|usually|rarely|is|are|was|were)\b/.test(thing) || /\b(?:unlike|not|never|than|without|no|instead of)\b[^,.]*$|n't\b[^,.]*$/i.test(text.slice(0, index)) || /[^sui]s$/.test(thing) || dullPhrase.test(thing) || words.length < 3 && /^(?:area|amount|place|planet|region|space|spot|distance|time|period|number|size|part|way|level|point|year|day|month|week)$/.test(words.at(-1)!) || words.some((word, place) => place > 0 && /(?:ly|ing|ed|n't)$/.test(word) || linking.test(word) || place < words.length - 1 && /[a-z]{3}s$/.test(word)) || /(?:tion|ment|ity|ism|ance|ence|ness)$/.test(words.at(-1)!)) continue;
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
  // "Stephen Grover Cleveland was ..." is about Grover Cleveland.
  const full = line.match(/^((?:\p{Lu}[\p{L}.’'-]+ ){3,5})(?:is|was) /u)?.[1];
  if (full && name.includes(" ") && name.split(" ").every(word => normalizedText(full).split(" ").includes(word))) return true;
  // "Franklin Roosevelt was born in New York" is about Franklin D. Roosevelt.
  return [name, name.replace(/ \p{L}(?= )/gu, ""), last].some(word => word.length > 2 && start.startsWith(word + " ") && (start === word + " " || /^(?:is|was|are|were|has|have|had|can|does|did|[a-z]+s|[a-z]+ed|began|became|made|grew|went|took|won|led|left|wrote|built)\b/.test(start.slice(word.length + 1))));
}
/** Whether a sentence, or the "It" that starts it, is about the topic. */
const isAbout = (start: string, at: number, sentences: readonly string[], title: string) => /^(?:It|He|She|They)\b/.test(start)
  ? at > 0 && sentences.slice(0, at).every(line => /^(?:It|He|She|They)\b/.test(line) || opensWith(line, title)) : opensWith(start, title);
const purpose = /^.*\b(?:formed|built|founded|created|established|launched|set up|signed|passed|opened|sent|hired|bought|sold|invented|developed|introduced|wrote|published|dug|joined|left|raised|crossed|gathered|invaded|attacked|moved|travelled|traveled) .*?(?= to (?!the |an? |all |two |three |several |many |his |her |its |their )[a-z]+ )/;
const date = /(?:early|late|mid|the|\d{1,2}(?:st|nd|rd|th)?|January|February|March|April|May|June|July|August|September|October|November|December|spring|summer|autumn|winter|century|\d{4}s?)/.source;
const endDate = new RegExp(` (?:in|on|by|from|until|since|around|about) ${date}(?:[ -]${date})*$`);
/** "In 1886," or "Because of various armed conflicts,". "At first," and "In the film," stay, since they change what is claimed. */
const setting = /^(?!At (?:first|least|most|best|times)\b|In (?:theory|principle|practice|general|some|many|most|one|other|his|her|its|their|this|that|the (?:film|movie|novel|book|story|play|game|episode|series|show))\b|On (?:paper|average)\b)(?:In|On|At|By|During|Around|Since|After|Before|Following|Because of|Despite|Throughout|Over) (?![^,]*\b(?:his|her|its|their|my|accounts?|opinion|view|films?|movies?|novels?|books?|stor(?:y|ies)|plays?|games?|episodes?|legends?|myths?|mythology|tales?|poems?|versions?|fiction|theory)\b)[^,]{2,60}, (?=\p{Lu}|the |an? |\d)/u;
/**
 * A headline cut from a longer sentence: "France ceded nearly all of its colonies in North America". It leaves out
 * a date, a purpose or an aside, but never a condition, so it claims nothing the sentence doesn't.
 */
/** "Production was 12.3 percent in 1950 but 14.4", "The slowing was probably" and "The film was mainly shot" all end before the point. */
const stopsShort = (cut: string, rest: string) => / (?:but|and|from|to|versus|than) [\d.,]+(?: percent|%)?$|\b(?!(?:family|supply|reply|ally|Italy|July|assembly|monopoly|butterfly|fly) ?$)\p{Ll}+ly$/u.test(cut) || / in \d{4}\b.* (?:but|and|to) /.test(cut) && /^ (?:in|by) \d{4}/.test(rest) || /\b(?:is|are|was|were|be|been|being) (?:\S+ly )?\S+$/.test(cut) && /^ and \p{Ll}/u.test(rest)
  // "It takes the place of the warm, rising air"
  || /\b(?:the|an?) \p{Ll}+$/u.test(cut) && /^, \p{Ll}+ing \p{Ll}+(?:[.,]|$)/u.test(rest);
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
      const rest = dropped(sentence, cut);
      // "Hamasaki continued to release singles in Germany until 2005" is still true without the year.
      if (cut !== text && stopsShort(cut, dropped(text, cut))) continue;
      if (changesClaim(happened ? rest.replace(/\buntil (?:\p{Lu}\p{Ll}+ )?\d{4}\b/u, "") : rest)) continue;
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

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Where a long article uses some words, judged by what stands around them. Much faster than one search with a pattern. */
function places(article: string, words: string, before: RegExp, after: RegExp, reach = 3) {
  const found: string[] = [];
  for (let at = article.indexOf(words); at >= 0; at = article.indexOf(words, at + words.length)) {
    const start = article.slice(Math.max(0, at - reach), at);
    if (before.test(start) && after.test(article.slice(at + words.length, at + words.length + 3))) found.push(start);
  }
  return found;
}
/** The topic as its article writes it in the middle of a sentence: "neutron stars", "the Danube", "Bhutan". */
function nameInText(title: string, article: string) {
  const lower = title.charAt(0).toLowerCase() + title.slice(1);
  const times = (name: string) => places(article, name, /[\p{L}\d,;(] $|[,;(]$/u, /^(?!\w|[’'-]\p{L}{2})/u).length;
  const common = lower !== title && times(lower) > times(title);
  const plural = common && !/s$/.test(lower) && times(lower + "s") > Math.max(2, times(lower));
  const name = plural ? lower + "s" : common ? lower : title;
  const the = !plural && (times("the " + name) * 2 > times(name) || !common && new RegExp(`^\\s*The ["“]?${escaped(title)}(?![\\p{L}-])`, "u").test(article));
  const are = plural || times(name + " are") + times(name + " were") > times(name + " is") + times(name + " was");
  // "Famines in Ethiopia" and "1796 election" read well only at the start of a title.
  const fits = common || !/^\p{Lu}\p{Ll}.* \p{Ll}|^\d/u.test(title) || / (?:of|the) /.test(title);
  const over = times(name + " was") + times(name + " were") > times(name + " is") + times(name + " are") && /^.{0,200}? (?:was|were) /.test(article.trimStart());
  // Only an article that uses the topic mid-sentence shows how to write it.
  return { over, name: the ? "the " + name : name, are, common, fits, sure: times(name) > 1 };
}

/** Some headings ask a clear question about the topic. Others, such as "History" or "Legacy", don't. */
const sectionQuestions: [RegExp, (name: string, are: boolean, alive: boolean, over: boolean) => string][] = [
  [/^(?:discovery|discovery and .+)$/i, (name, are) => `How ${name} ${are ? "were" : "was"} found`],
  [/^(?:causes?|cause and .+|aetiology|etiology)$/i, (name, are, alive, over) => `What ${over ? "caused" : "causes"} ${name}`],
  [/^(?:signs and symptoms|symptoms)$/i, (name, are) => `What ${name} ${are ? "do" : "does"} to the body`],
  [/^diagnosis$/i, name => `How doctors spot ${name}`],
  [/^(?:treatments?|management|treatment and .+)$/i, (name, are) => `How ${name} ${are ? "are" : "is"} treated`],
  [/^prevention$/i, name => `How to prevent ${name}`],
  [/^(?:uses?|applications?|usage)$/i, (name, are) => `What ${name} ${are ? "are" : "is"} used for`],
  [/^(?:distribution|habitat|range|distribution and habitat|habitat and .+)$/i, (name, are, alive) => alive ? `Where ${name} live${are ? "" : "s"}` : `Where ${name} ${are ? "are" : "is"} found`],
  [/^(?:diet|feeding|food and feeding)$/i, (name, are) => `What ${name} eat${are ? "" : "s"}`],
  [/^(?:construction|building)$/i, (name, are) => `How ${name} ${are ? "were" : "was"} built`],
  [/^(?:mechanism|mechanism of action|operation|how it works)$/i, (name, are) => `How ${name} work${are ? "" : "s"}`]
];

const notName = /^(?:Especially|Particularly|Notably|Namely|Including|Might|Can|Should|Would|Could|Must|Is|Are|Was|Were|Do|Does|Did|Has|Have|Had|Be|The|An?|In|On|At|By|And|But|As|When|For|From|After|Before|With|While|Although|Both|Then|His|Her|He|She|Their|They|Its?|Like|Unlike|Under|To|Of|If|Even|Only|Some|Many|Most|Much|More|However|Later|Also|This|That|These|Those|There|During|Since|Because|Despite|Following|Through|Throughout|Around|About|Over|Until|Once|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Other|Others|Another|Each|Every|All|No|Not|Several|Few|People|Today|Now|Still|Yet|So|Such|Instead|Soon|Here|What|Who|Where|Why|How|Which|You|Your|We|Our|My|Early|Late|Modern|Scientists|Researchers|Critics|Scholars|Historians|President|Vice|Senator|Congressman|Governor|Justice|King|Queen|Emperor|General|Prince|Sir|Dr|Mr|Mrs|Ms|St|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|AD|BC|CE|BCE|God|Earth|English|Latin|Greek|French|German|Spanish|Arabic|Chinese|Japanese|Russian|Italian|Dutch|Portuguese|[A-Z][a-z]+(?:ish|ese|ians?|cans?|eans?)|[A-Z]|[IVXL]+)$/;
const wideName = /^(?:the )?(?:United (?:States|Kingdom|Nations)|U\.?S\.?|UK|Europe|Asia|Africa|America|(?:North|South|Latin|Central) America|England|Britain|Great Britain|World War(?: I| II| One| Two)?|(?:First|Second) World War|Congress|Parliament|Senate|(?:North|South|East|West)|Soviet Union|European Union|Civil War|Constitution|White House|Supreme Court|House of Representatives|U\.?S\.? (?:Constitution|Senate|Congress|House of Representatives|Supreme Court)|(?:Republican|Democratic) Party|(?:East|West) Coast|Founding Fathers|Christ|Christmas|Internet|Sun|Moon)$/;
/** "Blunt" is "Emily Blunt" when her article says so and names nobody else like that. */
function wholeName(surname: string, article: string) {
  const first = /(?<=[\p{L},;(] ?)(?<!\p{Lu}[\p{L}’'.-]* )(\p{Lu}\p{Ll}{2,})$/u;
  const firsts = places(article, " " + surname, first, /^(?![\p{L}-])/u, 60).map(start => start.match(first)![1]).filter(word => !notName.test(word) && !/^(?:North|South|East|West|New|Great|Upper|Lower|Central|Old|Mount|Lake|Lady|Lord|Saint|San|Port|Fort|Northern|Southern|Eastern|Western)$/.test(word));
  return firsts.length && new Set(firsts).size === 1 ? `${firsts[0]} ${surname}` : surname;
}
/** Someone who only comments on the topic. */
const speaking = /^,? (?:who |also |has )?(?:says?|said|explain(?:s|ed)|not(?:es|ed)|argue[sd]|believe[sd]|adds?|told|thinks?|describe[sd]|called?|suggest(?:s|ed)|is an? (?:\w+ ){0,3}(?:reporter|historian|professor|writer|lawyer|author|expert))\b/;
type Name = { text: string; at: number; index: number; before: string; after: string };
/** People, places and works named in the passage, with "the" where the passage uses it. */
function properNames(sentences: readonly string[], title: string, article: string) {
  const own = new Set(normalizedText(title).split(" ")), names: Name[] = [];
  for (const [at, text] of sentences.entries()) {
    for (const match of text.matchAll(/(?<![\p{L}\p{N}’'-])\p{Lu}[\p{L}\p{M}’'.-]*(?:(?: (?:of|of the|for|for the|and the|de|de la|del|van|von|di|da|al|bin|ibn))? (?:\p{Lu}[\p{L}\p{M}’'-]*|(?<=[A-Z][a-z]+ )(?:\d{1,2}|[IVX]+)(?![\p{L}\d.,]*\d)))*/gu)) {
      let words = match[0].replace(/[.,]+$/, "").replace(/['’]s?$/, "").split(" "), index = match.index;
      // "Writing for Rolling Stone, Peter Travers praised ..." names the magazine, not a work called "Writing for Rolling Stone".
      if (!index && /^[A-Z][a-z]{2,}ing$/.test(words[0]) && words[1] === "for") index += words.shift()!.length + 1;
      while (words.length && notName.test(words[0])) index += words.shift()!.length + 1;
      while (words.length && /^(?:of|the|for|and|de|la|del|van|von|di|da|al)$/.test(words[0])) index += words.shift()!.length + 1;
      const name = words.join(" "), plain = normalizedText(name).split(" ");
      if (name.length < 4 || words.length > 6 || plain.every(word => own.has(word) || word.length < 3) || plain.some(word => word.length > 4 && [...own].some(item => item === word || item.length > 5 && word.length > 5 && item.slice(0, 6) === word.slice(0, 6)))) continue;
      const before = text.slice(0, index), after = text.slice(match.index + match[0].length);
      // "Paris streets" and "Nobel laureate" use the name as an adjective.
      if (/^ (?!(?:is|was|are|were|and|or|but|in|on|at|to|for|from|by|with|as|that|which|who|when|where|while|after|before|during|because|since|until|had|has|have|of|into|over|under|through|near|between|about|against|also|then|later|first|did|does|do|could|would|can|may|might|will|saw|went|came|felt|knew|thought|told|got|held|kept|grew|fell|rose|spoke|paid|won|wrote|took|made|led|built|left|lost|met|began|became|bought|sold|taught|fought|fled|broke|gave|sent|found|chose|ran|sang|drew|flew|stole|caught|hid|set|said|not|[a-z]+ed|[a-z]+s)\b)[a-z]/.test(after) || /^-|^['’]s? /.test(after)) continue;
      const used = (text: string) => places(article, text, /[\p{Ll}\d,;] $/u, /^(?![\p{L}-])/u).length, times = used(name);
      // "In Identity and Violence Sen questions ..." runs two names together.
      if (/^(?:In|On|At|By|From|During|After|With) $/.test(before) && / /.test(name) && !after.startsWith(",") && !times) continue;
      // Any word is capitalized at the start of a sentence. A name keeps its capital in the middle of one.
      const all = (text: string) => article.split(text).length - 1, the = (all("the " + name) + all("The " + name)) * 2 > all(name) || /\b(?:Festival|River|Ocean|Empire|Dynasty|Cup|Senate|Islands|Mountains|Sea|Canal|Association|Union|Revolution|Party|World)$/.test(name) || !article && /\b[Tt]he $/.test(before), single = words.length === 1, common = used(name.charAt(0).toLowerCase() + name.slice(1));
      if (!before.trim() && !times && (single || common) || single && (common >= times || the)) continue;
      names.push({ text: (the ? "the " : "") + (single ? wholeName(name, article) : name), at, index, before, after });
    }
  }
  return names;
}

const irregular: Record<string, string> = { won: "winning", wrote: "writing", took: "taking", made: "making", led: "leading", built: "building", left: "leaving", lost: "losing", met: "meeting", began: "beginning", became: "becoming", bought: "buying", sold: "selling", taught: "teaching", fought: "fighting", fled: "fleeing", broke: "breaking", gave: "giving", sent: "sending", found: "finding", chose: "choosing", ran: "running", sang: "singing", drew: "drawing", flew: "flying", stole: "stealing", caught: "catching", hid: "hiding", set: "setting" };
/** Actions that make a good title. "Consisting of" or "having" would not. */
const deed = /^(?:moved|joined|founded|opened|launched|invented|discovered|published|married|studied|worked|toured|starred|played|directed|recorded|released|signed|learned|trained|escaped|returned|travell?ed|sailed|climbed|crossed|invaded|captured|defeated|conquered|started|created|designed|painted|composed|performed|entered|attended|enlisted|turned|raised|banned|abolished|declared|adopted|introduced|passed|refused|rejected|helped|settled|explored|recovered|rescued|saved|served|survived|collected|developed|replaced|expanded|visited|proposed|predicted|proved|tested|formed|hosted|voted|protested|challenged|defended|accused|arrested|attacked|destroyed|survived)$/;
const doing = (verb: string) => irregular[verb] ?? (deed.test(verb) ? verb.replace(/ied$/, "ying").replace(/ed$/, "ing").replace(/^(refer|occur)ing$/, "$1ring") : undefined);

const happening = "(?:death|fall|rise|birth|collapse|end|start|beginning|discovery|invention|loss|destruction|creation|founding|construction|arrival|spread|murder|execution|assassination|capture|defeat|siege|conquest|invasion|outbreak|launch|opening|return|failure|success|introduction|abolition|independence|coronation|trial|rescue|decline|disappearance|shape|taste|smell|power|cost|price|dangers?|secrets?|mystery|legend|myth|future|search|hunt|race|struggle|fight|heart|edge|ruins|walls|tradition|bones|sound|speed)";
const dullNoun = /^(?:disappear|develop|occur|happen|become|remain|years?|months?|weeks?|days?|hours?|minutes?|seconds?|decades?|centur(?:y|ies)|percent|times?|others?|ones?|things?|kinds?|types?|forms?|ways?|parts?|groups?|sets?|series|stages?|steps?|areas?|regions?|places?|people|members?|examples?|reasons?|factors?|aspects?|cases?|results?|points?|terms?|names?|words?|number|numbers|lots?|metres?|meters?|kilometres?|kilometers?|miles?|feet|foot|inches|tons?|tonnes?|kilograms?|pounds?|degrees?|dollars?|votes?|games?|wins?|goals?|matches|editions?|volumes?|main|major|different|other|more|less|or|to|and|in|of|per|were|was|are|is|had|have|has|died|would|could|can|may|the|a|an|that|which|than|from|by|on|at|for|with|as)$/;
const nounEnd = /(?=[,.;:]| (?:in|on|at|from|to|for|with|near|under|that|which|who|when|by|after|during|because|inside|across|over|where|while|and|but|as|or|called|named|known|made|used|is|are|was|were|has|have|had|can|could|would|may|will)\b|$)/.source;

/** Titles that name what the passage is about, best first: "Paraguay's two official languages" or "Cosmology and Edwin Hubble". */
function phraseHooks(sentences: readonly string[], title: string, article: string, terms: string[]) {
  const ideas: { text: string; value: number }[] = [], passage = sentences.join(" ");
  const short = title.replace(/^(?:History|Politics|Geography|Economy|Culture) of (?:the )?/, ""), { fits } = nameInText(title, article);
  const pairs = short.length <= 32 && wordCount(short) <= 4 && !/\b(?:and|or|in|vs?|versus|election|elections)\b|[:,]|\d/.test(short) && fits, owner = short + (/s$/.test(short) ? "’" : "’s");
  const add = (text: string, value: number, checked = true) => {
    const hook = clean(text), words = wordCount(hook);
    if (words < 2 || words > 9 || hook.length > 66 || cutShort.test(hook) || /["“”()\[\]]|\b(?:whose|whom|penetration)\b|^The (?:resulting|following|corresponding|remaining|previous) | (?:many|some|several|most)$|^An? \w+ (?:area|amount|size|place|way|number)$/i.test(hook) || checked && (pronoun.test(hook) || vague.test(hook.replace(/^The /, "")))) return;
    const plain = normalizedText(hook), opening = normalizedText(sentences[0]);
    if (plain === normalizedText(title) || plain.split(" ").every(word => word.length < 4 || normalizedText(title).includes(word))) return;
    ideas.push({ text: hook, value: value - (opening.startsWith(plain) ? .9 : 0) });
  };
  // Something can be "in Peru", so nothing should put Peru "in Callao".
  const isPlace = (article.match(new RegExp(`\\bin (?:the )?${escaped(short)}\\b`, "g"))?.length ?? 0) > 2;
  const about = (at: number, start: string) => isAbout(start, at, sentences, title);
  for (const [at, text] of sentences.entries()) {
    const later = at * .25, doubtful = hedge.test(text);
    // "Paraguay has two official languages: Spanish and Guarani."
    const owned = text.match(new RegExp(`^(?:The )?([^,;:.]{2,40}?) (?:also |now |still )?(has|have|had|is divided into|is made up of|consists of|contains) ((?:[\\p{L}\\d’'-]+ ){1,5}?[\\p{L}’'-]+)${nounEnd}`, "u"));
    if (owned && pairs && !doubtful && about(at, owned[1])) {
      const thing = owned[3].replace(/^(?:an?|the|its|his|her|their) /, ""), words = thing.split(" ");
      if (words.length > 1 && words.length < 6 && !dullNoun.test(words.at(-1)!) && !/^(?:been|become|to|not|no|only|also|had|since|never|always|already|often|ever|yet|now|just|once|sometimes|[a-z]+(?:ed|en|ght|ung|own|one|[a-z]{2}ly))$/.test(words[0]) && !/^long (?:been|had|held|drawn|known|[a-z]+ed)\b/.test(thing) && !/ (?:of|to|by)$/.test(thing) && !dullPhrase.test(thing.replace(/\b(?:first|second|only|high|low|large|small|strong|new|same|major|main|different|separate)\b/g, "")) && !/(?:tion|ment|ity|ness)s?$/.test(words.at(-1)!)) add(`${owner} ${thing}`, 3.6 + later);
    }
    // "He moved to Tokyo in 1932."
    const act = text.match(/^(?:In [^,]{4,30}, |At [^,]{2,20}, |After [^,]{4,40}, )?((?:The )?[\p{L}.’'-]+(?: [\p{L}.’'-]+){0,3}?) (?:also |then |later |first |soon |eventually |finally |even |once )?([a-z]+) ([^,;:]{4,70}?)(?=[,;:.]|$)/u);
    const verb = act && doing(act[2]);
    if (act && verb && !doubtful && about(at, act[1]) && !/^(?:in|on|at|from|by|as|for|during|with|around|about|up|out|off|into|over) (?:the )?(?:\d|early|late|mid|[A-Z][a-z]+ \d)/.test(act[3])) {
      const rest = act[3].replace(/ (?:and|but|who|which|that|after|before|because|when|while|where|until|since|as|so|by [a-z]+ing|to (?!the |an? |\p{Lu})[a-z]+) .*$/u, "").replace(endDate, "").replace(/^(?:himself|herself|itself|themselves) /, "");
      if (wordCount(rest) > 1 && wordCount(rest) < 7 && !/\b(?:his|her|its|their|him|it|them)\b/.test(rest)) add(`${verb} ${rest}`, 3.1 + later + (/\p{Lu}|\d/u.test(rest) ? .5 : 0));
    }
    // "10 hooked arms" or "300 different plant species"
    for (const number of text.matchAll(new RegExp(`(?<![\\d.,$€£–-]|[\\p{L}] of |than |and )\\b((?:[Aa]t least |over |more than |about |nearly |almost |around )?(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d[\\d,]*(?:\\.\\d+)?(?: (?:million|billion|thousand))?)) ((?:[a-z][a-z’-]+ ){1,3}?[a-z][a-z’-]+s)${nounEnd}`, "gu"))) {
      const words = number[2].split(" "), before = text.slice(0, number.index);
      // "No more than 20 columns", "up to 20" and "10 to 20" all say something else than "20 columns".
      if (/n't\b|\b(?:not|no|never|without|neither|nor|unless|if)\b/i.test(before) || /(?:\b(?:up to|at (?:least|most)|(?:fewer|less|more|other|rather) than|as (?:many|few|much|little) as|between|under|below|above|some|roughly|approximately|every|each|(?:maximum|minimum|limit) of)|(?:\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|hundred|thousand|million|billion)) (?:to|or)|[–-]) ?$/i.test(before) || /^ or (?:more|fewer|less|so)\b/.test(text.slice(number.index + number[0].length))) continue;
      if (doubtful && !/^(?:[Aa]t least|over|more than|about|nearly|almost|around) /.test(number[1]) || words.some(word => dullNoun.test(word)) || /^(?:1\d|20)\d\d$/.test(number[1]) || /ly$/.test(words[0])) continue;
      add(`${number[1]} ${number[2]}`, 2.7 + later);
    }
    // "Tallgrass prairies grow ...", "A kill switch stops ..."
    const subject = text.match(new RegExp(`^((?:The |An? )?(?:[\\p{L}’'-]+ ){0,3}[\\p{Ll}’'-]+) (?:(?:also|often|usually|now|still|later|then|first) )?(?:${FINITE})\\b`, "u"));
    const thing = subject?.[1].replace(/^(?:An?|The) /, ""), last = thing?.split(" ").at(-1) ?? "";
    if (subject && thing && wordCount(thing) > 1 && !notName.test(thing.split(" ")[0]) && !dullPhrase.test(thing) && !dullNoun.test(last) && !linking.test(last) && !/(?:ly|ed)$/.test(last) && !shared(last) && !hasLoneVerb(thing)) add(subject[1], 2.5 + later * .8 + (terms.some(term => normalizedText(thing).includes(term)) ? -.3 : .3) - (/^The /.test(subject[1]) ? .8 : 0));
  }
  // "The fall of Constantinople" or "the loss of habitat"
  for (const [at, text] of sentences.entries()) for (const [, thing] of text.matchAll(new RegExp(`\\b([Tt]he ${happening} of (?:the |an? )?(?:[\\p{L}’'-]+ ){0,2}?[\\p{L}’'-]+)${nounEnd}`, "gu"))) {
    const end = thing.split(" ").at(-1)!;
    if (!/ of (?:the|an?|its|his|her|their|this|that|these|those|both|each|some|many|all|it|them)$|\b(?:either|too|also|there|here|many|some|most|all|few|several)$|\b(?:his|her|its|their)\b/.test(thing) && !linking.test(end) && !dullNoun.test(end) && wordCount(thing) > 3) add(thing, 3 + at * .25 + (/ \p{Lu}/u.test(thing) ? .4 : 0));
  }
  const names = properNames(sentences, title, article), seen = new Set<string>();
  for (const { text, at, before, after } of names) {
    const key = normalizedText(text), bare = text.replace(/^the /, "");
    if (seen.has(key) || wideName.test(text) || speaking.test(after) || /\b(?:historian|professor|author|writer|reporter|critic|according to) $/i.test(before)) continue;
    seen.add(key);
    const count = new Set(names.filter(item => normalizedText(item.text).includes(normalizedText(bare)) ).map(item => item.at)).size, many = wordCount(bare) > 1;
    const value = 1.6 + (many ? .7 : 0) + (count > 1 ? .7 : 0) + (!before.trim() || /^(?:The|In|At) $/.test(before) ? .3 : 0) - at * .05;
    const doer = /^(?:The )?$/.test(before) && new RegExp(`^ (?:${FINITE})\\b`).test(after);
    if (many && (doer || count > 1 || !pairs)) add(text, value + (doer ? .5 : 0), false);
    // "In Japan, karaoke bars ..." is about karaoke in Japan, and "Blake was born in London" about Blake in London.
    const where = !isPlace && before.match(/(?:^In|(?<!\b(?:interest(?:ed)?|role|part|star(?:red|s)?|belie(?:f|ve[ds]?)|result(?:ed|s)?|character) )\bin) (?:the )?$/) && (/^In /.test(before) || about(at, sentences[at].split(" ").slice(0, 4).join(" ").match(/^(?:It|He|She|They)\b/)?.[0] ?? sentences[at]));
    if (pairs && where) add(`${short} in ${text}`, value + .6, false);
    else if (pairs && (many || text.includes(" ") || count > 1)) add(`${short} and ${text}`, value - (wordCount(text) > 1 ? 0 : .5), false);
  }
  // A passage that keeps to one year is about that year.
  const years = [...passage.matchAll(/\b(1\d{3}|20\d\d)(?!s|\d|,\d)\b/g)].map(match => match[1]);
  if (pairs && years.length && new Set(years).size === 1) add(`${short} in ${years[0]}`, 1.9 + (years.length > 1 ? .5 : 0), false);
  // "Redshift surveys", when the passage keeps coming back to them.
  const phrases = new Map<string, number>();
  for (const [index, line] of sentences.entries()) for (const phrase of new Set([...uncapitalizedStart(line).matchAll(/(?=(?<![\p{L}’'-])([a-z]{4,} [a-z]{4,})(?=[,.;:]| (?:in|on|at|from|to|for|with|near|under|that|which|who|when|by|after|during|because|inside|across|over|where|while|and|but|as|or|is|are|was|were|has|have|had|can|could|would|may|will|do|does|did)\b|$))/gu)].map(match => match[1]))) {
    const [first, second] = phrase.split(" ");
    if (!dullPhrase.test(phrase) && !dullNoun.test(second) && !linking.test(first) && !linking.test(second) && !/(?:ly|ed)$/.test(second) && !/ly$/.test(first) && !hasLoneVerb(phrase)) phrases.set(phrase, (phrases.get(phrase) ?? 0) + 1 + index * 0);
  }
  for (const [phrase, times] of phrases) if (times > 1) add(phrase, 2.4 + (/s$/.test(phrase) ? .3 : 0));
  return ideas.sort((a, b) => b.value - a.value);
}
const uncapitalizedStart = (line: string) => line.charAt(0).toLowerCase() + line.slice(1);
const shared = (noun: string) => /^(?:people|scientists|researchers|historians|critics|scholars|experts|authorities|officials|evidence|work|water|movement|idea|plan)$/.test(noun);
const hasLoneVerb = (phrase: string) => new RegExp(`\\b(?:${FINITE.split("|").filter(verb => !verb.startsWith("[") && !/^(?:works?|uses?|means|needs?|shows?|falls?|rises?|covers?|moves?|lives?|left|set|found|passes|lies|stands?)$/.test(verb.replace(/\?$/, ""))).join("|")})\\b`).test(phrase);

const plainTitle = (fullTitle: string) => capitalize(fullTitle.replace(/ \([^()]*\)$/, "").replace(/^List of /, ""));
export function excerptHook(heading: string, body: string | readonly string[], fullTitle: string, article = "", final = false) {
  // "Or the planet's gravity might break Phobos apart" makes sense without its first word.
  const sentences = (typeof body === "string" ? [body] : body).map(line => line.replace(/^Or,? (?=\p{L})/u, "")).map(capitalize);
  const text = pickTitle(heading, sentences, fullTitle, article), title = plainTitle(fullTitle);
  const least = weakness(text, title, heading), claim = least === undefined ? text : statement(sentences, title, least, heading, article);
  // "What was the Gupta Empire?" beats a title that the first sentence repeats word for word.
  // "The Maldives is the smallest country in Asia by land" is worth saying twice.
  const repeats = claim && normalizedText(sentences[0] ?? "").startsWith(normalizedText(claim)) && / (?:is|was|are|were) (?:an?|the|one of) /.test(claim)
    && !(text !== claim && / (?:is|was|are|were) the (?:[\p{L}’'-]+ )?(?:first|only|last|[a-z]{3,}est)\b/u.test(claim));
  // A card of one short sentence would say it twice.
  const same = sentences.length === 1 && normalizedText(claim ?? text) === normalizedText(sentences[0]);
  return (!claim || repeats ? definitionQuestion(sentences, title, heading, article) : undefined)
    ?? (same || !claim && least !== undefined && least <= -2.5 ? answeredQuestion(sentences, title, article) : undefined) ?? claim ?? (final && least !== undefined && least <= -2 ? openingClaim(sentences, title, heading, article) ?? reviewQuestion(heading, title) ?? linkQuestion(text, title, article) : undefined) ?? text;
}

/** "Physical chemistry and Linus Pauling" says less than "How is Linus Pauling connected to physical chemistry?" */
function linkQuestion(text: string, title: string, article: string) {
  const name = text.startsWith(title + " and ") ? text.slice(title.length + 5) : "";
  if (!/^(?:the )?\p{Lu}[\p{L}.’'-]+(?: (?:of |the |de |von |van )?\p{Lu}[\p{L}.’'-]*){0,4}$/u.test(name)) return;
  const small = uncapitalizedStart(title);
  return `How is ${name} connected to ${article.includes(" " + small) && !article.includes(" " + title + " ") ? small : title}?`;
}

/** Whether a card has a title of its own, rather than the topic's name, a bare heading or a phrase such as "Ideal conditions". */
export function hasClearTitle(text: string, fullTitle: string, heading: string) {
  const title = plainTitle(fullTitle), known = normalizedText(title + " " + heading).split(" ").filter(word => word.length > 3);
  // "The waves destroyed several homes" leaves the reader asking which waves.
  return (weakness(text, title, heading) ?? 0) > -2 && !unexplained(withoutNamed(text), known);
}

/** A title without the words that look like verbs but only describe a noun, as in "a six-sided jet stream", "the captured city" and "islands formed by volcanoes". */
const withoutDescribing = (text: string) => text.replace(/\b(?!(?:co|re|pre)-)[\p{L}\d]+(?:-[\p{L}\d]+)+/gu, "x")
  .replace(/\b(the|an?|of|in|on|at|for|from|with|without|its|their|his|her|some|many|most|more|new|old|(?:the|an?|one of the) (?:first|last|only|second|next)|two|three|four|other|[a-z]+[’']s) (?:(?!family|only)[a-z]+ly )?(?:[a-z]{3,}ed|lost|broken|built|found)\b/gi, "$1 x")
  .replace(/(?<!\b(?:is|are|was|were|be|been|being|has|have|had|got|gets) (?:\S+ly )?)\b(?:[a-z]{3,}ed|built|made|led|held|lost|found|left|taught|written|shot|sent|sold|won|kept|brought|laid|taken|given) by\b(?! (?:\d|an? (?:third|quarter|half|factor)|about|around|nearly|over|more|half|\p{Ll}+ing\b))/gu, "x by");
const tells = (text: string) => mainVerb.test(text) || past.test(text) || /\b(?:died|used|owed|tied|lied|meant|slept|dealt|froze|hid|swam|sang|wore|chose|hit|ate|flees?|fled)\b/.test(text);
/** How little a title says, as the least value of a sentence that should replace it. A question or a full statement says enough. */
function weakness(text: string, title: string, heading: string) {
  const bare = withoutDescribing(text), said = tells(bare);
  if (normalizedText(text) === normalizedText(title) || text.startsWith(title + ": ")) return -9;
  // Half of a split sentence: "On what is presumed to be an old Betamax tape"
  if (/^(?:On|In|At|By|From|To|For|With|Of) (?:what|which|whom)\b/.test(text)) return -9;
  const words = wordCount(text);
  if (/^(?:(?:About|Over|Around|Nearly|Almost|More than|At least) )?\d/.test(text)) return words < 4 || / via /.test(text) || onlyNames(text, heading) ? -3 : undefined;
  // "When the Broncos debuted in 1960" is half a sentence.
  if (/^(?:When (?!to )|While |After |Before |Because |Although |If )[^,?]*$/.test(text)) return -4;
  if (/\?$|^(?:How|Why|What|Where|When|Who|Inside)\b/.test(text)) return;
  // "The first phase is search"
  if (/^The (?:first|second|third|fourth|last|next|other|latter|former) (?:\S+ (?:is|are|was|were)|(?:part|phase|step|stage|type|kind|one|group|section|set|class|category|version|form|way|method|case|example|option|reason|theory|single|album)) (?!of )/.test(text)) return -4;
  // "The start of the story" and "The climate of Peru" fit too many cards.
  const lead = text.match(/^(?:The )?(.+?) (?:of|in) /)?.[1];
  if (lead && words < 9 && !said && (/^The (?:start|end|beginning|middle|top|bottom|walls?|loss|size|cost|form|rest|side|idea|use|power|creation|introduction|development|pattern|nature|spread|rise|fall|role|seriousness|purpose|importance|presence|effects?) of /.test(text) || generic.test(lead) || ofPlace.test(lead) || inPlace.test(lead))) return -2.5;
  // "The fall of Troy" and "Education and work" have words that can be verbs, but aren't here.
  if (/^The (?:fall|rise|spread|end|start|loss|cost|use|form|role|work|cause|result|return|death|birth|collapse|decline) of (?:the )?/.test(text) && words < 9 && !tells(bare.replace(/^The \S+ of /, ""))) return -2.5;
  if (text === heading && words < 4 && !/ \p{Lu}/u.test(text) || /^An? \p{Ll}+ \p{Ll}+ \p{Ll}+$/u.test(text) && !/(?:s|ed)\b|\b(?:can|may|will)\b/.test(text)) return -4;
  if (text === heading && (generic.test(text) || plainSection.test(text) || plainHeading.test(text))) return -4;
  // "Turkmenistan and Aleksey Kuropatkin" or "Black hole in 1916"
  if (/ in \d{4}$/.test(text) && words < 6 || / and (?:the )?\p{Lu}/u.test(text) && !said) return -4;
  if (startsLate.test(text) && !hasVerb.test(bare) && !said || /^\p{Lu}\p{Ll}+ (?:the )?(?:very )?(?:end|start|beginning|middle) of [^,]+$/u.test(text) && !past.test(text) && !mainVerb.test(text)) return -9;
  // "Climate and hydrology", "The first summit" and "A fairly flat surface" name a subject and stop there.
  if (words < 5 && !said) return words > 3 && /\b(?:first|last|only|most|[a-z]{3,}est)\b/.test(text) ? -2.5 : -4;
  // "An alternate navy blue uniform"
  if (/^(?:The|An?) /.test(text) && words < 9 && !hasVerb.test(bare) && !said && !/\bnever\b/.test(text)) return -2.5;
  if (onlyNames(text, heading)) return -3;
}
/** "The first nation in the world to ban tobacco" names something without saying anything about it. "Camels survive in hot deserts" is a sentence. */
function onlyNames(text: string, heading: string) {
  const bare = withoutDescribing(text);
  if (tells(bare) || / (?:typically|usually|often|generally|sometimes|always|never|rarely|commonly|frequently) \p{Ll}+ \p{Ll}/u.test(text)) return false;
  if (text === heading || /^(?:The |One of the |Some of the )?(?:\S+['’]s )?(?:(?:second|third)-)?(?:first|second|third|last|only|most|least|[a-z]{3,}est)\b/i.test(text)) return true;
  const words = bare.replace(/\bto (?:ever )?\p{Ll}+/gu, "to").split(" ");
  return !words.some((word, at) => at > 0 && at < words.length - 1 && !word.includes("-") && hasVerb.test(word) && !/^(?:the|an?|of|in|with|by|for|from|and|or|natural|state)$/i.test(words[at - 1]));
}

/** The "(TB)" after a full name. Plain English keeps any other brackets for a reason, such as "Water (only when boiled) is safe to drink", so a title may not drop them. */
const shortName = / \((?=[^()]*[A-Z\d][^()]*[A-Z\d])[A-Z][A-Za-z\d&-]{1,9}\)/g;
const opener = /^(?:Hence|Thus|Therefore|Additionally|Furthermore|Moreover|Likewise|But|Still|Also|However|For example|(?:Generally|Broadly|Strictly) speaking|Today(?! (?:is|was)\b)|In fact|Instead|Later|Then|As a result|Yet|Even so|Despite this|Meanwhile|Eventually|Soon|Similarly|Finally|Again|In addition|Interestingly|And|Even),? (?=[\p{L}\d])/u;
const badStart = /^(?:And|But|Or|Again|(?:On|In|At|By|From|To|For|With|Of) (?:what|which|whom)|It|They|This|These|That|Those|He|She|Its|Their|His|Her|We|You|Your|There|Here|Such|Both|Another|Others?|One(?! of the (?:\S+ )?(?:most(?! \p{Ll}+ (?:is|was|were)\b)|first|last|[a-z]{3,}est) (?!(?:is|was|were|has|had)\b))|Each|So|Neither|Either|Not|Other|What|How|While|When|If|As|After|Before|Although|Though|Because|With|Without|Despite|Until|According|An example|Similar|By (?:comparison|contrast)|In (?:addition|contrast|particular|general|turn|other words|other respects|some respects|this|that|these|those|many cases)|The (?:first|second|third|last)(?! \p{Ll}+ (?:of|to|in|by|on) )|The (?:other|others|latter|former|same|following|previous|next|resulting|more|two|three)|To|Being|For|Too|Often|Usually|Sometimes|Born|Unlike|Like|Matters|All (?:two|three|four|five|six|seven|eight|nine|ten))\b|^[\d.,]+% (?:is|are|was|were|has|have|had)\b|^(?:Some|Many|Most|Few|Several|All) (?:of (?:them|these|those|it)|(?:are|were|have|had|is|was|do|did|could|would)(?:n't)?|can|can't|may|will|won't|also|even|now|still|just|[a-z]+ed (?!\p{Ll}+s\b)|give|go|come|say|think|believe|live|use|make|take|get|became|began|went|came|saw|made|took|left)\b/u;
const startsLate = /^(?:In|On|At|By|From|During|Under|Over|Among|Between|Within|Through|Throughout|Across|Along|Around|Of|Since)\b/;
/** "The damaging effects of the famine" says which effects it means. */
const withoutNamed = (text: string) => text.replace(/\b[Tt]he ((?:[\p{Ll}’'-]+ ){1,3})(?=(?:of|for|to|that|who|which|between|where|behind) )/gu, (whole, words: string) => words.trim().split(" ").some(word => linking.test(word)) ? whole : words)
  // "The water supply in El Alto" says which one.
  .replace(/\b[Tt]he (\p{Ll}[\p{Ll}’'-]+ (?:\p{Ll}[\p{Ll}’'-]+ )?)(?=(?:in|at|on|from|near) (?:the )?\p{Lu})/gu, (whole, words: string) => words.trim().split(" ").some(word => linking.test(word)) ? whole : words)
  // "The author, Lü Jiamin, wrote" and "the new emperor Carus" give the name themselves.
  .replace(/\b[Tt]he (?=\p{Ll}+(?: \p{Ll}+)? \p{Lu}|\p{Ll}+, \p{Lu}[\p{L} .’'-]{2,40}, )/gu, "");
/** "In March 2006, Abramoff was sentenced ..." holds without its date. "In 1970, the population was 5 million" and "At the next table, half fell ill" don't. */
function datedStart(text: string, happened: boolean) {
  const lead = happened ? text.match(setting)?.[0] : undefined, rest = lead ? text.slice(lead.length) : "";
  return lead && new RegExp(`^\\w+ ${date}(?:[ -]${date})*, $`).test(lead) && !/%|\d,\d{3}|\b(?:million|billion)\b|n't\b|\b(?:not|no|never|only|every|all|percent|population|average|rate|share|cost|price|worth)\b|\b(?:was|were|had|held|stood at|reached|totall?ed|numbered) (?:\S+ )?(?:\d|(?:two|three|four|five|six|seven|eight|nine|ten|a) )/.test(rest) ? capitalize(rest) : text;
}
/** "After some initial victories, the army was weakened" makes sense alone, as long as nothing in it points elsewhere. */
const wholeLead = /^(?:As(?= (?:the|an?) )|After|Before|Despite|With|Without|When|If|Because|Although|Though|While|Until|Unlike|Like|For (?:many|most|some|centuries|decades|years|the)) (?!(?:this|that|these|those|all|such|then|which|what|\d+|(?:two|three|four|five|six|several|many|some|a few) (?:years|months|weeks|days|decades)|it|its|he|she|his|her|they|their|the (?:same|other|latter|former))\b)[^,]{4,64}, (?!(?:but|and|or|which|who)\b)/;
/** What to call someone in a title: "Keeling", "Anselm" for Anselm of Canterbury, or "Maimonides". */
const callName = (title: string) => title.match(/^(\p{Lu}[\p{L}’'-]{2,}) of \p{Lu}/u)?.[1] ?? title.match(/ (\p{Lu}[\p{L}’'-]{2,})$/u)?.[1] ?? (/^\p{Lu}[\p{Ll}’'-]{2,}$/u.test(title) ? title : undefined);
/** The words that open the passage, if they name the article or the section: "Soil piping" or "The Yangtze River". */
function openingName(first: string, title: string, heading: string) {
  const opening = first.replace(/ \([^()]*\)/g, "").match(/^((?:The |An? )?[^,;:]{3,50}?)(?=, |(?: |[’']s )(?:is|are|was|were|has|have|had|can|began|became|[a-z]+s|[a-z]+ed)\b)/)?.[1];
  const plain = normalizedText(opening ?? "").replace(/^(?:the|an?) /, "");
  return opening && plain.length > 2 && [title, heading].some(name => [normalizedText(name).replace(/^the /, ""), normalizedText(name.replace(/ \([^()]*\)$/, "")).replace(/s$/, "")].includes(plain)) ? opening : undefined;
}
const emptyIt = new RegExp("^It (?:(?:is|was|became|becomes|has been|had been|has become|had become|would be|will be|can be|may be|might be) (?:(?:not|also|still|now|then|very|more|most|often|once|too|so|\\S+ly) )*"
  + "(?:(?:illegal|legal|unlawful|possible|impossible|difficult|hard|harder|easy|easier|important|necessary|vital|essential|crucial|clear|unclear|likely|unlikely|common|uncommon|rare|unusual|usual|normal|customary|traditional|forbidden|prohibited|permitted|allowed|safe|safer|dangerous|better|best|worth|useful|helpful|wise|wrong|polite|rude|fashionable|popular|standard|routine|cheaper|considered \\S+)(?: \\S+){0,5}? (?:to|that|for)"
  + "|(?:true|false|known|thought|believed|said|estimated|reported|argued|suggested|hoped|expected|feared|assumed|agreed|decided|announced|noted|recommended|claimed|proposed|rumou?red|a \\S+|an \\S+|the \\S+)(?: \\S+){0,2}? (?:that|who)|until|when|during|because|here|there|in \\S+ (?:\\S+ )?that|time)|(?:takes?|took|seems?|seemed|appears?|appeared|turns? out|turned out|follows|happened) .*\\b(?:to|that|for)|rain(?:s|ed)|snow(?:s|ed))\\b");
/** A line that makes sense without the ones before it: "It causes dam failure" becomes "Soil piping causes dam failure". */
function namesItsSubject(line: string, at: number, sentences: readonly string[], title: string, heading: string, article: string) {
  const text = line.replace(/^(It|He|She)['’]s (?=been |had |become |also been |long been )/, "$1 has ").replace(/^(It|He|She)['’]s /, "$1 is ").replace(/^They['’]re /, "They are ").replace(/^They['’]ve /, "They have ");
  // "It was illegal to smoke in public" isn't about the country named before it.
  if (emptyIt.test(text)) return text;
  const known = sentences.slice(1, at).every(other => /^(?:It|They|He|She)\b/.test(other)), opening = known ? openingName(sentences[0], title, heading) : undefined;
  if (at && /^(?:It|They) /.test(text)) {
    const main = sentences[0].replace(/^(?:With|In|On|At|After|During|By|Since|From) [^,]{2,60}, (?=\p{Lu}|the )/u, "");
    if (known && main !== sentences[0] && opensWith(main, title) && / (?:are|were|have) /.test(main.slice(0, title.length + 10)) === /^They /.test(text)) return text.replace(/^(?:It|They)(?= )/, title);
    // "Antiquarians studied history. They collected artifacts." The first sentence says who "they" are.
    const owner = !known ? undefined : opening ?? (/^They /.test(text) ? sentences[0].match(/^(\p{Lu}[\p{Ll}-]+(?: \p{Ll}+)?s(?: of (?:the )?[\p{L}-]+s)?) (?!(?:of|in|on|with|from|at|for) )(?=\p{Ll}+ )/u)?.[1] : isAbout(line, at, sentences, title) ? sentences[0].match(/^((?:The )?[^,()]{3,40}?) (?:is|was|has|had) /)?.[1] : undefined);
    const plural = !/^An? /.test(owner ?? "") && /(?:[^s]s|people|men|women|children)$/.test(owner ?? "") || /^They /.test(text) && new RegExp(`^${escaped(owner ?? "-")} (?:are|were|have)`).test(sentences[0]);
    return owner && normalizedText(owner).split(" ").every(word => !linking.test(word) || word === "of") && plural === /^They /.test(text) ? text.replace(/^(?:It|They)(?= )/, owner) : text;
  }
  const name = callName(title), about = isAbout(line, at, sentences, title);
  if (name && about && /^(?:He|She) /.test(text)) return text.replace(/^(?:He|She) /, name + " ");
  // "At Caltech he developed ..." in an article about Keeling, when nobody else has been named.
  const person = name && !article.includes(" " + name + " is a ") && (article.match(/\b(?:he|she) /g)?.length ?? 0) > 4 && sentences.slice(0, at).every((other, index) => isAbout(other, index, sentences, title));
  return person ? text.replace(/^((?:In|At|On|After|During|From|By|Until|While|When) (?:(?!\b(?:he|she)\b)[^,.]){2,60}?,? )(?:he|she)(?= [a-z])/, "$1" + name) : text;
}
/** What an article says its topic is, when "the film" or "the park" later on can only mean the topic itself. */
function kindOf(title: string, article: string) {
  const start = article.trimStart().slice(0, 700).replace(/ \([^()]*(?:\([^()]*\)[^()]*)*\)/g, "");
  if (!opensWith(start, title)) return;
  return start.match(/ (?:is|was) an? (?:[\p{L}\d’',-]+ ){0,8}?(film|movie|novel|book|album|song|series|sitcom|show|game|band|park|company|island|river|lake|volcano|spacecraft|museum|university)(?=[\s,.;])(?! (?:series|director|studio|character|player|company))/u)?.[1];
}
/** "The film was shot in 36 days" becomes "A Quiet Place was shot in 36 days". */
function namesItsKind(line: string, at: number, sentences: readonly string[], title: string, kind?: string) {
  if (!kind || wordCount(title) > 6) return line;
  const word = /^(?:film|movie)$/.test(kind) ? "(?:film|movie)" : /^(?:series|sitcom|show)$/.test(kind) ? "(?:series|sitcom|show)" : kind;
  // "Unlike the first film, the film ..." and "She made a second film" bring in another one.
  const rest = [...sentences.slice(0, at), line].join(" ").replaceAll(title, "").replace(new RegExp(`\\bthe ${word}\\b`, "gi"), "");
  if (new RegExp(`\\b(?:films|movies|novels|books|albums|songs|shows|games|bands|parks|companies|islands|rivers|lakes|volcanoes|museums|universities|${word})\\b`, "i").test(rest)) return line;
  return line.replace(new RegExp(`^The ${word}(?=(?:[’']s)? \\p{Ll})(?! (?:of|in|on|at|by|with|from|director|crew|cast|rights|version|series|adaptation|industry|studio|club|store|shop|guide)\\b)`, "u"), title);
}
/** "Europe, the sixth largest continent, includes 47 countries" is still true without its aside. */
function withoutAside(text: string) {
  const parts = text.match(/^((?:The |An? )?[^,]{3,45}), ((?:an?|the|or|one of|also|formerly|known) [^,]{3,80}(?:, or [^,]{3,40})?), (?=(?:is|are|was|were|has|have|had|includes?|contains?|became|began|made|took|won|led|wrote|[a-z]{3,}ed) )/);
  // "On Rotten Tomatoes, the show has a score of 100%, based on 34 reviews" has its main point between the commas.
  if (parts && (/^(?:In|On|At|By|For|From|With|As|During|After|Before|Under|Since|Among|Despite|Like|Unlike|To)\b/.test(parts[1]) || /\b(?:is|are|was|were|has|have|had)\b/.test(parts[2]))) return text;
  return parts && !changesClaim(parts[2]) && hasVerb.test(text.slice(parts[0].length)) ? parts[1] + " " + text.slice(parts[0].length) : text;
}
/** "Because of the low plains, the flood spread quickly" is still true without the reason, but "In the novel, the king dies" needs its start. */
function withoutLead(text: string, happened: boolean) {
  const lead = text.match(/^(?:(Because of|Due to|As a result of|With|Despite) (?!(?:this|that|these|those|it|them)\b)|(?:In|On|At|By|During|After|Throughout|Following|Writing (?:for|in)|The (?:next|following|same) (?=(?:day|night|morning|week|month|year|spring|summer|fall|winter),)) ?(?!(?:this|that|these|those|it|them|any)\b))[^,]{3,70}, (?=(?:\S+ ){5}).{0}(?=\p{Lu}|the |an? |several |many |some |two |three )/u);
  if (!lead || !happened && !lead[1] || changesClaim(lead[0].replace(/^Despite /, "")) || /\b(?:films?|novels?|books?|stor(?:y|ies)|plays?|movies?|episodes?|series|games?|myths?|mytholog\w+|legends?|theory|versions?|cases?|scenes?|example|instance|exception|most|some|other)\b/i.test(lead[0])) return text;
  return capitalize(text.slice(lead[0].length));
}
/** Shorter forms of a sentence that may still say something true. The caller checks what each one leaves out. */
function shorterForms(start: string, happened: boolean, datable: boolean, relaxed: boolean) {
  const aside = start.match(/^((?:[^,]|,(?=\d)){12,88}), (?=(?:which|who|where|for which|consisting|but|such as|including|especially|usually|often|mostly|mainly|because|while|then|after which|so|as|at about|with|(?:[a-z]+ly |first |later )?(?:suggesting|arguing|claiming|saying|leading|resulting|causing|making|having|reaching|leaving|killing|giving|creating|allowing|forming|calling|describing|serving|working|using|naming|spending|arriving|returning|playing|writing|selling|winning|holding|hoping|bringing|becoming|producing|covering|helping|showing|ending|beginning|starting|destroying|losing|earning|carrying|marking|adding|ranging|averaging|moving|setting|taking|building|manipulating|turning|forcing|sending|spreading|growing|rising|stretching|measuring|paying|joining|raising|founding|opening)|as well as|and (?:of|to|in|by|for|with|at|on|it|its|they|their|he|she|his|her|the|some|many|most|this|that|[a-z]+s? (?:is|are|was|were|has|have|had))) |\p{Lu})/u)?.[1];
  const reason = start.match(/^((?:[^,]|,(?=\d)){12,108}?) because /)?.[1];
  const act = happened && start.match(/^((?:[^,]|,(?=\d)){12,108}?) and (?:then |later )?(?:was|were|had|took|led|won|lost|became|began|built|wrote|made|left|gave|came|went|held|kept|sold|sent|brought|[a-z]{2,}ed) /)?.[1];
  const also = !happened && start.match(/^([^,]{12,108}?) and (?:also )?(?:is|are|has|have|can|was|were) /)?.[1];
  // "Islam was first brought to Madagascar in the Middle Ages by Arab traders." A record or a total may need every word.
  const sure = happened && !/\b(?:only|last|all|every|most|least|each|[a-z]{3,}est|the first)\b/u.test(start), undatable = !datable || /\bfirst\b|%/.test(start);
  const agent = sure && start.match(/^((?:[^,]|,(?=\d)){12,108}? (?:was|were) .+) by (?!\d|then\b)[^,]+$/)?.[1];
  // "Cappadocia contains several underground cities carved out of unusual rock."
  const shaped = !/\b(?:only|all|every|most|least|each|any|no|not|never|[a-z]{3,}est|first)\b|n't\b/.test(start) && start.match(/^((?:[^,]|,(?=\d)){20,88}? \p{Ll}+s) (?:carved|made|formed|found|located|known|called|built|written|designed|created|caused) (?:by|of|out|from|in|as|for|on|near|with) /u)?.[1];
  const dated = sure && !undatable && start.match(/^((?:[^,]|,(?=\d)){20,100}) (?:after|before|during|following) [^,]+$/)?.[1];
  // "Corn flakes were invented in 1894 when John Harvey Kellogg left some dough out"
  const once = happened && start.match(/^([^,]{12,90} in \d{4}),? when (?:\p{Lu}|the |an? )/u)?.[1];
  // "The disaster led to crop rotation, new forests and other changes" is still true of crop rotation alone.
  const listed = !/\b(?:both|between|only|all|consists?|made (?:up )?of|combin\w+|divided)\b/.test(start) && start.match(/^([^,]{8,90}? (?:(?:the|an?|every|each) \p{Ll}+|\p{Ll}{2,}[^su\W]s)), (?:(?:the|an?|every|each) )?[^,]+(?:, [^,]+)*,? and [^,]+$/u)?.[1];
  // "Superfluidity in this gas was proven by Wolfgang Ketterle and his team who observed ..."
  const byWhom = sure && start.match(/^((?:[^,]|,(?=\d)){20,108}? by (?:\p{Lu}[\p{L}’'-]+ )*(?:and )?(?:\p{Lu}[\p{L}’'-]+|(?:his|her|their) (?:team|colleagues|students))) who [a-z]+/u)?.[1];
  // "Rotten Tomatoes gave the film a score of 84%, based on 211 reviews"
  const based = relaxed && start.match(/^((?:[^,]|,(?=\d)){20,88}),? based on /)?.[1];
  return [aside, once, reason, act, byWhom, based, also, agent, dated, shaped, listed, sure && !undatable && start.replace(endDate, "")].filter((cut): cut is string => Boolean(cut) && cut !== start);
}
/** A complete statement for a passage whose title would only be a fragment. It can run longer than other titles, but it makes sense alone. */
function statement(sentences: readonly string[], title: string, least: number, heading = "", article = "", relaxed = false): string | undefined {
  let best: { text: string; value: number } | undefined;
  // A long sentence still beats a phrase that says nothing.
  const longest = least <= -3 ? 20 : 18;
  const surname = callName(title), subject = normalizedText(title + " " + heading).split(" ").filter(word => word.length > 3);
  // In "2016 Senate elections", a result from 2010 has to keep its year.
  const kind = kindOf(title, article), datable = !/\d{4}/.test(title + heading);
  for (const [at, line] of sentences.entries()) {
    const known = [...subject, ...normalizedText(sentences.slice(0, at).join(" ")).split(" ").filter(word => word.length > 3)];
    const whole = namesItsKind(namesItsSubject(line, at, sentences, title, heading, article), at, sentences, title, kind).replace(shortName, "").replace(/\.$/, "").replace(opener, "").replace(/^[Ii]t was (?:discovered|found|shown|proven) that (?=\p{L})/u, "")
      // "There is a vaccine which can prevent diphtheria."
      .replace(/^[Tt]here (?:is|are|was|were) (an? |some |many |several |(?:only |about |over |nearly |around |at least )?(?:\d[\d,.]*|two|three|four|five|six|seven|eight|nine|ten) )((?:[\p{L}\d-]+ ){1,4}?)(?:which|that|who) (?=[a-z]+ )/u, "$1$2");
    const happened = past.test(whole) && !/\b(?:is|are|has|have|can)\b/.test(whole);
    for (const start of new Set([whole, datable ? datedStart(whole, happened) : whole, withoutAside(whole), relaxed ? withoutLead(whole, happened) : whole])) {
      const once = shorterForms(start, happened, datable, relaxed);
      for (const cut of new Set([start, ...once, ...once.flatMap(form => shorterForms(form, happened, datable, relaxed))])) {
        // "He dropped the flask in 1903 and noticed that it didn't shatter" is sure about the flask.
        const rest = dropped(start, cut).replace(/^ and (?:noticed|found|saw|realized|discovered|learned) that .*$/, "");
        if (cut !== start && stopsShort(cut, rest)) continue;
        // "The first person to climb the peak and ski down" may not be the first to climb it.
        if (cut !== start && /\b(?:first|only|last|[a-z]{3,}est|most|least)\b/i.test(cut) && /^ and (?!(?:is|are|was|were|has|have|had|can|it|they|he|she)\b)/.test(rest)) continue;
        // "Some, like the Tu'i Tonga Empire, came to dominate" and "Many were lost" leave out some of what.
        if (/^(?:Some|Many|Most|Several|Few|All|None|Half)(?:,| (?:are|were|is|was|have|had|has|can|could|may|came|became|also|even|still|do|did|will|would)\b)/.test(cut)) continue;
        // Half of a list, such as "Greek, Roman and Arabic naturalists", is not a statement.
        if (cut !== start && (splitsPlace(start, cut) || /, /.test(cut.replace(/^[^,]*, (?=the |an? |\p{Lu})/u, "")) && /^, and /.test(rest) || /^, \p{Lu}[^,]*(?:, [^,]+)*,? and /u.test(rest) && !/\b(?:two|three|four|five|six|seven|eight|nine|ten|both|\d+)\b/.test(cut))) continue;
        if (cut !== start && (changesClaim(rest) || !/ in \d{4}$/.test(cut) && /\b(?:when|whenever|once|though|although|despite)\b|^ during (?!the |an? |\p{Lu}|\d)/u.test(rest) || /\bbetween\b(?!.* and )|\b(?:both|either|neither|not|no|never|divided|split|consists?|combin\w+)\b|n't\b/.test(cut))) continue;
        // "Madigan wrote that despite his bombast" stops before the point.
        const clause = cut === start ? undefined : cut.match(/^.*\b(?:that|which|who|where|when|while|because|if|as(?! an? )) (.*)$/)?.[1];
        if (clause !== undefined && (/^(?:despite|although|though|if|when|while|in|with|by|after|before)\b/.test(clause) || !hasVerb.test(clause))) continue;
        const text = cut.replace(/ also(?= (?!known|called|named|spelled))/, "").replace(/ (?:as well|too)$|,$/, ""), words = wordCount(text);
        if (words < 4 || / (?:was|were) (?:made|done|held|used)$|n[’']t$/.test(text) || cut !== start && /^(?:\S+ ){1,12}(?:was|were|be|been|being) (?:\S+ly )?\p{Ll}+(?:ed|en|t|un|de|ld|ht)$/u.test(text) || words > longest || text.length > longest * (relaxed ? 6.5 : 6) || /[()\[\]:;?]/.test(text) || /["“”]/.test(text.replace(/["“][^"“”.,]{2,24}["”](?=[ ,]|$)/g, "")) || (badStart.test(capitalize(text)) && !(cut === start && wholeLead.test(text))) || cutShort.test(text) || !hasVerb.test(text) || cut !== start && !mainVerb.test(text) && !past.test(text) && (startsLate.test(text) || !hasVerb.test(text.split(" ").slice(1, -1).join(" "))) || start.includes(", ") && /^\S+(?:ed|ing) (?:by|from|in|to|with|on|at|and|as|for|into|under|out|up) /.test(text) || cut !== start && (linking.test(text.split(" ").at(-1)!) || / (?:into|onto|through|along|across|against|between|during|like|toward|towards|upon|within|without)$/.test(text))) continue;
        // "Stars get brighter as they age" explains its own "they".
        const person = surname && text.startsWith(surname + " ") || text.startsWith(title + " ") || /^(?!(?:In|On|At|By|From|During|After|Before|Since|Until) )\p{Lu}[\p{L}.]+(?: \p{Lu}\p{Ll}+){1,2} \p{Ll}+/u.test(text);
        let vague = 0;
        if (/^The (?:concept|term|idea|practice|process|group|position|post|project|plan|program|question|decision|approach|method|theory|region|area|author|name|word|work|event|change|site|system) (?!(?:of|for|to|in|on|that|behind|between|“|")\b)\p{Ll}+ /u.test(text) && !subject.includes(text.split(" ")[1])) vague = 2;
        // "The book was selected as a best seller" and "One of the most famous critics was Ronald Fisher" don't say what they are about.
        const thing = text.match(/^The (book|film|movie|song|album|city|town|village|team|season|report|study|case|law|battle|church|building|bridge|ship|attack|company|novel|play) \p{Ll}+ /u)?.[1];
        if (thing && !subject.includes(thing) && !new RegExp(` (?:is|was) (?:an?|the) [^.]{0,80}\\b${thing}\\b`).test(article.slice(0, 600)) || /^One of the /.test(text) && !subject.some(term => normalizedText(text).includes(term.slice(0, 6)))) vague = 2;
        const own = (person ? text.replace(/\b(?:he|she|him|himself|herself)\b/g, "") : text).replace(/(?<=\S+ \S+ .*)\b(?:(?:as|because|when|if|that|before|after|until|while|where|and) (?:it|they)|its|their)\b/g, "").replace(/ that (?!(?:year|time|day|week|night|month|morning|evening|winter|summer|spring|autumn|fall|decade|century|moment|period|era|point|number|way|city|country|area|region|war|case|same)\b)/g, " ").replace(/\bUS\b/g, "");
        // "Justine refuses because of her vegetarianism" names her, which is enough when nothing better is left.
        const named = relaxed && /^\p{Lu}\p{Ll}{2,} \p{Ll}+ /u.test(text) && !new RegExp(`\\b${text.split(" ")[0].toLowerCase()}\\b`).test(article);
        if (pronoun.test((named || surname && text.startsWith(surname) || text.startsWith(title) || /^\p{Lu}[\p{L}.]+ \p{Lu}/u.test(text) ? own.replace(/\b(?:his|her) (?!(?:an?|the|to|in|on|at|for|with|from|as|and|or|that)\b)/g, "") : own).replace(/\b(?:which|who)\b/g, "")) || !/\bthere (?:is|are|was|were)\b/.test(own) && /\bthere\b/.test(own) || /\b(?:respectively|therefore|thus|then|instead|however|here|such(?! as)|the (?:above|below)|(?:above|below|too)(?=[,.]|$)|aforementioned|mentioned|listed|article|section|figure|table|example)\b/.test(own)) continue;
        if (/\b(?:different|similar|lower|higher|larger|smaller|better|worse|later|earlier|one|two|three|four|five|six|many|few|so|dozens|hundreds|thousands|millions|others?|same)$/.test(text) || /^The (?:largest|smallest|biggest|highest|lowest|main|other|remaining|northern|southern|eastern|western) \p{Ll}+ (?:is|are|was|were|has|have|had)\b|^The (?:most|least) \p{Ll}+ (?:is|are|was|were)\b/u.test(text)) continue;
        // "Below the dam" means little to someone who hasn't read the passage yet, even if an earlier sentence names the dam.
        const missing = unexplained(withoutNamed(text), known), unread = unexplained(withoutNamed(text), subject);
        if (missing > (relaxed || least < -3 ? 1 : 0)) continue;
        // "The stores sold both meats" doesn't say which, and "It is not only known for its heat" stops halfway.
        if (/(?<!\bone or )\bboth\b(?!.* and | \S+ (?:of|in|on) )|\bnot (?:only|just|merely|simply)\b(?!.*\bbut\b)/.test(text)) continue;
        if ((weakness(text, title, heading) ?? 0) <= -4) continue;
        // A card of one sentence would say the same thing twice.
        const repeated = words / wordCount(line);
        if (sentences.length < 2 && repeated > .75) continue;
        const value = sentenceInterest(text + ".", subject) + (at ? .5 : repeated > .85 ? -1.5 : 0) + (/\p{Lu}|\d/u.test(text.slice(1)) ? .4 : 0) + (subject.some(term => normalizedText(text).includes(term)) ? .3 : 0) - Math.max(0, words - 10) * .3 + (words < 7 ? .5 : 0) - missing * (least < -5 ? 1.5 : 3) - (unread - missing) * 1.2 - vague - (words > 18 || text.length > 108 ? 2 : 0) - (/^(?:Maybe|Perhaps|Possibly|Probably)\b/.test(text) ? 1.5 : 0)
          // "Cleveland was an American politician" is true of thousands of people.
          - (/ (?:is|was) an? (?:\p{L}+ ){0,2}\p{Ll}+$/u.test(text) ? 2 : 0);
        if (!best || value > best.value) best = { text: capitalize(text), value };
      }
    }
  }
  if (best && best.value > (least <= -3 ? -9 : least)) return best.text;
  return least <= -3 && !relaxed ? statement(sentences, title, least, heading, article, true) : undefined;
}
/** "What did critics say about Wolf Totem?" */
const reviewQuestion = (heading: string, title: string) => /^(?:critici?sms?|(?:critical )?(?:reception|response)|reviews?)$/i.test(heading) && title.length <= 45 ? `What did critics say about ${title}?` : undefined;
/** Words after which a sentence can stop and still say something whole: "Vijaya built a city, which ...", "Tom works at a warehouse to support ...". */
const pause = /, (?!\p{Lu})|,? (?=(?:which|who|whose|because|but|while|whereas|although|though|so that|such as|as well as|including|based on|due to|composed of|consisting of|set (?:by|in))\b)| (?=that (?:requires?|includes?|allows?|gives?|makes?|led|came|began|can|has|have|is|are|was|were)\b)| (?=and (?:not|use|can|will|is|are|was|were|has|have|had|do|does|did|may|began|became|made|took|went|gave|led|left|noticed|found|refused|it|they|he|she|(?:the|its|their|his|her) \S+ (?:is|was|are|were|has|had|can|will|\p{Ll}+ed)|\p{Ll}{3,}(?:ed|es)) )| (?=(?:to (?!the |an? |its |their |his |her |\p{Lu}|\d)|for (?:the|its|their|his|her) |because of |with (?:the|help) |by \p{Ll}+ing |after |before |during |since |where |when |at the )\p{L})/gu;
/**
 * The last thing to try before a bare phrase: the opening of a sentence up to such a point.
 * What it leaves out may add detail, but may not take anything back.
 */
function openingClaim(sentences: readonly string[], title: string, heading: string, article: string) {
  const surname = callName(title), kind = kindOf(title, article), subject = normalizedText(title + " " + heading).split(" ").filter(word => word.length > 3);
  let best: { text: string; value: number } | undefined;
  for (const [at, line] of sentences.entries()) {
    const whole = namesItsKind(namesItsSubject(line, at, sentences, title, heading, article), at, sentences, title, kind)
      .replace(/ \([^()]*\)/g, "").replace(/\.$/, "").replace(opener, "").replace(/^\d{2,4}: (?=\p{Lu})/u, "").replace(/^(?:On the contrary|Notably|Now),? /, "").replace(/,? however$/, "")
      // "The Camuy River located in the northwestern region of Puerto Rico is one of the largest"
      .replace(/^(The (?:\p{Lu}[\p{L}’'-]+ )+)located (?:in|on|at|near) [^,]*? (?=(?:is|was) (?:one|the|an?) )/u, "$1");
    const lead = whole.match(/^(?:Several |Many |Some |Two |Three )?(?:In|On|At|By|During|After|For|With|From|Throughout|Within|years after|months after|days after) (?!(?:some|many|most|this|that|these|those|which|what|theory|general|practice|principle|other)\b)[^,]{2,90}, (?=\p{Lu}|the |an? |some |many |as many |about |over |more than |several |both |farmers |people |\p{Ll}+ \p{Lu})/u)?.[0];
    const led = lead && !changesClaim(lead) && !/\b(?:would|could|may|might)\b/.test(whole.slice(lead.length)) && (/ years after |^Years after /.test(lead) || !/\b(?:films?|novels?|books?|plays?|movies?|episodes?|series|games?|myths?|mytholog\w+|legends?|versions?|case|example|instance|exception)\b/i.test(lead)) ? capitalize(whole.slice(lead.length)) : whole;
    for (const start of new Set([led, whole])) {
      const stops = [...start.matchAll(pause)].map(match => match.index).filter(index => index > 14);
      for (const end of new Set([start.length, ...stops])) {
        const text = start.slice(0, end).replace(/ (?:also|since)(?= \p{Ll}+(?:ed|en)\b)/u, "").replace(/[,;:]$/, ""), rest = start.slice(end).replace(/^ and (?:noticed|found|saw|realized|discovered|learned) that .*$/, ""), words = wordCount(text);
        // "Jiang's argument that the West grew strong" and "The states of the steppes" only seem to have a verb.
        const plain = text.replace(/ (?:argument|claim|idea|belief|fact|theory|view|evidence|hope|fear) that .*$/, "").replace(/,? (?:which|who|that)(?= (?:is|are|was|were|has|have|had|can|starred|\p{Ll}+ed)\b).*$/u, "").replace(/^(?:First |Originally )?\p{L}+(?:ed|en) (?:in|by|on|at|from) [^,]*$/u, "").replace(/^(?:The|An?) \S+ (?=of )/, "");
        if (!hasVerb.test(plain) && !past.test(plain) || end < start.length && /^(?:In|On|At|To|By|For|With|From|During|After|Before|Until|Since|Under|Among) [^,]*$/.test(text) && !/\bthere (?:is|are|was|were)\b/.test(text)) continue;
        // "Studies have shown that the Homoscleromorpha, a group", "was written after Munsch" and "increases from west" stop halfway.
        if (end < start.length) {
          const clause = text.match(/^.*\b(?:that|after|before|when|because|while|until|since|as)\b (.*)$/)?.[1];
          if (clause !== undefined && !hasVerb.test(clause.replace(/^,.*$|, (?:an?|the) .*$/, "")) && !/^(?:the|an?|\d|early|late) /.test(clause) || / that\b(?! (?:is|are|was|were|has|have|can)\b)/.test(text) && !hasVerb.test(text.replace(/^.* that\b,? ?/, "").replace(/, (?:an?|the|like|such) .*$/, "")) || /\b(?:from|between)\b(?!.*\b(?:to|and)\b)/.test(text) && /^ (?:to|and) /.test(rest)
            || /\p{L}ing$|\b(?:claim|offer|attempt|effort|ability|plan|right|decision|time|way|need|opportunity|chance|power|tendency|desire|order|permission|failure|refusal|able|unable|likely|ready|willing|free|difficult|easy|hard|possible|impossible)$/u.test(text) && /^ to /.test(rest) || /\b(?:needs?|needed|requires?|required|would|must|too|enough)\b/.test(text) && /^ (?:to|for|in order) /.test(rest) || /, \S+(?: \S+){0,2}$/.test(text) && !/^,/.test(rest)) continue;
        }
        // "was given" and "engaged" want to know what follows.
        if (end < start.length && /\b(?:is|are|was|were|be|been) (?:\p{Ll}+ly )?\p{Ll}+(?:ed|en|t|wn|ld)$|\b(?:engaged|used|allowed|asked|forced|helped|began|started|tried|wanted|led|went|came)$/u.test(text) && !/^(?:, | because| but| which| who)/.test(rest)) continue;
        if (words < 4 || words > 19 || text.length > 122 || !mainVerb.test(text) && !past.test(text) && !hasVerb.test(text.split(" ").slice(1).join(" ")) || cutShort.test(text) || linking.test(text.split(" ").at(-1)!) && !/ (?:is|are|was|were) (?:\p{Ll}+ly )?\p{Ll}+ed$/u.test(text)) continue;
        if (rest && (changesClaim(rest) && !/^,? (?:because|which|who|but) |^, as (?:is|are|was|were) /.test(rest) && !(/^, (?:the|an?) /.test(rest) && !condition.test(rest)) || undone.test(rest) || stopsShort(text, rest) || splitsPlace(start, text) || /\b(?:only|all|every|most|least|each|not|no|never|either|neither|first|last|[a-z]{3,}est|between|same|enough|too|so|consists?|divided)\b|n't\b/.test(text) && !/^(?:, (?:which|who|but|because|both)| (?:because|but|which|who|and (?:it|they|he|she|the)) )/.test(rest))) continue;
        // "Mercury becomes a superconductor" is only true "when cooled below 4.2 kelvin". A past event such as "The engine stopped" stays true without its time.
        const happened = past.test(text) && !/\b(?:is|are|can|could|may|might|will|would|becomes?|has|have|does|do)\b/.test(text);
        if (/\b(?:when|whenever|once)\b/.test(happened ? rest.replace(/,.*$|,? (?:which|who|whose|because|but|and) .*$/, "") : rest) || !happened && /^,? (?:where|before|after|during|while|since)\b/.test(rest)) continue;
        // "Farmers, traders" and "the wolf, the bear and" are halves of a list.
        if (/^, (?!both |as (?:is|are|was|were) )(?:[^,]+, )*(?:and|or) /.test(rest) && !/^, and (?:it|they|he|she|the \S+ (?:is|was|are|were|has|had)) /.test(rest) || /^,? and \p{Ll}+ed\b/u.test(rest) && /\b(?:is|are|was|were|be|been)$/.test(text)) continue;
        if (/^(?:It|They|This|These|That|Those|He|She|Its|Their|His|Her|We|You|There|Here|Such|Another|Others?|Which|What|How|So|Then|In (?:other|some|many) respects|Both (?!.* and )|If|Although|Though|While|Because)\b/.test(text) || /^(?:When|As) /.test(text) && !/^When \p{Ll}[^,]{8,60}\b(?:can|will|is|are|must)\b/u.test(text) && !/^As many as /.test(text) || /[()\[\]:;?]/.test(text) || (text.match(/["“”]/g)?.length ?? 0) % 2 || /\b(?:respectively|aforementioned|instead|that (?:spring|summer|autumn|fall|winter|year|month|week|day|night)|the (?:above|below|following|former|latter))\b/.test(text)) continue;
        // Someone or something has to be named before "it" or "his" can stand for it.
        const own = text.replace(title, "X").replace(/(?<=^\S+ .*)\b(?:its|their|his|her)\b/, "").replace(/ (?:that|which|who)\b/g, "");
        if (pronoun.test(own)) continue;
        const known = [...subject, ...normalizedText(sentences.slice(0, at).join(" ")).split(" ").filter(word => word.length > 3)];
        const named = withoutNamed(text.replace(/["“][^"“”]+["”]/g, "")), missing = unexplained(named, subject), later = unexplained(named, known);
        if (later > 2) continue;
        const value = Math.min(3, sentenceInterest(text + ".", subject)) - Math.max(0, words - 11) * .35 - missing * 1.2 - (/^ (?:which|who) /.test(rest) ? 2.5 : 0) - Math.max(0, later) * .5 - (rest && !/^,? ?(?:which|who|because|but|while|such|as|including|based|and (?:it|they|the)|,)/.test(rest.trimStart()) ? words < 7 ? 1.4 : .6 : 0) - (sentences.length < 2 && !rest && start === whole ? 2 : 0) - (/^(?:All|Each|None) (?:of|two|three|four|five)\b/.test(text) ? 2 : 0) + (at ? .3 : 0) - (surname && text.startsWith(surname) ? -.3 : 0);
        if (!best || value > best.value) best = { text: capitalize(text), value };
      }
    }
  }
  return best?.text;
}
/** A question that one short sentence answers: "The highest waterfall in the world is Angel Falls" or "Cleveland died of a heart attack". */
function answeredQuestion(sentences: readonly string[], title: string, article: string) {
  for (const line of sentences) {
    const text = line.replace(/ \([^()]*\)/g, "").replace(/\.$/, "").replace(opener, "").replace(/^(?:In|By|On|During|After|Since) [^,]{3,40}, (?=\p{Lu}|the |an? )/u, "");
    const died = text.match(/^((?:\p{Lu}[\p{L}.’'-]+ ?){1,4}) died (?:[^,]{0,40}, )?(?:[^,]{0,40} )?(?:of|from) (?:an? |the )?(?!natural)\p{Ll}+/u)?.[1];
    if (died) return `How did ${died.trim()} die?`;
    const raised = text.match(/^((?:\p{Lu}[\p{L}.’'-]+ ?){1,4}) (?:was born and )?(?:grew up|was raised) in \p{Lu}/u)?.[1];
    if (raised) return `Where did ${raised.trim()} grow up?`;
    // "A partial solar eclipse happens when the Moon passes between the Sun and Earth"
    const [, event, , many, happens] = text.match(/^((?:(An?|The) )?[^,;:"“”]{4,50}?) (?:(happen|occur|form)|(happens|occurs|forms)) when /) ?? [];
    if (event && !pronoun.test(event) && !badStart.test(event) && !hasVerb.test(event) && !past.test(event)) return `When ${many ? "do" : "does"} ${/^(?:The|An?) /.test(event) ? event.charAt(0).toLowerCase() + event.slice(1) : uncapitalize(event + " ", article)?.trim() ?? event} ${many ?? happens.slice(0, -1)}?`;
    const small = (name: string) => /^(?:The|An?) /.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : uncapitalize(name + " ", article)?.trim() ?? name;
    // "The purpose of economic geology is to ..." and "The primary control on the shape of a tableland is the dip of its layers"
    const [, matter, been] = text.match(/^(The (?:\p{Ll}+ )?(?:purpose|goal|aim|role|function|cause|reason|source|origin|control|difference|effect|result|task|job|meaning|key|name|capital|center|centre|symbol|motto|currency) (?:of|for|on|in|behind|between) (?:(?!\b(?:is|are|was|were|has|have|had|can|which|who|that)\b)[^,;:"“”]){3,70}?) (is|was) (?:to|the|an?|that) /u) ?? [];
    if (matter && !pronoun.test(matter)) return `What ${been} ${small(matter)}?`;
    // "Predicting the properties of compounds is one of the major goals of physical chemistry" and "... is the subject of chemical kinetics"
    const [, being, share] = text.match(/^(?!The |An? )[^,;:"“”]{20,140}? (is|was) ((?:one of )?the (?:\p{Ll}+ )?(?:subject|goals?|aims?|purposes?|tasks?|causes?|uses|functions?|roles?) of (?:the |an? )?[\p{L} -]{4,40}?)(?:$|,)/u) ?? [];
    if (share && !pronoun.test(share)) return `What ${being} ${share}?`;
    const [, subject, verb, rest] = text.match(/^((?:(?!\b(?:is|are|was|were|has|have|had|can|which|who|that)\b)[^,;:"“”]){4,70}?) (is|are|was|were) (.{3,})$/) ?? [];
    if (!subject || wordCount(subject) > 12 || badStart.test(subject) || pronoun.test(subject) || changesClaim(rest.split(/, | and | but /)[0]) || unexplained(withoutNamed(subject), normalizedText(title).split(" ").filter(word => word.length > 3))) continue;
    if (/^(?:Some|Many|Most|Several|Few|All|No|Every|Any|About|Over|Around|\d)/.test(subject) || past.test(subject.replace(/^(?:The |An? )?\p{Ll}+ed /u, "")) || /\b(?:believes?|says?|thinks?|argues?|may|might|must|should|would|will)\b/.test(subject)) continue;
    const name = small(subject);
    // "The highest waterfall in the world is Angel Falls"
    if (/^The (?:[\p{L}’'-]+ )?(?:[a-z]{3,}est|most \p{Ll}+|only|first|last) \p{Ll}+/u.test(subject) && /^(?:the |an? )?\p{Lu}/u.test(rest) && !/ (?:of|for|to|in|by)$/.test(subject)) return `${/\b(?:person|man|woman|king|queen|president|player|coach|scorer|captain|leader|ruler|governor|mayor|author|singer|astronaut|minister|emperor|driver|member|owner)\b/.test(subject) ? "Who" : "What"} ${verb} ${name}?`;
    const [, action, link, after] = rest.match(/^(?:(?:\p{Ll}+ly|also|still|now|first|often|usually|either) )?(\p{Ll}+(?:ed|en|t|n|wn|de|ld)) (?:either )?(by|in|on|at|from|of|after|for|to|as|near)? ?(.+)$/u) ?? [];
    if (!action || /^(?:not|in|at|of|often|different|important|present|current|recent|ancient|open|even|own|then|modern|northern|southern|eastern|western|unknown|certain|important|efficient|significant|dependent|resistant|abundant|constant|extinct|distinct|intelligent|frequent|kept|left)$/.test(action)) continue;
    if (action === "called" && !link) return `What ${verb} ${name} called?`;
    if (action === "based" && link === "on") return `What ${verb} ${name} based on?`;
    if (action === "named" && link === "after") return `What ${verb} ${name} named after?`;
    if (action === "made" && (link === "of" || link === "from")) return `What ${verb} ${name} made ${link}?`;
    if (action === "caused" && link === "by") return `What caused ${name}?`;
    if (action === "used" && link === "for") return `What ${verb} ${name} used for?`;
    if (link === "by" && /^(?:\p{Ll}+ly )?\p{Ll}{2,}ing /u.test(after)) return `How ${verb} ${name} ${action}?`;
    if (/^(?:in|on)$/.test(link ?? "") && /^(?:(?:early|late|mid) )?(?:\p{Lu}\p{Ll}+ )?(?:\d{1,2}, )?\d{4}\b/u.test(after)) return `When ${verb} ${name} ${action}?`;
    if (/^(?:in|at|near)$/.test(link ?? "") && /^(?:the )?\p{Lu}\p{Ll}/u.test(after) && !/^(?:the )?(?:January|February|March|April|May|June|July|August|September|October|November|December|Middle|Roman|Bronze|Iron|Stone|World War|First World|Second World|\p{Lu}\p{Ll}+ (?:Age|Era|War|Period|Dynasty|times))\b/u.test(after)) return `Where ${verb} ${name} ${action}?`;
  }
}

/** "What was the Bengal famine of 1943?" or "Who was Nadine Gordimer?", when the passage opens with the answer. */
function definitionQuestion(sentences: readonly string[], title: string, heading: string, article: string) {
  const first = sentences[0] ?? "", verb = first.replace(/ \([^()]*\)/g, "").match(/^[^;:]{3,120}? (is|was|are|were) (?:an?|the|one of|any|another|considered|[a-z]+ [a-z]*s) /)?.[1], opening = openingName(first, title, heading);
  // "Lag strategy refers to adding capacity only after ..."
  const term = first.match(/^((?:The |An? )?(?:[\p{L}’-]+ ){0,3}[\p{L}’-]+) (?:refers to|means|is defined as|is (?:a|the) (?:term|name|word) (?:for|used)|is when) /u)?.[1];
  if (term && !pronoun.test(term) && !linking.test(term.split(" ").at(-1)!)) { const small = /^(?:The|An?) \p{Ll}/u.test(term) ? term.charAt(0).toLowerCase() + term.slice(1) : uncapitalize(term, article + first) ?? (/ \p{Ll}/u.test(term) ? term.charAt(0).toLowerCase() + term.slice(1) : term); return `What ${/[^s]s$/.test(term) && first.includes(" mean ") ? "are" : "is"} ${small}?`; }
  const placed = new RegExp(`^(?:The |An? )?${escaped(title)} (?:in|of|at|from|on) [^,;:]{3,40}? ${verb} `, "i").test(first);
  if (!verb || !(opening || placed || opensWith(first, title)) || wordCount(title) > 7) return;
  const about = !opening || normalizedText(opening).replace(/^(?:the|an?) /, "") === normalizedText(title).replace(/^the /, "") ? title : opening;
  // "Diplomacy is the main vehicle by which small states ..." doesn't say what diplomacy is.
  if (about === title && heading !== "Introduction" && !/^[^;:]{3,120}? (?:is|was|are|were) (?:an? |[a-z]+ [a-z]*s )/.test(first)) return;
  const he = article.match(/\b(?:he|she) /gi)?.length ?? 0, it = article.match(/\bits? /gi)?.length ?? 0;
  if (about === title && he && he > it * .7 && !/ (?:is|was) an? (?:[^\s.]+ ){0,8}?(?:films?|movie|novel|book|series|show|play|opera|song|album|game|story|poem|legend|war|battle|empire)\b/.test(first))
    return /\((?:[^()]*\b(?:born|died)\b|[^()]*\d{4}\s*[–-])/.test(article.slice(0, 400)) ? `Who ${verb} ${title}?` : undefined;
  const lower = (name: string) => /^(?:The|An?) \p{Ll}/u.test(name) || /^(?:The|An?) /.test(name) && !name.endsWith(title) ? name.charAt(0).toLowerCase() + name.slice(1) : /^(?:The|An?) /.test(name) ? /^(?:The|An?) /.test(title) ? title : name.charAt(0).toLowerCase() + name.slice(1) : uncapitalize(name, article) ?? name;
  const inside = nameInText(title, article), written = opening ? lower(opening) : inside.sure && !/^(?:The|An?) /.test(title) ? inside.name : placed ? lower(first.match(/^(?:The |An? )?/)![0] + title) : title;
  return preposition.test(written) || / (?:are|were) one of /.test(first) ? undefined : `What ${!opening && inside.sure && inside.are ? verb.replace(/^is$/, "are").replace(/^was$/, "were") : verb} ${written.replace(/["“”]/g, "")}?`;
}

function pickTitle(heading: string, body: string | readonly string[], fullTitle: string, article = "") {
  // "2001–2004: Laundry Service" is about the album, and the card already gives the years that matter.
  const section = heading.replace(/ \([^()]*\)$/, "").replace(/^\d{3,4}(?:s|[–-](?:\d{2,4}|present))?: (?=.{4})/, "");
  const title = plainTitle(fullTitle);
  const sentences = typeof body === "string" ? [body] : body, first = sentences[0] ?? "";
  // MedlinePlus headings already ask what a reader would.
  const fitting = fitsPassage(section, sentences, title, article);
  if (section.endsWith("?") && titleLength(section) && fitting) return section;
  const best = factHooks(sentences, title)[0];
  if (best && best.value >= 5) return best.text;
  const discoveryDate = first.match(/^In \d{4}, .{3,50} discovered (the .{2,60})\.$/);
  if (discoveryDate) return "Who discovered " + discoveryDate[1] + "?";
  const ability = first.match(/^([\p{Lu}][\p{L}’'-]*(?: [\p{L}’'-]+){0,3}) can (?!be |also be |not |only |lead |result |occur |happen )(?:also )?[a-z]+ /u);
  const able = ability && !/^(?:It|They|He|She|This|These) ?$|^(?:Some|Many|Most|Several|Few|Other|All|Any|Both|Each) |\b(?:people|person|users?|players?|anyone|someone|members?|visitors?|citizens?) ?\b| of /i.test(ability[1]) && uncapitalize(ability[1] + " ", first)?.trim();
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
  const terms = normalizedText(fullTitle).split(" ").filter(word => word.length > 3);
  // "Streaks are dark at first and get lighter with age" says more than "A tiny area".
  const told = shortLine(sentences, terms, title, .45);
  // "8.7 million military deaths" says more than a line without a number.
  const better = (line: string | undefined, than: string) => line && (!/^(?:[A-Z][a-z]+ (?:than )?)?\d/.test(than) || /\d/.test(line)) ? line : undefined;
  if (best) return best.value < 4 && told && better(told, best.text) && !/^An? .+ (?:of|for|to|in) .*\p{Lu}/u.test(best.text) && (!/^When /.test(best.text) || normalizedText(best.text).includes(normalizedText(told))) ? told : best.text;
  // Later sentences come first, so the title doesn't simply repeat the opening.
  const news = headline(sentences.slice(1), terms) ?? (plainSection.test(section) ? headline(sentences.slice(0, 1), terms) : undefined);
  if (news) return news;
  if (/^(the )?(aftermath|consequences) of /i.test(section)) return section.replace(/^(the )?(aftermath|consequences) of /i, "What followed ");
  const topic = first.match(/^(?:The |An? )?(.{3,40}?) (is|are) /);
  const asked = topic && topic[1].toLowerCase() === section.toLowerCase() && uncapitalize(topic[1] + " ", article)?.trim();
  // "What is the Mission Extension Vehicle?"
  if (asked && !preposition.test(asked)) return `What ${topic![2]} ${first.match(/^(?:The|An?) /)?.[0].toLowerCase() ?? ""}${asked}?`;
  const { name, are, common, fits, sure, over } = nameInText(title, article);
  if (/^(?:etymology|name|names|naming|terminology|etymology and .+|name and .+)$/i.test(section) && wordCount(title) < 4 && fits) return `Where the ${wordCount(title) > 1 && common ? "term" : "name"} “${common ? name : title}” comes from`;
  const question = fits && sure && title.length <= 34 ? sectionQuestions.find(([pattern]) => pattern.test(section))?.[1](name, are, /\b(?:species|genus|predators?|prey)\b/.test(article), over) : undefined;
  if (question) return question;
  const placed = / \([^()]*\)$/.test(fullTitle) ? undefined : sectionTitle(section, title, article);
  // An editor's own heading, such as "Discovery of insulin", usually says it best.
  const own = !/^(?:Overview|Introduction)$/.test(section) && section.length <= 60 && !normalizedText(title).includes(normalizedText(section));
  const place = placed && titleLength(placed) ? placed : undefined;
  const ownValue = place ? 2.5 : own && wordCount(section) > 1 && !plainHeading.test(section) ? headingValue(section) - (fitting ? 0 : 1.2) : 0;
  const [phrase] = phraseHooks(sentences, title, article, terms);
  // "Capital city: Size" could sit above any city, so a short line from the passage takes its place.
  const usual = place || section !== "Introduction" && (!fitting || generic.test(section) || plainSection.test(section) || plainHeading.test(section));
  // A good heading of its own stays, unless the passage has something better to tell.
  const kept = !usual && ownValue >= 2.3 && ownValue >= (phrase?.value ?? 0);
  const line = (phrase?.value ?? 0) < 3.4 && ((kept ? shortLine(sentences, terms, title, 1.6) : told) ?? (usual && (phrase?.value ?? 0) < 3 ? shortLine(sentences, terms, title) : undefined));
  if (line && better(line, kept ? "" : phrase?.text ?? "")) return line;
  if (usual && !place && !phrase) { const small = smallTitle(sentences, title); if (small) return small; }
  if (ownValue && ownValue >= (phrase?.value ?? 0)) return place ?? (ownValue < 2.3 && title.length <= 34 && !normalizedText(title).split(" ").some(word => word.length > 4 && normalizedText(section).includes(word)) ? `${title}: ${section}` : section);
  if (phrase) return phrase.text;
  const definition = first.match(/^((?:The |An? )?.{3,40}?) (is|are) (?:an? |the |one of |any |[a-z]+s (?:that|whose|which|defined|used|made|found|of) |[a-z]+ [a-z]+s (?:that|whose|which|defined|used|made|found|of) )/);
  const defined = definition && normalizedText(definition[1]).includes(normalizedText(title)) && uncapitalize(definition[1] + " ", article)?.trim();
  if (defined && (wordCount(defined) > 1 || /^\p{Ll}/u.test(defined)) && !preposition.test(defined)) return `What ${definition[2]} ${defined}?`;
  // "Bhutan is a small country in the Himalayas."
  const kind = section === "Introduction" && sentences.map(line => line.replace(/^([^,]{3,40}), [^,]{3,60}, (?=(?:is|are|was|were) )/, "$1 ")).map((line, at, all) => isAbout(line, at, all, title) && line.match(/ (?:is|are|was|were) ((?:an? |the |one of the )(?:[^\s,;:.()"]+ ){1,8}?[^\s,;:.()"]+?)(?=[,;:.]| (?:that|which|who|where|when|because|and (?:is|was|has|the)|located|known|used|found|made|written|directed|produced|developed|built|designed|published|released|created|set)\b)/)?.[1]).find(text => text && wordCount(text) > 2 && wordCount(text) < 10 && !hedge.test(text) && !linking.test(text.split(" ").at(-1)!));
  if (kind && titleLength(clean(kind))) return clean(kind);
  // "Superfluidity in high-energy physics"
  if (own && /^(?:In|On|At|For|During|As|With|Under) \p{Ll}/u.test(section) && title.length <= 40) return `${title} ${section.charAt(0).toLowerCase()}${section.slice(1)}`;
  if (own) return title.length > 34 ? section : `${title}: ${section}`;
  // 'The word "penguin" was the Celtic word for "great auk".'
  const word = sentences.map(line => line.match(/\b[Tt]he (word|term|name) (?:["“'‘]([^"”'’]{2,30})["”'’]|(\p{Lu}[\p{L}-]+))(?! (?:and|or)\b)/u)).find(Boolean);
  if (word && normalizedText(word[2] ?? word[3]) !== normalizedText(title)) return `The ${word[1]} “${word[2] ?? word[3]}”`;
  // "He was the first president to serve nonconsecutive (not back-to-back) terms."
  const rank = sentences.map((line, at) => isAbout(line, at, sentences, title) && line.replace(shortName, "").match(/ (?:is|was) (?:[\p{L}’']+ )?(the (?:first|only|last|oldest|largest|smallest) [^,;:"]{8,60})\.$/u)?.[1]).find(Boolean);
  if (rank && !hedge.test(rank) && !cutShort.test(rank)) return capitalize(rank);
  return shortLine(sentences, terms, title) ?? shortened(first) ?? smallTitle(sentences, title) ?? title;
}

/** Headings that fit hundreds of articles. */
const generic = /^(?:(?:geologic(?:al)?|natural|human|social|physical|chemical|thermal|mechanical|working|growth|population|urban|public|modern|rural|foreign|recent) )?(?:flora|fauna|plants?|animals?|animals and plants|flora and fauna|wildlife|habitats?|distribution|appearance|anatomy|physiology|reproduction|feeding|diet|lifestyle|life ?cycle|culture|climate(?: change)?|weather|environment|landscape|topography|geography|geology|history|economy|society|people|population|cities|towns|biology|biogeography|biodiversity|organisms|examples?|types?|kinds|forms|modes?|methods?|properties|functions?|functionality|effects?|causes?|consequences|size|scale|rates?|orbit|rotation|orbital motion|orbit and rotation|discovery|exploration|archaeology|moons?|surface|atmosphere|interior|composition|magnetosphere|rings|formation|namesake|potential for life|technology|operations?|organi[sz]ation|membership|leadership|politics|government|legislation|military|warfare|trade|industry|agriculture|tourism|transport(?:ation)?|education|religion|language|sports?|music|art|literature|architecture|cuisine|food|health|career|life|death|childhood|adulthood|youth|family|beliefs|views|works?|writings?|legacy|reception|awards|release|development|production|filming|casting|cast|characters|themes|marketing|season summary|rise|decline|collapse|aftermath|response|prevention|treatment|issues|problems|challenges|benefits|disadvantages|advantages|criticism|controversy|usage|uses|applications?|materials?|equipment|performance|results?|participants|schedule|format|rules|structure|orbit and rotation|size and distance|presidency|(?:surface |key |main |general )?(?:characteristics|features)|(?:people|society|sound|oil|sugar|food|art|literature) and (?:culture|music|energy|drink|society)|in the future|other .+|stay safe|(?:north |south |east |west |central )?(?:america|asia|africa|europe|india)|united (?:states|kingdom)|seat of government|systems of government|political parties(?: and elections)?|population by .+|small states|rise to fame|film adaptation|natural resources|media appearances|memorials(?: and honors)?|honors|first exile|president years|on medicine|observational evidence|middle reaches|sequel film)$/i;

/** The most telling short sentence of a passage. A clause may lose its aside, but the title never claims more than the card does. */
function shortLine(sentences: readonly string[], subject: string[], title: string, least = -.5) {
  let best: { text: string; value: number } | undefined;
  const surname = title.match(/ (\p{Lu}[\p{L}’'-]{2,})$/u)?.[1];
  for (const [at, line] of sentences.entries()) {
    // "He attended Dickinson College" is about Buchanan when every line before it is.
    const sentence = surname && isAbout(line, at, sentences, title) ? line.replace(/^(?:He|She) /, surname + " ") : line;
    const whole = sentence.replace(/\.$/, "").replace(/^(?:But|Still|Also|However|For example|Today|In fact|Instead|Later|Then|As a result|Yet|Even so|Despite this|Meanwhile|Eventually|Soon|So(?! (?:many|much|few|far|long|that)\b)|And),? (?=[\p{L}\d])/u, "").replace(/^(?:From|In|At|On|With|After|By) (?:this|these|that) [^,]{3,30}, /, "");
    // "Fossils have been found in Morocco, Poland, China and the USA" is still true of Morocco alone.
    const listed = whole.match(/^([^,]{12,64}?\b(?:in|from|to|include|includes) [^,]+), [^,]+(?:, [^,]+)*,? and [^,]+$/)?.[1];
    // "Mars has two small moons, Phobos and Deimos, ..."
    const clause = whole.match(/^([^,]{12,72}), (?=\p{Lu}|which |who |where |but |(?:reaching|having|making|covering|giving|killing|leaving|creating|causing|becoming|forming|producing|bringing|allowing|helping|including|measuring|stretching|rising|growing|spreading|ending|beginning|starting|showing|leading|turning|sending|forcing|destroying|losing|winning|earning|selling|carrying|marking|adding|ranging|averaging) |and (?:it|they|he|she|the|its|their) )/u)?.[1]
      ?? whole.match(/^([^,]{12,64}?) and (?=(?:it|they|he|she|new ones|others|some|many|most) )/)?.[1];
    for (const cut of new Set([whole, listed ?? "", clause && !/\b(?:that|which|who|if|when)\b|^(?:\S+(?:ed|ing)|Born)\b/.test(clause) ? clause : ""])) {
      if (cut !== whole && (!cut || cutShort.test(cut) || splitsPlace(whole, cut) || /\b(?:between|both|not|n't|only|by|of|divided|split|consists?|combin\w+)\b/.test(cut) || hedge.test(cut) || condition.test(dropped(whole, cut)) || undone.test(dropped(whole, cut)) || /\b(?:when|whenever|once|though|although|despite)\b/.test(dropped(whole, cut)))) continue;
      const undated = cut.replace(/ (?:(?:more|less) than |about |around |over |nearly |almost )?[\d,.]+ (?:million |billion )?years ago$/, "");
      // "Mammoths lived here until 10,000 years ago" needs its date.
      const text = /n't\b|\b(?:not|no|never|only|still)\b|\b(?:until|since|before|from|by|between|than|as|for)$/.test(undated) ? cut : undated, words = wordCount(text);
      // "Polk kept his promise" says whose promise it was.
      const own = (surname && text.match(new RegExp(`^(?:President |\\p{Lu}[\\p{L}.]* )*${escaped(surname)} `, "u")) ? text.replace(/\b(?:his|her) (?!(?:with|as|in|on|at|to|for|from|by|and|that|when|while|after|before|until|because)\b)/g, "") : text).replace(hedge, "").replace(/^It takes (?=.* to (?:travel|reach|get|cross|fly|walk|drive|climb)\b.* )/i, "");
      // "The city was in Achaea" leaves the reader asking which city.
      if (/\bnot only\b|\bnext\b| did (?!not\b)[a-z]+ |^The (?:following|previous) |\b(?:only|over|about|just|received|won|got|had|has) \d[\d,]*$|^The (?:largest|smallest|main|second|third|fourth|other|remaining|northern|southern|eastern|western) \p{Ll}+ (?!of |in |on |to |that )|\b(?:different|similar|lower|higher|larger|smaller|better|worse|later|earlier)$|\b(?:one|two|three|four|five|six|many|few|so|dozens|hundreds|thousands|millions)$/u.test(text) || /^The (?:city|town|country|state|island|river|region|area|war|king|queen|government|idea|company|team|group|event) (?!of |in |on |that |to )/.test(text) && !subject.some(term => text.toLowerCase().includes(term.slice(0, 5)))) continue;
      if (words < 4 || words > 12 || text.length > 72 || /^In [^,]*(?:\d{4}|century)[^,]*, |^Over time, /.test(text) || /["“”()\[\]:;?]|, (?:he|she|they|it|said)\b/.test(text) || pronoun.test(own) || vague.test(cut === whole || cut === clause ? own.replace(/\b(?:first|only|most|least|[a-z]{3,}est)\b/g, "") : own) || dullStart.test(capitalize(text)) || !mainVerb.test(text) && !past.test(text) || linking.test(text.split(" ").at(-1)!) || unexplained(text, subject)) continue;
      if (/^(?:For example|But|However|Still|Yet)/.test(sentence) && /\bnot\b|n't\b/.test(text)) continue;
      const value = sentenceInterest(text + ".", subject) + (/\p{Lu}|\d/u.test(text.slice(1)) ? .5 : 0) + Math.min(at, 2) * .4 - Math.max(0, words - 8) * .3 + (words < 7 ? .6 : 0);
      if (!best || value > best.value) best = { text: capitalize(text), value };
    }
  }
  return best && best.value > least ? best.text : undefined;
}
const dullStart = /^The (?:first|second|last|other|latter|former),|^The (?:most|least) [a-z]+ (?:is|are|was|were)\b|^(?:So|There|Here|One|Some|Others?|Another|Such|Both|Each|Many|Most|Several|Few|An example|Examples?|Similar|What|How|While|When|If|As(?! an? )|After|Before|Although|Because|With|Without|Despite|In (?:addition|contrast|particular|general|turn|other words))\b/;

/** "Dust rings", when nothing else in the passage stands out. */
function smallTitle(sentences: readonly string[], title: string) {
  // Only a plural is sure to be a thing: "a positive light" and "the best written" say nothing alone.
  const own = normalizedText(title);
  for (const [, phrase] of sentences.join(" ").matchAll(new RegExp(`\\b(?:the|an?|several|many|some|of|by|with|and|its|their|these|into|from|in|on|at|for|as|to|through|had|has|have|includes?|provides?|laid) ((?:[a-z][a-z-]{2,} )?[a-z][a-z-]{2,} [a-z-]{3,}[^siu]s)${nounEnd}`, "g"))) {
    const first = phrase.split(" ")[0], last = phrase.split(" ").at(-1)!;
    if (!phrase.split(" ").some(word => linking.test(word) || notName.test(capitalize(word)) || /^(?:used|given|found|made|called|based|been|being|no|any|just|half|roughly|either|neither|cut|put|held|kept|possible|available|special|little|certain|surviving|contact|positive|longer|better|best|worst|[a-z]{3,}est|permits|figures|attracts|allows|makes|gives|causes|seasonal|relevant|general|individual|numerous|modern|total|own)$/.test(word)) && !dullPhrase.test(phrase) && !dullNoun.test(last) && !linking.test(first) && !linking.test(last) && !/(?:ly|ed|[^s]ing)$/.test(last) && !/ly$/.test(first) && !hasLoneVerb(phrase) && !own.includes(normalizedText(last)) && !pronoun.test(phrase)) return capitalize(phrase);
  }
}

/** A long section wanders. Its heading suits the paragraph right after it, or one that uses the same words. */
function fitsPassage(section: string, sentences: readonly string[], title: string, article: string) {
  const stems = (text: string) => normalizedText(text).split(" ").filter(word => word.length > 3 && !/^(?:what|when|where|which|does|from|with|that|this|into|about|come|have|early|later)$/.test(word)).map(word => word.slice(0, 5));
  const own = stems(title), passage = new Set(stems(sentences.join(" ")));
  const asks = section.endsWith("?") ? section.toLowerCase().match(/[\p{L}]{3,}/gu)!.filter(word => !/^(?:what|when|where|which|who|why|how|does|did|are|was|were|the|and|our|for|you|can|has|have|from|with)$/.test(word)).map(word => word.slice(0, 5)) : [];
  // A question must be the one that the passage answers.
  const words = normalizedText(sentences.join(" ")).split(" "), more = asks.filter(stem => !own.includes(stem));
  const answered = (stems: string[]) => stems.filter(stem => words.some(word => word.startsWith(stem) || word.length > 3 && stem.startsWith(word))).length, named = answered(asks);
  if (asks.length && (!named || [...section.matchAll(/(?<=[a-z] )\p{Lu}[\p{Ll}]{2,}/gu)].some(([name]) => !title.includes(name) && !/^\p{Lu}.* \p{Lu}.* \p{Lu}/u.test(section.slice(0, -1)) && !sentences.join(" ").includes(name)))) return false;
  if (asks.length ? named > asks.length / 2 || more.length && answered(more) > more.length / 2 : stems(section).some(stem => !own.includes(stem) && passage.has(stem))) return true;
  const start = article.match(new RegExp(`^=+ *${escaped(section)} *=+\\n+(.+)`, "m"))?.[1];
  if (!start) return true;
  const opening = stems(sentences[0] ?? ""), nearby = new Set(stems(start));
  return opening.filter(stem => nearby.has(stem)).length >= opening.length * .7;
}

/** "Barons' Crusade" and "Discovery of insulin" are good titles. "Growth rates" needs help from the passage. */
const headingValue = (section: string) => 2.3 + (wordCount(section) > 2 ? .7 : 0) + (/ \p{Lu}/u.test(section) ? .7 : 0)
  - (/^Other\b|\b(?:properties|rates?|subdivisions?|types?|aspects?|issues|factors|history|career|studies|preparations|change|reactions|products?|activit(?:y|ies)|development|requirements|examples|culture and sport|teams?|classification|considerations|methods|elements|groups|systems?)$/i.test(section) ? 1 : 0);
/** Headings that many articles share. */
const plainHeading = /^(?:(?:scale|size|orbit|discovery|surface|structure|formation|presidential facts) and .+|(?:early|later|personal|private|public|modern|recent|ancient|general|other|further|current|final) (?:life|years|career|history|times?|developments?|uses?|works?|events?|information|period|days|era)(?: and .+)?|(?:life|history|career|background|origins?|description|legacy|impact|reception|characteristics|features|behaviou?r|ecology|taxonomy|structure|design|style|influences?|significance|production|development|plot|analysis|themes|cast|usage|etymology|name) and .+|in (?:popular culture|culture|fiction|media|film|literature|mythology|art|music|religion)|popular culture|critical (?:reception|response)|first .+ season|see also|\d.*)$/i;

/** A short opening sentence, without an aside at its end, for the rare passage that offers nothing else. */
function shortened(sentence: string) {
  const whole = sentence.replace(/\.$/, ""), text = whole.replace(/, (?:which|who|with|including|such as) [^,]*$/, "");
  return wordCount(text) >= 3 && wordCount(text) <= 12 && text.length <= 80 && !/["“”]/.test(text) && !changesClaim(whole.slice(text.length)) && mainVerb.test(text) ? text : undefined;
}
