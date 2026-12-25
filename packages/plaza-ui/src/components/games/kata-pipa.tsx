import type { LetterMark, ScoredGuess } from "@plaza/contracts";
import { CornerDownLeft, Delete } from "lucide-react";
import type { CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import "./kata-pipa.css";

const MARK_STYLE: Record<LetterMark, string> = {
  hit: "border-transparent bg-success-primary text-white dark:bg-success-primary",
  near: "border-transparent bg-warning-primary text-primary",
  miss: "border-transparent bg-(--txt-tertiary) text-inverse",
};

/** A marked keyboard key keeps its colour under the pointer (Button's secondary hover would grey it). */
const MARK_HOVER: Record<LetterMark, string> = {
  hit: "hover:bg-success-primary",
  near: "hover:bg-warning-primary",
  miss: "hover:bg-(--txt-tertiary)",
};

/** Colour is never the only signal: each mark also has a glyph. */
const MARK_GLYPH: Record<LetterMark, string> = { hit: "✓", near: "●", miss: "✕" };

const MARK_LABEL: Record<LetterMark, string> = {
  hit: "correct spot",
  near: "in the word, wrong spot",
  miss: "not in the word",
};

function MarkGlyph({ mark }: { mark: LetterMark }) {
  return (
    <span
      aria-hidden
      data-mark={mark}
      className="absolute top-0.5 right-1 text-[10px] leading-none font-bold opacity-90"
    >
      {MARK_GLYPH[mark]}
    </span>
  );
}

export function describeGuess({ word, marks }: ScoredGuess): string {
  return word
    .split("")
    .map((letter, i) => `${letter} ${MARK_LABEL[marks[i]!]}`)
    .join(", ");
}

type BoardProps = {
  guesses: readonly ScoredGuess[];
  current: string;
  maxGuesses: number;
  wordLength: number;
  shake: boolean;
  /** The typed word is on its way to the server. */
  sending?: boolean;
  /** The row that was just scored: its tiles turn over one by one. */
  turning?: number | null;
  /** The row that solved it: its tiles hop. */
  cheering?: number | null;
};

const TURN_STEP_MS = 95;
/** From a scored guess to its last tile face up. */
export const revealMs = (wordLength: number) => (wordLength - 1) * TURN_STEP_MS + 420;

export function KataPipaBoard({
  guesses,
  current,
  maxGuesses,
  wordLength,
  shake,
  sending = false,
  turning = null,
  cheering = null,
}: BoardProps) {
  const rows = Array.from({ length: maxGuesses }, (_, row) => {
    const guess = guesses[row];
    if (guess) return { kind: "scored" as const, guess };
    return { kind: row === guesses.length ? ("typing" as const) : ("empty" as const), letters: current };
  });

  return (
    <ol className="grid w-full max-w-[min(20rem,100%)] gap-1.5" aria-label="Guesses">
      {rows.map((row, r) => (
        <li
          key={r}
          className={cn("grid gap-1.5", row.kind === "typing" && shake && "pz-shake")}
          style={{ gridTemplateColumns: `repeat(${wordLength}, minmax(0, 1fr))` }}
          aria-label={
            row.kind === "scored"
              ? `Guess ${r + 1}: ${describeGuess(row.guess)}`
              : row.kind === "typing"
                ? `Guess ${r + 1}, typing: ${current || "empty"}`
                : `Guess ${r + 1}, empty`
          }
        >
          {Array.from({ length: wordLength }, (_, i) => {
            const letter = row.kind === "scored" ? row.guess.word[i] : row.kind === "typing" ? row.letters[i] : "";
            const mark = row.kind === "scored" ? row.guess.marks[i] : undefined;
            return (
              <span
                key={i}
                aria-hidden
                className={cn(
                  "relative grid aspect-square place-items-center rounded-md border-2 text-24 font-bold uppercase select-none",
                  mark ? MARK_STYLE[mark] : letter ? "border-strong/40" : "border-subtle",
                  row.kind === "typing" && letter && (sending ? "pz-sent" : "pz-typed"),
                  r === turning && "pz-turn",
                  r === cheering && "pz-hop",
                )}
                style={{ "--i": i } as CSSProperties}
              >
                {letter}
                {mark && <MarkGlyph mark={mark} />}
              </span>
            );
          })}
        </li>
      ))}
    </ol>
  );
}

const KEY_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"] as const;
const RANK: Record<LetterMark, number> = { miss: 0, near: 1, hit: 2 };

/** The best mark each letter has earned so far, for the on-screen keyboard. */
export function letterMarks(guesses: readonly ScoredGuess[]): Map<string, LetterMark> {
  const best = new Map<string, LetterMark>();
  for (const { word, marks } of guesses) {
    word.split("").forEach((letter, i) => {
      const mark = marks[i]!;
      const seen = best.get(letter);
      if (!seen || RANK[mark] > RANK[seen]) best.set(letter, mark);
    });
  }
  return best;
}

type KeyboardProps = {
  marks: ReadonlyMap<string, LetterMark>;
  disabled: boolean;
  onKey: (key: string) => void;
};

/**
 * Keys use `aria-disabled`, not `disabled`, so a focused key keeps focus (and keyboard use)
 * while a guess is on its way.
 */
export function KataPipaKeyboard({ marks, disabled, onKey: press }: KeyboardProps) {
  const onKey = (value: string) => {
    if (!disabled) press(value);
  };
  const key =
    "relative flex h-12 min-w-0 max-sm:min-w-0 flex-1 items-center justify-center rounded-md px-0 text-14 font-semibold uppercase select-none outline-none focus-visible:ring-2 focus-visible:ring-accent-strong active:scale-95 @max-xl/page:h-12 @max-xl/page:min-w-0 @xl/page:h-14";
  return (
    <div
      className="flex w-full max-w-lg flex-col gap-1 @xl/page:gap-1.5"
      role="group"
      aria-label="Keyboard"
      onMouseDown={(event) => event.preventDefault()}
    >
      {KEY_ROWS.map((letters, r) => (
        <div key={letters} className="flex gap-1 @xl/page:gap-1.5">
          {r === 2 && (
            <Button
              type="button"
              variant="secondary"
              className={cn(key, "flex-[1.5] bg-layer-2 text-primary")}
              onClick={() => onKey("Enter")}
              aria-disabled={disabled || undefined}
              aria-label="Enter guess"
            >
              <CornerDownLeft className="size-5" aria-hidden />
            </Button>
          )}
          {letters.split("").map((letter) => {
            const mark = marks.get(letter);
            return (
              <Button
                key={letter}
                type="button"
                variant="secondary"
                className={cn(key, mark ? cn(MARK_STYLE[mark], MARK_HOVER[mark]) : "bg-layer-2 text-primary")}
                onClick={() => onKey(letter)}
                aria-disabled={disabled || undefined}
                aria-label={mark ? `${letter}, ${MARK_LABEL[mark]}` : letter}
              >
                {letter}
                {mark && <MarkGlyph mark={mark} />}
              </Button>
            );
          })}
          {r === 2 && (
            <Button
              type="button"
              variant="secondary"
              className={cn(key, "flex-[1.5] bg-layer-2 text-primary")}
              onClick={() => onKey("Backspace")}
              aria-disabled={disabled || undefined}
              aria-label="Delete letter"
            >
              <Delete className="size-5" aria-hidden />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
