import { INTERACTION_GLYPH, type LobbyInteraction, type LobbyOnline } from "@plaza/contracts";
import {
  Backpack,
  Footprints,
  Hand,
  Sparkles,
  TrainFront,
  UserRoundCheck,
  UserRoundPlus,
  Video,
  VideoOff,
  WalletCards,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { StyledName, TitleLine, stylesOf, usePeopleStyles } from "../../../components/cosmetics";
import { Button } from "../../../components/ui/button";
import { ItemArt } from "../item-art-view";
import { useOutsideClose } from "../lobby-layers";
import { ModerateMenu } from "../moderation";
import { headerButton } from "../panel-header";
import { PersonActions } from "../person-actions";
import { placeCard } from "../person-pick";
import { openShowcaseInspect } from "../showcase-inspect";
import { openHeldCardInspect } from "../held-card-inspect";

const ACTIONS: { action: LobbyInteraction; label: string }[] = [
  { action: "wave", label: "Wave" },
  { action: "high-five", label: "High five" },
  { action: "hug", label: "Hug" },
  { action: "fist-bump", label: "Fist bump" },
  { action: "dance", label: "Dance" },
  { action: "cheer", label: "Cheer on" },
  { action: "poke", label: "Poke" },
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

export type TogetherAct =
  | "watch"
  | "unwatch"
  | "follow"
  | "unfollow"
  | "follow_me"
  | "carry"
  | "end_ride"
  | "join_train"
  | "show_item";
export type Together = {
  following: boolean;
  /** The camera is on them already; left out where it cannot follow them. */
  watched?: boolean;
  /** They already walk behind you. */
  followsYou?: boolean;
  /** They are in a train you could join the end of. */
  train?: boolean;
  /** The item in your hand, to hold out to them. */
  item?: { id: string; name: string } | null;
  /** They carry you (else, with `carrying`, you carry them). */
  carriesYou?: boolean;
  /** One of you is on the other's back. */
  carrying: boolean;
  /** False while you carry, or are carried by, someone. */
  canCarry: boolean;
  onAct: (act: TogetherAct) => void;
};

/** A touch browser sends its click this soon after the finger lifts. */
const GHOST_CLICK_MS = 350;

/** One square action of the card: a glyph over a short label. */
const TILE =
  "h-13 min-w-0 flex-col gap-0 px-0.5 text-12 max-sm:h-13 [&>span:last-child]:max-w-full [&>span:last-child]:truncate";
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-1.5";

type Tile = { act: TogetherAct; glyph: ReactNode; label: string; title: string; on: boolean };

/** Walking and carrying, worded by how things stand between you: Stop, Put down, Hop off. */
function togetherTiles(name: string, t: Together): Tile[] {
  const tiles: Tile[] = [
    t.following
      ? { act: "unfollow", glyph: <Hand />, label: "Stop", title: `Stop following ${name}`, on: true }
      : { act: "follow", glyph: <Footprints />, label: "Follow", title: `Follow ${name}`, on: !t.carrying },
    t.followsYou
      ? {
          act: "follow_me",
          glyph: <UserRoundCheck />,
          label: "With you",
          title: `${name} already follows you`,
          on: false,
        }
      : {
          act: "follow_me",
          glyph: <UserRoundPlus />,
          label: "Follow me",
          title: `Ask ${name} to follow you`,
          on: !t.carrying,
        },
    t.carrying
      ? t.carriesYou
        ? { act: "end_ride", glyph: <Backpack />, label: "Hop off", title: `Hop off ${name}'s back`, on: true }
        : { act: "end_ride", glyph: <Backpack />, label: "Put down", title: `Put ${name} down`, on: true }
      : { act: "carry", glyph: <Backpack />, label: "Carry", title: `Offer to carry ${name}`, on: t.canCarry },
  ];
  if (t.watched !== undefined)
    tiles.push(
      t.watched
        ? { act: "unwatch", glyph: <VideoOff />, label: "Camera off", title: `Take the camera off ${name}`, on: true }
        : { act: "watch", glyph: <Video />, label: "Camera", title: `Follow ${name} with the camera`, on: true },
    );
  if (t.train)
    tiles.push({ act: "join_train", glyph: <TrainFront />, label: "Join train", title: "Join the train", on: true });
  if (t.item)
    tiles.push({
      act: "show_item",
      glyph: <ItemArt id={t.item.id} size={24} className="block" />,
      label: "Show item",
      title: `Show ${name} your ${t.item.name.toLowerCase()}`,
      on: !t.carrying,
    });
  return tiles;
}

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
  /** They have a showcase (presence carries it): shows a Showcase button. */
  hasShowcase?: boolean;
  /** The card in their hand (presence carries it): shows a button that opens it large. */
  heldCard?: { id: string; finish: string; name: string } | null;
  onInteract: (action: LobbyInteraction) => void;
  /** Follow them, ask them to follow you, or carry them; null (you) leaves the row out. */
  together?: Together | null;
  /** Escape, the close button, or an action that leaves the card. The caller puts focus back in the room. */
  onClose: () => void;
};

/**
 * The small card that opens on tapping someone in the room: their name (large) and division, a
 * close button, what you can do together (follow, carry, join their train, show them your item), an
 * even grid of things to do to them (wave, high five, hug...) that wraps on a narrow stage, then
 * Message and View profile (shared with the people list, see `PersonActions`), and for moderators a
 * small Moderate menu. Its width is clamped to the stage, and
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
  heldCard = null,
  onInteract,
  together = null,
  onClose,
}: Props) {
  const badge = person?.badge ?? null;
  const { name_style: nameStyle, title } = stylesOf(usePeopleStyles([sub]), sub);
  const ref = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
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
          {
            width: stage.clientWidth,
            height: stage.clientHeight,
          },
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
    // The first action (Follow, or your own profile), or Close when there is none.
    const first =
      card?.querySelector<HTMLElement>("[role=group] button:not(:disabled)") ??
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
      className="absolute z-20 flex flex-col gap-2 rounded-2xl bg-surface-1 p-2.5 shadow-overlay-200"
      style={{
        left: place?.left ?? 8,
        top: place?.top ?? 8,
        width: `min(${WIDTH}px, calc(100% - 16px))`,
        minWidth: `min(${MIN_WIDTH}px, calc(100% - 16px))`,
        // Not `visibility`: the buttons transition it, and stay unfocusable for their first frame.
        opacity: place ? 1 : 0,
      }}
      onClickCapture={(event) => {
        // The tap that opened it, coming back as a click where the card now lies: not a choice.
        if (event.detail === 0 || performance.now() - openedAt.current > GHOST_CLICK_MS) return;
        event.preventDefault();
        event.stopPropagation();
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
        <Button variant="ghost" size="icon" className={headerButton} aria-label="Close" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      {together && (
        <div role="group" aria-label="Together" className={GRID}>
          {togetherTiles(name, together).map(({ act, glyph, label, title, on }) => (
            <Button
              key={act}
              variant={act === "unfollow" || act === "unwatch" || act === "end_ride" ? "secondary" : "outline"}
              className={TILE}
              aria-label={title}
              // Only your own view: a mute does not stop the camera.
              disabled={(!canInteract && act !== "watch" && act !== "unwatch") || !on}
              onClick={() => together.onAct(act)}
            >
              <span aria-hidden className="grid h-6 place-items-center [&_svg]:size-5">
                {glyph}
              </span>
              <span>{label}</span>
            </Button>
          ))}
        </div>
      )}
      {!self && (
        <div role="group" aria-label="Say hello" className={GRID}>
          {ACTIONS.map(({ action, label }) => (
            <Button
              key={action}
              variant="outline"
              className={TILE}
              disabled={!canInteract}
              onClick={() => onInteract(action)}
            >
              <span aria-hidden className="text-20 leading-6">
                {INTERACTION_GLYPH[action]}
              </span>
              <span>{label}</span>
            </Button>
          ))}
        </div>
      )}
      <PersonActions sub={sub} name={name} variant="card" self={self} onDone={onClose} />
      {heldCard && (
        <Button
          variant="outline"
          className="h-11 justify-center gap-1.5 text-14 max-sm:h-11"
          onClick={() => openHeldCardInspect({ id: heldCard.id, finish: heldCard.finish })}
        >
          <WalletCards aria-hidden className="size-4 text-accent-primary" />
          <span className="truncate">
            {self ? "Your card" : "Their card"}: {heldCard.name}
          </span>
        </Button>
      )}
      {hasShowcase && (
        <Button
          variant="outline"
          className="h-11 justify-center gap-1.5 text-14 max-sm:h-11"
          onClick={() => openShowcaseInspect(sub)}
        >
          <Sparkles aria-hidden className="size-4 text-accent-primary" />
          <span>Showcase</span>
        </Button>
      )}
      {canModerate && !self && (
        <div className="flex justify-end pt-1">
          <ModerateMenu person={{ sub, name }} className="text-12 text-secondary" />
        </div>
      )}
    </div>
  );
}
