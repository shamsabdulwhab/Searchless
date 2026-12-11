import constellation from "../collection/kb-constellation.json" with { type: "json" };
import { bookImageFor } from "../collection/bookImages.ts";
import type { CatalogueRecord, LibraryPicture } from "../types.ts";

interface CatalogueBook {
  title: string;
  year?: number;
  isbn?: string;
  catalogue: CatalogueRecord;
}

const UNAVAILABLE = "Catalogue data unavailable.";
const GROUP_SIZE = 6;

const TEMPORARY_THEMES = [
  {
    id: "culture",
    name: "Culture",
    description: "Traditions, society, and heritage, gathered for the map.",
    groups: [
      { id: "traditions", label: "Traditions" },
      { id: "society", label: "Society" },
      { id: "heritage", label: "Cultural heritage" },
    ],
  },
  {
    id: "art",
    name: "Art & Design",
    description: "Visual arts, graphic design, and architecture.",
    groups: [
      { id: "visual", label: "Visual arts" },
      { id: "graphic", label: "Graphic design" },
      { id: "architecture", label: "Architecture" },
    ],
  },
  {
    id: "music",
    name: "Music",
    description: "Instruments, music history, and music theory.",
    groups: [
      { id: "instruments", label: "Instruments" },
      { id: "history", label: "Music history" },
      { id: "theory", label: "Music theory" },
    ],
  },
  {
    id: "literature",
    name: "Literature",
    description: "Fiction, poetry, and world literature.",
    groups: [
      { id: "fiction", label: "Fiction" },
      { id: "poetry", label: "Poetry" },
      { id: "world", label: "World literature" },
    ],
  },
  {
    id: "science",
    name: "Science",
    description: "History of science from the catalogue, with physics and astronomy beside it.",
    groups: [
      { id: "history", label: "Wetenschapsgeschiedenis", real: true },
      { id: "physics", label: "Natuurkunde" },
      { id: "astronomy", label: "Sterrenkunde" },
    ],
  },
];

function textOf(item: LibraryPicture) {
  return [item.catalogue?.title || item.title || "", ...(item.catalogue?.subjects || [])].join("\n");
}

function take(items: LibraryPicture[], count: number) {
  return [...items].sort((a, b) => String(a.title).localeCompare(String(b.title), "nl")).slice(0, count);
}

function unavailableItem(id: string): LibraryPicture {
  return {
    id,
    title: UNAVAILABLE,
    catalogueUnavailable: true,
    src: "/images/catalogue-unavailable.svg",
    detail: UNAVAILABLE,
  };
}

function bookItem(themeId: string, groupId: string, index: number, record: CatalogueBook): LibraryPicture {
  const id = `kb-${themeId}-${groupId}-${index + 1}`;
  const bookImage = bookImageFor(id);
  return {
    id,
    title: record.title,
    contentType: "book",
    src: bookImage?.src || "/images/cover-unavailable.svg",
    ...(bookImage ? { bookImage } : { coverUnavailable: true }),
    ...(record.year != null ? { year: record.year } : {}),
    ...(record.isbn ? { isbn: record.isbn } : {}),
    catalogue: record.catalogue,
    theme: themeId,
  };
}

function isCatalogueBook(value: unknown): value is CatalogueBook {
  if (!value || typeof value !== "object") return false;
  const title = Object.getOwnPropertyDescriptor(value, "title")?.value;
  const catalogue = Object.getOwnPropertyDescriptor(value, "catalogue")?.value;
  return typeof title === "string" && !!catalogue && typeof catalogue === "object";
}

function recordsFor(themeId: string, groupId: string): CatalogueBook[] {
  const themes = constellation.themes;
  if (!themes || typeof themes !== "object") return [];
  for (const [name, theme] of Object.entries(themes)) {
    if (name !== themeId || !theme || typeof theme !== "object") continue;
    for (const [group, records] of Object.entries(theme)) {
      if (group === groupId && Array.isArray(records)) return records.filter(isCatalogueBook);
    }
  }
  return [];
}

function filledGroup(themeId: string, group: { id: string; label: string; real?: boolean }) {
  const records = recordsFor(themeId, group.id);
  const items: LibraryPicture[] = [];
  for (let index = 0; index < GROUP_SIZE; index += 1) {
    const record = records[index];
    items.push(record ? bookItem(themeId, group.id, index, record) : unavailableItem(`kb-${themeId}-${group.id}-missing-${index + 1}`));
  }
  return { ...group, items };
}

function programmeRow(themeId: string) {
  return [1, 2, 3].map((index) => unavailableItem(`kb-${themeId}-programme-${index}`));
}

function isScienceHistory(item: LibraryPicture) {
  return /natuurwetenschap|wiskunde|wis- en natuur/i.test(textOf(item));
}

function isLetters(item: LibraryPicture) {
  return /letterkunde|bellettrie|letteren|literatuur/i.test(textOf(item));
}

function isDutchHistory(item: LibraryPicture) {
  return /nederland|amsterdam/i.test(textOf(item)) && /geschiedenis/i.test(item.catalogue?.title || item.title || "");
}

export function buildThemeClusters({ historyItems, technologyItems, plantingItems }: { historyItems: LibraryPicture[]; technologyItems: LibraryPicture[]; plantingItems: LibraryPicture[] }) {
  const historyBooks = historyItems.filter((item): item is LibraryPicture & { catalogue: CatalogueRecord } => Boolean(item.catalogue));
  const scienceBooks = historyBooks.filter(isScienceHistory);
  const scienceIds = new Set(scienceBooks.map((item) => item.id));
  const remaining = historyBooks.filter((item) => !scienceIds.has(item.id));
  const letters = take(remaining.filter(isLetters), 7);
  const letterIds = new Set(letters.map((item) => item.id));
  const dutch = take(remaining.filter((item) => !letterIds.has(item.id) && isDutchHistory(item)), 7);
  const dutchIds = new Set(dutch.map((item) => item.id));
  const general = take(
    remaining.filter((item) => !letterIds.has(item.id) && !dutchIds.has(item.id)),
    7
  );
  const historyPrograms = historyItems.filter((item) => !item.catalogue && item.contentType != null && ["workshop", "event", "exhibition"].includes(item.contentType));
  const historyPictures = [
    ...historyPrograms.filter((item) => item.contentType === "workshop").slice(0, 2),
    ...historyPrograms.filter((item) => item.contentType === "event").slice(0, 1),
    ...historyPrograms.filter((item) => item.contentType === "exhibition").slice(0, 1),
  ];

  const programming = technologyItems.filter((item) => item.catalogue && /program|pascal/i.test(textOf(item)));
  const informatics = technologyItems.filter((item) => item.catalogue && !/program|pascal/i.test(textOf(item)));
  const technologyPictures = technologyItems.filter((item) => !item.catalogue);

  const plantingBooks = plantingItems.filter((item): item is LibraryPicture & { catalogue: CatalogueRecord } => Boolean(item.catalogue));
  const moestuinen = plantingBooks.filter((item) => /moestuin|groenteteelt/i.test((item.catalogue.subjects || []).join("\n")));
  const stadstuinen = plantingBooks.filter((item) => !moestuinen.includes(item) && /balkontuin|urban|stadstuin/i.test(textOf(item)));
  const onderhoud = plantingBooks.filter((item) => !moestuinen.includes(item) && !stadstuinen.includes(item));
  const plantingPictures = plantingItems.filter((item) => !item.catalogue && item.contentType != null && ["workshop", "event", "exhibition"].includes(item.contentType));

  const clusters = [
    {
      id: "history",
      name: "History",
      description: "Dutch history, letters, and other histories from the stored catalogue.",
      groups: [
        { id: "nederland", label: "Nederland", items: dutch },
        { id: "letteren", label: "Letteren", items: letters },
        { id: "algemeen", label: "Geschiedenis", items: general },
      ],
      pictures: historyPictures,
    },
    {
      id: "technology",
      name: "Technology",
      description: "Programming and informatics from the stored catalogue.",
      groups: [
        { id: "programmeren", label: "Programmeren", items: programming },
        { id: "informatica", label: "Informatica", items: informatics },
      ],
      pictures: technologyPictures,
    },
    {
      id: "planting",
      name: "Planting",
      description: "Gardening books from the stored catalogue.",
      groups: [
        { id: "moestuinen", label: "Moestuinen", items: moestuinen },
        { id: "stadstuinen", label: "Stadstuinen", items: stadstuinen },
        { id: "onderhoud", label: "Tuinonderhoud", items: onderhoud },
      ],
      pictures: plantingPictures,
    },
    ...TEMPORARY_THEMES.map((theme) => ({
      id: theme.id,
      name: theme.name,
      description: theme.description,
      groups: theme.groups.map((group) => (
        group.real
          ? { ...group, items: scienceBooks }
          : filledGroup(theme.id, group)
      )),
      pictures: programmeRow(theme.id),
    })),
  ];

  return { clusters, scienceIds };
}
