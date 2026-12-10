import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { community } from "../src/collection/community.js";
import { languages } from "../src/collection/languages.js";
import { pictures } from "../src/collection/pictures.js";
import { offerings } from "../src/scrolling/offerings.js";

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

let lastRequest = 0;

function hashString(value) {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return hash >>> 0;
}

function assignContentTypes(items, cluster) {
  const open = [];
  items.forEach((item, index) => {
    if (!item.contentType) open.push(index);
  });
  const assigned = items.map((item) => ({ ...item }));
  const count = open.length;
  if (!count) return assigned;
  let books = Math.round(count * 0.75);
  let workshops = Math.round(count * 0.1);
  let events = Math.round(count * 0.1);
  let exhibitions = count - books - workshops - events;
  if (exhibitions < 0) {
    books += exhibitions;
    exhibitions = 0;
  }
  if (count >= 8 && workshops < 1) {
    workshops = 1;
    books -= 1;
  }
  if (count >= 8 && events < 1) {
    events = 1;
    books -= 1;
  }
  if (count >= 8 && exhibitions < 1) {
    exhibitions = 1;
    books -= 1;
  }
  const seed = hashString(cluster);
  const order = [...open];
  order.sort((a, b) => (hashString(items[a].id) ^ seed) - (hashString(items[b].id) ^ seed));
  const types = [
    ...Array(Math.max(books, 0)).fill("book"),
    ...Array(Math.max(workshops, 0)).fill("workshop"),
    ...Array(Math.max(events, 0)).fill("event"),
    ...Array(Math.max(exhibitions, 0)).fill("exhibition"),
  ];
  order.forEach((index, rank) => {
    assigned[index].contentType = types[rank];
  });
  return assigned;
}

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
  const groups = [];
  for (let index = 0; index < list.length; index += size) groups.push(list.slice(index, index + size));
  return groups;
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
      "User-Agent": "SearchlessLibrary/0.1 (KB theme-cluster metadata)",
    },
    body: query,
  });
  const text = await response.text();
  if (!response.ok || text.startsWith("<")) {
    throw new Error(`KB SPARQL ${response.status}: ${text.slice(0, 280)}`);
  }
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

async function booksFor(filter, wanted) {
  const listed = await sparql(`
    SELECT DISTINCT ?book ?title WHERE {
      GRAPH <${graph}> {
        ?book a <http://schema.org/Book> ;
              <${nameProp}> ?title .
        FILTER(${filter})
      }
    }
    LIMIT ${wanted + 30}
  `);
  const candidates = [];
  const seenTitles = new Set();
  for (const row of listed) {
    const title = literal(row.title);
    const key = title.toLocaleLowerCase("nl");
    if (!title || seenTitles.has(key)) continue;
    seenTitles.add(key);
    candidates.push({ id: row.book.value, title });
  }
  const byBook = new Map(candidates.map((book) => [book.id, { ...book, values: [] }]));
  for (const group of chunks(candidates, 12)) {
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
    const catalogue = {
      source: "Koninklijke Bibliotheek, Nederlandse Bibliografie",
      endpoint,
      id: candidate.id,
      title: candidate.title,
      authors,
      subjects,
    };
    if (responsibility) catalogue.responsibility = responsibility;
    if (isbn) catalogue.isbn = isbn;
    if (year != null) catalogue.year = year;
    return {
      title: candidate.title,
      isbn,
      year,
      catalogue,
      score: (year != null ? 4 : 0) + (isbn ? 2 : 0) + (subjects.length ? 1 : 0),
      missing: [
        year == null ? "year" : null,
        isbn ? null : "isbn",
        authors.length ? null : "author",
        subjects.length ? null : "subjects",
      ].filter(Boolean),
    };
  });
  books.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "nl"));
  return books.slice(0, wanted);
}

const selectedClusters = new Set(process.argv.slice(2));
const languageItems = languages.filter((item) => item.id !== "lang-10" && item.id !== "lang-13");
const communityItems = community.filter((item) => !/uscis|funeral|army|navy|nsa |soldier|rifle|weapon|police|garrison|military/i.test(item.title));
const clusters = [
  {
    name: "technology",
    items: offerings,
    filter: 'CONTAINS(LCASE(STR(?title)), "programmeren") || CONTAINS(LCASE(STR(?title)), "informatica")',
  },
  {
    name: "languages",
    items: languageItems,
    filter: '(CONTAINS(LCASE(STR(?title)), "woordenboek") && !CONTAINS(LCASE(STR(?title)), "antwoordenboek")) || CONTAINS(LCASE(STR(?title)), "taalcursus") || CONTAINS(LCASE(STR(?title)), "grammatica")',
  },
  {
    name: "history",
    items: pictures,
    filter: 'CONTAINS(LCASE(STR(?title)), "geschiedenis")',
  },
  {
    name: "community",
    items: communityItems,
    filter: 'CONTAINS(LCASE(STR(?title)), "samenleving") || CONTAINS(LCASE(STR(?title)), "vrijwilliger")',
  },
];

const reportFile = path.join(root, "src/collection/kb-theme-books.json");
let prior = { types: {}, books: {}, gaps: [], missing: [] };
if (selectedClusters.size) {
  prior = JSON.parse(await readFile(reportFile, "utf8"));
}
const types = { ...prior.types };
const books = { ...prior.books };
const gaps = (prior.gaps || []).filter((gap) => !selectedClusters.has(gap.cluster));
const missing = (prior.missing || []).filter((item) => !selectedClusters.has(item.cluster));
for (const cluster of clusters) {
  if (selectedClusters.size && !selectedClusters.has(cluster.name)) continue;
  const typed = assignContentTypes(cluster.items, cluster.name);
  types[cluster.name] = Object.fromEntries(typed.map((item) => [item.id, item.contentType]));
  const slots = typed.filter((item) => item.contentType === "book").map((item) => item.id);
  const selected = await booksFor(cluster.filter, slots.length);
  books[cluster.name] = {};
  slots.forEach((id, index) => {
    const book = selected[index];
    if (!book) {
      gaps.push({ cluster: cluster.name, id });
      return;
    }
    books[cluster.name][id] = {
      title: book.title,
      ...(book.year != null ? { year: book.year } : {}),
      ...(book.isbn ? { isbn: book.isbn } : {}),
      catalogue: book.catalogue,
    };
    if (book.missing.length) missing.push({ cluster: cluster.name, id, title: book.title, missing: book.missing });
    console.log(`${cluster.name} ${id}  ${book.year ?? "no year"}  ${book.isbn || "no isbn"}  ${book.title}`);
  });
  console.log(`${cluster.name}: ${Object.keys(books[cluster.name]).length} of ${slots.length} book slots`);
}

const report = {
  endpoint,
  graph,
  retrieved: new Date().toISOString(),
  covers: "Existing slot images were kept. The public KB records contain no cover field. Open Library had no cover for the earlier Dutch gardening ISBNs. Google Books rejected unauthenticated calls because the anonymous daily quota is 0. NBC+/Leibniz covers need a KB API key, which this retrieval does not use.",
  types,
  books,
  gaps,
  missing,
};
await writeFile(path.join(root, "src/collection/kb-theme-books.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`Gaps: ${gaps.length}. Records with a missing field: ${missing.length}.`);
