import { useEffect, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { MistakeDots } from "../../components/games/group-up";
import { ResultDialog } from "../../components/games/result-dialog";
import { Button } from "../../components/ui/button";
import { useGame, useGameMove } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";
import { cn } from "../../lib/utils";
import "../../components/games/kata-pipa.css";
import "../../components/games/minigames.css";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Seconds since `startedAt`, ticking once a second while the play runs. */
function useElapsed(startedAt: string | null, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return startedAt ? Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)) : 0;
}

export function FittingFitPage() {
  const { card, error, refetch } = useGame("fitting-fit");
  const move = useGameMove("fitting-fit");
  const today = card?.today;
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shakeId, setShakeId] = useState<string | null>(null);
  const [flashBin, setFlashBin] = useState<string | null>(null);
  const [resultOpen, setResultOpen] = useState(false);

  const over = today?.status === "won" || today?.status === "lost";
  const elapsed = useElapsed(today?.started_at ?? null, Boolean(today?.started_at) && !over);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!today) {
    return (
      <GamePageFrame title="Fitting Fit" number={undefined} error={error} onRetry={() => void refetch()}>
        {null}
      </GamePageFrame>
    );
  }

  const labelOf = (id: string) => today.items.find((item) => item.id === id)?.label ?? id;
  const binLabel = (key: string) => today.bins.find((bin) => bin.key === key)?.label ?? key;
  const waiting = today.items.filter((item) => !item.placed);
  const tried = (item: string, bin: string) => today.mistakes.some((m) => m.item === item && m.bin === bin);
  const left = today.max_mistakes - today.mistakes.length;

  function place(bin: string) {
    if (!today || !selected || over || move.isPending || tried(selected, bin)) return;
    const item = selected;
    move.mutate(
      { date: today.date, move: { item, bin } },
      {
        onSuccess: (next) => {
          if (next.today.game !== "fitting-fit") return;
          const ok = next.today.items.some((entry) => entry.id === item && entry.placed === bin);
          if (ok) {
            setSelected(null);
            setFlashBin(bin);
            setTimeout(() => setFlashBin(null), 500);
            setNotice(`Right: ${labelOf(item)}`);
          } else {
            setShakeId(item);
            setTimeout(() => setShakeId(null), 400);
            setNotice(`Wrong bin: ${binLabel(bin)}`);
          }
          if (next.today.status === "won" || next.today.status === "lost") {
            setSelected(null);
            setResultOpen(true);
          }
        },
        onError: (failure) => setNotice(refusalText(failure, "Could not reach Plaza")),
      },
    );
  }

  const seconds = over ? (today.seconds ?? 0) : elapsed;
  const fourBins = today.bins.length === 4;

  return (
    <GamePageFrame title="Fitting Fit" number={today.number} error={error} onRetry={() => void refetch()}>
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-16 font-semibold">{today.scheme.title}</h2>
          <p className="text-13 text-secondary">{today.scheme.prompt} Tap a part, then tap its bin.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!over && <MistakeDots left={left} max={today.max_mistakes} label="Mistakes left" />}
          <p className="text-13 text-secondary tabular-nums" aria-label={`Time ${clock(seconds)}`}>
            ⏱ {clock(seconds)}
          </p>
        </div>

        <div className="relative">
          <p
            role="status"
            className={
              notice
                ? "absolute -top-1 left-1/2 z-10 -translate-x-1/2 rounded-md bg-inverse px-3 py-1.5 text-13 font-medium whitespace-nowrap text-inverse shadow-raised-200"
                : "sr-only"
            }
          >
            {notice}
          </p>
        </div>

        {!over && (
          <section aria-label="Parts to sort" className="flex flex-col gap-1.5">
            <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">
              Parts · {waiting.length} left
            </h3>
            <ul className="flex flex-wrap gap-1.5">
              {waiting.map((item) => (
                <li key={item.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-pressed={selected === item.id}
                    aria-disabled={move.isPending || undefined}
                    onClick={() => !move.isPending && setSelected(selected === item.id ? null : item.id)}
                    className={cn(
                      "h-auto min-h-10 rounded-lg px-3 py-2 text-13 font-medium whitespace-normal outline-none select-none focus-visible:ring-2 focus-visible:ring-accent-strong",
                      selected === item.id
                        ? "bg-inverse text-inverse"
                        : "bg-layer-2 text-primary hover:bg-layer-2-hover",
                      shakeId === item.id && "pz-shake",
                    )}
                  >
                    {item.label}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ul
          className={cn("grid gap-2", fourBins ? "grid-cols-2" : "grid-cols-1 min-[420px]:grid-cols-3")}
          aria-label="Bins"
        >
          {today.bins.map((bin) => {
            const inBin = today.items.filter((item) => (over ? item.answer : item.placed) === bin.key);
            const blocked = selected !== null && tried(selected, bin.key);
            const active = selected !== null && !blocked && !over;
            return (
              <li key={bin.key} className="min-w-0">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => place(bin.key)}
                  aria-disabled={!active || move.isPending || undefined}
                  aria-label={`${bin.label}, ${inBin.length} placed${blocked ? ", already tried for this part" : ""}`}
                  className={cn(
                    "flex h-auto min-h-24 w-full flex-col items-start justify-start gap-1.5 rounded-xl p-3 text-left font-regular whitespace-normal outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
                    active ? "bg-accent-subtle ring-2 ring-accent-strong hover:bg-accent-subtle-hover" : "bg-layer-1",
                    blocked && "opacity-50",
                    flashBin === bin.key && "pz-flash-ok",
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-2 text-13 font-semibold">
                    <span className="min-w-0">{bin.label}</span>
                    {blocked && <span aria-hidden>✕</span>}
                  </span>
                  <span className="flex flex-wrap gap-1" aria-hidden>
                    {inBin.map((item) => (
                      <span
                        key={item.id}
                        className="pz-pop rounded-md bg-success-subtle px-1.5 py-0.5 text-11 font-medium text-primary"
                      >
                        {item.label}
                      </span>
                    ))}
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>

        {over && (
          <section className="flex flex-col gap-3" aria-label="About each part">
            <p className="text-13">
              {today.status === "won"
                ? `Sorted in ${clock(seconds)} with ${today.mistakes.length === 0 ? "no mistakes" : `${today.mistakes.length} ${today.mistakes.length === 1 ? "mistake" : "mistakes"}`}.`
                : "Out of mistakes. Here is where everything goes."}{" "}
              New set tomorrow.
            </p>
            <Button className="self-start" onClick={() => setResultOpen(true)}>
              See result and share
            </Button>
            <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">About each part</h3>
            <ul className="flex flex-col gap-1 rounded-xl bg-layer-1 p-1">
              {today.items.map((item) => {
                const missed = today.mistakes.some((m) => m.item === item.id) || !item.placed;
                return (
                  <li key={item.id} className="flex flex-col gap-0.5 p-3">
                    <span className="flex flex-wrap items-baseline gap-x-2 text-13 font-semibold">
                      {item.label}
                      <span className="text-12 font-medium text-secondary">
                        {binLabel(item.answer ?? "")}
                        {missed ? " · you missed this one" : ""}
                      </span>
                    </span>
                    <span className="text-13 text-secondary">{item.note}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {card && today.share && (
          <ResultDialog
            open={resultOpen}
            onOpenChange={setResultOpen}
            title={today.status === "won" ? "All twelve sorted" : "Out of mistakes"}
            summary={
              today.status === "won"
                ? `${clock(seconds)}, ${today.mistakes.length === 0 ? "no mistakes" : `${today.mistakes.length} ${today.mistakes.length === 1 ? "mistake" : "mistakes"}`}. The notes on each part are below the bins.`
                : `${today.items.filter((item) => item.placed).length} of ${today.items.length} sorted. The notes are below the bins.`
            }
            share={today.share}
            stats={card.stats}
            game="fitting-fit"
            card={card}
            highlight={today.won_label ?? undefined}
          />
        )}
      </div>
    </GamePageFrame>
  );
}
