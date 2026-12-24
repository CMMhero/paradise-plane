import { SAP_TRACK_INFO, SapTrack, type SapPracticeResult } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router";
import { ItemPlayer } from "../../components/sap-lab/item-player";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { usePracticeAnswer, useRunStep, useSapPractice } from "../../hooks/use-sap-lab";
import { sapPracticeKey } from "../../lib/sap-lab-api";
import { usePlazaLocation } from "../../plaza-context";
import { NotFoundPage } from "../not-found-page";

function Session({ track }: { track: SapTrack }) {
  const { href } = usePlazaLocation();
  const client = useQueryClient();
  const [extra, setExtra] = useState(false);
  const next = useSapPractice(track, extra);
  const answer = usePracticeAnswer(track);
  const step = useRunStep(track);
  const [done, setDone] = useState<SapPracticeResult | null>(null);
  const info = SAP_TRACK_INFO[track];

  const advance = () => {
    setDone(null);
    answer.reset();
    void client.invalidateQueries({ queryKey: sapPracticeKey(track, extra) });
  };

  return (
    <section className="flex flex-col gap-4">
      <PageHeader back={{ to: href("/games?tab=sap-lab"), label: "SAP Lab" }} title={info.label} />

      {next.error ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-13">Didn't load.</p>
          <Button variant="outline" onClick={() => void next.refetch()}>
            Try again
          </Button>
        </Card>
      ) : next.data?.item ? (
        <>
          <p className="text-13 text-secondary tabular-nums">
            {next.data.due} due · {next.data.fresh} new
            {next.data.extra && " · extra practice, answers do not move items up"}
          </p>
          <ItemPlayer
            key={next.data.item.id}
            view={next.data.item}
            result={done?.result ?? null}
            pending={answer.isPending}
            run={next.data.run}
            stepping={step.isPending}
            stepFailed={step.isError}
            onStep={(at, option) => step.mutate({ item_id: next.data.item!.id, mode: "practice", step: at, option })}
            onSubmit={(given) =>
              answer.mutate({ itemId: next.data.item!.id, answer: given }, { onSuccess: (result) => setDone(result) })
            }
            after={
              done && (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-13 text-secondary tabular-nums">
                    {done.mastery.reset
                      ? "Back to box 1, again tomorrow."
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
            <p className="text-13 text-danger-primary" role="alert">
              {answer.error.message === "daily_locked"
                ? "That item is in today's Daily SAP. Answer it there first."
                : "That answer wasn't saved. Try again."}
            </p>
          )}
        </>
      ) : next.data ? (
        <Card className="flex flex-col items-start gap-3">
          <h2 className="text-14 font-semibold">Nothing due</h2>
          <p className="text-13 text-secondary">
            {next.data.next_due_on ? `Next review ${next.data.next_due_on}.` : "No items yet."}
          </p>
          {next.data.next_due_on && !extra && (
            <Button
              variant="outline"
              onClick={() => {
                setExtra(true);
                setDone(null);
              }}
            >
              Practice anyway
            </Button>
          )}
        </Card>
      ) : (
        <p className="text-13 text-secondary" aria-busy>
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
