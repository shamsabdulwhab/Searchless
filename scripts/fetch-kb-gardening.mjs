import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planting } from "../src/collection/planting.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const endpoint = "https://data.bibliotheken.nl/sparql";
const graph = "http://data.bibliotheken.nl/nbt";
const pauseMs = 2000;
const wanted = 10;
const slotIds = [
  "plant-01",
  "plant-02",
  "plant-03",
  "plant-04",
  "plant-16",
  "plant-09",
  "plant-10",
  "plant-12",
  "plant-18",
  "plant-05",
];

const issued = "http://purl.org/dc/terms/issued";
const isbnProp = "http://schema.org/isbn";
const authorProp = "http://schema.org/author";
const aboutProp = "http://schema.org/about";
const nameProp = "http://schema.org/name";
const labelProp = "http://www.w3.org/2000/01/rdf-schema#label";
const startDate = "http://schema.org/startDate";
const prefLabel = "http://www.w3.org/2004/02/skos/core#prefLabel";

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

async function sparql(query) {
  const wait = pauseMs - (Date.now() - lastRequest);
  if (lastRequest && wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();
  const url = new URL(endpoint);
  url.searchParams.set("query", query);
  const response = await fetch(url, {
    headers: {
      Accept: "application/sparql-results+json",
      "User-Agent": "SearchlessLibrary/0.1 (KB gardening proof of concept)",
    },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`KB SPARQL ${response.status}: ${text.slice(0, 400)}`);
  }
  const body = await response.json();
  return body.results?.bindings ?? [];
}

function preferName(rows) {
  const nl = rows.find((row) => row.name["xml:lang"] === "nl");
  const plain = rows.find((row) => !row.name["xml:lang"]);
  return literal((nl || plain || rows[0]).name);
}

async function namesFor(uris, predicate) {
  const unique = [...new Set(uris)];
  const names = new Map();
  if (!unique.length) return names;
  const rows = await sparql(`
    SELECT ?thing ?name WHERE {
      VALUES ?thing { ${iriList(unique)} }
      ?thing <${predicate}> ?name .
    }
  `);
  const grouped = new Map();
  for (const row of rows) {
    const uri = row.thing.value;
    if (!grouped.has(uri)) grouped.set(uri, []);
    grouped.get(uri).push(row);
  }
  for (const [uri, group] of grouped) names.set(uri, preferName(group));
  return names;
}

function photoFields(item) {
  return {
    id: item.id,
    src: item.src,
    title: item.imageTitle || item.title,
    artist: item.artist,
    license: item.license,
    page: item.page,
  };
}

const listed = await sparql(`
  SELECT DISTINCT ?book ?title WHERE {
    GRAPH <${graph}> {
      ?book a <http://schema.org/Book> ;
            <${nameProp}> ?title .
      FILTER(CONTAINS(LCASE(STR(?title)), "tuinieren"))
    }
  }
  LIMIT 40
`);

const candidates = [];
const seenTitles = new Set();
for (const row of listed) {
  const title = literal(row.title);
  const key = title.toLocaleLowerCase("nl");
  if (!title || seenTitles.has(key)) continue;
  seenTitles.add(key);
  candidates.push({ id: row.book.value, title });
  if (candidates.length >= 25) break;
}
if (candidates.length < wanted) {
  throw new Error(`KB returned ${candidates.length} distinct gardening titles; ${wanted} are required.`);
}

const details = await sparql(`
  SELECT ?book ?p ?o WHERE {
    GRAPH <${graph}> {
      VALUES ?book { ${iriList(candidates.map((book) => book.id))} }
      {
        ?book ?p ?o .
      }
      UNION {
        ?book <http://schema.org/publication> ?pub .
        ?pub <${startDate}> ?o .
        BIND(<${startDate}> AS ?p)
      }
    }
  }
`);

const byBook = new Map(candidates.map((book) => [book.id, { ...book, values: [] }]));
for (const row of details) {
  const book = byBook.get(row.book.value);
  if (!book) continue;
  book.values.push({ predicate: row.p.value, value: row.o.value, lang: row.o["xml:lang"] || "" });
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

const books = [];
for (const candidate of candidates) {
  const book = byBook.get(candidate.id);
  const values = book?.values ?? [];
  const pick = (predicate) => values.filter((entry) => entry.predicate === predicate);
  const issuedYear = pick(issued).map((entry) => yearOf(entry.value)).find((year) => year != null) ?? null;
  const publishedYear = pick(startDate).map((entry) => yearOf(entry.value)).find((year) => year != null) ?? null;
  const year = issuedYear ?? publishedYear;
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
  books.push({
    id: candidate.id,
    title: candidate.title,
    authors,
    subjects,
    isbn,
    year,
    catalogue,
    score: (year != null ? 4 : 0) + (isbn ? 2 : 0) + (subjects.length ? 1 : 0),
  });
}

books.sort((a, b) => b.score - a.score);
const selected = books.slice(0, wanted);
if (selected.length < wanted) {
  throw new Error(`Could not assemble ${wanted} KB gardening books.`);
}

const chosen = new Map(slotIds.map((id, index) => [id, selected[index]]));
const next = planting.map((item) => {
  const book = chosen.get(item.id);
  const photo = photoFields(item);
  if (!book) return photo;
  const record = {
    ...photo,
    title: book.title,
    imageTitle: photo.title,
    contentType: "book",
    catalogue: book.catalogue,
  };
  if (book.year != null) record.year = book.year;
  if (book.isbn) record.isbn = book.isbn;
  return record;
});

const plantingFile = path.join(root, "src/collection/planting.ts");
const reportFile = path.join(root, "src/collection/kb-gardening.json");
await writeFile(plantingFile, `export const planting = ${JSON.stringify(next, null, 2)};\n`);
await writeFile(
  reportFile,
  `${JSON.stringify({
    endpoint,
    graph,
    retrieved: new Date().toISOString(),
    query: 'schema:Book in the Nederlandse Bibliografie whose schema:name contains "tuinieren"',
    books: selected.map((book) => book.catalogue),
  }, null, 2)}\n`
);

for (const [index, book] of selected.entries()) {
  console.log(
    `${slotIds[index]}  ${book.year ?? "no year"}  ${book.isbn || "no isbn"}  ${book.title}  |  ${book.authors.join(", ") || "no resolved author"}  |  ${book.subjects.join(", ") || "no subjects"}`
  );
}
console.log(`Wrote ${selected.length} KB records into ${path.relative(root, plantingFile)}`);
