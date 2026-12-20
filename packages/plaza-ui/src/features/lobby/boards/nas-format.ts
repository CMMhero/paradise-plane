import type { HostNasEntry } from "../../../host-lobby-tools";

/** The NAS panel's pure parts: breadcrumbs, sizes, dates, the name filter and what can be previewed. */

/** `Finance/2026/Q4` → Share › Finance › 2026 › Q4, each step with the path it opens. */
export function nasCrumbs(path: string): { name: string; path: string }[] {
  const parts = path.split("/").filter(Boolean);
  return parts.map((name, index) => ({ name, path: parts.slice(0, index + 1).join("/") }));
}

/** The folder above `path`, or null at the top of the share. */
export function nasParent(path: string): string | null {
  const parts = path.split("/").filter(Boolean);
  return parts.length === 0 ? null : parts.slice(0, -1).join("/");
}

const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** `1536` → `1.5 KB`. Empty for folders. */
export function nasSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return "";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 || value >= 10 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`;
}

/** A short local date and time, or empty when the share gave none. */
export function nasDate(iso: string | null, locale?: string): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time);
}

/** Entries whose name holds every word of `query`, folders first (the host's order is kept within each). */
export function nasFilter(entries: readonly HostNasEntry[], query: string): HostNasEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = entries.filter((entry) => words.every((word) => entry.name.toLowerCase().includes(word)));
  return [...hits.filter((entry) => entry.dir), ...hits.filter((entry) => !entry.dir)];
}

export type NasPreviewKind = "image" | "pdf" | "text";

const PREVIEW: Record<string, { kind: NasPreviewKind; type: string }> = {
  png: { kind: "image", type: "image/png" },
  jpg: { kind: "image", type: "image/jpeg" },
  jpeg: { kind: "image", type: "image/jpeg" },
  gif: { kind: "image", type: "image/gif" },
  webp: { kind: "image", type: "image/webp" },
  bmp: { kind: "image", type: "image/bmp" },
  pdf: { kind: "pdf", type: "application/pdf" },
  txt: { kind: "text", type: "text/plain" },
  csv: { kind: "text", type: "text/plain" },
  log: { kind: "text", type: "text/plain" },
  json: { kind: "text", type: "text/plain" },
  md: { kind: "text", type: "text/plain" },
  xml: { kind: "text", type: "text/plain" },
};

/** The largest file each preview reads: the share sends whole files, with no ranges. */
export const PREVIEW_LIMIT: Record<NasPreviewKind, number> = {
  image: 15 * 1024 * 1024,
  pdf: 25 * 1024 * 1024,
  text: 512 * 1024,
};

/**
 * How `entry` can be previewed, with the type the lobby gives the bytes (never the host's: an HTML
 * file named `.txt` stays text), or null when it cannot (a folder, another type, too big).
 * SVG is left out on purpose: it can carry script.
 */
export function nasPreview(entry: HostNasEntry): { kind: NasPreviewKind; type: string } | null {
  if (entry.dir) return null;
  const dot = entry.name.lastIndexOf(".");
  const known = dot > 0 ? PREVIEW[entry.name.slice(dot + 1).toLowerCase()] : undefined;
  if (!known) return null;
  if (entry.size !== null && entry.size > PREVIEW_LIMIT[known.kind]) return null;
  return known;
}
