import { z } from "zod";

/**
 * How a person's Space looks: the preferences from Space's Profile > Preferences that change
 * colours, type and shape (the `TAMPILAN` registry in Space's `packages/types/src/tampilan.ts`),
 * plus the resolved light or dark mode. The keys and values mirror that registry exactly; the
 * Space repo's test `apps/web/tests/plaza-appearance.test.ts` fails when they drift.
 *
 * A signed-in Display reads the live attributes from Space. A paired screen has no Space session,
 * so the owner's browser sends a snapshot of this when the owner saves its board or pairs it, and
 * the server stores it with the board. Every field is optional (missing means Space's factory
 * value) and a value outside the list is dropped, not rejected: a newer Space can add a choice
 * without breaking an older Plaza. Unknown keys are stripped, so only these ever reach storage.
 */

const choice = <const V extends readonly [string, ...string[]]>(values: V) =>
  z.enum(values).optional().catch(undefined);

export const APPEARANCE_VALUES = {
  tema: ["light", "dark"],
  skema: ["bara", "senja", "sumi", "hutan", "netral", "kustom"],
  font: [
    "jakarta",
    "inter",
    "geist",
    "figtree",
    "bricolage",
    "archivo",
    "sora",
    "shantell",
    "jetbrains",
    "serif",
    "sistem",
  ],
  gerak: ["halus", "kurangi"],
  kepadatan: ["lega", "bawaan", "rapat"],
  ukuran_teks: ["s", "m", "l", "xl"],
  sudut: ["tajam", "lembut", "bulat"],
  pola: ["polos", "titik", "cetak_biru"],
} as const;

export const Appearance = z.object({
  tema: choice(APPEARANCE_VALUES.tema),
  skema: choice(APPEARANCE_VALUES.skema),
  /** Accent hue 0..359, used by the `kustom` scheme. */
  rona: z.int().min(0).max(359).optional().catch(undefined),
  font: choice(APPEARANCE_VALUES.font),
  gerak: choice(APPEARANCE_VALUES.gerak),
  kepadatan: choice(APPEARANCE_VALUES.kepadatan),
  ukuran_teks: choice(APPEARANCE_VALUES.ukuran_teks),
  sudut: choice(APPEARANCE_VALUES.sudut),
  pola: choice(APPEARANCE_VALUES.pola),
});
export type Appearance = z.infer<typeof Appearance>;

/** A value that parses but carries nothing is stored as null, so a neutral board stays small. */
export function cleanAppearance(input: unknown): Appearance | null {
  const parsed = Appearance.safeParse(input);
  if (!parsed.success) return null;
  const entries = Object.entries(parsed.data).filter(([, value]) => value !== undefined);
  return entries.length > 0 ? (Object.fromEntries(entries) as Appearance) : null;
}

/**
 * Lightness of the `kustom` accent per 30-degree hue band, copied from Space's `TERANG_RONA`
 * (`apps/web/core/lib/tampilan.ts`), which picks it so text on the accent stays readable. A paired
 * screen needs it to draw the same accent; Space's test compares the two tables.
 */
export const TERANG_RONA: readonly number[] = [0.53, 0.52, 0.51, 0.5, 0.5, 0.48, 0.47, 0.48, 0.5, 0.52, 0.53, 0.53];

export const terangRona = (rona: number): number =>
  TERANG_RONA[Math.floor((((rona % 360) + 360) % 360) / 30)] ?? TERANG_RONA[0]!;
