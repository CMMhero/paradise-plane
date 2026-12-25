import { CircleHelp, Hand, Keyboard, Lightbulb, MousePointer2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useBackLayer } from "../../../features/lobby/use-back-closes";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../ui/dialog";
import { Hint } from "../../ui/tooltip";
import { GUIDES, type GuideGame } from "./guides";
import { sawGuide, seenGuide } from "./seen";

export type { GuideGame } from "./guides";

const CONTROLS: readonly { key: "mouse" | "touch" | "keys"; label: string; Icon: LucideIcon }[] = [
  { key: "mouse", label: "Mouse", Icon: MousePointer2 },
  { key: "touch", label: "Touch", Icon: Hand },
  { key: "keys", label: "Keyboard", Icon: Keyboard },
];

function GuideBody({ game }: { game: GuideGame }) {
  const guide = GUIDES[game];
  return (
    <>
      <ol className="flex flex-col gap-3">
        {guide.steps.map(({ picture, text }, i) => (
          <li key={text} className="flex items-center gap-3">
            {picture}
            <p className="min-w-0 text-13 leading-snug">
              <b className="mr-1 text-accent-primary tabular-nums">{i + 1}.</b>
              {text}
            </p>
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1.5 rounded-xl bg-layer-1 p-3 text-13">
        {CONTROLS.map(({ key, label, Icon }) => (
          <div key={key} className="contents">
            <dt className="flex items-center gap-1.5 font-medium">
              <Icon className="size-4 text-secondary" aria-hidden />
              {label}
            </dt>
            <dd className="text-secondary">{guide.controls[key]}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-1 text-13">
        <h3 className="font-semibold">Points, XP and streak</h3>
        <p className="text-secondary">{guide.points}</p>
        <p className="text-secondary">{guide.streak}</p>
      </div>
      <p className="flex items-start gap-2 rounded-xl bg-accent-subtle p-3 text-13">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-primary" aria-hidden />
        <span>{guide.tip}</span>
      </p>
    </>
  );
}

type Props = {
  game: GuideGame;
  /**
   * How often this person has finished the game, null while that is not known yet. The guide opens by itself for
   * somebody who never has, once in this browser.
   */
  played: number | null;
  /** In a narrow bar: the question mark only. */
  compact?: boolean;
  className?: string;
  /** The guide opened or closed, for a game that has to hold still behind it. */
  onOpenChange?: (open: boolean) => void;
};

/** "How to play", at the top right of every game: a short guide that Escape, a tap outside and Back close. */
export function HowToPlay({ game, played, compact = false, className, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const show = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  const guide = GUIDES[game];
  const [asked, setAsked] = useState(false);
  if (!asked && played !== null) {
    setAsked(true);
    // A guide for new rules also opens for people who know the old ones.
    if ((played === 0 || guide.edition) && !seenGuide(game, guide.edition)) setOpen(true);
  }
  useBackLayer(open, () => show(false));

  const button = (
    <Button
      type="button"
      variant={compact ? "ghost" : "outline"}
      size={compact ? "icon" : "sm"}
      aria-label={compact ? "How to play" : undefined}
      aria-haspopup="dialog"
      className={cn(!compact && "pointer-coarse:min-h-10", className)}
      onClick={() => show(true)}
      data-testid="how-to-play"
    >
      <CircleHelp aria-hidden />
      {!compact && "How to play"}
    </Button>
  );
  return (
    <>
      {compact ? <Hint label="How to play">{button}</Hint> : button}
      <Dialog open={open} onOpenChange={show}>
        <DialogContent
          className="sm:max-w-lg"
          // The game behind listens for keys on the window; the ones pressed in here are not for it.
          onKeyDown={(event) => event.stopPropagation()}
          onOpenAutoFocus={() => sawGuide(game, guide.edition)}
        >
          <DialogHeader>
            <DialogTitle>How to play {guide.title}</DialogTitle>
            <DialogDescription>{guide.goal}</DialogDescription>
          </DialogHeader>
          <GuideBody game={game} />
          <DialogClose asChild>
            <Button className="min-h-10 sm:justify-self-start">Got it</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </>
  );
}
