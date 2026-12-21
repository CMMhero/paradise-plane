import { PERSONAS } from "@plaza/contracts";
import { Play, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { useFeatures } from "../../hooks/use-features";
import { usePlazaLocation } from "../../plaza-context";
import { useWrappedStatus } from "./wrapped-api";
import "./wrapped.css";

/**
 * The Wrapped entry for the Collection hub and the profile: this year's while the window is open,
 * and every saved one (replayable forever). Renders nothing when there is neither, or while the
 * Arena is off.
 */
export function WrappedEntryCard({ className }: { className?: string }) {
  const { href } = usePlazaLocation();
  const on = useFeatures().isOn("arena");
  const status = useWrappedStatus({ enabled: on });
  const data = on ? status.data : undefined;
  if (!data) return null;
  const current = data.window.open && !data.saved.some((s) => s.year === data.window.year);
  if (!current && data.saved.length === 0) return null;
  return (
    <Card className={className} aria-label="Plaza Wrapped">
      <div className="flex items-center gap-3">
        <span className="wr-gradient grid size-10 place-items-center rounded-lg">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col">
          <span className="text-14 font-semibold">Plaza Wrapped</span>
          <span className="text-13 text-secondary">Your years at Paradise, saved to replay any time.</span>
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {current && (
          <li className="flex items-center justify-between gap-2">
            <span className="text-14">
              {data.window.year}
              <span className="text-13 text-secondary"> · ready{data.watched ? "" : ", not watched yet"}</span>
            </span>
            <Button asChild size="sm">
              <Link to={href("/wrapped")}>
                <Play /> {data.watched ? "Replay" : "Watch"}
              </Link>
            </Button>
          </li>
        )}
        {data.saved.map((saved) => (
          <li key={saved.year} className="flex items-center justify-between gap-2">
            <span className="text-14">
              {saved.year}
              <span className="text-13 text-secondary">
                {" "}
                · {PERSONAS[saved.persona].emoji} {PERSONAS[saved.persona].title} · level {saved.level}
                {data.player_of_year.includes(saved.year) ? " · 🏆 Player of the Year" : ""}
              </span>
            </span>
            <Button asChild size="sm" variant="outline">
              <Link to={href(`/wrapped/${saved.year}`)}>
                <Play /> Replay
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
