import { INTERACTION_GLYPH, type LobbyInteraction, type LobbyOnline } from "@plaza/contracts";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyledName, TitleLine, stylesOf, usePeopleStyles } from "../../../components/cosmetics";
import { Button } from "../../../components/ui/button";
import { useOutsideClose } from "../lobby-layers";
import { ModerateMenu } from "../moderation";
import { PersonActions } from "../person-actions";
import { placeCard } from "../person-pick";
import { openShowcaseInspect } from "../showcase-inspect";

const ACTIONS: { action: LobbyInteraction; label: string }[] = [
  { action: "wave", label: "Wave" },
  { action: "high-five", label: "High five" },
  { action: "pat", label: "Pat" },
];

/** The card's width: as wide as this on a roomy stage, never more than the stage minus its margins. */
const WIDTH = 288;
const MIN_WIDTH = 224;

/**
 * Presses inside the moderation menu and its confirm dialog land in Radix portals outside the card;
 * they must not close it (that would also unmount the confirm dialog mid-question).
 */
const KEEP_OPEN = '[data-slot^="dropdown-menu"], [data-slot^="dialog"]';

export type TogetherAct = "follow" | "unfollow" | "follow_me" | "carry" | "end_ride";
export type Together = {
  following: boolean;
  /** One of you is on the other's back. */
  carrying: boolean;
  /** False while you carry, or are carried by, someone. */
  canCarry: boolean;
  onAct: (act: TogetherAct) => void;
};

/** One square action of the card: a glyph over a short label. */
const TILE =
  "h-14 min-w-0 flex-col gap-0.5 px-1 text-12 max-sm:h-14 [&>span:last-child]:max-w-full [&>span:last-child]:truncate";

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
  /** Admins and moderators get a small Moderate menu at the foot of the card. */
  canModerate?: boolean;
  /** It is you: no Message, no emotes, no moderation, just your profile and showcase. */
  self?: boolean;
  /** They pinned something (presence carries it): shows a Showcase button. */
  hasShowcase?: boolean;
  onInteract: (action: LobbyInteraction) => void;
  /** Follow them, ask them to follow you, or carry them; null (you) leaves the row out. */
  together?: Together | null;
  /** Escape, the close button, or an action that leaves the card. The caller puts focus back in the room. */
  onClose: () => void;
};

/**
 * The small card that opens on tapping someone in the room: their name (large) and division, a
 * close button, Message and View profile as two equal buttons (shared with the people list, see
 * `PersonActions`), then an even grid of emotes (Wave, High five, Pat) that wraps on a narrow
 * stage, and for moderators a small Moderate menu. Its width is clamped to the stage, and
 * `placeCard` puts it above their head, or under their feet near the top, always inside the stage.
 * Focus moves into it on open; Escape or a tap outside closes it.
 */
export function PersonCard({
  sub,
  name,
  person,
  at,
  bottomInset,
  canInteract,
  canModerate = false,
  self = false,
  hasShowcase = false,
  onInteract,
  together = null,
  onClose,
}: Props) {
  const badge = person?.badge ?? null;
  const { name_style: nameStyle, title } = stylesOf(usePeopleStyles([sub]), sub);
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // A tap on the room, or anywhere off the card, puts it away.
  useOutsideClose(ref, onClose, { ignore: KEEP_OPEN });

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
        minWidth: `min(${MIN_WIDTH}px, calc(100% - 16px))`,
        // Not `visibility`: the buttons transition it, and stay unfocusable for their first frame.
        opacity: place ? 1 : 0,
      }}
      onKeyDown={(event) => {
        // A menu or dialog inside (Moderate) used this Escape to close itself.
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="flex items-start justify-between gap-2 pl-1">
        <span className="min-w-0 pt-1.5">
          <span className="line-clamp-2 text-16 font-semibold break-words">
            <StyledName nameStyle={nameStyle}>{name}</StyledName>
          </span>
          <TitleLine id={title} />
          {badge && (
            <span className="block truncate text-12 text-secondary">
              {badge.emoji ? `${badge.emoji} ` : ""}
              {badge.code}
            </span>
          )}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 max-sm:size-11"
          aria-label="Close"
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </div>
      <PersonActions sub={sub} name={name} variant="card" self={self} onDone={onClose} />
      {hasShowcase && (
        <Button
          variant="outline"
          className="h-11 justify-center gap-1.5 text-14 max-sm:h-11"
          onClick={() => openShowcaseInspect(sub)}
        >
          <span aria-hidden>✨</span>
          <span>Showcase</span>
        </Button>
      )}
      {!self && (
        <div
          role="group"
          aria-label="Say hello"
          className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5"
        >
          {ACTIONS.map(({ action, label }) => (
            <Button
              key={action}
              variant="outline"
              className={TILE}
              disabled={!canInteract}
              onClick={() => onInteract(action)}
            >
              <span aria-hidden className="text-20">
                {INTERACTION_GLYPH[action]}
              </span>
              <span>{label}</span>
            </Button>
          ))}
        </div>
      )}
      {together && (
        <div role="group" aria-label="Together" className="grid grid-cols-3 gap-1.5">
          {(
            [
              together.following
                ? { act: "unfollow", glyph: "✋", label: "Stop", title: `Stop following ${name}`, on: true }
                : { act: "follow", glyph: "👣", label: "Follow", title: `Follow ${name}`, on: true },
              { act: "follow_me", glyph: "🚂", label: "Follow me", title: `Ask ${name} to follow you`, on: true },
              together.carrying
                ? { act: "end_ride", glyph: "🎒", label: "Let go", title: "End the ride", on: true }
                : { act: "carry", glyph: "🎒", label: "Carry", title: `Offer to carry ${name}`, on: together.canCarry },
            ] satisfies { act: TogetherAct; glyph: string; label: string; title: string; on: boolean }[]
          ).map(({ act, glyph, label, title, on }) => (
            <Button
              key={act}
              variant="outline"
              className={TILE}
              aria-label={title}
              disabled={!canInteract || !on}
              onClick={() => together.onAct(act)}
            >
              <span aria-hidden className="text-20">
                {glyph}
              </span>
              <span>{label}</span>
            </Button>
          ))}
        </div>
      )}
      {canModerate && !self && (
        <div className="flex justify-end pt-1">
          <ModerateMenu person={{ sub, name }} className="text-12 text-secondary" />
        </div>
      )}
    </div>
  );
}
