import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { ItemPlayer } from "../../components/sap-lab/item-player";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { useDailyAnswer, useSapDaily } from "../../hooks/use-sap-lab";
import { SapLabRequestError } from "../../lib/sap-lab-api";
import { usePlazaLocation } from "../../plaza-context";

/** The Daily SAP: five items in order, one answer each, a share grid at the end. */
export function SapDailyPage() {
  const { href } = usePlazaLocation();
  const daily = useSapDaily();
  const answer = useDailyAnswer();
  const [copied, setCopied] = useState(false);
  const card = daily.data;
  const current = card?.items.findIndex((entry) => !entry.result) ?? -1;
  const [viewing, setViewing] = useState<number | null>(null);
  const index = viewing ?? (current === -1 ? 0 : current);
  const entry = card?.items[index];

  async function copy() {
    if (!card?.share) return;
    try {
      await navigator.clipboard.writeText(card.share);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: href("/games?tab=sap-lab"), label: "SAP Lab" }}
        title={<>Daily SAP {card && <span className="ml-1 text-secondary tabular-nums">#{card.number}</span>}</>}
      />

      {daily.error ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-13">Didn't load.</p>
          <Button variant="outline" onClick={() => void daily.refetch()}>
            Try again
          </Button>
        </Card>
      ) : (
        card &&
        entry && (
          <>
            <nav aria-label="Items" className="flex flex-wrap gap-2">
              {card.items.map((item, i) => (
                <Button
                  key={item.view.id}
                  type="button"
                  variant="ghost"
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Item ${i + 1}${item.result ? (item.result.correct ? ", right" : ", wrong") : ""}`}
                  onClick={() => setViewing(i)}
                  className={`h-10 min-w-10 rounded-lg border px-2 text-14 font-semibold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50 ${
                    item.result
                      ? item.result.correct
                        ? "border-success-strong bg-success-primary/10"
                        : "border-danger-strong bg-danger-primary/10"
                      : i === index
                        ? "border-accent-strong bg-accent-primary/5"
                        : ""
                  }`}
                >
                  {i + 1}
                </Button>
              ))}
            </nav>
            <ItemPlayer
              key={entry.view.id}
              view={entry.view}
              result={entry.result}
              pending={answer.isPending}
              onSubmit={(given) => answer.mutate({ card, itemId: entry.view.id, answer: given })}
              after={
                index < card.items.length - 1 ? (
                  <Button className="self-start" onClick={() => setViewing(index + 1)}>
                    Next item
                  </Button>
                ) : null
              }
            />
            {answer.error && (
              <p className="text-13 text-danger-primary" role="alert">
                {answer.error instanceof SapLabRequestError && answer.error.code === "day_changed"
                  ? "A new puzzle is out. Reloading."
                  : "That answer wasn't saved. Try again."}
              </p>
            )}
            {card.status === "done" && card.share && (
              <Card className="flex flex-col gap-3">
                <h2 className="text-14 font-semibold">
                  Finished: {card.score} of {card.items.length}
                </h2>
                <pre
                  className="rounded-lg bg-layer-2 p-3 font-body text-13 whitespace-pre-wrap"
                  aria-label="Result to share"
                >
                  {card.share}
                </pre>
                <Button onClick={copy} className="self-start" aria-live="polite">
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  {copied ? "Copied" : "Copy result"}
                </Button>
                <p className="text-12 text-secondary tabular-nums">
                  Played {card.stats.played} · perfect {card.stats.perfect} · streak {card.stats.current_streak} · best{" "}
                  {card.stats.max_streak}
                </p>
              </Card>
            )}
          </>
        )
      )}
    </section>
  );
}
