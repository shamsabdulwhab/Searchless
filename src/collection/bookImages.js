import images from "./bookImages.json";
import { chooseBookImage } from "./coverSources";

export function applyBookImages(items, cluster) {
  const records = images[cluster] || {};
  return items.map((item) => {
    const bookImage = chooseBookImage(records[item.id] ? [records[item.id]] : []);
    if (!bookImage) return item;
    return { ...item, bookImage };
  });
}
