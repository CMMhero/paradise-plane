import type { SpecMatchMove, SpecMatchToday } from "@plaza/contracts";
import { useEffect, useRef, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { ResultDialog } from "../../components/games/result-dialog";
import { LookupCard } from "../../components/games/spec-lookup";
import { InquiryDesk, InquiryReview, openPiece, SameThing } from "../../components/games/spec-match";
import { Button } from "../../components/ui/button";
import { useGame, useGameMove, type CardFor } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";
import { cn } from "../../lib/utils";

const slipsText = (slips: number) => (slips === 0 ? "No slips" : `${slips} ${slips === 1 ? "slip" : "slips"}`);

/** Where the round is: a dot for each inquiry and one for the bonus. */
function Progress({ today, at }: { today: SpecMatchToday; at: number }) {
  const total = today.inquiry_total + 1;
  return (
    <ol
      className="flex gap-1.5"
      aria-label={at < today.inquiry_total ? `Inquiry ${at + 1} of ${today.inquiry_total}` : "Bonus round"}
    >
      {Array.from({ length: total }, (_, i) => (
        <li
          key={i}
          className={cn(
            "h-2 rounded-full transition-[width,background-color]",
            i === at ? "w-7 bg-accent-primary" : i < at ? "w-3 bg-success-primary" : "w-3 bg-layer-3",
          )}
        />
      ))}
    </ol>
  );
}

function Round({ card }: { card: CardFor<"spec-match"> }) {
  const move = useGameMove("spec-match");
  const { today } = card;
  const done = today.inquiries.filter((inquiry) => inquiry.line !== null).length;
  /** The inquiry on the desk. A finished one stays until the player goes on. */
  const [at, setAt] = useState(done);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const inquiry = today.inquiries[at];
  const open = inquiry ? openPiece(inquiry) : null;

  const send = (next: SpecMatchMove, value: string) => {
    if (move.isPending) return;
    setSending(value);
    setNotice(null);
    move.mutate(
      { date: today.date, move: next },
      {
        onError: (failure) => setNotice(refusalText(failure, "Could not reach Plaza. Try again.")),
        onSettled: () => setSending(null),
      },
    );
  };
  const go = () => {
    setAt(at + 1);
    top.current?.scrollIntoView?.({ block: "nearest" });
  };

  const latest = useRef<(key: string) => boolean>(() => false);
  useEffect(() => {
    latest.current = (key) => {
      const option = open?.options[Number(key) - 1];
      if (!option || open!.tried.includes(option.value)) return false;
      send({ type: "pick", inquiry: at, field: open!.field, value: option.value }, option.value);
      return true;
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if ((event.target as Element).closest?.("input, textarea, [contenteditable], [role=dialog]")) return;
      if (latest.current(event.key)) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div ref={top} className="flex scroll-mt-20 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Progress today={today} at={at} />
          <span className="text-13 text-secondary tabular-nums" role="status">
            {slipsText(today.slips)}
          </span>
        </div>
        <LookupCard used={today.looked_up} free={false} onOpen={() => send({ type: "lookup" }, "lookup")} />
      </div>
      {notice && (
        <p className="text-13 text-danger-primary" role="alert">
          {notice}
        </p>
      )}
      {inquiry ? (
        <InquiryDesk
          key={at}
          inquiry={inquiry}
          sending={sending}
          onPick={(field, value) => send({ type: "pick", inquiry: at, field, value }, value)}
          next={{ label: at + 1 < today.inquiry_total ? "Next inquiry" : "Bonus round", go }}
        />
      ) : (
        <SameThing
          questions={today.same}
          total={today.same_total}
          sending={sending !== null}
          onAnswer={(same) =>
            send({ type: "same", question: today.same.findIndex(({ answer }) => answer === null), same }, "same")
          }
        />
      )}
    </div>
  );
}

export function SpecMatchPage() {
  const { card, error, refetch } = useGame("spec-match");
  const today = card?.today;
  const [resultOpen, setResultOpen] = useState(false);
  const ended = today?.status === "won" || today?.status === "lost";
  /** Played here: when it ends, the last answer stays in view for a moment before the result opens. */
  const [live, setLive] = useState(false);
  if (today && !ended && !live) setLive(true);
  useEffect(() => {
    if (!ended || !live) return;
    const timer = setTimeout(() => {
      setLive(false);
      setResultOpen(true);
    }, 1600);
    return () => clearTimeout(timer);
  }, [ended, live]);
  const over = ended && !live;
  const missed = (today?.inquiries ?? []).flatMap(({ pieces }) =>
    pieces.flatMap((piece) => (piece.tried.length > 0 && piece.tell ? [piece.tell] : [])),
  );

  return (
    <GamePageFrame
      game="spec-match"
      title="Spec Match"
      number={today?.number}
      error={error}
      onRetry={() => void refetch()}
    >
      {card && today && (
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
          {!over ? (
            <Round key={today.date} card={card} />
          ) : today.old_rules ? (
            <p className="rounded-xl bg-layer-1 p-4 text-13">
              You finished today's Spec Match before its new rules came. The new game starts for you tomorrow.
            </p>
          ) : (
            <>
              <p className="text-13">
                {today.inquiry_total} inquiries translated, {slipsText(today.slips).toLowerCase()}. New ones tomorrow.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setResultOpen(true)}>See result and share</Button>
                <LookupCard used free onOpen={() => undefined} />
              </div>
              <InquiryReview inquiries={today.inquiries} />
            </>
          )}
          {today.share && (
            <ResultDialog
              open={resultOpen}
              onOpenChange={setResultOpen}
              won={today.status === "won"}
              title={today.slips === 0 ? "All translated, no slips" : `All translated, ${slipsText(today.slips)}`}
              summary={`${today.inquiry_total} inquiries are now clean item lines.`}
              share={today.share}
              stats={card.stats}
              game="spec-match"
              card={card}
              highlight={today.won_label ?? undefined}
              remember={[...new Set(missed)].slice(0, 3)}
            />
          )}
        </div>
      )}
    </GamePageFrame>
  );
}
