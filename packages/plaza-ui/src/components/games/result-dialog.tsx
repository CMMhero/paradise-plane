import type { GameId, GameStats } from "@plaza/contracts";
import { Check, Copy } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { GameIcon } from "./game-icon";
import { GameStatsPanel } from "./game-stats";
import { GamePayRule, GameXpNote, type GameXpFacts } from "./game-xp";
import "./result-dialog.css";

type Props = {
  open: boolean;
  /** A win gets a short burst behind the game's sign; anything else only the picture. */
  won: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  summary: string;
  share: string;
  stats: GameStats;
  highlight?: string;
  game: GameId;
  /** What today's play paid, why, and what is left (the game card). */
  card: GameXpFacts;
  /** What to take away from today, for the games that teach. */
  remember?: readonly string[];
};

/** Bits of paper in the burst. */
const BITS = 14;

/** End-of-game dialog: the result, a spoiler-free share text to copy, and the player's stats. */
export function ResultDialog({
  open,
  won,
  onOpenChange,
  title,
  summary,
  share,
  stats,
  highlight,
  game,
  card,
  remember = [],
}: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(share);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <div className="flex items-center gap-4">
          <span className="pz-end" data-won={won || undefined} aria-hidden>
            {won &&
              Array.from({ length: BITS }, (_, i) => (
                <i key={i} style={{ "--i": i, "--far": i % 3 } as CSSProperties} />
              ))}
            <GameIcon game={game} className="relative size-16" />
          </span>
          <DialogHeader className="min-w-0 flex-1">
            <DialogTitle className="text-18 font-semibold">{title}</DialogTitle>
            <DialogDescription>{summary}</DialogDescription>
          </DialogHeader>
        </div>
        {remember.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-lg bg-accent-subtle p-3 text-13">
            <h3 className="font-semibold">Remember</h3>
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {remember.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <GameXpNote xp={card.xp} pay={card.pay} />
          <pre
            className="rounded-lg bg-layer-2 p-3 font-body text-13 leading-snug whitespace-pre-wrap"
            aria-label="Result to share"
          >
            {share}
          </pre>
          <Button onClick={copy} className="self-start" aria-live="polite">
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy result"}
          </Button>
        </div>
        <GamePayRule game={game} />
        <GameStatsPanel stats={stats} highlight={highlight} />
      </DialogContent>
    </Dialog>
  );
}
