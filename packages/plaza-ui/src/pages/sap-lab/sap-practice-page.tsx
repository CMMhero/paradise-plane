import { SAP_TRACK_INFO, SapTrack, type SapPracticeResult } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { ItemPlayer } from "../../components/sap-lab/item-player";
import { Button } from "../../components/ui/button";
import { usePracticeAnswer, useSapPractice } from "../../hooks/use-sap-lab";
import { sapPracticeKey } from "../../lib/sap-lab-api";
import { usePlazaLocation } from "../../plaza-context";
import { NotFoundPage } from "../not-found-page";

function Session({ track }: { track: SapTrack }) {
  const { href } = usePlazaLocation();
  const client = useQueryClient();
  const [extra, setExtra] = useState(false);
  const next = useSapPractice(track, extra);
  const answer = usePracticeAnswer(track);
  const [done, setDone] = useState<SapPracticeResult | null>(null);
  const info = SAP_TRACK_INFO[track];

  const advance = () => {
    setDone(null);
    answer.reset();
    void client.invalidateQueries({ queryKey: sapPracticeKey(track, extra) });
  };

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link to={href("/games?tab=sap-lab")} className="w-fit text-14 text-secondary hover:text-primary">
          SAP Lab
        </Link>
        <h1 className="text-24 font-semibold tracking-tight">{info.label}</h1>
        <p className="max-w-prose text-14 text-secondary">{info.blurb}</p>
      </header>

      {next.error ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-layer-1 p-5">
          <p className="text-14">The next item didn't load.</p>
          <Button variant="outline" onClick={() => void next.refetch()}>
            Try again
          </Button>
        </div>
      ) : next.data?.item ? (
        <>
          <p className="text-14 text-secondary tabular-nums">
            {next.data.due} due · {next.data.fresh} new
            {next.data.extra && " · extra practice: a right answer here does not move the item up"}
          </p>
          <ItemPlayer
            key={next.data.item.id}
            view={next.data.item}
            result={done?.result ?? null}
            pending={answer.isPending}
            onSubmit={(given) =>
              answer.mutate({ itemId: next.data.item!.id, answer: given }, { onSuccess: (result) => setDone(result) })
            }
            after={
              done && (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-14 text-secondary tabular-nums">
                    {done.mastery.reset
                      ? "Back to box 1: it comes again tomorrow."
                      : done.mastery.promoted
                        ? `Moved up to box ${done.mastery.box}.`
                        : `Stays in box ${done.mastery.box}.`}{" "}
                    Next review {done.mastery.due_on}.
                  </p>
                  <Button onClick={advance}>Next item</Button>
                </div>
              )
            }
          />
          {answer.error && (
            <p className="text-14 text-danger-primary" role="alert">
              {answer.error.message === "daily_locked"
                ? "That item is in today's Daily SAP. Answer it there first."
                : "That answer wasn't saved. Try again."}
            </p>
          )}
        </>
      ) : next.data ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-layer-1 p-5">
          <h2 className="font-semibold">Nothing due</h2>
          <p className="text-14 text-secondary">
            {next.data.next_due_on
              ? `You have seen every item in this track. The next review is ${next.data.next_due_on}.`
              : "There are no items here yet."}
          </p>
          {next.data.next_due_on && !extra && (
            <Button
              variant="outline"
              onClick={() => {
                setExtra(true);
                setDone(null);
              }}
            >
              Practise anyway
            </Button>
          )}
        </div>
      ) : (
        <p className="text-14 text-secondary" aria-busy>
          Loading
        </p>
      )}
    </section>
  );
}

/** `/sap-lab/practice/:track`: one item at a time, due ones first, with Leitner boxes behind it. */
export function SapPracticePage() {
  const track = SapTrack.safeParse(useParams().track);
  if (!track.success) return <NotFoundPage />;
  return <Session track={track.data} />;
}
