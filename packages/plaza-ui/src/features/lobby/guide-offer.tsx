import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { DismissButton } from "../../components/ui/dismiss-button";
import { useSwipeAway } from "../../lib/use-swipe-away";
import { MascotPortrait } from "./mascot-portrait";
import { sayAs } from "./mascots";
import { useAnswerOffer, useQuests } from "./quests-api";

const ASK = "Hi, I'm Pipo! Shall I show you around?";

const WAYS = ["up", "left", "right"] as const;

/** Put away without an answer: not again before the page loads anew. */
let putAway = false;

/**
 * Pipo's offer to whoever is new: a small card over his room, not in anyone's way. He waves once, and after a
 * yes or a no he never asks again (the server keeps the answer). Swiping or closing it is no answer: he asks
 * again on the next visit.
 */
export function GuideOffer({ onYes }: { onYes: () => void }) {
  const { data } = useQuests();
  const answer = useAnswerOffer();
  const [away, setAway] = useState(putAway);
  const show = data?.offer === true && !away;
  const said = useRef(false);
  useEffect(() => {
    if (!show || said.current) return;
    said.current = true;
    sayAs("pipo", "Hi! Shall I show you around?", Date.now());
  }, [show]);
  if (!show) return null;
  return (
    <OfferCard
      onYes={() => {
        answer("yes");
        onYes();
      }}
      onNo={() => answer("no")}
      onAway={() => {
        putAway = true;
        setAway(true);
      }}
    />
  );
}

function OfferCard({ onYes, onNo, onAway }: { onYes: () => void; onNo: () => void; onAway: () => void }) {
  const { ref, away } = useSwipeAway<HTMLElement>({ ways: WAYS, onAway });
  return (
    <div className="pointer-events-none absolute inset-x-0 top-32 z-10 flex justify-center px-4">
      <section
        ref={ref}
        aria-label="Pipo's tour"
        data-testid="guide-offer"
        className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl bg-surface-1 p-2.5 pr-1 shadow-raised-200 select-none"
      >
        <MascotPortrait id="pipo" face="happy" saying={ASK} wave size={64} />
        <div className="flex min-w-0 flex-col gap-2">
          <p role="status" className="text-14 font-medium">
            {ASK}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="pointer-coarse:h-11" onClick={onYes}>
              Show me around
            </Button>
            <Button size="sm" variant="ghost" className="pointer-coarse:h-11" onClick={onNo}>
              No, thanks
            </Button>
          </div>
        </div>
        <DismissButton onClick={away} className="-my-1 self-start" />
      </section>
    </div>
  );
}
