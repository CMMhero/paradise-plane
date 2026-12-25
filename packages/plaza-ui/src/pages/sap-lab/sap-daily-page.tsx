import { SAP_TRACK_INFO, type SapDailyCard, type SapDailyPart, type SapTrack } from "@plaza/contracts";
import { GameIcon } from "../../components/games/game-icon";
import { HowToPlay } from "../../components/games/how-to";
import { BookOpen, Check, CircleCheck, CircleX, Copy, Flag } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { ItemPlayer } from "../../components/sap-lab/item-player";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { useDailyAnswer, useRunStep, useSapDaily } from "../../hooks/use-sap-lab";
import { scrollToTopOf } from "../../lib/scroll-to-top-of";
import { SapLabRequestError } from "../../lib/sap-lab-api";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { SapPractice } from "./sap-practice";

const PART_LABEL: Record<SapDailyPart, string> = {
  "warm-up": "Warm-up",
  review: "Review",
  spot: "Spot the error",
  process: "Process run",
};

/** The track to go on with: that of the first miss, else of the process run at the end. */
function nextTrack(card: SapDailyCard): SapTrack {
  const missed = card.items.find((entry) => entry.result && !entry.result.correct);
  return (missed ?? card.items.at(-1)!).view.track;
}

/** What the day taught, one line per item, and where to go on. */
function WrapUp({ card, onOpen }: { card: SapDailyCard; onOpen: (index: number) => void }) {
  const { href } = usePlazaLocation();
  const [copied, setCopied] = useState(false);
  const track = nextTrack(card);
  const wiki = [...new Set(card.items.flatMap((entry) => entry.result?.wiki ?? []))];

  async function copy() {
    if (!card.share) return;
    try {
      await navigator.clipboard.writeText(card.share);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-16 font-semibold">
        Done for today: {card.score} of {card.items.length}
      </h2>
      <div className="flex flex-col gap-2">
        <h3 className="text-13 font-semibold text-secondary">What to take with you</h3>
        <ul className="flex flex-col gap-2">
          {card.items.map(({ view, result }, i) => {
            const Icon = result?.correct ? CircleCheck : CircleX;
            return (
              <li key={view.id}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onOpen(i)}
                  className="flex h-auto w-full items-start justify-start gap-3 rounded-lg bg-layer-2 p-3 text-left font-regular whitespace-normal outline-none hover:bg-layer-2-hover focus-visible:ring-2 focus-visible:ring-accent-strong"
                >
                  <Icon
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      result?.correct ? "text-success-primary" : "text-danger-primary",
                    )}
                    aria-label={result?.correct ? "Right" : "Missed"}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-14 font-medium">{result?.lesson}</span>
                    <span className="text-12 text-secondary">
                      {view.title} · {SAP_TRACK_INFO[view.track].label}
                      {result && !result.correct && " · comes back in your review"}
                    </span>
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
      {wiki.length > 0 && (
        <p className="flex gap-2 text-13 text-secondary">
          <BookOpen className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Read more in the wiki: SAP Tutorial, {wiki.join(", ")}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to={href(`/sap-lab/practice/${track}`)}>Practice {SAP_TRACK_INFO[track].label}</Link>
        </Button>
        <Button variant="outline" onClick={copy} aria-live="polite">
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy result"}
        </Button>
      </div>
      <p className="text-12 text-secondary tabular-nums">
        Played {card.stats.played} · perfect {card.stats.perfect} · streak {card.stats.current_streak} · best{" "}
        {card.stats.max_streak}
      </p>
    </Card>
  );
}

/** The Daily SAP: warm-up, review, a screen with a mistake and a process run, then the wrap-up. Practice by track is below it. */
export function SapDailyPage() {
  const { href } = usePlazaLocation();
  const daily = useSapDaily();
  const answer = useDailyAnswer();
  const step = useRunStep();
  const card = daily.data;
  const [viewing, setViewing] = useState<number | null>(null);
  const done = card?.status === "done";
  const open = card?.items.findIndex((entry) => !entry.result) ?? -1;
  /** One past the last item is the wrap-up. */
  const index = viewing ?? (open === -1 ? (card?.items.length ?? 0) : open);
  const entry = card?.items[index];
  const top = useRef<HTMLElement>(null);
  const go = (to: number) => {
    setViewing(to);
    // Items differ a lot in height, so the next one would open somewhere in its middle.
    scrollToTopOf(top.current);
    step.reset();
    answer.reset();
  };

  return (
    <section ref={top} className="flex scroll-mt-20 flex-col gap-4">
      <PageHeader
        back={{ to: href("/games"), label: "Games" }}
        title={
          <>
            <GameIcon game="daily-sap" className="mr-2.5 inline-block size-8 align-[-0.6rem]" />
            Daily SAP {card && <span className="ml-1 text-secondary tabular-nums">#{card.number}</span>}
          </>
        }
        actions={<HowToPlay game="daily-sap" played={card?.stats.played ?? null} />}
      />

      {daily.error ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-13">Didn't load.</p>
          <Button variant="outline" onClick={() => void daily.refetch()}>
            Try again
          </Button>
        </Card>
      ) : (
        card && (
          <>
            <nav aria-label="Items" className="flex gap-2">
              {card.items.map((item, i) => (
                <Button
                  key={item.view.id}
                  type="button"
                  variant="ghost"
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`${item.part ? PART_LABEL[item.part] : `Item ${i + 1}`}${item.result ? (item.result.correct ? ", right" : ", wrong") : ""}`}
                  onClick={() => go(i)}
                  className={cn(
                    "h-auto min-h-11 min-w-0 flex-1 rounded-lg bg-layer-1 px-1.5 py-1.5 text-12 leading-tight font-semibold whitespace-normal outline-none focus-visible:ring-2 focus-visible:ring-accent-strong sm:text-13",
                    i === index && "bg-accent-subtle text-accent-primary",
                    item.result && (item.result.correct ? "text-success-primary" : "text-danger-primary"),
                    item.result && i === index && (item.result.correct ? "bg-success-subtle" : "bg-danger-subtle"),
                  )}
                >
                  <span className="flex flex-col items-center gap-0.5 sm:flex-row sm:gap-1.5">
                    {item.result &&
                      (item.result.correct ? (
                        <CircleCheck className="size-3.5" aria-hidden />
                      ) : (
                        <CircleX className="size-3.5" aria-hidden />
                      ))}
                    {item.part ? PART_LABEL[item.part] : i + 1}
                  </span>
                </Button>
              ))}
              {done && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Wrap-up"
                  aria-current={index === card.items.length ? "step" : undefined}
                  onClick={() => go(card.items.length)}
                  className={cn(
                    "size-11 shrink-0 rounded-lg bg-layer-1",
                    index === card.items.length && "bg-accent-subtle text-accent-primary",
                  )}
                >
                  <Flag aria-hidden />
                </Button>
              )}
            </nav>
            {entry ? (
              <ItemPlayer
                key={entry.view.id}
                view={entry.view}
                result={entry.result}
                pending={answer.isPending}
                onSubmit={(given) => {
                  // Stay on this item, so its result is read before the next one opens.
                  setViewing(index);
                  answer.mutate({ card, itemId: entry.view.id, answer: given });
                }}
                run={entry.run}
                stepping={step.isPending}
                stepFailed={step.isError}
                onStep={(at, option) => {
                  setViewing(index);
                  step.mutate({ item_id: entry.view.id, mode: "daily", step: at, option });
                }}
                after={
                  open !== -1 ? (
                    <Button className="self-start" onClick={() => go(open)}>
                      Next: {card.items[open]!.part ? PART_LABEL[card.items[open]!.part!] : "next item"}
                    </Button>
                  ) : (
                    <Button className="self-start" onClick={() => go(card.items.length)}>
                      Wrap-up
                    </Button>
                  )
                }
              />
            ) : (
              done && <WrapUp card={card} onOpen={go} />
            )}
            {answer.error && (
              <p className="text-13 text-danger-primary" role="alert">
                {answer.error instanceof SapLabRequestError && answer.error.code === "day_changed"
                  ? "A new puzzle is out. Reloading."
                  : "That answer wasn't saved. Try again."}
              </p>
            )}
          </>
        )
      )}
      <SapPractice card={card} />
    </section>
  );
}
