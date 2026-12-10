import data from "./kb-theme-books.json";

export function applyThemeBooks(items, cluster) {
  const types = data.types?.[cluster] || {};
  const books = data.books?.[cluster] || {};
  return items.map((item) => {
    const book = books[item.id];
    const contentType = book ? "book" : types[item.id];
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
