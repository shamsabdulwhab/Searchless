import { useState } from "react";
import { InfiniteCanvas } from "./infinite-canvas";
import type { MediaItem } from "./infinite-canvas/types";
import { libraryMedia } from "./libraryMedia";
import { PageLoader } from "./loader";
import "./InfiniteCanvasPOC.css";

/**
 * Searchless proof of concept for the Infinite Canvas.
 * The scene, movement, and loading behavior are the original implementation by
 * Edoardo Lunardi for Codrops, used under the MIT license.
 * https://github.com/edoardolunardi/infinite-canvas
 * https://tympanus.net/Tutorials/InfiniteCanvas/
 */
export function InfiniteCanvasPOC({
  embedded = false,
  media = libraryMedia,
  onSelect,
}: {
  embedded?: boolean;
  media?: MediaItem[];
  onSelect?: (item: MediaItem | null) => void;
}) {
  const [progress, setProgress] = useState(0);

  return (
    <div className={`infinite-canvas-poc${embedded ? " is-in-library" : ""}`}>
      <PageLoader progress={progress} />
      <InfiniteCanvas
        media={media}
        onTextureProgress={setProgress}
        onSelect={onSelect}
        showControls
        backgroundColor="#f7f4ee"
        fogColor="#f7f4ee"
      />
    </div>
  );
}
