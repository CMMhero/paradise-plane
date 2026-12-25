import { ASK_MS, type LobbyAskKind } from "@plaza/contracts";
import { DoorOpen, Footprints, HeartHandshake, Video } from "lucide-react";
import { forwardRef, useEffect, useRef, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { DismissButton } from "../../components/ui/dismiss-button";
import { useSwipeAway } from "../../lib/use-swipe-away";
import { useNow } from "../common/use-now";

const WAYS = ["left", "up", "right"] as const;

/**
 * What is going on between you and someone (following, carrying, a question, an invitation), as one
 * slim pill docked under the room chip in the corner of the stage, never over the middle. The page
 * shows one at a time: a question first, then an invitation, then a ride, then a follow. A question or an
 * offer (`onDismiss`) can be swiped or closed without an answer; what is going on stays until you end it.
 */
function Pill({
  onDismiss,
  ...props
}: {
  icon: ReactNode;
  children: ReactNode;
  actions: ReactNode;
  onDismiss?: () => void;
}) {
  return onDismiss ? <OfferPill {...props} onDismiss={onDismiss} /> : <PillBody {...props} />;
}

type BodyProps = { icon: ReactNode; children: ReactNode; actions: ReactNode };

function OfferPill({ onDismiss, actions, ...props }: BodyProps & { onDismiss: () => void }) {
  const { ref, away } = useSwipeAway<HTMLDivElement>({ ways: WAYS, onAway: onDismiss });
  return (
    <PillBody
      {...props}
      ref={ref}
      actions={
        <>
          {actions}
          <DismissButton
            className="relative h-7 w-9 min-w-0 after:absolute after:-inset-x-1 after:-inset-y-2.5 max-sm:h-7 max-sm:w-9 max-sm:min-w-0"
            onClick={away}
          />
        </>
      }
    />
  );
}

const PillBody = forwardRef<HTMLDivElement, BodyProps>(function PillBody({ icon, children, actions }, ref) {
  return (
    <div
      ref={ref}
      role="status"
      data-lobby-status
      className="pointer-events-auto flex h-9 max-w-full animate-[lobby-pill-in_220ms_cubic-bezier(0.3,1.3,0.5,1)] items-center gap-1.5 rounded-full bg-surface-1/95 pr-1 pl-2.5 text-12 font-medium text-primary shadow-overlay-100 select-none motion-reduce:animate-none"
    >
      <style>{"@keyframes lobby-pill-in{from{opacity:0;transform:translateY(-8px) scale(.96)}}"}</style>
      <span className="grid shrink-0 place-items-center text-accent-primary [&_svg]:size-3.5">{icon}</span>
      <span className="min-w-0 truncate">{children}</span>
      <span className="flex shrink-0 items-center gap-0.5">{actions}</span>
    </div>
  );
});

/** A pill's button: slim to look at, a full fingertip to press (the pseudo element reaches past the pill). */
const action = "relative h-7! min-h-0! rounded-full px-2.5 text-12 after:absolute after:inset-x-0 after:-inset-y-2.5";

/** `/follow` is on: who you walk behind, and a Stop button (any movement stops it too). */
export function FollowChip({ name, onStop }: { name: string; onStop: () => void }) {
  return (
    <Pill
      icon={<Footprints aria-hidden />}
      actions={
        <Button size="xs" variant="ghost" className={action} onClick={onStop}>
          Stop
        </Button>
      }
    >
      Following {name}
    </Pill>
  );
}

/** The camera is on someone else (camera-watch.ts), and the way back (Esc, C and walking do it too). */
export function WatchChip({ name, onStop }: { name: string; onStop: () => void }) {
  return (
    <Pill
      icon={<Video aria-hidden />}
      actions={
        <Button size="xs" variant="ghost" className={action} onClick={onStop}>
          Back to you
        </Button>
      }
    >
      Watching {name}
    </Pill>
  );
}

/** How long the offer to go after them stays. */
const GONE_MS = 9_000;

/** Whom the camera was on walked out: a note, and an offer to walk after them. */
export function WatchGoneChip({ name, onGo, onDismiss }: { name: string; onGo: () => void; onDismiss: () => void }) {
  const end = useRef(onDismiss);
  useEffect(() => {
    end.current = onDismiss;
  });
  useEffect(() => {
    const timer = window.setTimeout(() => end.current(), GONE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <Pill
      icon={<Video aria-hidden />}
      actions={
        <Button size="xs" className={action} onClick={onGo}>
          Walk after them
        </Button>
      }
      onDismiss={onDismiss}
    >
      {name} left
    </Pill>
  );
}

/** The time left to answer, as a ring that empties round the seconds. Gone at zero. */
function Countdown({ at, onEnd }: { at: number; onEnd: () => void }) {
  const left = Math.max(0, at + ASK_MS - useNow(500).getTime());
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    const timer = window.setTimeout(() => end.current(), Math.max(0, at + ASK_MS - Date.now()));
    return () => window.clearTimeout(timer);
  }, [at]);
  const seconds = Math.ceil(left / 1000);
  return (
    <span className="relative grid size-6 place-items-center" role="timer" aria-label={`${seconds} seconds to answer`}>
      <svg viewBox="0 0 24 24" className="absolute inset-0 !size-6 -rotate-90" aria-hidden>
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={1 - left / ASK_MS}
          className="transition-[stroke-dashoffset] duration-500 ease-linear motion-reduce:transition-none"
        />
      </svg>
      <span aria-hidden className="text-10 leading-none font-semibold tabular-nums">
        {seconds}
      </span>
    </span>
  );
}

/** Someone's `/follow-me` or `/carry`: nothing moves until Accept. */
export function AskChip({
  what,
  byName,
  at,
  onAccept,
  onDecline,
  onDismiss,
}: {
  what: LobbyAskKind;
  byName: string;
  /** When they asked, for the countdown. */
  at: number;
  onAccept: () => void;
  onDecline: () => void;
  /** Its time is up, or it was put away: no answer goes back. */
  onDismiss: () => void;
}) {
  return (
    <Pill
      icon={<Countdown at={at} onEnd={onDismiss} />}
      actions={
        <>
          <Button size="xs" className={action} onClick={onAccept}>
            Accept
          </Button>
          <Button size="xs" variant="ghost" className={action} onClick={onDecline}>
            Decline
          </Button>
        </>
      }
      onDismiss={onDismiss}
    >
      {what === "carry" ? `${byName} offers to carry you` : `Follow ${byName}?`}
    </Pill>
  );
}

/** You carry someone, or someone carries you: who, and the way out. */
export function RideChip({ name, riding, onEnd }: { name: string; riding: boolean; onEnd: () => void }) {
  return (
    <Pill
      icon={<HeartHandshake aria-hidden />}
      actions={
        <Button size="xs" variant="ghost" className={action} onClick={onEnd}>
          {riding ? "Hop off" : "Put down"}
        </Button>
      }
    >
      {riding ? `${name} carries you` : `Carrying ${name}`}
    </Pill>
  );
}

/** Someone's `/invite`: Go walks there through the doors (like the map); the cross puts it away. */
export function InviteChip({
  byName,
  roomName,
  onGo,
  onDismiss,
}: {
  byName: string;
  roomName: string;
  onGo: () => void;
  onDismiss: () => void;
}) {
  return (
    <Pill
      icon={<DoorOpen aria-hidden />}
      actions={
        <Button size="xs" className={action} onClick={onGo}>
          Go
        </Button>
      }
      onDismiss={onDismiss}
    >
      {byName} invites you to {roomName}
    </Pill>
  );
}
