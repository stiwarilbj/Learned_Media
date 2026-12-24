import { normalizedText } from "./fact-quality";
import { articleForTopic } from "./topic-lookup";
import type { CardSources, WikipediaSource } from "./types";
import { loadHealthTopics, loadLibrary, loadLibraryArticle, resolveWikipediaArticle, type WikiSite } from "./wikipedia";

const catalogRoots = new Set(["History", "Science", "Geography", "Entertainment"]);
type ExtraSite = Exclude<WikiSite, "wikipedia"> | "medlineplus" | "library";
type Site = { id: "wikipedia" | ExtraSite; name: string; credit: string; /** Wiki text is free to adapt under CC BY-SA. U.S. government text has no copyright. */ license: "CC BY-SA 4.0" | "Public domain" };

const wikipedia: Site = { id: "wikipedia", name: "Wikipedia", credit: "Wikipedia contributors", license: "CC BY-SA 4.0" };
const extraSites: [prefix: string, Site][] = [
  ["https://simple.wikipedia.org/", { id: "simple", name: "Simple English Wikipedia", credit: "Simple English Wikipedia contributors", license: "CC BY-SA 4.0" }],
  ["https://en.wikivoyage.org/", { id: "wikivoyage", name: "Wikivoyage", credit: "Wikivoyage contributors", license: "CC BY-SA 4.0" }],
  ["https://medlineplus.gov/", { id: "medlineplus", name: "MedlinePlus", credit: "MedlinePlus, National Library of Medicine", license: "Public domain" }],
  ["https://learningenglish.voanews.com/", { id: "library", name: "VOA Learning English", credit: "VOA Learning English", license: "Public domain" }],
  ["https://science.nasa.gov/", { id: "library", name: "NASA Science", credit: "NASA Science", license: "Public domain" }]
];

/** The website a saved source came from. Its address says so, which also covers cards saved before there were several. */
export function sourceSite(source?: Pick<WikipediaSource, "url" | "canonicalUrl">): Site {
  const url = source?.canonicalUrl ?? source?.url ?? "";
  return extraSites.find(([prefix]) => url.startsWith(prefix))?.[1] ?? wikipedia;
}

/** "Tick-Borne Encephalitis (TBE)" and "tick borne encephalitis" are the same topic. So are "Allergies" and "Allergy". */
export function referenceKey(name: string) {
  return normalizedText(name.replace(/\([^)]*\)/g, " ")).replace(/^the /, "").split(" ")
    .map(word => word.length > 4 ? word.replace(/ies$/, "y").replace(/(?<![sui])s$/, "") : word).join(" ");
}

/** Other websites that may cover the topic, closest match first. Each card starts with a different one. */
export function otherSites(path: readonly string[], index: number, sources: CardSources = "all"): ExtraSite[] {
  if (sources === "wikipedia") return [];
  const custom = !catalogRoots.has(path[0]), sites: ExtraSite[] = ["library"];
  if (custom || path.includes("Diseases")) sites.push("medlineplus");
  if (path[0] === "Geography") sites.push("wikivoyage");
  // Simple English articles on diseases often give death counts from decades ago.
  if (!path.includes("Diseases")) sites.push("simple");
  const first = Math.floor(index / 2) % sites.length;
  return [...sites.slice(first), ...sites.slice(0, first)];
}

/** Most of a travel guide is about hotels and buses. Its "Understand" part covers the place itself. */
function aboutThePlace(extract: string) {
  const part = extract.split(/^(?===[^=])/m).find(text => /^== *Understand *==/.test(text));
  return part?.replace(/^== *Understand *==\s*/, "").replace(/^=(==+.*?==+)=$/gm, "$1");
}

async function healthArticle(names: readonly string[]): Promise<WikipediaSource | undefined> {
  const keys = names.map(referenceKey), topic = (await loadHealthTopics()).find(item => keys.some(key => item.names.includes(key)));
  return topic && { title: topic.title, url: topic.url, canonicalUrl: topic.url, extract: topic.extract };
}

/** An article is named after the first of its topics, which says best what it is about. */
const libraryArticle = async (entry?: { id: string; url: string; topics: string[] }): Promise<WikipediaSource | undefined> => {
  const extract = entry && await loadLibraryArticle(entry.id);
  return entry && extract ? { title: entry.topics[0].replace(/ \([^()]*\)$/, ""), url: entry.url, canonicalUrl: entry.url, extract } : undefined;
};

/** A saved article on the topic. Lincoln has several, so each card starts with a different one. */
async function libraryTopic(names: readonly string[], index: number) {
  // "Philadelphia (film)" is not about the city, so the part in parentheses has to match too.
  const exact = (name: string) => referenceKey(name.replace(/[()]/g, " ")), keys = names.map(exact);
  const found = (await loadLibrary()).filter(entry => entry.topics.some(topic => keys.includes(exact(topic))));
  return libraryArticle(found[Math.floor(index / 2) % found.length]);
}

/** Smaller sites redirect missing topics to broad ones, such as "Western Europe" to "Europe" or "Hail" to "Ice pellets". */
function sameSubject(asked: string, title: string) {
  const words = (name: string) => normalizedText(name.replace(/\([^)]*\)/g, " ")).split(" ").filter(word => word.length > 2 && !/^(?:the|and|for|history)$/.test(word));
  const found = words(title);
  return words(asked).every(word => found.some(other => word === other || word.length > 3 && other.startsWith(word.slice(0, Math.max(4, Math.min(6, word.length - 1))))));
}

/** Volunteers write Simple English articles, sometimes in a hurry. Stray spaces, doubled words and missing capitals are a sign to look elsewhere. */
function careless(extract: string) {
  const slips = extract.match(/[a-z] [,.](?=\s)|[a-z]{2}\.[A-Z][a-z]|[a-z],[a-zA-Z]|[a-z]{3}\. [a-z]{3}|\bi\b|\b([a-z]{2,}) \1\b|\b(?:king|queen|president|prince) [A-Z]/g)?.length ?? 0;
  return slips > 1 && slips / extract.length > .0005;
}

async function wikiArticle(site: "simple" | "wikivoyage", title: string, signal?: AbortSignal): Promise<WikipediaSource | undefined> {
  const article = await resolveWikipediaArticle(title, signal, undefined, true, site);
  if (article?.extract && (!sameSubject(title, article.title) || site === "simple" && careless(article.extract))) return;
  const extract = article?.extract && site === "wikivoyage" ? aboutThePlace(article.extract) : article?.extract;
  return article && extract ? { ...article, extract } : undefined;
}

/** One website's article on a topic, or nothing when it has none or can't be reached. */
export function articleFromSite(site: ExtraSite, path: readonly string[], signal?: AbortSignal, index = 0) {
  if (site === "library") return libraryTopic([articleForTopic(path)], index);
  return site === "medlineplus" ? healthArticle([path.at(-1)!, articleForTopic(path)]) : wikiArticle(site, articleForTopic(path), signal);
}

/** The full article behind a card's source, from the website it came from. */
export async function originalArticle(source: WikipediaSource, signal?: AbortSignal, skipCooldown = false): Promise<WikipediaSource | undefined> {
  const { id } = sourceSite(source);
  if (id === "wikipedia") return resolveWikipediaArticle(source.title, signal, undefined, skipCooldown);
  // The address may end with the sentence to highlight.
  if (id === "library") return libraryArticle((await loadLibrary()).find(entry => entry.url === (source.canonicalUrl ?? source.url).split("#")[0]));
  return id === "medlineplus" ? healthArticle([source.title]) : wikiArticle(id, source.title, signal);
}
