import type { Bounds, LibraryPicture, PlacedPicture, ThemeCaption, ThemeCluster } from "../types.ts";

const CARD = { w: 158, h: 116 };
const GAP = 24;
const LABEL_H = 28;
const LABEL_GAP = 18;
const ARC_GAP = 56;
const CAPTION = { w: 460, h: 150 };
const CELL_GAP_X = 340;
const CELL_GAP_Y = 300;

const RADII = [
  "22px 48px 18px 40px",
  "46px 16px 38px 14px",
  "18px 36px 28px 14px",
  "40px 18px 46px 16px",
  "14px 40px 16px 28px",
  "28px 14px 32px 12px",
  "36px 12px 24px 18px",
];
const TILTS = ["-1.4deg", "1.2deg", "-0.8deg", "1.5deg", "-1.1deg", "0.6deg", "1.3deg", "-0.5deg"];

const SLOTS = {
  culture: [0, 0],
  languages: [1, 0],
  history: [2, 0],
  art: [0, 1],
  literature: [1, 1],
  science: [2, 1],
  music: [0, 2],
  planting: [1, 2],
  technology: [2, 2],
};

function columnsFor(count: number) {
  if (count <= 1) return 1;
  if (count <= 4) return count > 3 ? 2 : count;
  if (count <= 6) return 3;
  return 4;
}

function blockWidth(columns: number) {
  return columns * CARD.w + (columns - 1) * GAP;
}

function boundsOf(items: Array<{ x?: number; y?: number; w?: number; h?: number }>): Bounds {
  return items.reduce(
    (box, item) => ({
      left: Math.min(box.left, item.x ?? 0),
      top: Math.min(box.top, item.y ?? 0),
      right: Math.max(box.right, (item.x ?? 0) + (item.w || 0)),
      bottom: Math.max(box.bottom, (item.y ?? 0) + (item.h || 0)),
    }),
    { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  );
}

function placeRow(items: LibraryPicture[], x: number, y: number, tiltStart: number): PlacedPicture[] {
  return items.map((item, index) => {
    const n = tiltStart + index;
    return {
      ...item,
      x: x + index * (CARD.w + GAP),
      y,
      w: CARD.w,
      h: CARD.h,
      role: item.contentType === "event" ? "poster" : "cover",
      tilt: TILTS[n % TILTS.length],
      radius: RADII[n % RADII.length],
    };
  });
}

function placeBlock(items: LibraryPicture[], x: number, y: number, columns: number) {
  const width = blockWidth(columns);
  const placed: PlacedPicture[] = [];
  const rowCount = Math.ceil(items.length / columns) || 0;
  for (let row = 0; row < rowCount; row += 1) {
    const rowItems = items.slice(row * columns, row * columns + columns);
    const rowX = x + Math.round((width - blockWidth(rowItems.length)) / 2);
    const rowY = y + LABEL_H + LABEL_GAP + row * (CARD.h + GAP);
    placed.push(...placeRow(rowItems, rowX, rowY, row * columns));
  }
  const height = rowCount ? LABEL_H + LABEL_GAP + rowCount * (CARD.h + GAP) - GAP : 0;
  return { placed, width, height };
}

function byTitle(a: LibraryPicture, b: LibraryPicture) {
  return String(a.title).localeCompare(String(b.title), "nl");
}

export function layoutThemeCluster({ id, name, description, groups, pictures = [] }: ThemeCluster) {
  const usable = groups
    .map((group) => ({ ...group, items: [...group.items].sort(byTitle) }))
    .filter((group) => group.items.length);
  const photos = [...pictures].sort(byTitle);
  const placed: PlacedPicture[] = [];
  const subcaptions: ThemeCaption[] = [];
  let width = CAPTION.w;
  let y = 0;

  const placeGroup = (group: { id: string; label: string; items: LibraryPicture[] }, x: number, top: number) => {
    const columns = columnsFor(group.items.length);
    const block = placeBlock(group.items, x, top, columns);
    block.placed.forEach((item) => {
      item.theme = id;
    });
    placed.push(...block.placed);
    subcaptions.push({ id: `${id}-${group.id}`, label: group.label, x, y: top, w: block.width, h: LABEL_H });
    return block;
  };

  const captionAt = (top: number, clusterWidth: number) => ({
    id,
    name,
    description,
    x: Math.round((clusterWidth - CAPTION.w) / 2),
    y: top,
    w: CAPTION.w,
    h: CAPTION.h,
  });

  let caption;
  if (usable.length >= 3) {
    const left = placeGroup(usable[0], 0, 0);
    const rightX = left.width + ARC_GAP;
    const right = placeGroup(usable[1], rightX, 0);
    width = Math.max(width, rightX + right.width);
    y = Math.max(left.height, right.height) + 40;
    caption = captionAt(y, width);
    y += CAPTION.h + 40;
    usable.slice(2).forEach((group) => {
      const columns = columnsFor(group.items.length);
      const groupWidth = blockWidth(columns);
      const x = Math.max(0, Math.round((width - groupWidth) / 2));
      const block = placeGroup(group, x, y);
      width = Math.max(width, x + block.width);
      y += block.height + 40;
    });
  } else if (usable.length === 2) {
    caption = captionAt(0, width);
    y = CAPTION.h + 40;
    const left = placeGroup(usable[0], 0, y);
    const right = placeGroup(usable[1], left.width + ARC_GAP, y);
    width = Math.max(width, left.width + ARC_GAP + right.width);
    caption = captionAt(0, width);
    y += Math.max(left.height, right.height) + 40;
  } else if (usable.length === 1) {
    const columns = columnsFor(usable[0].items.length);
    width = Math.max(width, blockWidth(columns));
    caption = captionAt(0, width);
    y = CAPTION.h + 40;
    const block = placeGroup(usable[0], Math.round((width - blockWidth(columns)) / 2), y);
    y += block.height + 40;
  } else {
    caption = captionAt(0, width);
    y = CAPTION.h + 40;
  }

  if (photos.length) {
    const columns = Math.min(8, photos.length);
    const rows = Math.ceil(photos.length / columns);
    const photoWidth = blockWidth(Math.min(columns, photos.length));
    width = Math.max(width, photoWidth);
    const x = Math.round((width - photoWidth) / 2);
    for (let row = 0; row < rows; row += 1) {
      const rowItems = photos.slice(row * columns, row * columns + columns);
      const rowWidth = blockWidth(rowItems.length);
      const rowX = x + Math.round((photoWidth - rowWidth) / 2);
      placed.push(...placeRow(rowItems, rowX, y + row * (CARD.h + GAP), row * columns).map((item) => ({ ...item, theme: id })));
    }
  }

  return { id, items: placed, caption, subcaptions };
}

function shiftPiece<T extends { x: number; y: number }>(piece: T, dx: number, dy: number) {
  return { ...piece, x: piece.x + dx, y: piece.y + dy };
}

function shiftCluster(layout: ReturnType<typeof layoutThemeCluster>, dx: number, dy: number) {
  return {
    ...layout,
    items: layout.items.map((item) => shiftPiece(item, dx, dy)),
    caption: shiftPiece(layout.caption, dx, dy),
    subcaptions: layout.subcaptions.map((caption) => shiftPiece(caption, dx, dy)),
  };
}

export function arrangeThemeMap({
  languages,
  clusters,
}: {
  languages: { items: PlacedPicture[]; caption: ThemeCaption; subcaptions: ThemeCaption[]; theme?: { name?: string; description?: string } };
  clusters: ThemeCluster[];
}) {
  const laid = clusters.map((cluster) => ({ ...cluster, layout: layoutThemeCluster(cluster) }));
  const languageBox = boundsOf(languages.items);
  const languageSize = {
    width: languageBox.right - languageBox.left,
    height: languageBox.bottom - languageBox.top,
  };
  const cellW = Math.max(languageSize.width, ...laid.map((cluster) => boundsOf(cluster.layout.items).right));
  const cellH = Math.max(
    languageSize.height,
    ...laid.map((cluster) => {
      const box = boundsOf(cluster.layout.items);
      return box.bottom - box.top;
    })
  );

  const centerFor = (col: number, row: number) => ({
    x: col * (cellW + CELL_GAP_X) + cellW / 2,
    y: row * (cellH + CELL_GAP_Y) + cellH / 2,
  });

  const placedClusters: Array<{ id: string; items: PlacedPicture[]; caption: ThemeCaption; subcaptions: ThemeCaption[] }> = [];
  const [langCol, langRow] = SLOTS.languages;
  const langCenter = centerFor(langCol, langRow);
  const langDx = langCenter.x - (languageBox.left + languageBox.right) / 2;
  const langDy = langCenter.y - (languageBox.top + languageBox.bottom) / 2;
  placedClusters.push({
    id: "languages",
    items: languages.items.map((item) => shiftPiece(item, langDx, langDy)),
    caption: shiftPiece(
      {
        id: "languages",
        name: languages.caption.name || languages.theme?.name,
        description: languages.caption.description || languages.theme?.description,
        x: languages.caption.x,
        y: languages.caption.y,
        w: languages.caption.w,
        h: languages.caption.h,
      },
      langDx,
      langDy
    ),
    subcaptions: languages.subcaptions.map((caption) => shiftPiece(caption, langDx, langDy)),
  });

  laid.forEach((cluster) => {
    const slot = Object.entries(SLOTS).find(([name]) => name === cluster.id)?.[1];
    if (!slot) return;
    const [col, row] = slot;
    const center = centerFor(col, row);
    const box = boundsOf(cluster.layout.items);
    const dx = center.x - (box.left + box.right) / 2;
    const dy = center.y - (box.top + box.bottom) / 2;
    placedClusters.push(shiftCluster(cluster.layout, dx, dy));
  });

  const positions = new Map<string, PlacedPicture>();
  const items: PlacedPicture[] = [];
  placedClusters.forEach((cluster) => {
    cluster.items.forEach((item) => {
      positions.set(item.id, item);
      items.push(item);
    });
  });

  return {
    positions,
    items,
    captions: placedClusters.map((cluster) => cluster.caption),
    subcaptions: placedClusters.flatMap((cluster) => cluster.subcaptions),
    temporary: items.filter((item) => item.temporary),
  };
}
