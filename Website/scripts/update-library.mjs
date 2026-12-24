// Saves articles from VOA Learning English and NASA Science for cards made without
// Gemini. Both write in plain English, and the U.S. government puts their text in the
// public domain. VOA stopped publishing in 2025 and its site can't be read from another
// website, so the website and the Mac app carry a cleaned copy of each article.
//
// `library-topics.json` lists the articles, picked by hand, with the topics they cover.
// Run `npm run update:library` to download them again, then `npm run generate:native`.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const topics = JSON.parse(readFileSync(new URL("library-topics.json", import.meta.url), "utf8"));
const folder = new URL("../public/library/", import.meta.url);
// A folder of pages downloaded earlier saves asking the websites for them again.
const saved = process.env.LIBRARY_PAGES;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function download(url, name) {
  if (saved && existsSync(`${saved}/${name}`)) return readFileSync(`${saved}/${name}`, "utf8");
  const response = await fetch(url, { headers: { "user-agent": "LearnedMedia/1.0 (knowledge-feed)" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  const text = await response.text();
  if (saved) writeFileSync(`${saved}/${name}`, text);
  await pause(500);
  return text;
}

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’" };
const decode = text => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, decimal, hex, name) =>
  decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : entities[name] ?? whole);
const plain = html => decode(html.replace(/<[^>]+>/g, "")).replace(/[\u200b\u00ad\ufeff]/g, "").replace(/\s+/g, " ").trim();
const heading = text => `== ${text.replace(/=/g, "").replace(/^\d+[.)] |^(?:Wait, so|So) (?=wh|how)/i, "").replace(/^[a-z]/, letter => letter.toUpperCase()).replace(/[.:]+$/, "")} ==`;

/** Lines about the program, its staff or the page itself. */
const aboutTheProgram = /No media source|to (?:your )?clipboard|^(?:Share|Print|Follow us|Comments|Related|Hello|Welcome)\b|^(?:And )?(?:I['’]m|I am) \p{Lu}|Learning English|\bVOA\b|Voice of America|\b(?:wrote|adapted|reported|narrated|produced|edited) (?:this|the|it|our) ?(?:story|report|program|article|by|for)|\b(?:was|were) the (?:editors?|producers?|narrators?|writers?)|^Editor|\bquiz\b|Words in This|\b(?:listen|video|photos?|download|Facebook|join us|click)\b|(?:next|last|this) (?:week|month|year|program|story|time)|\b(?:our|this) (?:story|series|program|report|journey|national park)|^\W*$/iu;
/** Anything that was only true on the day it was written, and wording that needs a speaker. */
const passing = /\b(?:[Rr]ecent(?:ly)?|[Cc]urrent(?:ly)?|[Nn]owadays|these days|today['’]s|[Aa]s of|[Ss]o far|(?<!what is )now|Now|upcoming|will (?:be|soon|turn|open|mark|celebrate)|(?:a|one|two|three|several|a few) (?:years?|months?|weeks?) ago|\d{1,2} years ago|coronavirus|(?:told|tells) (?:us|me|reporters))\b|\b(?:Trump|Biden|COVID|[Ww]e|us|[Yy]ours?|[Yy]ou|I)\b(?!\.)/;
/** What an expert or a visitor told the reporter, rather than what happened. */
const interview = /\b(?:\p{Lu}[\p{L}’'.-]+|[Hh]e|[Ss]he|(?:historian|professor|expert|ranger|scientist|researcher|author|writer|visitor|official|critic|teacher|lawyer)s?) (?:also |now )?(?:says?|explains?|adds?|notes?|argues?|points? out|tells?|remembers?|agrees?|thinks?|hopes?|describes?|calls?|writes?|suggests?)\b|\bis (?:also )?an? (?:[\w-]+ ){0,4}(?:reporter|professor|historian|scholar|expert|lawyer|teacher|student|author|curator|director|ranger|spokes\w+|visitor)\b|\b(?:wrote the book|visited the (?:national )?park with|had just tried)\b/u;
const agency = /\b(?:Associated Press|Reuters|Agence France|AFP)\b/;

function voa(page) {
  const from = page.indexOf('id="article-content"');
  if (from < 0) return;
  const rest = page.slice(from), stop = rest.search(/id="comments"|<div class="link-function|Most Viewed|<h\d[^>]*>\s*Related|_{8,}|Words in This Story/i);
  const html = (stop > 0 ? rest.slice(0, stop) : rest).replace(/<(script|style|figure|figcaption|table|ul)\b.*?<\/\1>/gs, " ").replace(/<div class="(?:media-pholder|wsw__embed|c-mmp).*?<\/div>/gs, " ");
  const whole = plain(html);
  // Stories from news agencies stay under copyright. Older radio scripts spell out every year.
  if (agency.test(whole.slice(-1500)) || /\b(?:sixteen|seventeen|eighteen|nineteen)[ -](?:hundreds?|oh|ten|eleven|twelve|\w+teen|\w+ty)\b/i.test(whole)) return;
  const lines = [];
  for (const part of html.split(/(?=<h[2-5]\b)|<\/h[2-5]>|<\/?(?:p|div)\b[^>]*>|<br\s*\/?>/)) {
    const text = plain(part), tag = part.match(/^<h[2-5]\b/) ? "h" : "p", bold = plain(part.replace(/<(strong|b)\b.*?<\/\1>/gs, "")) === "";
    if (!text || aboutTheProgram.test(text)) continue;
    // Many section titles are ordinary short paragraphs without a period.
    if (text.length < 70 && (tag !== "p" || bold || /^\p{Lu}[^.!?:"“”]+$/u.test(text) && text.split(" ").length > 1)) lines.push(heading(text));
    else lines.push(text);
  }
  return lines;
}
function nasa(html) {
  const lines = [];
  for (const [, tag, body] of html.replace(/<(script|style|figure|figcaption|table|ul|button|nav)\b.*?<\/\1>/gs, " ").matchAll(/<(p|h[1-6])\b[^>]*>(.*?)<\/\1>/gs)) {
    const text = plain(body);
    if (tag !== "p" && /^(?:Discover More|Explore|Related|Keep Exploring|.* (?:News|Resources|Stories|Missions)$)/i.test(text)) break;
    if (tag !== "p") lines.push(heading(text));
    else if (/[.!?]["”)]?$/.test(text)) lines.push(text);
  }
  return lines;
}

/** Paragraphs without passing remarks, under the headings that still have text. */
function clean(lines) {
  const kept = [];
  let started = false, joins = false;
  for (const line of lines) {
    if (line.startsWith("== ")) {
      if (kept.at(-1)?.startsWith("== ")) kept.pop();
      // The article's own title and labels such as "Transcript" are not sections.
      if (started && !/^== (?:Introduction|Overview|Text|Transcript|Quick Facts|Pop-?out|Embed|\d+ things|.*Catalog)\b/i.test(line)) kept.push(line);
      joins = false;
      continue;
    }
    const good = [];
    let whole = true;
    for (const sentence of line.match(/.+?[.!?]+["”’)]*(?=\s+["“‘(]?[\p{Lu}\d]|$)\s*|.+$/gsu) ?? []) {
      if (!passing.test(sentence.replace(/["“][^"”]*["”]/g, "")) && !aboutTheProgram.test(sentence.trim()) && !interview.test(sentence)) { good.push(sentence); continue; }
      // What follows a dropped sentence may lean on it, so the paragraph ends there.
      whole = false;
      if (good.length) break;
    }
    const text = good.join("").trim(), last = kept.at(-1);
    if (text.split(" ").length < 4 || /^["“'‘]/.test(text)) { joins = false; continue; }
    // VOA gives almost every sentence its own paragraph. A card needs a few that belong together.
    if (joins && !last.startsWith("== ") && last.split(" ").length < 60) kept[kept.length - 1] = last + " " + text;
    else kept.push(text);
    joins = whole;
    started = true;
  }
  if (kept.at(-1)?.startsWith("== ")) kept.pop();
  return kept.join("\n");
}

const nasaPages = new Map(), articles = [], skipped = [];
for (const slug of new Set(topics.map(topic => topic.url).filter(url => url.startsWith("https://science.nasa.gov/")).map(url => url.split("/").at(-2)))) {
  const found = JSON.parse(await download(`https://science.nasa.gov/wp-json/wp/v2/topic?slug=${slug}&per_page=100&_fields=link,title,content`, `nasa-${slug}.json`));
  for (const page of found) nasaPages.set(page.link, page);
}
for (const { url, topics: names } of topics) {
  const id = url.match(/\/(\d+)\.html$/)?.[1] ?? url.replace(/^https:\/\/[^/]+\/|\/$/g, "").replace(/\//g, "-");
  const page = url.startsWith("https://science.nasa.gov/") ? nasaPages.get(url) : await download(url, `${id}.html`);
  const lines = !page ? undefined : typeof page === "string" ? voa(page) : nasa(page.content.rendered);
  const text = lines && clean(lines);
  if (!text || text.length < 1200) skipped.push(`${url} (${text?.length ?? "no text"})`);
  else articles.push({ id, url, topics: names, text });
}
if (articles.length < 200) throw new Error(`Only ${articles.length} articles could be read, so the saved copies were left alone.`);
mkdirSync(folder, { recursive: true });
for (const file of readdirSync(folder)) if (/^[\w-]+\.txt$/.test(file)) rmSync(new URL(file, folder));
for (const article of articles) writeFileSync(new URL(`${article.id}.txt`, folder), article.text + "\n");
// One line for each article keeps an update easy to review.
writeFileSync(new URL("index.json", folder), `[\n${articles.map(({ id, url, topics: names }) => JSON.stringify({ id, url, topics: names })).join(",\n")}\n]\n`);
console.log(`Saved ${articles.length} articles, ${Math.round(articles.reduce((sum, article) => sum + article.text.length, 0) / 1024)} KB.`);
if (skipped.length) console.log(`Skipped ${skipped.length}:\n${skipped.join("\n")}`);
