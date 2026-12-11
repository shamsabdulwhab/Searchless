import * as React from "react";
import styles from "./style.module.css";
import type { MediaItem } from "./types";

const museumUrl = (link: string) => {
  const repaired = link.replace("artic.eduartworks", "artic.edu/artworks");

  try {
    return new URL(repaired).toString();
  } catch {
    return null;
  }
};

export function ArtworkDetails({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const href = item.link ? museumUrl(item.link) : null;
  const meta = [item.artist, item.year].filter(Boolean).join(" · ");

  return (
    <aside className={styles.details} role="dialog" aria-label={item.title || "Artwork details"}>
      <button type="button" className={styles.detailsClose} onClick={onClose} aria-label="Close details">
        ×
      </button>
      <div className={styles.detailsBody}>
        <img className={styles.detailsImage} src={item.url} alt="" />
        <div>
          <h2 className={styles.detailsTitle}>{item.title || "Untitled"}</h2>
          {meta ? <p className={styles.detailsMeta}>{meta}</p> : null}
          {href ? (
            <a className={styles.detailsLink} href={href} target="_blank" rel="noreferrer">
              View at the Art Institute
            </a>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
