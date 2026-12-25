import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { DismissButton } from "../../../components/ui/dismiss-button";
import { useSwipeAway } from "../../../lib/use-swipe-away";
import { useBooth } from "./booth-hooks";

/**
 * "Join photo at the booth?" for anyone in the room within reach of a running session. Mount it
 * once in the lobby page (it renders nothing without an invitation), so the prompt reaches people
 * who do not have the studio panel open. Swiping or closing it only puts the question away: that is not a
 * "Not now", and the booth itself still lets you in.
 */
export function PhotoInvitePrompt() {
  const { view, store } = useBooth();
  const [away, setAway] = useState<string | null>(null);
  const session = view.session;
  if (!view.invited || !session || away === session.id) return null;
  return (
    <Invitation
      key={session.id}
      host={session.people.find((p) => p.sub === session.host)}
      onJoin={() => store.join()}
      onDecline={() => store.decline()}
      onAway={() => setAway(session.id)}
    />
  );
}

const WAYS = ["down", "left", "right"] as const;

function Invitation({
  host,
  onJoin,
  onDecline,
  onAway,
}: {
  host: { name: string } | undefined;
  onJoin: () => void;
  onDecline: () => void;
  onAway: () => void;
}) {
  const { ref, away } = useSwipeAway<HTMLDivElement>({ ways: WAYS, onAway });
  return (
    // In the stage, above the action bar (never over it), and as wide as a phone allows.
    <div className="pointer-events-none absolute bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2">
      <div
        ref={ref}
        role="alertdialog"
        aria-label="Photo invitation"
        className="pointer-events-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-lg bg-layer-1 py-3 pr-2 pl-4 shadow-overlay-100 select-none"
      >
        <p className="min-w-0 flex-[1_1_12rem] text-14">
          {host ? `${host.name} is taking a photo.` : "A photo is being taken."} Join photo at the booth?
        </p>
        <span className="flex shrink-0 items-center gap-2">
          <Button size="sm" className="pointer-coarse:h-11" onClick={onJoin}>
            Join
          </Button>
          <Button size="sm" variant="secondary" className="pointer-coarse:h-11" onClick={onDecline}>
            Not now
          </Button>
          <DismissButton onClick={away} className="-my-1.5" />
        </span>
      </div>
    </div>
  );
}
