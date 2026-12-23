import { seasonGreetingKey, type LobbySeason } from "@plaza/contracts";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { useLobbySeason } from "./use-season";

const SHOW_MS = 8000;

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
  const show = key !== null && greeting.has(key) && closed !== key;

  useEffect(() => {
    if (!show || !key) return;
    markSeen(key);
    const timer = window.setTimeout(() => setClosed(key), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [show, key]);

  if (!season || !show) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center px-4 pointer-coarse:pl-16">
      <div
        role="status"
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full border bg-surface-1 py-2 pr-2 pl-4 text-14 shadow-raised-200"
        style={{ borderColor: season.accent }}
      >
        <span aria-hidden className="text-18">
          {season.emoji}
        </span>
        <span className="min-w-0 font-medium">{season.greeting}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close greeting"
          className="shrink-0 rounded-full"
          onClick={() => setClosed(key)}
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
