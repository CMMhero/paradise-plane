import { INTERACTION_GLYPH, type LobbyInteraction, type LobbyOnline } from "@plaza/contracts";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../../components/ui/button";
import { useOutsideClose } from "../lobby-layers";
import { PersonActions } from "../person-actions";
import { placeCard } from "../person-pick";

const ACTIONS: { action: LobbyInteraction; label: string }[] = [
  { action: "wave", label: "Wave" },
  { action: "high-five", label: "High five" },
  { action: "pat", label: "Pat" },
];

const WIDTH = 240;

/** Where the person stands on screen when tapped, in stage CSS pixels: their head's top, and their feet. */
export type CardAnchor = { x: number; y: number; feet: number };

type Props = {
  sub: string;
  name: string;
  /** Their entry in the lobby directory, for the division badge. */
  person: LobbyOnline | null;
  at: CardAnchor;
  /** Kept free at the bottom of the stage (the action bar), CSS pixels. */
  bottomInset: number;
  /** Waves and high fives need you in the room and not muted. */
  canInteract: boolean;
  onInteract: (action: LobbyInteraction) => void;
  /** Escape, the close button, or an action that leaves the card. The caller puts focus back in the room. */
  onClose: () => void;
};

/**
 * The small card that opens on tapping someone in the room: who they are, View profile and
 * Message (shared with the people list, see `PersonActions`), then Wave, High five, Pat. It sits
 * above their head, or under their feet near the top, and always inside the stage. Focus moves into
 * it on open; Escape or a tap outside closes it.
 */
export function PersonCard({ sub, name, person, at, bottomInset, canInteract, onInteract, onClose }: Props) {
  const badge = person?.badge ?? null;
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // A tap on the room, or anywhere off the card, puts it away.
  useOutsideClose(ref, onClose);

  useLayoutEffect(() => {
    const card = ref.current;
    const stage = card?.offsetParent as HTMLElement | null;
    if (!card || !stage) return;
    const measure = () =>
      setPlace(
        placeCard(
          { x: at.x, y: at.y },
          { width: card.offsetWidth, height: card.offsetHeight },
          { width: stage.clientWidth, height: stage.clientHeight },
          { bottomInset, below: Math.max(0, at.feet - at.y) + 8 },
        ),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(card);
    return () => observer.disconnect();
  }, [at.x, at.y, at.feet, bottomInset]);

  // Into the card once it is placed, so keyboard and screen-reader users land on it.
  const placed = place !== null;
  useEffect(() => {
    if (!placed) return;
    const card = ref.current;
    // The first action (View profile or Message), or Close when there is none.
    const first =
      card?.querySelector<HTMLElement>("[data-person-actions] a, [data-person-actions] button") ??
      card?.querySelector<HTMLElement>("button");
    first?.focus({ preventScroll: true });
  }, [placed, sub]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={name}
      data-lobby-person-card
      className="absolute z-20 flex flex-col gap-2 rounded-xl bg-surface-1 p-2 shadow-overlay-100"
      style={{
        left: place?.left ?? 8,
        top: place?.top ?? 8,
        width: `min(${WIDTH}px, calc(100% - 16px))`,
        // Not `visibility`: the buttons transition it, and stay unfocusable for their first frame.
        opacity: place ? 1 : 0,
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="flex items-start justify-between gap-2 pl-1">
        <span className="min-w-0 pt-1">
          <span className="block truncate text-14 font-medium">{name}</span>
          {badge && (
            <span className="block truncate text-12 text-secondary">
              {badge.emoji ? `${badge.emoji} ` : ""}
              {badge.code}
            </span>
          )}
        </span>
        <Button variant="ghost" size="icon" className="size-11 max-sm:size-11" aria-label="Close" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      <PersonActions sub={sub} name={name} variant="card" onDone={onClose} />
      <div className="grid grid-cols-3 gap-1">
        {ACTIONS.map(({ action, label }) => (
          <Button
            key={action}
            variant="outline"
            className="h-14 flex-col gap-0.5 text-12 max-sm:h-14"
            disabled={!canInteract}
            onClick={() => onInteract(action)}
          >
            <span aria-hidden className="text-20">
              {INTERACTION_GLYPH[action]}
            </span>
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
