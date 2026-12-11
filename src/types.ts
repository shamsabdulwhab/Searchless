export type ContentKind = "book" | "workshop" | "event" | "exhibition";

export type BookImageKind = "cover" | "title-page" | "illustration";

export interface CatalogueRecord {
  source: string;
  endpoint: string;
  id: string;
  title: string;
  authors?: string[];
  subjects?: string[];
  responsibility?: string;
  description?: string;
  isbn?: string;
  year?: number;
  publisher?: string;
}

export interface BookImageSource {
  provider: string;
  label: string;
  url?: string;
  license?: string;
  attribution?: string;
  file?: string;
  isbn?: string;
  query?: string;
}

export interface BookImage {
  type?: BookImageKind | string;
  src?: string;
  hash?: string;
  source?: BookImageSource;
}

/** A stored collection record, before or after it is placed on the map. */
export interface LibraryPicture {
  id: string;
  src?: string;
  title: string;
  artist?: string;
  license?: string;
  page?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  imageTitle?: string;
  contentType?: ContentKind | string;
  catalogue?: CatalogueRecord;
  catalogueUnavailable?: boolean;
  year?: number;
  isbn?: string;
  bookImage?: BookImage | null;
  image?: string;
  detail?: string;
  teaser?: string;
  type?: string;
  sample?: boolean;
  verified?: boolean;
  tilt?: string;
  theme?: string;
  temporary?: boolean;
  coverUnavailable?: boolean;
  displayBookImage?: boolean;
  radius?: string | number;
  role?: string;
  typeNote?: string;
  filteredOut?: boolean;
  hidden?: boolean;
}

export interface FieldLabel {
  id: string;
  lines: string[];
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PlacedPicture = LibraryPicture & Rect;

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CanvasView {
  scale: number;
  x: number;
  y: number;
}

export interface CanvasFrame {
  w: number;
  h: number;
  cw: number;
  ch: number;
}

export interface CanvasLimits {
  min: number;
  max: number;
  step?: number;
  buttonFactor?: number;
}

export interface ThemeCaption {
  id?: string;
  name?: string;
  description?: string;
  label?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ThemeGroup<T = LibraryPicture> {
  id: string;
  label: string;
  items: T[];
  real?: boolean;
}

export interface ThemeCluster<T = LibraryPicture> {
  id: string;
  name: string;
  description: string;
  groups: ThemeGroup<T>[];
  pictures?: T[];
}

export interface DiscoveryCard {
  id: string;
  title: string;
  type: string;
  motif?: string;
  teaser?: string;
  detail?: string;
  when?: string;
  where?: string;
  because?: string;
  children?: DiscoveryCard[];
  facet?: boolean;
  sample?: boolean;
  image?: string;
}

export interface DiscoveryRow {
  parent: DiscoveryCard | null;
  cards: DiscoveryCard[];
}
