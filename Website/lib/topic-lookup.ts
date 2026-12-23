import { normalizedText } from "./fact-quality";
import { mappedTopicArticle, placeArticle, subtopicSubject } from "./topic-articles";
import type { WikipediaSource } from "./types";

// Catalog labels can be generic subtopics or use a different naming convention
// from the article. Keep the subject in the lookup for both generation paths.
export function articleForTopic(path: readonly string[]): string {
  const mapped = mappedTopicArticle(path);
  if (mapped) return mapped;
  const subject = subtopicSubject(path);
  if (subject) return articleForTopic(subject);
  const leaf = path.at(-1)!.trim();
  const parent = path.at(-2);
  const category = path.at(-3);
  if (parent && (category === "Presidents" || category === "Vice Presidents") && /\(\d{4}/.test(parent)) {
    return parent.replace(/\s*\(\d{4}.*$/, "");
  }
  if (category && parent === "Political Institutions and Parties") return placeArticle("Politics", category);
  if (category && parent === "Leaders and Governments" && /Leaders|Governments/.test(leaf)) return placeArticle("Politics", category);
  if (category && parent === "Major Political Events") {
    if (leaf === "Modern Government and Elections") return placeArticle("Politics", category);
    if (/^(State Formation and Constitutional Change|Major Wars and Political Crises|Political Parties and Social Movements|Decolonization and International Relations)$/.test(leaf)) return placeArticle("History", category);
  }
  if (path.includes("U.S. Political History")) {
    if (parent && (category === "Governors" || category === "Local Histories")) return placeArticle("History", parent);
    if (parent && category === "Cabinet" && /^(Institutional History|Secretaries and Leadership|Major Decisions and Controversies)$/.test(leaf)) {
      return parent.startsWith("Secretary") ? "United States " + parent.split(" and Secretary")[0]
        : parent.startsWith("Attorney General") ? "United States Attorney General" : "Cabinet of the United States";
    }
    const congress = leaf.match(/^(\d+(?:st|nd|rd|th)) Congress \(\d{4}/);
    if (congress) return congress[1] + " United States Congress";
    const presidential = leaf.match(/^Presidential Election (\d{4})$/);
    if (presidential) return (presidential[1] === "1789" ? "1788–89" : presidential[1]) + " United States presidential election";
    const general = leaf.match(/^General Election Cycle (\d{4})/);
    if (general) return general[1] + " United States elections";
  }
  // Wikipedia has no "1948–1949" article. The first year alone leads to every one of them.
  return leaf.replace(/^(House|Senate) Election Cycle (\d{4}).*$/i, (_, chamber, year) =>
    year + " United States " + (chamber === "House" ? "House of Representatives" : "Senate") + " elections");
}

// A disambiguation list is not evidence. Only follow a unique title supported by
// the surrounding catalog topic, never an arbitrary first meaning.
export function matchingArticle(source: WikipediaSource, path: readonly string[]) {
  if (!source.extract || !/may (?:also )?refer to:/i.test(source.extract.slice(0, 250))) return;
  const subject = normalizedText(source.title);
  const context = normalizedText(path.slice(-3, -1).join(" ")).split(" ").filter(word => word.length >= 4);
  const matches = source.extract.split("\n").map(line => line.split(/, | — /)[0].trim()).filter(title => {
    if (title.length > 100 || /[|{}<>:]/.test(title)) return false;
    const name = normalizedText(title);
    if (!name.startsWith(subject + " ")) return false;
    const suffix = name.slice(subject.length + 1).split(" ");
    return context.some(word => suffix.includes(word));
  });
  return matches.length === 1 ? matches[0] : undefined;
}
