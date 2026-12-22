import { cn } from "../../../lib/utils";

/** Gold, silver and bronze, the same tones as the trophy cups in the Collection. */
export const MEDAL = {
  1: { name: "gold", hex: "#f0b94a" },
  2: { name: "silver", hex: "#cfd6df" },
  3: { name: "bronze", hex: "#c0763a" },
} as const;

export type MedalPlace = keyof typeof MEDAL;

export const medalOf = (rank: number | null): (typeof MEDAL)[MedalPlace] | undefined =>
  rank !== null && rank >= 1 && rank <= 3 ? MEDAL[rank as MedalPlace] : undefined;

export const rankText = (rank: number | null) => (rank === null ? "–" : String(rank));

/** The rank as a round chip. The top three wear their medal; ties share it. */
export function RankChip({ rank, className }: { rank: number | null; className?: string }) {
  const medal = medalOf(rank);
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-13 font-semibold tabular-nums",
        medal ? "text-[#2b2108]" : "bg-layer-2 text-secondary",
        className,
      )}
      style={medal ? { backgroundColor: medal.hex } : undefined}
    >
      {rankText(rank)}
    </span>
  );
}
