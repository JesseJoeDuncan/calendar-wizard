export type Season = "Spring" | "Summer" | "Fall" | "Winter" | "Custom";

export type MpaRating = "G" | "PG" | "PG-13" | "R" | "NC-17" | "NR";

export type RibbonSize = "short" | "long";

export interface RibbonTextLine {
  text: string;
  fontFamily: string;
  color: string;
  kerning: number;
  fillPct: number;
}

export interface RibbonElement {
  id: string;
  kind: "ribbon";
  visible: boolean;
  size: RibbonSize;
  color: string;
  scale: number;
  offsetX: number;
  offsetY: number;
  lines: RibbonTextLine[];
  lineSpacing: number;
  linked: { fontFamily: boolean; color: boolean; kerning: boolean; fillPct: boolean };
  textOffset: number;
}

export type AnniversaryYears = 5 | 10 | 15 | 20 | 25 | 30 | 35 | 40 | 45 | 50 | 55 | 60 | 65 | 70 | 75 | 80 | 85 | 90 | 95 | 100;

export interface AnniversaryBadgeElement {
  id: string;
  kind: "badge";
  visible: boolean;
  years: AnniversaryYears;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scale: number;
  dropShadowOpacity: number;
}

export interface CutoutElement {
  id: string;
  kind: "cutout";
  visible: boolean;
  imageUrl: string;
  /** Set when imageUrl was upgraded to a full-resolution version: the original (low-res) file, kept so the upgrade can be undone. */
  originalImageUrl?: string;
  opacity: number;
  /** Softens the cut-out's edge: width of the fade, in card px. Absent or 0 = hard edge. */
  feather?: number;
  occludeDate: boolean;
  occludeTitle: boolean;
}

export type SpecialElement = RibbonElement | AnniversaryBadgeElement | CutoutElement;

export interface ImageState {
  source: "tmdb" | "upload";
  tmdbPath?: string;
  url: string;
  cutoutUrl?: string;
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
}

export type CustomElementKind = "text" | "image";

export interface CustomElementStyle {
  id: string;
  kind: CustomElementKind;
  label: string;
  visible: boolean;
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation?: number;
  occludeDate?: boolean;
  occludeTitle?: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  kerning?: number;
  imageUrl?: string;
}

export interface ImageCandidate {
  tmdbPath: string;
  thumbUrl: string;
  fullUrl: string;
  kind: "backdrop" | "poster";
  voteScore: number;
  aspectRatio: number;
  /** The image's full original size, px (TMDB's own numbers). Missing on candidates saved before this was recorded. */
  width?: number;
  height?: number;
}

export interface TitleTextStyle {
  fontSize: number;
  kerning: number;
  lineSpacing: number;
  justify: "left" | "center" | "right";
  dropShadowOpacity?: number;
  offsetX: number;
  offsetY: number;
  wordSizes?: number[];
  manualLineBreaks?: number[];
  wrapCharThreshold?: number;
}

export interface RuntimeRatingStyle {
  offsetX: number;
  offsetY: number;
  scale: number;
  opacity: number;
  dropShadowOpacity: number;
}

export interface DateTextStyle {
  opacity: number;
  dropShadowOpacity: number;
  numberKerning: number;
}

export interface Title {
  id: string;
  tmdbId?: number;
  name: string;
  date: string; // ISO yyyy-mm-dd
  runtimeMinutes?: number;
  mpaRating: MpaRating;
  ratingVisible: boolean;
  imageVisible?: boolean;
  titleVisible?: boolean;
  dateVisible?: boolean;
  runtimeVisible?: boolean;
  image?: ImageState;
  imageCandidates?: ImageCandidate[];
  titleTextStyle: TitleTextStyle;
  runtimeStyle: RuntimeRatingStyle;
  ratingStyle: RuntimeRatingStyle;
  dateStyle: DateTextStyle;
  dateOffsetX: number;
  dateOffsetY: number;
  specialElements?: SpecialElement[];
  customElements?: CustomElementStyle[];
  seriesId?: string;
}

export interface FillStyle {
  type: "color" | "gradient" | "image";
  value: string;
  value2?: string;
  gradientAngle?: number;
  imageScale?: number;
  imageOffsetX?: number;
  imageOffsetY?: number;
  imageRotation?: number;
  imageFlipHorizontal?: boolean;
  imageFlipVertical?: boolean;
}

export interface SeriesBandStyle {
  background: FillStyle;
  fontFamily: string;
  fontSize: number;
  textColor: string;
  opacity: number;
  kerning: number;
  lineSpacing: number;
  justify: "left" | "center" | "right";
  offsetX: number;
  offsetY: number;
  wordSizes?: number[];
  uppercase?: boolean;
  dropShadowColor?: string;
  dropShadowBlur?: number;
  dropShadowOpacity?: number;
  dropShadowOffsetX?: number;
  dropShadowOffsetY?: number;
  outlineColor?: string;
  outlineWidth?: number;
  glowColor?: string;
  glowSize?: number;
  glowOpacity?: number;
}

export interface Series {
  id: string;
  name: string;
  titleIds: string[];
  bandStyle: SeriesBandStyle;
}

export interface CalendarSpacing {
  outerMargin: number;
  boxGutter: number;
  seriesBoxGutter: number;
  rowGap: number;
  bandHeightRatio: number;
  primaryRadius: number;
  secondaryRadius: number;
  tertiaryRadius: number;
  dateNumberSizePct: number;
  dateMonthSizePct: number;
  dateMonthGap: number;
  rowsHeightScale: number;
}

export interface DropShadowSettings {
  enabled: boolean;
  color: string;
  blur: number;
  opacity: number;
  offsetX: number;
  offsetY: number;
}

export interface CalendarTheme {
  background: FillStyle;
  spacing: CalendarSpacing;
  cardShadow: DropShadowSettings;
  // headerFooter/seasonTitle/backgroundTexture/palette/cardText intentionally left loosely typed
  // here — the server treats them as opaque JSON, just storing and returning whatever the client sends.
  headerFooter?: unknown;
  seasonTitle?: unknown;
  backgroundTexture?: unknown;
  palette?: unknown;
  cardText?: unknown;
}

export interface Calendar {
  id: string;
  season: Season;
  customSeasonLabel?: string;
  customName?: string;
  lastExportVersion?: number;
  year: number;
  titles: Title[];
  series: Series[];
  theme: CalendarTheme;
  createdAt: string;
  updatedAt: string;
}
