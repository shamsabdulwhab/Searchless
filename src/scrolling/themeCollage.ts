import type { Bounds, LibraryPicture, PlacedPicture, Rect } from "../types.ts";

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

export const THEMES = {
  technology: {
    id: "technology",
    name: "Technology",
    description: "Tools, code, and making, side by side.",
    motif: "circuit",
    colors: { a: "#7eb6ea", b: "#b7d7f6", c: "#16304e" },
  },
  languages: {
    id: "languages",
    name: "Languages",
    description: "Scripts and voices from many places.",
    motif: "script",
    colors: { a: "#d4b48a", b: "#ead4b4", c: "#2c241c" },
  },
  history: {
    id: "history",
    name: "History",
    description: "Pictures from earlier centuries, gathered here to be found by looking.",
    motif: "seal",
    colors: { a: "#d4b278", b: "#ead4a8", c: "#2a2418" },
  },
  community: {
    id: "community",
    name: "Community",
    description: "Rooms, streets, and festivals full of people.",
    motif: "gathering",
    colors: { a: "#e7a09e", b: "#f0c8c6", c: "#2e2024" },
  },
};

function hashString(value: string) {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function overlaps(a: Rect, b: Rect, gap: number) {
  return !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y);
}

function groupBounds(items: Array<{ x?: number; y?: number; w?: number; h?: number }>): Bounds {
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

function buildMarks(..._args: unknown[]) {
  return [];
}

function findSlot(size: { w: number; h: number }, box: Bounds, blocked: Rect[], band: Bounds | null) {
  const gap = 14;
  const scan = (step: number, region: Bounds | null) => {
    const top = region ? Math.max(box.top, region.top) : box.top;
    const left = region ? Math.max(box.left, region.left) : box.left;
    const bottom = region ? Math.min(box.bottom, region.bottom) : box.bottom;
    const right = region ? Math.min(box.right, region.right) : box.right;
    for (let y = top; y + size.h <= bottom; y += step) {
      for (let x = left; x + size.w <= right; x += step) {
        const rect = { x: Math.round(x), y: Math.round(y), w: size.w, h: size.h };
        if (blocked.some((block) => overlaps(block, rect, gap))) continue;
        return rect;
      }
    }
    return null;
  };
  if (band) {
    const banded = scan(20, band);
    if (banded) return banded;
  }
  const originX = box.left + (box.right - box.left) / 2;
  const originY = box.top + (box.bottom - box.top) / 2;
  for (let attempt = 0; attempt < 640; attempt += 1) {
    const ring = 40 + attempt * 16;
    const angle = attempt * 0.72;
    const rect = {
      x: Math.round(originX + Math.cos(angle) * ring * 1.15 - size.w / 2),
      y: Math.round(originY + Math.sin(angle) * ring * 0.9 - size.h / 2),
      w: size.w,
      h: size.h,
    };
    if (rect.x < box.left || rect.y < box.top || rect.x + rect.w > box.right || rect.y + rect.h > box.bottom) continue;
    if (blocked.some((block) => overlaps(block, rect, gap))) continue;
    return rect;
  }
  return scan(24, null);
}

function placeSized(item: LibraryPicture, size: { w: number; h: number }, box: Bounds, blocked: Rect[], band: Bounds | null): (LibraryPicture & Rect) | null {
  let attempt = { ...size };
  for (let pass = 0; pass < 4; pass += 1) {
    const spot = findSlot(attempt, box, blocked, pass === 0 ? band : null);
    if (spot) return { ...item, ...spot, w: attempt.w, h: attempt.h };
    attempt = {
      w: Math.max(92, Math.round(attempt.w * 0.8)),
      h: Math.max(84, Math.round(attempt.h * 0.8)),
    };
  }
  return null;
}

export function layoutThemeCollage(items: LibraryPicture[], theme: { id: string; name: string; description: string }, obstacles: Rect[] = []) {
  const box = groupBounds(items);
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const titleW = Math.min(640, Math.max(420, Math.round(width * 0.24)));
  const titleH = theme.description ? 230 : 170;
  const caption = {
    x: Math.round(box.left + (width - titleW) / 2),
    y: Math.round(box.top + (height - titleH) / 2),
    w: titleW,
    h: titleH,
  };
  const clear = { x: caption.x - 48, y: caption.y - 40, w: caption.w + 96, h: caption.h + 80 };
  const heroW = Math.round(Math.min(Math.max(width * 0.3, 280), 680));
  const heroRoom = clear.y - box.top - 28;
  const heroH = Math.round(Math.max(160, Math.min(height * 0.26, 520, heroRoom)));
  const hero = {
    ...(items[0] ?? {}),
    role: "hero",
    theme: theme.id,
    tilt: "-1deg",
    radius: "34px 88px 42px 72px",
    w: heroW,
    h: heroH,
    x: Math.round(box.left + (width - heroW) / 2),
    y: box.top + 16,
  };
  const rest = items.slice(1);
  const blockedArea = obstacles.reduce((sum, obstacle) => {
    const left = Math.max(box.left, obstacle.x);
    const top = Math.max(box.top, obstacle.y);
    const right = Math.min(box.right, obstacle.x + obstacle.w);
    const bottom = Math.min(box.bottom, obstacle.y + obstacle.h);
    return sum + Math.max(0, right - left) * Math.max(0, bottom - top);
  }, 0);
  const share = (Math.max(width * height - blockedArea, width * height * 0.5) / Math.max(items.length, 1)) * 0.28;
  const base = Math.sqrt(share);
  const sizeFor = (item: LibraryPicture) => {
    const sway = (hashString(item.id) % 30) / 100;
    let w = base * (0.86 + sway);
    let h = base * (0.72 + (0.3 - sway));
    if (item.contentType === "event") {
      w *= 0.8;
      h *= 1.3;
    } else if (item.contentType === "workshop") {
      w *= 1.04;
      h *= 0.98;
    }
    return {
      w: Math.round(Math.max(108, Math.min(w, width * 0.2))),
      h: Math.round(Math.max(96, Math.min(h, height * 0.18))),
    };
  };
  const blocked: Rect[] = [...obstacles];
  const heroSpot = placeSized(items[0], { w: hero.w, h: hero.h }, box, [clear, ...blocked], {
    left: box.left,
    top: box.top,
    right: box.right,
    bottom: clear.y - 8,
  }) || { ...hero, x: box.left + 12, y: box.top + 12 };
  const placedHero = { ...hero, ...heroSpot, role: "hero", theme: theme.id };
  const placed: PlacedPicture[] = [placedHero];
  blocked.push(placedHero, clear);
  const placeGroup = (group: LibraryPicture[], band: Bounds | null) => {
    group.forEach((item) => {
      const size = sizeFor(item);
      const spot = placeSized(item, size, box, blocked, band);
      const next = {
        ...item,
        ...(spot || { x: box.left + 8, y: box.top + 8, ...size }),
        role: item.contentType === "event" ? "poster" : "cover",
        theme: theme.id,
        tilt: TILTS[hashString(item.id) % TILTS.length],
        radius: RADII[hashString(item.id) % RADII.length],
      };
      placed.push(next);
      blocked.push(next);
    });
  };
  const below = {
    left: Math.max(box.left, caption.x - 80),
    top: clear.y + clear.h,
    right: Math.min(box.right, caption.x + caption.w + 80),
    bottom: Math.min(box.bottom, clear.y + clear.h + Math.max(420, height * 0.28)),
  };
  const beside = {
    left: box.left,
    top: Math.max(box.top, clear.y - 20),
    right: box.right,
    bottom: Math.min(box.bottom, clear.y + clear.h + 20),
  };
  placeGroup(rest.filter((item) => item.contentType === "event"), {
    left: below.left,
    top: below.top,
    right: below.right,
    bottom: below.bottom,
  });
  placeGroup(rest.filter((item) => item.contentType === "workshop"), beside);
  placeGroup(
    rest.filter((item) => item.contentType !== "event" && item.contentType !== "workshop"),
    null
  );
  return { items: placed, caption, marks: buildMarks(theme, box, clear), theme };
}
