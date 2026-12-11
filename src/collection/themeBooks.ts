import data from "./kb-theme-books.json";
import type { CatalogueRecord, LibraryPicture } from "../types.ts";

function tableFor(collection: object | undefined, cluster: string) {
  if (!collection) return undefined;
  for (const [name, value] of Object.entries(collection)) {
    if (name === cluster && value && typeof value === "object") return value;
  }
  return undefined;
}

function readField(record: object, key: string) {
  return Object.getOwnPropertyDescriptor(record, key)?.value;
}

function readString(record: object, key: string) {
  const value = readField(record, key);
  return typeof value === "string" ? value : undefined;
}

function readNumber(record: object, key: string) {
  const value = readField(record, key);
  return typeof value === "number" ? value : undefined;
}

function readStrings(record: object, key: string) {
  const value = readField(record, key);
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string");
}

function readCatalogue(value: object, fallbackTitle: string): CatalogueRecord | undefined {
  const source = readString(value, "source");
  const endpoint = readString(value, "endpoint");
  const id = readString(value, "id");
  const title = readString(value, "title") || fallbackTitle;
  if (!source || !endpoint || !id) return undefined;
  const catalogue: CatalogueRecord = { source, endpoint, id, title };
  const authors = readStrings(value, "authors");
  const subjects = readStrings(value, "subjects");
  const responsibility = readString(value, "responsibility");
  const description = readString(value, "description");
  const isbn = readString(value, "isbn");
  const year = readNumber(value, "year");
  const publisher = readString(value, "publisher");
  if (authors) catalogue.authors = authors;
  if (subjects) catalogue.subjects = subjects;
  if (responsibility) catalogue.responsibility = responsibility;
  if (description) catalogue.description = description;
  if (isbn) catalogue.isbn = isbn;
  if (year != null) catalogue.year = year;
  if (publisher) catalogue.publisher = publisher;
  return catalogue;
}

export function applyThemeBooks(items: LibraryPicture[], cluster: string) {
  const types = new Map<string, string>();
  const typeTable = tableFor(data.types, cluster);
  if (typeTable) {
    for (const [id, stored] of Object.entries(typeTable)) {
      if (typeof stored === "string") types.set(id, stored);
    }
  }
  const books = new Map<string, { title: string; year?: number; isbn?: string; catalogue: CatalogueRecord }>();
  const bookTable = tableFor(data.books, cluster);
  if (bookTable) {
    for (const [id, stored] of Object.entries(bookTable)) {
      if (!stored || typeof stored !== "object") continue;
      const title = readString(stored, "title");
      const rawCatalogue = "catalogue" in stored && stored.catalogue && typeof stored.catalogue === "object" ? stored.catalogue : undefined;
      if (!title || !rawCatalogue) continue;
      const catalogue = readCatalogue(rawCatalogue, title);
      if (!catalogue) continue;
      const year = readNumber(stored, "year");
      const isbn = readString(stored, "isbn");
      books.set(id, { title, ...(year != null ? { year } : {}), ...(isbn ? { isbn } : {}), catalogue });
    }
  }
  return items.map((item) => {
    const book = books.get(item.id);
    const contentType = book ? "book" : types.get(item.id);
    if (!book) return contentType ? { ...item, contentType } : item;
    return {
      ...item,
      title: book.title,
      imageTitle: item.imageTitle || item.title,
      contentType: "book",
      ...(book.year != null ? { year: book.year } : {}),
      ...(book.isbn ? { isbn: book.isbn } : {}),
      catalogue: book.catalogue,
    };
  });
}
