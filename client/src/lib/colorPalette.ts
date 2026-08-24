import type { CalendarTheme, ColorableElementId, ColorPalette, ColorPaletteCategory, Season } from "../types/calendar";

export const PALETTE_SEASONS: Season[] = ["Spring", "Summer", "Fall", "Winter", "Custom"];

export const COLORABLE_ELEMENTS: { id: ColorableElementId; label: string }[] = [
  { id: "seasonTitleFront", label: "Calendar Title Text" },
  { id: "footerShape", label: "Footer Background" },
  { id: "qrCodeEcho3", label: "QR Echo 3" },
  { id: "sundayNightText", label: "Kicker Text (Sunday Night Movies...)" },
  { id: "onyxLogo", label: "Onyx Downtown Logo" },
  { id: "seasonTitleEcho1", label: "Title Echo 1" },
  { id: "doorsShowtimeText", label: "Doors/Showtime Pill" },
  { id: "qrCodeEcho2", label: "QR Echo 2" },
  { id: "seasonTitleEcho2", label: "Title Echo 2" },
  { id: "nevadaTheatreLogo", label: "Nevada Theatre Logo" },
  { id: "nevadaTheatreText", label: "Nevada Theatre Text" },
  { id: "allAgesText", label: "All Ages Welcome Text" },
  { id: "ticketPriceText", label: "Ticket Price Text" },
  { id: "qrArrow", label: "QR Arrow" },
  { id: "domainText", label: "Website URL Text" },
  { id: "qrCodeFront", label: "QR Code" },
  { id: "seasonTitleEcho3", label: "Title Echo 3" },
  { id: "qrCodeEcho1", label: "QR Echo 1" },
  { id: "background", label: "Calendar Background" },
];

const BUILTIN_CATEGORY_IDS = ["primary", "secondary", "tertiary", "quaternary"];

/** Each season's full factory palette — categories (including any added beyond the 4 built-in ones) and which category every colorable element is assigned to. Both vary independently per season. */
const FACTORY_PALETTES: Record<Season, ColorPalette> = {
  Fall: {
    categories: [
      { id: "primary", name: "Primary", color: "#79210e" },
      { id: "secondary", name: "Secondary", color: "#f5d894" },
      { id: "tertiary", name: "Tertiary", color: "#c48542" },
      { id: "quaternary", name: "Quaternary", color: "#9dac53" },
    ],
    assignments: {
      seasonTitleFront: "primary",
      footerShape: "primary",
      qrCodeEcho3: "tertiary",
      sundayNightText: "secondary",
      onyxLogo: "secondary",
      seasonTitleEcho1: "secondary",
      doorsShowtimeText: "secondary",
      qrCodeEcho2: "secondary",
      seasonTitleEcho2: "tertiary",
      nevadaTheatreLogo: "tertiary",
      nevadaTheatreText: "tertiary",
      allAgesText: "tertiary",
      ticketPriceText: "tertiary",
      qrArrow: "tertiary",
      domainText: "tertiary",
      qrCodeFront: "primary",
      seasonTitleEcho3: "quaternary",
      qrCodeEcho1: "quaternary",
      background: "tertiary",
    },
  },
  Summer: {
    categories: [
      { id: "primary", name: "Primary", color: "#28729b" },
      { id: "secondary", name: "Secondary", color: "#cbe0ef" },
      { id: "tertiary", name: "Tertiary", color: "#f2d990" },
      { id: "quaternary", name: "Quaternary", color: "#e39093" },
      { id: "custom-1787537813167", name: "Color 5", color: "#db635d" },
    ],
    assignments: {
      seasonTitleFront: "primary",
      footerShape: "primary",
      qrCodeEcho3: "primary",
      sundayNightText: "secondary",
      onyxLogo: "secondary",
      seasonTitleEcho1: "secondary",
      doorsShowtimeText: "secondary",
      qrCodeEcho2: "primary",
      seasonTitleEcho2: "tertiary",
      nevadaTheatreLogo: "tertiary",
      nevadaTheatreText: "tertiary",
      allAgesText: "tertiary",
      ticketPriceText: "tertiary",
      qrArrow: "tertiary",
      domainText: "tertiary",
      qrCodeFront: "tertiary",
      seasonTitleEcho3: "custom-1787537813167",
      qrCodeEcho1: "custom-1787537813167",
      background: "quaternary",
    },
  },
  Spring: {
    categories: [
      { id: "primary", name: "Primary", color: "#f9f06f" },
      { id: "secondary", name: "Secondary", color: "#aad8aa" },
      { id: "tertiary", name: "Tertiary", color: "#755888" },
      { id: "quaternary", name: "Quaternary", color: "#e193db" },
    ],
    assignments: {
      seasonTitleFront: "primary",
      footerShape: "primary",
      qrCodeEcho3: "quaternary",
      sundayNightText: "secondary",
      onyxLogo: "secondary",
      seasonTitleEcho1: "quaternary",
      doorsShowtimeText: "quaternary",
      qrCodeEcho2: "secondary",
      seasonTitleEcho2: "tertiary",
      nevadaTheatreLogo: "tertiary",
      nevadaTheatreText: "tertiary",
      allAgesText: "tertiary",
      ticketPriceText: "tertiary",
      qrArrow: "tertiary",
      domainText: "tertiary",
      qrCodeFront: "tertiary",
      seasonTitleEcho3: "secondary",
      qrCodeEcho1: "primary",
      background: "tertiary",
    },
  },
  Winter: {
    categories: [
      { id: "primary", name: "Primary", color: "#1f3c61" },
      { id: "secondary", name: "Secondary", color: "#c1e2f3" },
      { id: "tertiary", name: "Tertiary", color: "#8e99a1" },
      { id: "quaternary", name: "Quaternary", color: "#7da4af" },
      { id: "custom-1787538811986", name: "Color 5", color: "#696969" },
    ],
    assignments: {
      seasonTitleFront: "primary",
      footerShape: "primary",
      qrCodeEcho3: "primary",
      sundayNightText: "secondary",
      onyxLogo: "secondary",
      seasonTitleEcho1: "secondary",
      doorsShowtimeText: "secondary",
      qrCodeEcho2: "quaternary",
      seasonTitleEcho2: "custom-1787538811986",
      nevadaTheatreLogo: "tertiary",
      nevadaTheatreText: "tertiary",
      allAgesText: "tertiary",
      ticketPriceText: "tertiary",
      qrArrow: "tertiary",
      domainText: "tertiary",
      qrCodeFront: "secondary",
      seasonTitleEcho3: "quaternary",
      qrCodeEcho1: "custom-1787538811986",
      background: "quaternary",
    },
  },
  Custom: {
    categories: [
      { id: "primary", name: "Primary", color: "#f0dfb2" },
      { id: "secondary", name: "Secondary", color: "#8a8a8a" },
      { id: "tertiary", name: "Tertiary", color: "#000000" },
      { id: "quaternary", name: "Quaternary", color: "#454545" },
    ],
    assignments: {
      seasonTitleFront: "primary",
      footerShape: "primary",
      qrCodeEcho3: "primary",
      sundayNightText: "secondary",
      onyxLogo: "secondary",
      seasonTitleEcho1: "secondary",
      doorsShowtimeText: "secondary",
      qrCodeEcho2: "quaternary",
      seasonTitleEcho2: "tertiary",
      nevadaTheatreLogo: "tertiary",
      nevadaTheatreText: "tertiary",
      allAgesText: "tertiary",
      ticketPriceText: "tertiary",
      qrArrow: "tertiary",
      domainText: "tertiary",
      qrCodeFront: "tertiary",
      seasonTitleEcho3: "quaternary",
      qrCodeEcho1: "secondary",
      background: "quaternary",
    },
  },
};

/** A fresh copy of the season's factory palette — cloned so a caller mutating the result (or the deepMergeDefaults layering a per-browser saved override on top, in userDefaults.ts) never touches the shared constant. */
export function defaultPaletteForSeason(season: Season): ColorPalette {
  const p = FACTORY_PALETTES[season];
  return { categories: p.categories.map((c) => ({ ...c })), assignments: { ...p.assignments } };
}

export function isBuiltinCategory(id: string): boolean {
  return BUILTIN_CATEGORY_IDS.includes(id);
}

export function nextAddedCategoryName(existing: ColorPaletteCategory[]): string {
  return `Color ${existing.length + 1}`;
}

/** The hex color a given element currently resolves to under this palette. */
export function resolveElementColor(palette: ColorPalette, elementId: ColorableElementId): string {
  const categoryId = palette.assignments[elementId];
  const category = palette.categories.find((c) => c.id === categoryId);
  return category?.color ?? palette.categories[0]?.color ?? "#000000";
}

/** Applies every element's resolved palette color onto a theme, leaving everything else (position, scale, spacing...) untouched. */
export function applyPaletteToTheme(theme: CalendarTheme, palette: ColorPalette): CalendarTheme {
  const color = (id: ColorableElementId) => resolveElementColor(palette, id);
  return {
    ...theme,
    palette,
    background: { ...theme.background, value: color("background") },
    headerFooter: {
      ...theme.headerFooter,
      footerShape: { ...theme.headerFooter.footerShape, color: color("footerShape") },
      sundayNightText: { ...theme.headerFooter.sundayNightText, color: color("sundayNightText") },
      onyxLogo: { ...theme.headerFooter.onyxLogo, color: color("onyxLogo") },
      doorsShowtimeText: { ...theme.headerFooter.doorsShowtimeText, color: color("doorsShowtimeText") },
      nevadaTheatreLogo: { ...theme.headerFooter.nevadaTheatreLogo, color: color("nevadaTheatreLogo") },
      nevadaTheatreText: { ...theme.headerFooter.nevadaTheatreText, color: color("nevadaTheatreText") },
      allAgesText: { ...theme.headerFooter.allAgesText, color: color("allAgesText") },
      ticketPriceText: { ...theme.headerFooter.ticketPriceText, color: color("ticketPriceText") },
      qrArrow: { ...theme.headerFooter.qrArrow, color: color("qrArrow") },
      domainText: { ...theme.headerFooter.domainText, color: color("domainText") },
      qrCode: {
        ...theme.headerFooter.qrCode,
        color: color("qrCodeFront"),
        echo: theme.headerFooter.qrCode.echo && {
          ...theme.headerFooter.qrCode.echo,
          echo1Color: color("qrCodeEcho1"),
          echo2Color: color("qrCodeEcho2"),
          echo3Color: color("qrCodeEcho3"),
        },
      },
    },
    seasonTitle: {
      ...theme.seasonTitle,
      frontColor: color("seasonTitleFront"),
      echo1Color: color("seasonTitleEcho1"),
      echo2Color: color("seasonTitleEcho2"),
      echo3Color: color("seasonTitleEcho3"),
    },
  };
}
