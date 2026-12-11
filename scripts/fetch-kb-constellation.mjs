import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const endpoint = "https://data.bibliotheken.nl/sparql";
const graph = "http://data.bibliotheken.nl/nbt";
const pauseMs = 2000;
const issued = "http://purl.org/dc/terms/issued";
const isbnProp = "http://schema.org/isbn";
const authorProp = "http://schema.org/author";
const aboutProp = "http://schema.org/about";
const nameProp = "http://schema.org/name";
const labelProp = "http://www.w3.org/2000/01/rdf-schema#label";
const startDate = "http://schema.org/startDate";
const prefLabel = "http://www.w3.org/2004/02/skos/core#prefLabel";
const descriptionProps = new Set([
  "http://schema.org/description",
  "http://purl.org/dc/terms/description",
  "http://purl.org/dc/terms/abstract",
]);

const groups = [
  { theme: "literature", id: "fiction", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), ": roman") || CONTAINS(LCASE(STR(?title)), " een roman") || CONTAINS(LCASE(STR(?title)), "roman van ")', reject: /geschiedenis|woordenboek|kritiek|onderzoek|essay|pragmatiek|literaire|^over\b|eerste roman van/i },
  { theme: "literature", id: "poetry", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "gedichten") || CONTAINS(LCASE(STR(?title)), "poëzie") || CONTAINS(LCASE(STR(?title)), "poezie")', reject: /geschiedenis|woordenboek/i },
  { theme: "literature", id: "world", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "wereldliteratuur")', reject: /woordenboek|taalkunde|grammatica/i },
  { theme: "culture", id: "traditions", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "folklore") || CONTAINS(LCASE(STR(?title)), "volksverhaal") || CONTAINS(LCASE(STR(?title)), "volksgebruik")', reject: /woordenboek/i },
  { theme: "culture", id: "society", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "samenleving")', reject: /woordenboek|geschiedenis van de techniek/i },
  { theme: "culture", id: "heritage", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "erfgoed") || CONTAINS(LCASE(STR(?title)), "cultuurgeschiedenis")', reject: /woordenboek/i },
  { theme: "art", id: "visual", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "schilderkunst") || CONTAINS(LCASE(STR(?title)), "beeldende kunst")', reject: /woordenboek/i },
  { theme: "art", id: "graphic", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "grafische vormgeving") || CONTAINS(LCASE(STR(?title)), "grafisch ontwerp")', reject: /woordenboek/i },
  { theme: "art", id: "architecture", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "architectuur") || CONTAINS(LCASE(STR(?title)), "bouwkunst")', reject: /woordenboek/i },
  { theme: "music", id: "instruments", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "muziekinstrument")', reject: /woordenboek/i },
  { theme: "music", id: "history", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "muziekgeschiedenis") || CONTAINS(LCASE(STR(?title)), "geschiedenis van de muziek") || CONTAINS(LCASE(STR(?title)), "geschiedenis van de westerse muziek") || CONTAINS(LCASE(STR(?title)), "geschiedenis van de popmuziek") || (CONTAINS(LCASE(STR(?title)), "geschiedenis") && CONTAINS(LCASE(STR(?title)), "muziek"))', reject: /woordenboek|spanje|veelzijdig beeld/i },
  { theme: "music", id: "theory", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "muziektheorie") || CONTAINS(LCASE(STR(?title)), "harmonieleer") || CONTAINS(LCASE(STR(?title)), "muziekleer")', reject: /woordenboek/i },
  { theme: "science", id: "physics", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "natuurkunde")', reject: /geschiedenis|woordenboek|afstemming|redevoering|leerdicht|beginselen der natuurkunde/i },
  { theme: "science", id: "astronomy", want: 6, filter: 'CONTAINS(LCASE(STR(?title)), "sterrenkunde") || REGEX(LCASE(STR(?title)), "(^|[^a-z])astronomie")', reject: /woordenboek|gastronomie|romagna/i },
];

let lastRequest = 0;

function literal(binding) {
  return binding ? String(binding.value).replace(/\s+/g, " ").trim() : "";
}

function yearOf(value) {
  const match = String(value || "").match(/\d{4}/);
  if (!match) return null;
  const year = Number(match[0]);
  if (year < 1500 || year > 2026) return null;
  return year;
}

function iriList(uris) {
  return uris.map((uri) => `<${uri}>`).join(" ");
}

function chunks(list, size) {
  const groupsOf = [];
  for (let index = 0; index < list.length; index += size) groupsOf.push(list.slice(index, index + size));
  return groupsOf;
}

async function sparql(query) {
  const wait = pauseMs - (Date.now() - lastRequest);
  if (lastRequest && wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Accept: "application/sparql-results+json",
      "Content-Type": "application/sparql-query",
      "User-Agent": "SearchlessLibrary/0.1 (KB constellation metadata)",
    },
    body: query,
    signal: AbortSignal.timeout(40000),
  });
  const text = await response.text();
  if (!response.ok || text.startsWith("<")) throw new Error(`KB SPARQL ${response.status}: ${text.slice(0, 240)}`);
  return JSON.parse(text).results?.bindings ?? [];
}

function preferName(rows) {
  const nl = rows.find((row) => row.name["xml:lang"] === "nl");
  const plain = rows.find((row) => !row.name["xml:lang"]);
  return literal((nl || plain || rows[0]).name);
}

async function namesFor(uris, predicate) {
  const names = new Map();
  for (const group of chunks([...new Set(uris)], 40)) {
    if (!group.length) continue;
    const rows = await sparql(`
      SELECT ?thing ?name WHERE {
        VALUES ?thing { ${iriList(group)} }
        ?thing <${predicate}> ?name .
      }
    `);
    const grouped = new Map();
    for (const row of rows) {
      const uri = row.thing.value;
      if (!grouped.has(uri)) grouped.set(uri, []);
      grouped.get(uri).push(row);
    }
    for (const [uri, groupRows] of grouped) names.set(uri, preferName(groupRows));
  }
  return names;
}

async function booksFor(spec, used) {
  const listed = await sparql(`
    SELECT DISTINCT ?book ?title WHERE {
      GRAPH <${graph}> {
        ?book a <http://schema.org/Book> ;
              <${nameProp}> ?title .
        FILTER(${spec.filter})
      }
    }
    LIMIT 40
  `);
  const candidates = [];
  for (const row of listed) {
    const title = literal(row.title);
    const key = title.toLocaleLowerCase("nl");
    if (!title || spec.reject.test(title) || used.titles.has(key) || used.ids.has(row.book.value)) continue;
    used.titles.add(key);
    used.ids.add(row.book.value);
    candidates.push({ id: row.book.value, title });
    if (candidates.length >= spec.want + 8) break;
  }
  const byBook = new Map(candidates.map((book) => [book.id, { ...book, values: [] }]));
  for (const group of chunks(candidates, 12)) {
    if (!group.length) continue;
    const details = await sparql(`
      SELECT ?book ?p ?o WHERE {
        GRAPH <${graph}> {
          VALUES ?book { ${iriList(group.map((book) => book.id))} }
          { ?book ?p ?o . }
          UNION {
            ?book <http://schema.org/publication> ?pub .
            ?pub <${startDate}> ?o .
            BIND(<${startDate}> AS ?p)
          }
        }
      }
    `);
    for (const row of details) {
      const book = byBook.get(row.book.value);
      if (!book) continue;
      book.values.push({ predicate: row.p.value, value: row.o.value });
    }
  }
  const authorUris = [];
  const subjectUris = [];
  for (const book of byBook.values()) {
    for (const entry of book.values) {
      if (entry.predicate === authorProp) authorUris.push(entry.value);
      if (entry.predicate === aboutProp) subjectUris.push(entry.value);
    }
  }
  const authorNames = await namesFor(authorUris, nameProp);
  const subjectNames = await namesFor(subjectUris, prefLabel);
  const books = candidates.map((candidate) => {
    const values = byBook.get(candidate.id)?.values ?? [];
    const pick = (predicate) => values.filter((entry) => entry.predicate === predicate);
    const year = pick(issued).map((entry) => yearOf(entry.value)).find((value) => value != null)
      ?? pick(startDate).map((entry) => yearOf(entry.value)).find((value) => value != null)
      ?? null;
    const isbns = pick(isbnProp).map((entry) => entry.value).filter(Boolean);
    const isbn = isbns.find((value) => value.replace(/-/g, "").length === 13) || isbns[0] || "";
    const authors = [...new Set(pick(authorProp).map((entry) => authorNames.get(entry.value)).filter(Boolean))];
    const subjects = [...new Set(pick(aboutProp).map((entry) => subjectNames.get(entry.value)).filter(Boolean))];
    const responsibility = pick(labelProp).map((entry) => entry.value).find(Boolean) || "";
    const description = values.map((entry) => (descriptionProps.has(entry.predicate) ? entry.value : "")).find(Boolean) || "";
    const catalogue = {
      source: "Koninklijke Bibliotheek, Nederlandse Bibliografie",
      endpoint,
      id: candidate.id,
      title: candidate.title,
      authors,
      subjects,
    };
    if (responsibility) catalogue.responsibility = responsibility;
    if (description) catalogue.description = description;
    if (isbn) catalogue.isbn = isbn;
    if (year != null) catalogue.year = year;
    return {
      title: candidate.title,
      ...(year != null ? { year } : {}),
      ...(isbn ? { isbn } : {}),
      catalogue,
      score: (year != null ? 4 : 0) + (isbn ? 2 : 0) + (subjects.length ? 1 : 0) + (authors.length ? 1 : 0),
    };
  });
  books.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "nl"));
  return books.slice(0, spec.want).map(({ score, ...book }) => book);
}

function collectUsed(report) {
  const ids = new Set();
  const titles = new Set();
  for (const cluster of Object.values(report.books || {})) {
    for (const book of Object.values(cluster)) {
      if (book.catalogue?.id) ids.add(book.catalogue.id);
      if (book.title) titles.add(String(book.title).toLocaleLowerCase("nl"));
    }
  }
  return { ids, titles };
}

const only = new Set(process.argv.slice(2));
const prior = JSON.parse(await readFile(path.join(root, "src/collection/kb-theme-books.json"), "utf8"));
const planting = await readFile(path.join(root, "src/collection/planting.ts"), "utf8");
const used = collectUsed(prior);
for (const match of planting.matchAll(/http:\/\/data\.bibliotheken\.nl\/id\/nbt\/[a-z0-9]+/g)) used.ids.add(match[0]);

const outputPath = path.join(root, "src/collection/kb-constellation.json");
let themes = {};
if (only.size) {
  try {
    themes = JSON.parse(await readFile(outputPath, "utf8")).themes || {};
  } catch {
    themes = {};
  }
}
const notes = {
  programmes: "The public KB bibliographic endpoint has no library programme calendar, so workshop, event, and exhibition cards stay empty rather than showing invented events.",
  nbc: "NBC+ covers were not requested. They need NBC_AID and NBC_API_KEY, which are not set.",
  descriptions: "A description is stored only when the KB record itself has one.",
};

if (only.size) {
  for (const [theme, cluster] of Object.entries(themes)) {
    for (const [groupId, records] of Object.entries(cluster)) {
      if (only.has(`${theme}/${groupId}`)) continue;
      for (const book of records || []) {
        if (book.catalogue?.id) used.ids.add(book.catalogue.id);
        if (book.title) used.titles.add(String(book.title).toLocaleLowerCase("nl"));
      }
    }
  }
}

for (const spec of groups) {
  if (only.size && !only.has(`${spec.theme}/${spec.id}`)) continue;
  try {
    const selected = await booksFor(spec, used);
    if (!themes[spec.theme]) themes[spec.theme] = {};
    themes[spec.theme][spec.id] = selected;
    console.log(`${spec.theme}/${spec.id}: ${selected.length}`);
    selected.forEach((book) => console.log(`  ${book.year ?? "no year"}  ${book.isbn || "no isbn"}  ${book.title}`));
  } catch (error) {
    if (!themes[spec.theme]) themes[spec.theme] = {};
    themes[spec.theme][spec.id] = [];
    console.log(`${spec.theme}/${spec.id}: failed ${error.message}`);
  }
  await writeFile(outputPath, `${JSON.stringify({ endpoint, graph, retrieved: new Date().toISOString(), notes, themes }, null, 2)}\n`);
}
