import { seasonGreetingKey, type LobbySeason } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { DismissButton } from "../../components/ui/dismiss-button";
import { useSwipeAway } from "../../lib/use-swipe-away";
import { useLobbySeason } from "./use-season";

const SHOW_MS = 8000;
const WAYS = ["up", "left", "right"] as const;

function seen(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    // Storage blocked: better to greet again than never.
    return false;
  }
}

function markSeen(key: string) {
  try {
    window.localStorage.setItem(key, new Date().toISOString());
  } catch {
    // Nothing to do; the greeting may show again next visit.
  }
}

/**
 * "Selamat Hari Raya!" once per season per person, over the lobby. Marked as seen when it shows,
 * so a reload does not bring it back. Hides itself after a few seconds or on close.
 */
export function SeasonGreeting({ season: given }: { season?: LobbySeason | null }) {
  const fromLobby = useLobbySeason();
  const season = given === undefined ? fromLobby : given;
  // Keys this mount chose to greet: once storage says "seen", the banner still finishes showing.
  const [greeting] = useState(() => new Set<string>());
  const [closed, setClosed] = useState<string | null>(null);

  const key = season ? seasonGreetingKey(season) : null;
  if (key && !greeting.has(key) && !seen(key)) greeting.add(key);
  const [held, setHeld] = useState(false);
  const show = key !== null && greeting.has(key) && closed !== key;

  useEffect(() => {
    if (!show || !key) return;
    markSeen(key);
    if (held) return;
    const timer = window.setTimeout(() => setClosed(key), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [show, key, held]);

  if (!season || !show) return null;
  return <Greeting key={key} season={season} onAway={() => setClosed(key)} onHold={setHeld} />;
}

function Greeting({
  season,
  onAway,
  onHold,
}: {
  season: LobbySeason;
  onAway: () => void;
  onHold: (held: boolean) => void;
}) {
  const { ref, away } = useSwipeAway<HTMLDivElement>({ ways: WAYS, onAway, onHold });
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center px-4 pointer-coarse:pl-16">
      <div
        ref={ref}
        role="status"
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full border bg-surface-1 py-0.5 pr-0.5 pl-4 text-14 shadow-raised-200 select-none"
        style={{ borderColor: season.accent }}
      >
        <span className="min-w-0 font-medium">{season.greeting}</span>
        <DismissButton aria-label="Close greeting" onClick={away} />
      </div>
    </div>
  );
}
