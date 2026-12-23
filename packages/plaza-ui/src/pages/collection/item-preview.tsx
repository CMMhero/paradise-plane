import {
  COSMETIC_DEFAULTS,
  DEFAULT_AVATAR,
  DEFAULT_STYLES,
  inventoryItem,
  titleDef,
  type EquippedStyles,
  type ShowcaseItem,
} from "@plaza/contracts";
import { Lock } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cardOfRef } from "../../components/cards/card-ref";
import { CardThumb } from "../../components/cards/card-thumb";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { TrophyCup, type CupTone } from "../../components/cards/trophy-cup";
import { AvatarBorder, ProfileFrame, StyledName } from "../../components/cosmetics";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { withPart } from "../../features/lobby/avatar-parts";
import { AvatarThumb } from "../../features/lobby/avatar-preview";
import type { ThumbZoom } from "../../features/lobby/avatar-thumbs";
import { useLobbyMe } from "../../features/lobby/use-lobby";
import { cn } from "../../lib/utils";
import { COVER_COLOR } from "./cover-picker";
import type { StyleKind } from "./collection-model";
import { initialsOf } from "./style-labels";
import { StylePreview } from "./style-preview";

/**
 * What a tile or a detail dialog draws for one collectible. Everything here is cheap: borders, name
 * styles, card styles and backgrounds are CSS (their motion stops under reduced motion in
 * `cosmetics.css`), a look part is one cached still of the figure that only paints once its tile
 * scrolls into view (`AvatarThumb`), and the rest is a few SVG or DOM nodes. No per-tile canvas loop.
 */
export type PreviewSubject =
  | { kind: StyleKind; id: string }
  /** A lobby look part: `id` is `<field>:<value>`. */
  | { kind: "look"; id: string }
  | { kind: "cover"; id: string }
  | { kind: "medal"; emoji: string; tone?: string }
  | { kind: "trophy"; tone: CupTone }
  /** `id` is the pinned ref (`<cardId>:<finish>`) or a card id; an unknown one draws the plain plate. */
  | { kind: "card"; emoji?: string; id?: string; finish?: string | null };

/** `chip` is the small square in a list row (the showcase strip). */
export type PreviewSize = "chip" | "tile" | "large";
const BOX: Record<PreviewSize, string> = { chip: "size-16 shrink-0 p-1", tile: "h-24", large: "h-48" };
const FACE: Record<PreviewSize, number> = { chip: 36, large: 112, tile: 56 };
const LOOK_PX: Record<PreviewSize, number> = { chip: 56, tile: 88, large: 176 };
/** A card thumbnail's width per box, so its 63:88 face fits the box's height. */
const CARD_W: Record<PreviewSize, string> = { chip: "w-10", tile: "w-14", large: "w-30" };

/** Which part of the figure shows a look field best. */
const LOOK_ZOOM: Partial<Record<string, ThumbZoom>> = {
  hair_color: "head",
  eye_color: "face",
  hair: "head",
  hat: "head",
  glasses: "head",
  shape: "head",
  eyes: "face",
  mouth: "face",
  cheeks: "face",
  ears: "head",
  brows: "face",
  nose: "face",
  beard: "face",
  outfit: "body",
  extra: "body",
  pants: "legs",
  shoes: "legs",
  pet: "all",
  aura: "all",
};

export const TIER_TONE: Record<string, string> = { "40": "#c98a55", "80": "#b9c2cf", "160": "#f2c14e" };

/** The two halves of a look-part id; null when it is not `<field>:<value>`. */
export function splitLook(id: string): { field: string; value: string } | null {
  const at = id.indexOf(":");
  return at > 0 && at < id.length - 1 ? { field: id.slice(0, at), value: id.slice(at + 1) } : null;
}

/** One of three class strings by size (chip, tile, large). */
const pick = (size: PreviewSize, chip: string, tile: string, large: string) =>
  size === "chip" ? chip : size === "tile" ? tile : large;

function Miss({ size }: { size: PreviewSize }) {
  return (
    <span aria-hidden className={cn("text-secondary", pick(size, "text-16", "text-24", "text-[3rem]"))}>
      ?
    </span>
  );
}

function Face({ name, size }: { name: string; size: PreviewSize }) {
  const px = FACE[size];
  return (
    <Avatar className="size-full" style={{ width: px, height: px }}>
      <AvatarFallback className={pick(size, "text-12", "text-16", "text-32") + " font-semibold"}>
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );
}

function LookPreview({ id, size }: { id: string; size: PreviewSize }) {
  const own = useLobbyMe().data;
  const parts = splitLook(id);
  if (!parts) return <Miss size={size} />;
  if (parts.field === "gadget")
    return (
      <span aria-hidden className={cn("leading-none", pick(size, "text-24", "text-[2.75rem]", "text-[5.5rem]"))}>
        {inventoryItem(parts.value)?.emoji ?? "?"}
      </span>
    );
  if (parts.field === "title")
    return (
      <span
        className={cn("line-clamp-3 text-center font-medium text-balance", pick(size, "text-10", "text-12", "text-20"))}
      >
        {titleDef(parts.value)?.name ?? parts.value}
      </span>
    );
  const avatar = withPart(own?.avatar ?? DEFAULT_AVATAR, parts.field, parts.value);
  const zoom = LOOK_ZOOM[parts.field] ?? "body";
  return <AvatarThumb avatar={avatar} initials="" photo={null} zoom={zoom} size={LOOK_PX[size]} />;
}

/** A book cover: its colour, the mark, and a spine. */
function CoverPreview({ id, size }: { id: string; size: PreviewSize }) {
  const colour = (COVER_COLOR as Record<string, string>)[id] ?? "#666";
  const wide = pick(size, "w-10", "w-16", "w-32");
  return (
    <span
      aria-hidden
      data-cover={id}
      className={cn("relative grid h-full place-items-center rounded-md shadow-raised-100", wide)}
      style={{ background: `linear-gradient(135deg, ${colour}, color-mix(in srgb, ${colour} 55%, black))` }}
    >
      <span className="absolute inset-y-0 left-1.5 w-0.5 bg-black/25" />
      <ParadiseMark fill="rgba(255,255,255,.85)" className={pick(size, "w-5", "w-7", "w-14")} />
    </span>
  );
}

/** An achievement or badge: its emoji on a medal ringed in the tier colour. */
export function MedalPreview({ emoji, tone, size }: { emoji: string; tone?: string; size: PreviewSize }) {
  const ring = tone ? (TIER_TONE[tone] ?? tone) : "#8f98a6";
  return (
    <span
      aria-hidden
      className={cn(
        "grid aspect-square place-items-center rounded-full leading-none",
        pick(size, "size-11 text-18", "size-16 text-28", "size-32 text-[3.5rem]"),
      )}
      style={{
        boxShadow: `inset 0 0 0 3px ${ring}`,
        background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${ring} 45%, transparent), color-mix(in srgb, ${ring} 12%, transparent))`,
      }}
    >
      {emoji}
    </span>
  );
}

function Plate({ children, size }: { children: ReactNode; size: PreviewSize }) {
  return (
    <span className={cn("flex items-center justify-center", pick(size, "text-12", "text-18", "text-24"))}>
      {children}
    </span>
  );
}

function Subject({
  subject,
  name,
  wearing,
  size,
}: {
  subject: PreviewSubject;
  name: string;
  wearing: EquippedStyles;
  size: PreviewSize;
}) {
  switch (subject.kind) {
    case "border":
      return (
        <AvatarBorder border={subject.id} size={FACE[size]}>
          <Face name={name} size={size} />
        </AvatarBorder>
      );
    case "name_style":
      return (
        <Plate size={size}>
          <StyledName nameStyle={subject.id} as="strong" className="max-w-full truncate">
            {name}
          </StyledName>
        </Plate>
      );
    case "card_style":
    case "background":
      // A small profile card: the person's own face and name inside the item's frame or backdrop.
      return size === "large" ? (
        <StylePreview name={name} wearing={wearing} override={{ kind: subject.kind, id: subject.id }} />
      ) : (
        <ProfileFrame
          cardStyle={subject.kind === "card_style" ? subject.id : COSMETIC_DEFAULTS.card_style}
          background={subject.kind === "background" ? subject.id : COSMETIC_DEFAULTS.background}
          className="w-full rounded-lg p-2"
        >
          <div className="flex items-center gap-2 rounded-md bg-surface-1 p-2">
            <Avatar className="size-8">
              <AvatarFallback className="text-12 font-semibold">{initialsOf(name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1">
              <span className="block h-2 w-3/4 rounded-full bg-layer-2" />
              <span className="mt-1.5 block h-2 w-1/2 rounded-full bg-layer-2" />
            </span>
          </div>
        </ProfileFrame>
      );
    case "look":
      return <LookPreview id={subject.id} size={size} />;
    case "cover":
      return <CoverPreview id={subject.id} size={size} />;
    case "medal":
      return <MedalPreview emoji={subject.emoji} tone={subject.tone} size={size} />;
    case "trophy":
      return <TrophyCup tone={subject.tone} className={pick(size, "h-10", "h-20", "h-40")} />;
    case "card": {
      const found = cardOfRef(subject.id, subject.finish);
      return found ? (
        <CardThumb card={found.card} finish={found.finish} className={CARD_W[size]} />
      ) : (
        <MedalPreview emoji={subject.emoji ?? "🃏"} size={size} />
      );
    }
  }
}

/**
 * The picture for one collectible. A locked one stays visible but dimmed and grey with a lock, so the
 * person sees what they are working toward; `locked` never hides the preview, only quiets it.
 */
export function ItemPreview({
  subject,
  name,
  wearing = DEFAULT_STYLES,
  size = "tile",
  locked = false,
  className,
}: {
  subject: PreviewSubject;
  /** The person's name, written in the item when it is a style. */
  name: string;
  /** What the person wears now; the large card and background previews show the item on top of it. */
  wearing?: EquippedStyles;
  size?: PreviewSize;
  locked?: boolean;
  className?: string;
}) {
  return (
    <div
      data-testid="item-preview"
      data-preview={subject.kind}
      data-locked={locked || undefined}
      className={cn(
        "relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-layer-1 p-2",
        BOX[size],
        className,
      )}
    >
      <div
        className={cn(
          "flex size-full items-center justify-center transition-[filter,opacity]",
          locked && "opacity-45 grayscale",
        )}
        style={{ ["--pz-locked" as string]: locked ? 1 : 0 } as CSSProperties}
      >
        <Subject subject={subject} name={name} wearing={wearing} size={size} />
      </div>
      {locked && (
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-surface-1/90 text-secondary">
          <Lock className="size-3.5" aria-label="Locked" />
        </span>
      )}
    </div>
  );
}

const STYLE_KINDS_SHOWN = new Set<string>(["border", "name_style", "card_style", "background"]);

/** How a pinned showcase item is drawn: its kind and `art` decide (cards draw their own art elsewhere). */
export function showcaseSubject(
  item: Pick<ShowcaseItem, "kind" | "art" | "emoji" | "tone"> & Partial<Pick<ShowcaseItem, "ref" | "finish">>,
): PreviewSubject {
  if (STYLE_KINDS_SHOWN.has(item.kind) && item.art) return { kind: item.kind as StyleKind, id: item.art };
  if (item.kind === "look" && item.art) return { kind: "look", id: item.art };
  if (item.kind === "cover" && item.art) return { kind: "cover", id: item.art };
  if (item.kind === "trophy") {
    const tone = ["gold", "silver", "bronze"].includes(item.tone) ? (item.tone as CupTone) : "division";
    return { kind: "trophy", tone };
  }
  if (item.kind === "card") {
    const id = item.ref?.includes(":") ? item.ref : (item.art ?? undefined);
    return id
      ? { kind: "card", emoji: item.emoji, id, finish: item.finish ?? null }
      : { kind: "card", emoji: item.emoji };
  }
  const tier = { bronze: "40", silver: "80", gold: "160" }[item.tone];
  return { kind: "medal", emoji: item.emoji || "★", tone: tier };
}
