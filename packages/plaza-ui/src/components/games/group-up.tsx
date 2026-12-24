import type { GroupUpGroup } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import "./kata-pipa.css";
import "./minigames.css";

/** Colour is never the only signal: each solved row also names its difficulty. */
export const LEVEL_NAME = ["Easiest", "Easy", "Tricky", "Trickiest"] as const;

export function SolvedGroup({ group }: { group: GroupUpGroup }) {
  return (
    <li
      className={cn(
        "pz-pop flex flex-col items-center gap-0.5 rounded-lg px-3 py-2.5 text-center",
        `pz-level-${group.level}`,
      )}
      aria-label={`${group.category}: ${group.words.join(", ")}. ${LEVEL_NAME[group.level]} group.`}
    >
      <span className="text-13 font-bold tracking-wide uppercase">{group.category}</span>
      <span className="text-13 leading-snug">{group.words.join(", ")}</span>
    </li>
  );
}

type GridProps = {
  words: readonly string[];
  selected: ReadonlySet<string>;
  disabled: boolean;
  shake: boolean;
  onToggle: (word: string) => void;
};

/** The terms still in play. Each tile is a toggle button, so Tab and Space work as well as taps. */
export function GroupUpGrid({ words, selected, disabled, shake, onToggle }: GridProps) {
  return (
    <ul className={cn("grid grid-cols-4 gap-1.5 @xl/page:gap-2", shake && "pz-shake")} aria-label="Terms">
      {words.map((word) => {
        const on = selected.has(word);
        return (
          <li key={word} className="min-w-0">
            <Button
              type="button"
              variant="secondary"
              aria-pressed={on}
              aria-disabled={disabled || undefined}
              onClick={() => !disabled && onToggle(word)}
              className={cn(
                "flex h-16 w-full items-center justify-center rounded-lg px-1 text-center font-bold uppercase leading-tight break-words whitespace-normal outline-none select-none @max-xl/page:h-16 @max-xl/page:min-w-0 @xl/page:h-20",
                "touch-manipulation focus-visible:ring-2 focus-visible:ring-accent-strong motion-safe:transition-colors motion-safe:active:scale-[0.97]",
                word.length > 9 ? "text-11 @xl/page:text-12" : "text-12 @xl/page:text-14",
                on ? "bg-inverse text-inverse hover:bg-inverse" : "bg-layer-2 text-primary hover:bg-layer-2-hover",
              )}
            >
              <span className="min-w-0 [overflow-wrap:anywhere] hyphens-auto">{word}</span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

export function MistakeDots({ left, max, label }: { left: number; max: number; label: string }) {
  return (
    <p className="flex items-center gap-2 text-13 text-secondary">
      {label}
      <span className="flex gap-1" aria-label={`${left} of ${max} left`} role="img">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={cn("size-2.5 rounded-full", i < left ? "bg-inverse" : "bg-layer-3")} />
        ))}
      </span>
    </p>
  );
}
