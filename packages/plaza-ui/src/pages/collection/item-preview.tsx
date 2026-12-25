import {
  COSMETIC_DEFAULTS,
  DEFAULT_STYLES,
  type EquippedStyles,
  type ItemPackKind,
  type PackKind,
  type ShowcaseItem,
} from "@plaza/contracts";
import { Lock } from "lucide-react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Medal } from "../../components/achievements/medal";
import { cardOfRef } from "../../components/cards/card-ref";
import { CardThumb } from "../../components/cards/card-thumb";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { TrophyCup, type CupTone } from "../../components/cards/trophy-cup";
import { AvatarBorder, ProfileFrame, StyledName } from "../../components/cosmetics";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import { AnimatedMark } from "../../features/lobby/animated-mark";
import { withPart } from "../../features/lobby/avatar-parts";
import { isAnimated } from "../../features/lobby/live-moves";
import type { ThumbZoom } from "../../features/lobby/avatar-thumbs";
import { cn } from "../../lib/utils";
import { COVER_COLOR } from "./cover-picker";
import type { StyleKind } from "./collection-model";
import "./item-preview.css";
import { FigureArt, GadgetArt } from "./lazy-art";
import { LivePart, movesOnTile, usePlayOnTile } from "./live-preview";
import { ItemPackMini, PackMini } from "./pack-face";
import { initialsOf } from "./style-labels";
import { useFigure, usePersona } from "./persona";
import { StylePreview } from "./style-preview";
import { TitlePlate } from "./title-plate";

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
  /** A drawn medal: `tone` is the tier (40, 80, 160 or its word), `progress` a ring toward the next one. */
  | { kind: "medal"; code: string; tone?: string; secret?: boolean; progress?: number | null }
  | { kind: "trophy"; tone: CupTone }
  /** `id` is the pinned ref (`<cardId>:<finish>`) or a card id; an unknown one draws the plain plate. */
  | { kind: "card"; id?: string; finish?: string | null }
  /** A sealed pack: a card pack or an item pack. */
  | { kind: "pack"; pack: PackKind }
  | { kind: "item_pack"; pack: ItemPackKind };

/** `chip` is the small square in a list row (the showcase strip). */
export type PreviewSize = "chip" | "tile" | "large";
const BOX: Record<PreviewSize, string> = { chip: "size-16 shrink-0 p-1", tile: "h-24", large: "h-48" };
const FACE: Record<PreviewSize, number> = { chip: 36, large: 112, tile: 56 };
/** A gadget and a medal, in CSS pixels. */
const GADGET_PX: Record<PreviewSize, number> = { chip: 44, tile: 76, large: 160 };
const MEDAL_PX: Record<PreviewSize, number> = { chip: 48, tile: 76, large: 148 };
const LOOK_PX: Record<PreviewSize, number> = { chip: 56, tile: 88, large: 176 };
/** A sealed pack's width per box. */
const PACK_W: Record<PreviewSize, string> = { chip: "w-7!", tile: "w-10.5!", large: "w-23!" };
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
  outfit: "wear",
  extra: "body",
  pants: "legs",
  shoes: "legs",
  pet: "all",
  aura: "all",
  chat_bubble: "bubble",
  arrival: "arrival",
  face_mask: "face",
};

const STYLE_KINDS_SHOWN = new Set<string>(["border", "name_style", "card_style", "background"]);

/** The two halves of a look-part id; null when it is not `<field>:<value>`. */
export function splitLook(id: string): { field: string; value: string } | null {
  const at = id.indexOf(":");
  return at > 0 && at < id.length - 1 ? { field: id.slice(0, at), value: id.slice(at + 1) } : null;
}

const isTitle = (subject: PreviewSubject) => subject.kind === "look" && subject.id.startsWith("title:");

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
      <PersonaImage />
      <AvatarFallback className={pick(size, "text-12", "text-16", "text-32") + " font-semibold"}>
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** The picture of whoever the previews are about, when they have one. */
function PersonaImage() {
  const picture = usePersona()?.picture;
  return picture ? <AvatarImage src={picture} alt="" /> : null;
}

/** How a preview plays now: not at all, under the mouse, or in a detail with its buttons. */
type Live = false | "tile" | "detail";

function LookPreview(props: { id: string; name: string; size: PreviewSize; live: Live }) {
  const { live, ...still } = props;
  const parts = splitLook(still.id);
  if (!live || !parts || parts.field === "title") return <LookStill {...still} />;
  return <LivePart {...parts} still={<LookStill {...still} />} controls={live === "detail"} />;
}

function LookStill({ id, name, size }: { id: string; name: string; size: PreviewSize }) {
  const figure = useFigure();
  const parts = splitLook(id);
  if (!parts) return <Miss size={size} />;
  if (parts.field === "gadget") return <GadgetArt id={parts.value} size={GADGET_PX[size]} idle={size === "large"} />;
  if (parts.field === "title") return <TitlePlate id={parts.value} name={name} size={size} />;
  const avatar = withPart(figure, parts.field, parts.value);
  const zoom = LOOK_ZOOM[parts.field] ?? "body";
  return <FigureArt avatar={avatar} photo={null} zoom={zoom} size={LOOK_PX[size]} />;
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

/** The back of a card, for one the catalog no longer has. */
function CardBack({ size }: { size: PreviewSize }) {
  return (
    <span
      aria-hidden
      data-card-back
      className={cn(
        "grid aspect-[63/88] place-items-center rounded-md bg-[#2b3246] ring-2 ring-[#8f98a6] ring-inset",
        CARD_W[size],
      )}
    >
      <ParadiseMark fill="rgba(255,255,255,.8)" className={pick(size, "w-4", "w-6", "w-14")} />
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
  locked,
  live,
}: {
  subject: PreviewSubject;
  name: string;
  wearing: EquippedStyles;
  size: PreviewSize;
  locked: boolean;
  live: Live;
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
          className="w-full p-2 [--pz-rim:0.625rem] [--pz-round:0.75rem]"
        >
          <div className="flex items-center gap-2 rounded-xl bg-surface-1 p-2">
            <Avatar className="size-8">
              <PersonaImage />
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
      return <LookPreview id={subject.id} name={name} size={size} live={live} />;
    case "cover":
      return <CoverPreview id={subject.id} size={size} />;
    case "medal":
      return (
        <Medal
          code={subject.code}
          tier={subject.tone}
          locked={locked}
          secret={subject.secret}
          progress={subject.progress}
          size={MEDAL_PX[size]}
        />
      );
    case "pack":
      return <PackMini kind={subject.pack} className={PACK_W[size]} />;
    case "item_pack":
      return <ItemPackMini kind={subject.pack} className={PACK_W[size]} />;
    case "trophy":
      return <TrophyCup tone={subject.tone} className={pick(size, "h-10", "h-20", "h-40")} />;
    case "card": {
      const found = cardOfRef(subject.id, subject.finish);
      return found ? (
        <CardThumb card={found.card} finish={found.finish} className={CARD_W[size]} />
      ) : (
        <CardBack size={size} />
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
  detail = false,
  className,
}: {
  subject: PreviewSubject;
  /** The person's name, written in the item when it is a style. */
  name: string;
  /** What the person wears now; the large card and background previews show the item on top of it. */
  wearing?: EquippedStyles;
  size?: PreviewSize;
  locked?: boolean;
  /** Up close, in a dialog of its own: it plays at once, with buttons to play it again. */
  detail?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const part = subject.kind === "look" && !isTitle(subject) ? splitLook(subject.id) : null;
  const moves = part ? movesOnTile(part.field, part.value) : STYLE_KINDS_SHOWN.has(subject.kind);
  const playing = usePlayOnTile(box, moves && !detail);
  const live: Live = detail && part ? "detail" : playing ? "tile" : false;
  return (
    <div
      ref={box}
      data-still={(moves && !detail && !playing) || undefined}
      data-testid="item-preview"
      data-preview={subject.kind}
      data-locked={locked || undefined}
      className={cn(
        // Its own text colour: the book around it writes in the paper's ink, which vanishes on a dark theme's well.
        "relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-layer-1 p-2 text-primary",
        BOX[size],
        // Room for its buttons.
        detail && part && (isAnimated(part.field, part.value) ? "h-80" : "h-64"),
        className,
      )}
    >
      <div
        className={cn(
          "flex size-full items-center justify-center transition-[filter,opacity]",
          // A medal has a locked look of its own (plain steel), so it stays readable.
          // A title is words: it only fades a little, so it can still be read.
          locked &&
            !(live && part) &&
            subject.kind !== "medal" &&
            (isTitle(subject) ? "opacity-75 grayscale" : "opacity-45 grayscale"),
        )}
        style={{ ["--pz-locked" as string]: locked ? 1 : 0 } as CSSProperties}
      >
        <Subject subject={subject} name={name} wearing={wearing} size={size} locked={locked} live={live} />
      </div>
      {part && !detail && size === "tile" && isAnimated(part.field, part.value) && (
        <AnimatedMark className="absolute top-1 left-1" />
      )}
      {locked && (
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-surface-1/90 text-secondary">
          <Lock className="size-3.5" aria-label="Locked" />
        </span>
      )}
    </div>
  );
}

/** How a pinned showcase item is drawn: its kind and `art` decide (cards draw their own art elsewhere). */
export function showcaseSubject(
  item: Pick<ShowcaseItem, "kind" | "art" | "tone"> & Partial<Pick<ShowcaseItem, "ref" | "finish">>,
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
    return id ? { kind: "card", id, finish: item.finish ?? null } : { kind: "card" };
  }
  if (item.kind === "item") return { kind: "look", id: `gadget:${item.art ?? item.ref ?? ""}` };
  // An achievement's ref is `<code>:<tier>`, a badge's its code.
  return { kind: "medal", code: item.ref?.split(":")[0] ?? "", tone: item.tone };
}
