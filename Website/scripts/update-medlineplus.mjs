// Saves MedlinePlus health topics for cards made without Gemini. The text is in the
// public domain, but browsers can't read it from another website. The website and the
// Mac app carry a copy of the entries that match the topic catalog instead.
//
// Run `npm run update:medlineplus` to download a new copy, then `npm run generate:native`.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
require("node:module")._extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(readFileSync(file, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
const lib = name => require(fileURLToPath(new URL(`../lib/${name}.ts`, import.meta.url)));
const { createCatalogTopics, flattenTopics } = lib("topic-catalog");
const { articleForTopic } = lib("topic-lookup");
const { referenceKey } = lib("card-sources");

// MedlinePlus names many infections differently from the catalog.
const catalogNames = {
  "Respiratory Syncytial Virus Infections": ["Respiratory Syncytial Virus"], "Pneumocystis Infections": ["Pneumocystis Pneumonia"],
  "Hantavirus Infections": ["Hantavirus Pulmonary Syndrome"], "Asbestos": ["Asbestosis"], "Polio and Post-Polio Syndrome": ["Polio", "Post-Polio Syndrome"],
  "HPV": ["Human Papillomavirus Disease"], "Haemophilus Infections": ["Haemophilus Influenzae Disease"], "Salmonella Infections": ["Salmonellosis"],
  "Campylobacter Infections": ["Campylobacteriosis"], "E. coli Infections": ["Escherichia coli Infection"], "Chlamydia Infections": ["Chlamydia"],
  "Giardia Infections": ["Giardiasis"], "Pinworms": ["Pinworm Infection"], "Creutzfeldt-Jakob Disease": ["Variant Creutzfeldt-Jakob Disease"],
  "Bird Flu": ["H5N1 Avian Influenza"], "H1N1 Flu (Swine Flu)": ["Swine Influenza"], "Antibiotic Resistance": ["Antimicrobial Resistance"],
  "Diagnostic Imaging": ["Medical Imaging", "Biomedical Imaging"], "Laboratory Tests": ["Laboratory Testing"], "Neurologic Diseases": ["Neurological Disorders"],
  "Zika Virus": ["Zika Virus Disease"], "West Nile Virus": ["West Nile Virus Disease", "West Nile Fever", "West Nile Neuroinvasive Disease"],
  "Yeast Infections": ["Oral Thrush"], "Germs and Hygiene": ["Hand Hygiene"], "Parasitic Diseases": ["Intestinal Worm Infections"]
};

async function download(url) {
  const response = await fetch(url, { headers: { "user-agent": "LearnedMedia/1.0 (knowledge-feed)" } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.text();
}
const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = text => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, decimal, hex, name) =>
  decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : entities[name] ?? whole);
const plain = html => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

const file = (await download("https://medlineplus.gov/xml.html")).match(/https:\/\/medlineplus\.gov\/xml\/mplus_topics_\d{4}-\d{2}-\d{2}\.xml/g).sort().at(-1);
const xml = await download(file);
const health = flattenTopics(createCatalogTopics()).filter(topic => !topic.children?.length && topic.path.includes("Diseases")).map(topic => topic.path);
const wanted = new Set(health.flatMap(path => [path.at(-1), articleForTopic(path)]).map(referenceKey));
const articles = [];
for (const [, attributes, body] of xml.matchAll(/<health-topic (.*?)>(.*?)<\/health-topic>/gs)) {
  const attribute = name => plain(attributes.match(new RegExp(`\\b${name}="(.*?)"`))?.[1] ?? "");
  if (attribute("language") !== "English") continue;
  const title = attribute("title"), alsoCalled = [...body.matchAll(/<also-called>(.*?)<\/also-called>/g)].map(match => plain(match[1]));
  const names = [...new Set([title, ...alsoCalled, ...catalogNames[title] ?? []].map(referenceKey))].sort();
  if (!names.some(name => wanted.has(name))) continue;
  const lines = [];
  // A list means little without its layout, and the last line, which has its own style, only names the agency.
  const html = decode(body.match(/<full-summary>(.*?)<\/full-summary>/s)?.[1] ?? "").replace(/<(ul|table)\b.*?<\/\1>/gs, "");
  for (const [, tag, extra, text] of html.matchAll(/<(h[2-4]|p)\b([^>]*)>(.*?)<\/\1>/gs)) {
    const words = plain(text);
    if (words && !extra.includes("style")) lines.push(tag === "p" ? words : `== ${words.replace(/=/g, "")} ==`);
  }
  articles.push({ title, url: attribute("url"), names, extract: lines.join("\n") });
}
if (articles.length < 100) throw new Error(`Only ${articles.length} topics matched, so the saved copy was left alone.`);
articles.sort((a, b) => a.title < b.title ? -1 : 1);
// One line for each topic keeps an update easy to review.
const text = `{\n"updated": ${JSON.stringify(file.match(/\d{4}-\d{2}-\d{2}/)[0])},\n"articles": [\n${articles.map(article => JSON.stringify(article)).join(",\n")}\n]\n}\n`;
writeFileSync(new URL("../public/medlineplus.json", import.meta.url), text);
console.log(`Saved ${articles.length} MedlinePlus topics, ${Math.round(text.length / 1024)} KB.`);
