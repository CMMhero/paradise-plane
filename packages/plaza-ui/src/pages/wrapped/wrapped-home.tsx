import { wrappedHomeMode, type WrappedHomeMode } from "@plaza/contracts";
import { Play, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import { useFeatures } from "../../hooks/use-features";
import { usePlazaLocation } from "../../plaza-context";
import { useWrappedStatus } from "./wrapped-api";
import "./wrapped.css";

const laterKey = (year: number) => `plaza.wrapped.later.${year}`;

/** Whether "Later" was pressed for `year` in this browser session. Blocked storage reads as no. */
export function readLater(year: number): boolean {
  try {
    return sessionStorage.getItem(laterKey(year)) === "1";
  } catch {
    return false;
  }
}

function writeLater(year: number) {
  try {
    sessionStorage.setItem(laterKey(year), "1");
  } catch {
    /* storage blocked: Later still hides it until the page reloads */
  }
}

/**
 * Wrapped on the Plaza home page. While the window is open: a welcome overlay on every home visit
 * until the person has watched (or saved) it; "Later" hides it for this browser session only.
 * After that, and after "Later", a small replay banner on the board. Nothing outside the window.
 * Mounted by the home board only, so it never interrupts any other page.
 */
export function WrappedHome() {
  const features = useFeatures();
  const on = features.isOn("arena");
  const status = useWrappedStatus({ enabled: on });
  const [later, setLater] = useState<number | null>(null);
  const data = on ? status.data : undefined;
  if (!data) return null;
  const year = data.window.year;
  const mode: WrappedHomeMode = wrappedHomeMode({
    windowOpen: data.window.open,
    watched: data.watched,
    dismissedThisSession: later === year || readLater(year),
  });
  if (mode === "none") return null;
  if (mode === "banner") return <WrappedBanner year={year} watched={data.watched} />;
  return (
    <WrappedWelcome
      year={year}
      onLater={() => {
        writeLater(year);
        setLater(year);
      }}
    />
  );
}

export function WrappedBanner({ year, watched }: { year: number; watched: boolean }) {
  const { href } = usePlazaLocation();
  return (
    <div className="wr-banner wr-gradient" role="region" aria-label={`Plaza Wrapped ${year}`}>
      <div>
        <b>{watched ? `Replay your ${year} Wrapped` : `Your ${year} Wrapped is ready`}</b>
        <small>Your year at Paradise, in a dozen slides.</small>
      </div>
      <Button asChild size="sm" className="wr-btn wr-btn-primary">
        <Link to={href("/wrapped")}>
          <Play /> {watched ? "Replay" : "Watch now"}
        </Link>
      </Button>
    </div>
  );
}

/** The welcome overlay: a modal dialog with a focus trap; Esc and "Later" both dismiss it for the session. */
function WrappedWelcome({ year, onLater }: { year: number; onLater: () => void }) {
  const { href } = usePlazaLocation();
  const navigate = useNavigate();
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const watchRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    watchRef.current?.focus();
    return () => before?.focus?.();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onLater();
      return;
    }
    if (event.key !== "Tab") return;
    const focusables = cardRef.current?.querySelectorAll<HTMLElement>("button, a[href]");
    if (!focusables || focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="wr-welcome" onKeyDown={onKeyDown}>
      <div
        ref={cardRef}
        className="wr-welcome-card wr-gradient"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="wr-welcome-glyph" aria-hidden>
          <Sparkles className="size-12" />
        </div>
        <h2 id={titleId}>Your {year} Wrapped is ready</h2>
        <p>
          Your year at Paradise in a dozen slides: your XP, your best pull, your persona. Watch it, save it, share it.
        </p>
        <div className="wr-welcome-actions">
          <Button variant="secondary" size="lg" className="wr-btn wr-ghost-btn" onClick={onLater}>
            Later
          </Button>
          <Button ref={watchRef} size="lg" className="wr-btn wr-btn-primary" onClick={() => navigate(href("/wrapped"))}>
            <Play /> Watch now
          </Button>
        </div>
      </div>
    </div>
  );
}
