import type { LibraryPicture } from "../types.ts";

function retrievedSubjects(record: LibraryPicture) {
  const subjects = record?.catalogue?.subjects;
  if (!Array.isArray(subjects)) return [];
  const seen = new Set();
  const labels = [];
  for (const subject of subjects) {
    const label = String(subject ?? "").trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels;
}

function bookFrom(record: LibraryPicture) {
  return {
    id: record.id,
    title: record.catalogue?.title || record.title || record.id,
    subjects: retrievedSubjects(record),
  };
}

function sharedLabels(left: { subjects: string[] }, right: { subjects: string[] }) {
  const rightLabels = new Set(right.subjects);
  return left.subjects.filter((label) => rightLabels.has(label));
}

export function rankSubjectRelationships(records: LibraryPicture[]) {
  const books = (Array.isArray(records) ? records : []).map(bookFrom).filter((book) => book.subjects.length > 0);
  const relationships = [];
  for (let index = 0; index < books.length; index += 1) {
    for (let other = index + 1; other < books.length; other += 1) {
      const subjects = sharedLabels(books[index], books[other]);
      if (!subjects.length) continue;
      const pair = [books[index], books[other]].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      relationships.push({
        score: subjects.length,
        subjects,
        books: pair.map((book) => ({ id: book.id, title: book.title })),
      });
    }
  }
  relationships.sort((a, b) => b.score - a.score || a.books[0].id.localeCompare(b.books[0].id) || a.books[1].id.localeCompare(b.books[1].id));
  const linked = new Set(relationships.flatMap((link) => link.books.map((book) => book.id)));
  const unconnected = books
    .filter((book) => !linked.has(book.id))
    .map((book) => ({ id: book.id, title: book.title, subjects: book.subjects }));
  return { relationships, unconnected };
}
