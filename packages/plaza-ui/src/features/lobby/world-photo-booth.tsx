import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { AvatarPreview } from "./avatar-preview";
import { useLobbyView } from "./use-lobby-session";
import type { ObjectPanelProps } from "./world-objects";
import { markUse } from "./world-play";

/** The strip's four frames: the same snapshot of your character through a different film. */
export const BOOTH_FILTERS = ["none", "sepia(0.9)", "grayscale(1) contrast(1.2)", "hue-rotate(160deg) saturate(1.4)"];

/**
 * The lounge's photo booth: a flash in the room, then a strip of four snapshots of your character
 * as it looks right now. Nothing is uploaded; "Take another" just flashes again.
 */
export function PhotoBoothPanel({ object }: ObjectPanelProps) {
  const view = useLobbyView();
  const me = view.people.find((person) => person.sub === view.you) ?? null;
  const [taken, setTaken] = useState(() => new Date());
  useEffect(() => markUse(object.id, taken.getTime()), [object.id, taken]);

  if (!me) return <p className="p-6 text-center text-14 text-secondary">Step into the room first.</p>;
  return (
    <div className="flex flex-col items-center gap-3 p-4">
      <div className="flex flex-col gap-2 rounded-md bg-[#f4f1ea] p-2 shadow-overlay-100" aria-label="Your photo strip">
        {BOOTH_FILTERS.map((filter) => (
          <div key={filter} className="overflow-hidden rounded-sm bg-[#d8ecf7]" style={{ filter }}>
            <AvatarPreview avatar={me.avatar} initials={me.initials} photo={me.photo} size={112} />
          </div>
        ))}
        <p className="text-center text-12 text-[#5b4636] tabular-nums">
          Plaza · {taken.toLocaleDateString()} {taken.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
      <Button variant="secondary" onClick={() => setTaken(new Date())}>
        📸 Take another
      </Button>
    </div>
  );
}
