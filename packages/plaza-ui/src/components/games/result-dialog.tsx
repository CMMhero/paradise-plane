import type { GameStats } from "@plaza/contracts";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { GameStatsPanel } from "./game-stats";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  summary: string;
  share: string;
  stats: GameStats;
  highlight?: string;
};

/** End-of-game dialog: the result, a spoiler-free share text to copy, and the player's stats. */
export function ResultDialog({ open, onOpenChange, title, summary, share, stats, highlight }: Props) {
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
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{summary}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <pre
            className="rounded-lg border bg-layer-2/50 p-3 font-body text-13 leading-snug whitespace-pre-wrap"
            aria-label="Result to share"
          >
            {share}
          </pre>
          <Button onClick={copy} className="self-start" aria-live="polite">
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy result"}
          </Button>
        </div>
        <GameStatsPanel stats={stats} highlight={highlight} />
      </DialogContent>
    </Dialog>
  );
}
