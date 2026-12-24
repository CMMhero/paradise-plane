import {
  CUSTOM_TINT_LEVEL,
  DEFAULT_AVATAR,
  DEFAULT_STYLES,
  contextFrom,
  rulesLabel,
  rulesOpen,
  TITLES,
  LOBBY_ARRIVALS,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHAT_BUBBLES,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EARS,
  LOBBY_FACE_MASKS,
  LOBBY_FACES,
  LOBBY_EXTRAS,
  LOBBY_EYE_COLORS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PET_COATS,
  LOBBY_PET_EXTRAS,
  LOBBY_PET_SIZES,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  randomLook,
  AVATAR_BORDERS,
  NAME_STYLES,
  PET_NAME_MAX,
  type CosmeticDef,
  type AvatarUnlocks,
  LobbyAvatar,
  type PresetLook,
  type LockedPart,
  type UnlockField,
} from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dices,
  ListFilter,
  Lock,
  Maximize2,
  Minimize2,
  Redo2,
  RotateCcw,
  Search,
  Shirt,
  SplitSquareHorizontal,
  Undo2,
} from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { RARITY_INFO } from "../../components/cards/card-model";
import { Button } from "../../components/ui/button";
import { Dialog, DialogPortal, DialogTitle } from "../../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Input } from "../../components/ui/input";
import { Slider } from "../../components/ui/slider";
import { Hint } from "../../components/ui/tooltip";
import { useMe } from "../../hooks/use-me";
import { COLLECTION_ME_KEY, PRESETS_KEY, putEquip, useCollectionMe } from "../../lib/collection-api";
import { cn } from "../../lib/utils";
import { applyPreset, LOOK_PRESETS } from "./avatar-looks";
import {
  COLOR_NAMES,
  EYE_COLOR_NAMES,
  HAIR_COLOR_NAMES,
  lockReason,
  lockShort,
  PARTS,
  partLabel,
  SKIN_NAMES,
} from "./avatar-parts";
import { AvatarThumb, type ThumbZoom } from "./avatar-preview";
import { BubbleSwatch } from "./chat-preview";
import { filterCount, LOOK_RARITIES, NO_FILTER, passesFilter, rarityOfPart, type LookFilter } from "./look-filter";
import { LookFrame } from "./look-frame";
import { guardLook } from "./look-guard";
import { edit, redo, startHistory, undo } from "./look-history";
import { LookStage, type StageFocus } from "./look-stage";
import { PanelChromeContext, PanelHeader } from "./panel-header";
import { TOUCH_PANEL } from "./touch-panel";
import { maskInSlot, maskTakesColour } from "./figure-masks";
import { coatName } from "./figure-pets-coats";
import { PetPreview, type PetMode } from "./pet-preview";
import { AutosaveSlot, PresetList } from "./look-presets";
import { ThemePicks } from "./theme-picker";
import { StylePicks, type StyleOption } from "./look-styles";
import {
  markStashed,
  refusalText,
  resetStash,
  stashLastLook,
  styleTriple,
  type StyleTriple,
} from "./use-look-autosave";
import { lobbySession } from "./use-lobby-session";

type PartField = keyof typeof PARTS;

/** The categories, in order: value and label. "Settings" only shows with something to put in it. */
const TABS = [
  ["looks", "Looks"],
  ["body", "Body"],
  ["face", "Face"],
  ["hair", "Hair"],
  ["clothes", "Clothes"],
  ["wear", "Wear"],
  ["fun", "Pet"],
  ["talk", "Talk"],
  ["styles", "Styles"],
  ["more", "Settings"],
] as const;
type Tab = (typeof TABS)[number][0];
/** What the preview comes close to on each page. */
const FOCUS: Partial<Record<Tab, StageFocus>> = { face: "head", hair: "head", talk: "talk" };

/** Every part chooser: its field, legend, options, framing and the tab it lives on (search reads this). */
const CHOOSERS: readonly {
  field: PartField;
  legend: string;
  options: readonly string[];
  zoom: ThumbZoom;
  /** Part of the drawn face: picking one takes the initials off. */
  drawn?: boolean;
}[] = [
  { field: "shape", legend: "Head", options: LobbyShape.options, zoom: "head" },
  { field: "ears", legend: "Ears", options: LOBBY_EARS, zoom: "head" },
  { field: "eyes", legend: "Eyes", options: LOBBY_EYES, zoom: "face", drawn: true },
  { field: "brows", legend: "Eyebrows", options: LOBBY_BROWS, zoom: "face", drawn: true },
  { field: "nose", legend: "Nose", options: LOBBY_NOSES, zoom: "face", drawn: true },
  { field: "mouth", legend: "Mouth", options: LOBBY_MOUTHS, zoom: "face", drawn: true },
  { field: "cheeks", legend: "Face extras", options: LOBBY_CHEEKS, zoom: "face", drawn: true },
  { field: "beard", legend: "Facial hair", options: LOBBY_BEARDS, zoom: "face", drawn: true },
  { field: "hair", legend: "Style", options: LOBBY_HAIR_STYLES, zoom: "head" },
  { field: "outfit", legend: "Top", options: LOBBY_OUTFITS, zoom: "body" },
  { field: "pants", legend: "Pants", options: LOBBY_PANTS, zoom: "legs" },
  { field: "shoes", legend: "Shoes", options: LOBBY_SHOES, zoom: "legs" },
  { field: "hat", legend: "Hat", options: LOBBY_HATS, zoom: "head" },
  { field: "glasses", legend: "Glasses", options: LOBBY_GLASSES, zoom: "head" },
  { field: "face_mask", legend: "Face mask", options: LOBBY_FACE_MASKS, zoom: "face" },
  // The face mask that was an extra has its own slot now (`maskInSlot`).
  { field: "extra", legend: "Extra", options: LOBBY_EXTRAS.filter((extra) => extra !== "mask"), zoom: "body" },
  { field: "pet", legend: "Pet", options: LOBBY_PETS, zoom: "pet" },
  { field: "pet_extra", legend: "Pet accessory", options: LOBBY_PET_EXTRAS, zoom: "pet" },
  { field: "aura", legend: "Aura", options: LOBBY_AURAS, zoom: "all" },
  { field: "chat_bubble", legend: "Chat bubble", options: LOBBY_CHAT_BUBBLES, zoom: "bubble" },
  { field: "arrival", legend: "Arrival", options: LOBBY_ARRIVALS, zoom: "arrival" },
];
const chooser = (field: PartField) => CHOOSERS.find((c) => c.field === field)!;

/** Style picks waiting to save. The title is not part of saved looks or the slot. */
type Picks = StyleTriple & { title: string };

/** Recently picked parts, newest first, per viewer (browser storage; a convenience only). */
const RECENT_KEY = "plaza.look.recent";
const RECENT_MAX = 8;
type Recent = { field: PartField; value: string };
function readRecent(): Recent[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(raw)
      ? raw.filter((r): r is Recent => typeof r?.field === "string" && r.field in PARTS && typeof r?.value === "string")
      : [];
  } catch {
    return [];
  }
}
function writeRecent(list: Recent[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Private mode or blocked storage: recently used just stays empty.
  }
}
/** `list` with a pick moved to the front, at most `RECENT_MAX` long. */
export function pushRecent(list: readonly Recent[], pick: Recent): Recent[] {
  const rest = list.filter((r) => !(r.field === pick.field && r.value === pick.value));
  return [pick, ...rest].slice(0, RECENT_MAX);
}

/** A hue (0 to 360) at a fixed saturation and lightness, as lowercase #rrggbb. */
export function hueHex(hue: number, sat: number, light: number): `#${string}` {
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const c = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
/** The hue of a #rrggbb colour, 0 to 360. */
export function hexHue(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}
const lightness = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

const option =
  "relative grid min-h-10 pointer-coarse:min-h-11 cursor-pointer place-items-center rounded-lg bg-layer-transparent-hover px-3 text-14 transition-colors hover:bg-layer-transparent-active has-checked:bg-accent-subtle has-checked:font-medium has-checked:ring-2 has-checked:ring-accent-strong has-focus-visible:ring-2 has-focus-visible:ring-accent-strong";
const legendClass = "mb-1 text-12 font-medium text-secondary";
/** A locked tile: still focusable and previewable, but picking it only explains why it is shut. */
const lockedClass = "text-secondary";

type Peek = { field: UnlockField; value: string } | null;

/**
 * What every chooser needs to know about locks. `lockOf` is null for an open value and for one the
 * person already wears (grandfathered); `kept` marks the latter so its tile can say so.
 */
type Gate = {
  lockOf: (field: UnlockField, value: string) => LockedPart | null;
  kept: (field: UnlockField, value: string) => boolean;
  /** Whether the filter lets a value show (the one worn always does). */
  shows: (field: UnlockField, value: string, worn: boolean) => boolean;
  peek: (next: Peek) => void;
  refuse: (field: UnlockField, value: string, part: LockedPart) => void;
};

const OPEN_GATE: Gate = { lockOf: () => null, kept: () => false, shows: () => true, peek: () => {}, refuse: () => {} };

/** The lock chip in a tile's corner, and the reason for screen readers and the tooltip. */
function LockChip({ part }: { part: LockedPart }) {
  return (
    <>
      <span
        aria-hidden
        className="absolute top-0.5 right-0.5 inline-flex items-center gap-0.5 rounded-sm bg-layer-3 px-1 text-12 leading-4 font-medium text-secondary"
      >
        <Lock className="size-2.5" />
        {lockShort(part)}
      </span>
      <span className="sr-only">. Locked. {lockReason(part)}.</span>
    </>
  );
}

/** Props a gated radio tile spreads: preview on hover and focus, explain instead of pick. */
function gatedTile(gate: Gate, field: UnlockField, value: string, onPick: () => void) {
  const part = gate.lockOf(field, value);
  const kept = !part && gate.kept(field, value);
  return {
    part,
    kept,
    hint: part
      ? `${partLabel(field, value)}: ${lockReason(part)}`
      : kept
        ? "Kept from before. Locked again once you switch away."
        : undefined,
    label: part ? { onMouseEnter: () => gate.peek({ field, value }), onMouseLeave: () => gate.peek(null) } : {},
    input: {
      "aria-disabled": part ? true : undefined,
      onChange: () => (part ? gate.refuse(field, value, part) : onPick()),
      onFocus: part ? () => gate.peek({ field, value }) : undefined,
      onBlur: part ? () => gate.peek(null) : undefined,
    },
  };
}

/** Plain text chips, for the face type and emoji. */
function Choices<T extends string>({
  legend,
  name,
  value,
  options,
  onPick,
  render,
  className,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly T[];
  onPick: (value: T) => void;
  render: (value: T) => ReactNode;
  className?: (value: T) => string;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((choice) => (
          // oxlint-disable-next-line react/forbid-elements -- thumbnail tile around a visually hidden native radio; keeps arrow-key and label behaviour
          <label key={choice} className={cn(option, className?.(choice))}>
            {/* oxlint-disable-next-line react/forbid-elements -- visually hidden native radio drives the thumbnail picker */}
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === choice}
              onChange={() => onPick(choice)}
            />
            {render(choice)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * One part of the look as a grid of tiles: a still thumbnail of the draft with just that option
 * swapped in, and its name underneath. The grid wraps at any width, so nothing overflows a phone.
 */
function PartChoices<K extends PartField>({
  field,
  legend,
  options,
  draft,
  initials,
  photo,
  zoom,
  onPick,
  gate = OPEN_GATE,
  names,
}: {
  field: K;
  legend: string;
  options: readonly LobbyAvatar[K][];
  draft: LobbyAvatar;
  initials: string;
  photo: string | null;
  zoom: ThumbZoom;
  onPick: (value: LobbyAvatar[K]) => void;
  gate?: Gate;
  /** Words for the choices when they depend on the rest of the look (a coat on this species). */
  names?: Record<string, string>;
}) {
  const labels: Record<string, string> = names ?? PARTS[field];
  const shown = options.filter((choice) => gate.shows(field, String(choice), draft[field] === choice));
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2 @xl/parts:grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))]">
        {shown.map((choice) => {
          const value = String(choice);
          const tile = gatedTile(gate, field, value, () => onPick(choice));
          return (
            <Hint key={value} label={tile.hint}>
              {/* oxlint-disable-next-line react/forbid-elements -- thumbnail tile around a visually hidden native radio; keeps arrow-key and label behaviour */}
              <label
                data-locked={tile.part ? "" : undefined}
                className={cn(
                  option,
                  "flex min-w-0 flex-col items-center gap-1 px-1 py-1.5 text-12 leading-tight",
                  tile.part && lockedClass,
                )}
                {...tile.label}
              >
                {/* oxlint-disable-next-line react/forbid-elements -- visually hidden native radio drives the thumbnail picker */}
                <input
                  type="radio"
                  name={`lobby-${field}`}
                  className="sr-only"
                  checked={draft[field] === choice}
                  {...tile.input}
                />
                <span className={cn("contents", tile.part && "[&>*]:opacity-60")}>
                  {field === "chat_bubble" ? (
                    <BubbleSwatch avatar={draft} value={choice as LobbyAvatar["chat_bubble"]} />
                  ) : (
                    <AvatarThumb
                      avatar={{ ...draft, [field]: choice } as LobbyAvatar}
                      initials={initials}
                      photo={photo}
                      zoom={zoom}
                      size={zoom === "arrival" ? 56 : undefined}
                    />
                  )}
                </span>
                <span className="max-w-full text-center wrap-break-word">{labels[value]}</span>
                {tile.part && <LockChip part={tile.part} />}
                {tile.kept && <span className="sr-only">. Kept from before; locked again once you switch away.</span>}
              </label>
            </Hint>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Round colour swatches. `none` adds a first chip that picks null (the style's own colour). With
 * `custom`, a hue slider below picks any colour off the palette at that saturation and lightness,
 * shut below `custom.level`.
 */
function Swatches({
  legend,
  name,
  field,
  value,
  options,
  names,
  onPick,
  none,
  gate = OPEN_GATE,
  custom,
}: {
  legend: string;
  name: string;
  field: UnlockField;
  value: string | null;
  options: readonly string[];
  names: Record<string, string>;
  onPick: (value: string | null) => void;
  none?: string;
  gate?: Gate;
  custom?: { sat: number; light: number; locked: string | null };
}) {
  const off = value !== null && !options.includes(value);
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {none && (
          // oxlint-disable-next-line react/forbid-elements -- thumbnail tile around a visually hidden native radio; keeps arrow-key and label behaviour
          <label className={cn(option, "px-2.5")}>
            {/* oxlint-disable-next-line react/forbid-elements -- visually hidden native radio drives the thumbnail picker */}
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === null}
              onChange={() => onPick(null)}
            />
            {none}
          </label>
        )}
        {options.map((color) => {
          const tile = gatedTile(gate, field, color, () => onPick(color));
          if (!gate.shows(field, color, value === color)) return null;
          return (
            <Hint key={color} label={tile.hint ?? names[color]}>
              {/* oxlint-disable-next-line react/forbid-elements -- thumbnail tile around a visually hidden native radio; keeps arrow-key and label behaviour */}
              <label
                data-locked={tile.part ? "" : undefined}
                className={cn(option, "size-10 p-0 pointer-coarse:size-11", tile.part && lockedClass)}
                {...tile.label}
              >
                {/* oxlint-disable-next-line react/forbid-elements -- visually hidden native radio drives the thumbnail picker */}
                <input type="radio" name={name} className="sr-only" checked={value === color} {...tile.input} />
                <span
                  className={cn("size-6 rounded-full ring-1 ring-black/20", tile.part && "opacity-60")}
                  style={{ backgroundColor: color }}
                />
                <span className="sr-only">{names[color]}</span>
                {tile.part && (
                  <>
                    <Lock aria-hidden className="absolute top-0.5 right-0.5 size-3 text-secondary" />
                    <span className="sr-only">. Locked. {lockReason(tile.part)}.</span>
                  </>
                )}
              </label>
            </Hint>
          );
        })}
      </div>
      {custom && (
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className={cn("size-6 shrink-0 rounded-full ring-1 ring-black/20", off && "ring-2 ring-accent-strong")}
            style={{ backgroundColor: off ? value! : hueHex(0, custom.sat, custom.light) }}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div
              aria-hidden
              className={cn("h-2 rounded-full", custom.locked !== null && "opacity-50")}
              style={{
                background: `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 359].map((h) => hueHex(h, custom.sat, custom.light)).join(",")})`,
              }}
            />
            <Slider
              aria-label={`${legend}: custom hue`}
              min={0}
              max={359}
              step={1}
              disabled={custom.locked !== null}
              value={[off ? hexHue(value!) : 0]}
              onValueChange={([hue]) => onPick(hueHex(hue ?? 0, custom.sat, custom.light))}
            />
          </div>
          <span className="shrink-0 text-12 text-secondary">{custom.locked ?? (off ? "Custom" : "Any hue")}</span>
        </div>
      )}
    </fieldset>
  );
}

const PET_MODES: readonly (readonly [PetMode, string])[] = [
  ["walk", "Walk"],
  ["sit", "Rest"],
  ["nap", "Nap"],
];

/** What the pet does in the preview, and its name. The name is kept once you stop typing, press Enter or leave the box. */
function PetCard({
  mode,
  onMode,
  name,
  onName,
}: {
  mode: PetMode;
  onMode: (mode: PetMode) => void;
  name: string | null;
  onName: (name: string | null) => void;
}) {
  /** What is in the box while it differs from the name kept; null shows that name (masked, undone, worn). */
  const [typing, setTyping] = useState<string | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keep = (text: string | null) => {
    clearTimeout(wait.current);
    setTyping(null);
    if (text === null) return;
    const next = text.replace(/\s+/g, " ").trim() || null;
    if (next !== name) onName(next);
  };
  useEffect(() => () => clearTimeout(wait.current), []);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="What the pet does in the preview">
          {PET_MODES.map(([value, label]) => (
            <Button
              key={value}
              variant={mode === value ? "secondary" : "ghost"}
              className="h-9 px-3 text-13"
              aria-pressed={mode === value}
              onClick={() => onMode(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Input
          aria-label="Pet name"
          placeholder="Name your pet"
          value={typing ?? name ?? ""}
          maxLength={PET_NAME_MAX}
          autoComplete="off"
          className="min-w-32 flex-1"
          onChange={(event) => {
            const text = event.target.value;
            setTyping(text);
            clearTimeout(wait.current);
            wait.current = setTimeout(() => keep(text), 900);
          }}
          onBlur={() => keep(typing)}
          onKeyDown={(event) => event.key === "Enter" && keep(typing)}
        />
      </div>
      <p className="text-12 text-secondary">Everyone sees the name under your pet when you stand still.</p>
    </>
  );
}

type Props = {
  avatar: LobbyAvatar;
  initials: string;
  /** The person's checked Space photo, or null when there is none to use. */
  photoUrl: string | null;
  /** Level and still-locked parts from `GET /api/lobby/me`. Missing: nothing is locked. */
  unlocks?: AvatarUnlocks;
  /** The panel it fills: how its header closes it. */
  onClose?: () => void;
  closeTitle?: string;
  compact?: boolean;
  /** The lobby's own settings, on the last page. */
  settings?: ReactNode;
};

const numberFormat = new Intl.NumberFormat("en");
const same = (a: LobbyAvatar, b: LobbyAvatar) => JSON.stringify(a) === JSON.stringify(b);

/** Everything the editor changes in one step, so undo brings back all of it. */
type Draft = { look: LobbyAvatar; picked: Partial<Picks> };

/** An unsaved draft left behind by a page change or reload, for this tab only. */
const DRAFT_KEY = "plaza.look.draft";
function readDraft(saved: LobbyAvatar): Draft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as { base?: unknown } & Partial<Draft>;
    if (!raw || JSON.stringify(raw.base) !== JSON.stringify(saved)) return null;
    const look = LobbyAvatar.safeParse(raw.look);
    return look.success ? { look: look.data, picked: raw.picked ?? {} } : null;
  } catch {
    return null;
  }
}
function writeDraft(draft: (Draft & { base: LobbyAvatar }) | null) {
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private mode or blocked storage: a draft then lasts as long as the panel.
  }
}

/**
 * The look editor, in the lobby's panel or full screen (the Look studio). The live preview never
 * leaves the screen: pinned on top and shrinking a little as you scroll on a phone, beside the parts
 * where there is width. Categories, a search and a filter find parts; every pick shows at once and
 * nothing is worn until Save. Undo, redo and a look at the saved one are always there, and closing
 * with changes asks first (look-guard.ts). Saving keeps the look you had in a slot you can go back
 * to; saved looks hold up to eight whole looks.
 */
export function AvatarCustomiser({
  avatar: current,
  initials,
  photoUrl,
  unlocks,
  onClose,
  closeTitle = "Close",
  compact = false,
  settings,
}: Props) {
  const avatar = useMemo(() => maskInSlot(current), [current]);
  const client = useQueryClient();
  const me = useMe().data;
  const collection = useCollectionMe();
  const equipped = collection.data?.equipped;
  /** The look the server holds: what Cancel and Compare go back to. */
  const [saved, setSaved] = useState(avatar);
  const [restored] = useState(() => readDraft(avatar));
  const [history, setHistory] = useState(() => {
    const clean = startHistory<Draft>({ look: avatar, picked: {} });
    return restored ? edit(clean, restored) : clean;
  });
  const { look: draft, picked } = history.now;
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [peeking, setPeeking] = useState<Peek>(null);
  const [notice, setNotice] = useState<string | null>(restored ? "Your unsaved changes are still here." : null);
  const [filter, setFilter] = useState<LookFilter>(NO_FILTER);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<Recent[]>(() => readRecent());
  const [tab, setTab] = useState<Tab>("body");
  const [petMode, setPetMode] = useState<PetMode>("sit");
  const [comparing, setComparing] = useState(false);
  const [studio, setStudio] = useState(false);
  /** What this editing session opened with: the slot "Your look before" keeps. */
  const openLook = useRef(avatar);
  const openStyles = useRef<StyleTriple | null>(null);
  if (equipped && !openStyles.current) openStyles.current = styleTriple(equipped);
  useEffect(() => {
    resetStash();
  }, []);

  const worn: StyleTriple = { ...(equipped ? styleTriple(equipped) : styleTriple(DEFAULT_STYLES)), ...picked };
  const stylesDirty = Object.entries(picked).some(([key, value]) => value !== equipped?.[key as keyof Picks]);
  const dirty = !same(draft, saved) || (equipped !== undefined && stylesDirty);

  // A save from another tab or the server's answer: follow it unless there are unsaved picks.
  const [base, setBase] = useState(avatar);
  if (base !== avatar) {
    setBase(avatar);
    if (!same(avatar, saved)) {
      if (same(draft, saved)) setHistory(startHistory<Draft>({ look: avatar, picked }));
      setSaved(avatar);
    }
  }

  /** Wears the draft: the slot first (once per session), then the look, then the styles. False when refused. */
  const save = async (): Promise<boolean> => {
    if (!dirty) return true;
    const patch: Partial<Picks> = {};
    for (const key of Object.keys(picked) as (keyof Picks)[])
      if (picked[key] !== undefined && picked[key] !== equipped?.[key]) Object.assign(patch, { [key]: picked[key] });
    setSaving(true);
    setFailure(null);
    setNotice(null);
    if (await stashLastLook(openLook.current, openStyles.current ?? undefined, Number.POSITIVE_INFINITY))
      void client.invalidateQueries({ queryKey: PRESETS_KEY });
    try {
      if (!same(draft, saved)) {
        await lobbySession().saveAvatar(draft);
        setSaved(draft);
      }
      if (Object.keys(patch).length > 0) {
        const result = await putEquip(patch);
        client.setQueryData(COLLECTION_ME_KEY, (old: typeof collection.data) =>
          old ? { ...old, equipped: { ...old.equipped, ...result } } : old,
        );
        void client.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      }
      setNotice("Saved. Everyone sees it now.");
      return true;
    } catch (err) {
      // The locks moved under us (a level lost, a season over): back to what is saved, and say why.
      // Undo still has the draft.
      setHistory((h) => edit(h, { look: saved, picked: {} }));
      setFailure(refusalText(err));
      void lobbySession().refreshMe?.();
      void client.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Leaving with changes: the panel asks (look-guard.ts), a reload warns, and a page change keeps the draft for later.
  const live = useRef({ dirty, save, draft: history.now, saved, studio });
  useLayoutEffect(() => {
    live.current = { dirty, save, draft: history.now, saved, studio };
  });
  useEffect(() => {
    let dropped = false;
    const off = guardLook({
      dirty: () => live.current.dirty,
      save: () => live.current.save(),
      discard: () => {
        dropped = true;
        writeDraft(null);
      },
      shrink: () => {
        if (!live.current.studio) return false;
        setStudio(false);
        return true;
      },
    });
    return () => {
      off();
      const { dirty: left, draft: now, saved: from } = live.current;
      writeDraft(left && !dropped ? { ...now, base: from } : null);
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touched = () => {
    setFailure(null);
    setNotice(null);
    setPeeking(null);
    setComparing(false);
  };
  /** Puts a new look in the draft. `tag`: a slider's steps join into one undo. */
  const change = (to: LobbyAvatar, pick?: Recent, tag: string | null = null) => {
    const next = maskInSlot(to);
    if (same(next, draft)) return;
    setHistory((h) => edit(h, { ...h.now, look: next }, tag));
    touched();
    if (pick) {
      const list = pushRecent(recent, pick);
      setRecent(list);
      writeRecent(list);
    }
  };
  const step = (move: typeof undo) => {
    setHistory(move);
    touched();
  };
  /** Back to the saved look; Undo brings the draft back. */
  const cancel = () => {
    if (!dirty) return;
    setHistory((h) => edit(h, { look: saved, picked: {} }));
    touched();
    setNotice("Back to your saved look.");
  };
  /** Tries on a whole look: a saved one, or the slot. */
  const wear = (next: PresetLook, message: string) => {
    setHistory((h) => edit(h, { look: maskInSlot(next.look), picked: { ...h.now.picked, ...styleTriple(next) } }));
    touched();
    setNotice(message);
  };
  const locks = useMemo(
    () => new Map((unlocks?.locked ?? []).map((part) => [`${part.field}:${part.value}`, part])),
    [unlocks],
  );
  /** Shut and not already saved: what the server would refuse. Custom hues are checked by level here. */
  const levelNow = unlocks?.level;
  const lockOf = (field: UnlockField, value: string): LockedPart | null => {
    if (String(saved[field]) === value) return null;
    const listed = locks.get(`${field}:${value}`);
    if (listed) return listed;
    const need = CUSTOM_TINT_LEVEL[field];
    if (unlocks && levelNow !== undefined && need !== undefined && /^#[0-9a-f]{6}$/.test(value) && levelNow < need) {
      const palette = field === "hair_color" ? LOBBY_HAIR_COLORS : field === "eye_color" ? LOBBY_EYE_COLORS : [];
      if (!(palette as readonly string[]).includes(value))
        return {
          field,
          value,
          level: need,
          seasons: [],
          badge: null,
          pack: null,
          price: null,
          requirement: `Level ${need}`,
        };
    }
    return null;
  };
  const gate: Gate = {
    lockOf,
    kept: (field, value) => String(saved[field]) === value && locks.has(`${field}:${value}`),
    shows: (field, value, isWorn) =>
      passesFilter(
        { locked: lockOf(field, value) !== null, worn: isWorn, rarity: () => rarityOfPart(field, value) },
        filter,
      ),
    peek: setPeeking,
    refuse: (field, value, part) => {
      setPeeking({ field, value });
      setNotice(`${partLabel(field, value)} is locked. ${lockReason(part)}.`);
    },
  };
  const customLock = (field: UnlockField) => {
    const need = CUSTOM_TINT_LEVEL[field];
    return unlocks && levelNow !== undefined && need !== undefined && levelNow < need
      ? `Custom from level ${need}`
      : null;
  };
  const peeked = peeking ? ({ ...draft, [peeking.field]: peeking.value } as LobbyAvatar) : draft;
  const onStage = comparing ? saved : peeked;
  const set =
    <K extends keyof LobbyAvatar>(key: K) =>
    (value: LobbyAvatar[K]) =>
      change({ ...draft, [key]: value }, key in PARTS ? { field: key as PartField, value: String(value) } : undefined);
  const setTint =
    (
      key: "hair_color" | "eye_color" | "outfit_color" | "pants_color" | "shoes_color" | "pet_tint" | "face_mask_color",
    ) =>
    (value: string | null) => {
      if (key === "hair_color" && value === null) return;
      if (value !== null) {
        const part = lockOf(key, value);
        if (part) return gate.refuse(key, value, part);
      }
      change({ ...draft, [key]: value } as LobbyAvatar, undefined, key);
    };
  /** Picks a part; one of the face's own (eyes, a mouth) also puts the drawn face on. */
  const pickPart = (c: (typeof CHOOSERS)[number]) => (value: LobbyAvatar[PartField]) =>
    change({ ...draft, ...(c.drawn ? { face: "drawn" } : {}), [c.field]: value } as LobbyAvatar, {
      field: c.field,
      value: String(value),
    });
  /** Props every thumbnail grid shares. */
  const grid = { draft, initials, photo: photoUrl, gate };
  const parts = (field: PartField, legend?: string) => {
    const c = chooser(field);
    return (
      <PartChoices
        key={field}
        field={field}
        legend={legend ?? c.legend}
        options={c.options as readonly LobbyAvatar[typeof field][]}
        zoom={c.zoom}
        onPick={pickPart(c)}
        {...(c.drawn ? { ...grid, draft: { ...draft, face: "drawn" as const } } : grid)}
      />
    );
  };
  const q = query.trim().toLowerCase();
  const results = q
    ? CHOOSERS.flatMap((c) => {
        const labels = PARTS[c.field] as Record<string, string>;
        const hits = c.options.filter(
          (value) =>
            (labels[value]?.toLowerCase().includes(q) || c.legend.toLowerCase().includes(q)) &&
            gate.shows(c.field, value, String(draft[c.field]) === value),
        );
        return hits.length > 0 ? [{ ...c, options: hits }] : [];
      })
    : [];
  const skinOrder = useMemo(() => LOBBY_SKINS.slice().sort((a, b) => lightness(b) - lightness(a)), []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT" && !["radio", "checkbox"].includes((target as HTMLInputElement).type)) return;
    event.preventDefault();
    step(event.shiftKey ? redo : undo);
  };
  const status =
    failure ??
    (saving ? "Saving…" : null) ??
    notice ??
    (peeking ? `Previewing ${partLabel(peeking.field, peeking.value)}.` : null) ??
    (dirty ? "Not saved yet." : null);

  /** Border and name style picks: what the person may wear. */
  const styleOption =
    (kind: "border" | "name_style") =>
    (id: string): StyleOption => {
      const def: CosmeticDef = (kind === "border" ? AVATAR_BORDERS : NAME_STYLES).find((d) => d.id === id)!;
      const item = collection.data?.[kind].find((entry) => entry.id === id);
      const open = item ? item.owned || item.grandfathered : false;
      return { def, locked: !open, requirement: item?.requirement ?? "Locked" };
    };
  /** Titles are judged here with the server's own rules; the server checks again on save. */
  const wornTitle = picked.title ?? equipped?.title ?? DEFAULT_STYLES.title;
  const titleOption = (def: CosmeticDef): StyleOption => {
    const data = collection.data;
    const context = data ? contextFrom(data.context) : undefined;
    const open = def.id === equipped?.title || (context !== undefined && rulesOpen(def.rules, context));
    const name = (code: string) => data?.achievements.find((a) => a.code === code)?.name ?? code;
    return { def, locked: !open, requirement: rulesLabel(def.rules, name, context) };
  };
  const pickStyle = (key: keyof Picks) => (id: string) => {
    setHistory((h) => edit(h, { ...h.now, picked: { ...h.now.picked, [key]: id } }));
    touched();
  };

  const pages: Record<Tab, () => ReactNode> = {
    looks: () => (
      <>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              change({
                ...randomLook(Math.random, (field, value) => lockOf(field, String(value)) === null),
                // How they talk and arrive is not part of the character: it stays.
                chat_bubble: draft.chat_bubble,
                arrival: draft.arrival,
              })
            }
          >
            <Dices aria-hidden />
            Randomise
          </Button>
          <Button variant="ghost" onClick={() => change(DEFAULT_AVATAR)}>
            <RotateCcw aria-hidden />
            Plain look
          </Button>
        </div>
        <AutosaveSlot
          initials={initials}
          photo={photoUrl}
          onUndo={(slot) => {
            markStashed();
            wear(slot, "Your earlier look is on. Save to keep it.");
          }}
        />
        <PresetList
          current={{ look: draft, ...worn }}
          initials={initials}
          photo={photoUrl}
          onApply={(preset) => wear(preset, `Trying on ${preset.name}. Save to keep it.`)}
        />
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className={legendClass}>Outfits</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
            {LOOK_PRESETS.map((preset) => {
              const applied = applyPreset(draft, preset, (field, value) => lockOf(field, value) === null);
              return (
                <Button
                  key={preset.id}
                  variant="outline"
                  className="flex h-auto min-w-0 flex-col gap-1 px-1 py-1.5 text-12"
                  onClick={() => {
                    change(applied.look);
                    if (applied.skipped.length > 0)
                      setNotice(
                        `${preset.label} applied without ${applied.skipped.map((f) => partLabel(f, String(preset.parts[f]))).join(", ")} (locked).`,
                      );
                  }}
                >
                  <AvatarThumb avatar={applied.look} initials={initials} photo={photoUrl} zoom="body" />
                  {preset.label}
                </Button>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className={legendClass}>Recently used</legend>
          {recent.length === 0 ? (
            <p className="text-12 text-secondary">Parts you pick show up here.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {recent.map((r) => (
                <Button
                  key={`${r.field}:${r.value}`}
                  variant="outline"
                  className="h-9 text-12"
                  disabled={lockOf(r.field, r.value) !== null}
                  onClick={() => set(r.field)(r.value as never)}
                >
                  {partLabel(r.field, r.value)}
                </Button>
              ))}
            </div>
          )}
        </fieldset>
      </>
    ),
    body: () => (
      <>
        <Swatches
          legend="Colour"
          name="lobby-color"
          field="color"
          gate={gate}
          value={draft.color}
          options={LOBBY_COLORS}
          names={COLOR_NAMES}
          onPick={(color) => color && set("color")(color as LobbyAvatar["color"])}
        />
        <Swatches
          legend="Skin tone"
          name="lobby-skin"
          field="skin"
          gate={gate}
          value={draft.skin}
          options={skinOrder}
          names={SKIN_NAMES}
          onPick={(skin) => set("skin")(skin as LobbyAvatar["skin"])}
          none="Same as body"
        />
        {parts("shape")}
        {(draft.shape === "circle" || draft.shape === "blob") && parts("ears")}
      </>
    ),
    face: () => (
      <>
        <Choices
          legend="Face"
          name="lobby-face"
          value={draft.face}
          options={LOBBY_FACES}
          onPick={set("face")}
          render={(face) => (face === "drawn" ? "Drawn" : "Initials")}
        />
        {parts("eyes")}
        <Swatches
          legend="Eye colour"
          name="lobby-eye-color"
          field="eye_color"
          gate={gate}
          value={draft.eye_color}
          options={LOBBY_EYE_COLORS}
          names={EYE_COLOR_NAMES}
          onPick={setTint("eye_color")}
          none="Classic"
          custom={{ sat: 0.55, light: 0.42, locked: customLock("eye_color") }}
        />
        {parts("brows")}
        {parts("nose")}
        {parts("mouth")}
        {parts("cheeks")}
        {parts("beard")}
        <p className="text-12 text-secondary">Facial hair and brows use your hair colour.</p>
      </>
    ),
    hair: () => (
      <>
        {parts("hair")}
        <Swatches
          legend="Hair colour"
          name="lobby-hair-color"
          field="hair_color"
          gate={gate}
          value={draft.hair_color}
          options={LOBBY_HAIR_COLORS}
          names={HAIR_COLOR_NAMES}
          onPick={setTint("hair_color")}
          custom={{ sat: 0.5, light: 0.45, locked: customLock("hair_color") }}
        />
      </>
    ),
    clothes: () => (
      <>
        {parts("outfit")}
        <Swatches
          legend="Top colour"
          name="lobby-outfit-color"
          field="outfit_color"
          gate={gate}
          value={draft.outfit_color}
          options={LOBBY_COLORS}
          names={COLOR_NAMES}
          onPick={setTint("outfit_color")}
          none="Same as body"
          custom={{ sat: 0.6, light: 0.5, locked: null }}
        />
        {parts("pants")}
        <Swatches
          legend="Pants colour"
          name="lobby-pants-color"
          field="pants_color"
          gate={gate}
          value={draft.pants_color}
          options={LOBBY_COLORS}
          names={COLOR_NAMES}
          onPick={setTint("pants_color")}
          none="Style default"
          custom={{ sat: 0.45, light: 0.4, locked: null }}
        />
        {parts("shoes")}
        <Swatches
          legend="Shoe colour"
          name="lobby-shoes-color"
          field="shoes_color"
          gate={gate}
          value={draft.shoes_color}
          options={LOBBY_COLORS}
          names={COLOR_NAMES}
          onPick={setTint("shoes_color")}
          none="Style default"
          custom={{ sat: 0.6, light: 0.45, locked: null }}
        />
      </>
    ),
    wear: () => (
      <>
        {parts("hat")}
        {parts("glasses")}
        {parts("face_mask")}
        {maskTakesColour(draft.face_mask) && (
          <Swatches
            legend="Mask colour"
            name="lobby-face-mask-color"
            field="face_mask_color"
            gate={gate}
            value={draft.face_mask_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={setTint("face_mask_color")}
            none="Style default"
            custom={{ sat: 0.6, light: 0.5, locked: null }}
          />
        )}
        {parts("extra")}
        {parts("aura")}
      </>
    ),
    fun: () => (
      <>
        {draft.pet !== "none" && (
          <>
            <PetCard
              mode={petMode}
              onMode={setPetMode}
              name={draft.pet_name}
              onName={(pet_name) => change({ ...draft, pet_name })}
            />
            <PartChoices
              field="pet_coat"
              legend="Coat"
              options={LOBBY_PET_COATS}
              zoom="pet"
              names={Object.fromEntries(
                LOBBY_PET_COATS.map((coat) => [coat, coatName(draft.pet as Exclude<typeof draft.pet, "none">, coat)]),
              )}
              onPick={set("pet_coat")}
              {...grid}
            />
            <Swatches
              legend="Dye"
              name="lobby-pet-tint"
              field="pet_tint"
              gate={gate}
              value={draft.pet_tint}
              options={LOBBY_COLORS}
              names={COLOR_NAMES}
              onPick={setTint("pet_tint")}
              none="Coat's own"
              custom={{ sat: 0.6, light: 0.62, locked: null }}
            />
            {parts("pet_extra", "Accessory")}
            <Choices
              legend="Size"
              name="lobby-pet-size"
              value={draft.pet_size}
              options={LOBBY_PET_SIZES}
              onPick={set("pet_size")}
              render={(size) => PARTS.pet_size[size]}
            />
          </>
        )}
        {parts("pet", draft.pet === "none" ? "Pet" : "Change pet")}
      </>
    ),
    talk: () => (
      <>
        {parts("chat_bubble")}
        {parts("arrival")}
      </>
    ),
    styles: () => (
      <>
        {collection.data ? (
          <StylePicks
            border={worn.border}
            nameStyle={worn.name_style}
            options={{ border: styleOption("border"), name_style: styleOption("name_style") }}
            look={draft}
            initials={initials}
            photo={photoUrl}
            name={me?.name ?? initials}
            onBorder={pickStyle("border")}
            onNameStyle={pickStyle("name_style")}
            onRefuse={(def, requirement) => setNotice(`${def.name} is locked. ${requirement}.`)}
            wornTitle={wornTitle}
            titleOptions={TITLES.map(titleOption)}
            onTitle={pickStyle("title")}
          />
        ) : (
          <p className="text-12 text-secondary">Loading your styles…</p>
        )}
        <ThemePicks
          background={(id) => {
            const item = collection.data?.background?.find((entry) => entry.id === id);
            return item && { open: item.owned || item.grandfathered, requirement: item.requirement };
          }}
        />
      </>
    ),
    more: () => settings,
  };

  const petStage = tab === "fun" && !q && draft.pet !== "none";
  const header = (
    <PanelHeader
      icon={<Shirt />}
      heading={
        <>
          <span className="truncate" id="avatar-heading">
            {studio ? "Look studio" : "Your look"}
          </span>
          {unlocks && (
            <Hint
              label={`${numberFormat.format(unlocks.xp)} XP${unlocks.next_level_xp === null ? "" : `, next level at ${numberFormat.format(unlocks.next_level_xp)}`}`}
            >
              <span className="shrink-0 rounded-full bg-layer-transparent-hover px-2 text-12 font-medium text-secondary">
                Level {unlocks.level}
              </span>
            </Hint>
          )}
        </>
      }
      onClose={studio || !onClose ? () => setStudio(false) : onClose}
      closeTitle={studio ? "Back to the panel (Esc)" : closeTitle}
      closeLabel={studio ? "Leave full screen" : "Close"}
      closeIcon={studio ? <Minimize2 aria-hidden /> : undefined}
      compact={compact}
      actions={
        !studio && (
          <Button variant="outline" onClick={() => setStudio(true)}>
            <Maximize2 aria-hidden />
            Full screen
          </Button>
        )
      }
    />
  );
  const editor = (
    <LookFrame
      header={header}
      onKeyDown={onKeyDown}
      stage={
        petStage ? (
          <PetStage avatar={onStage} mode={petMode} />
        ) : (
          <LookStage
            avatar={onStage}
            initials={initials}
            photo={photoUrl}
            focus={(!q && FOCUS[tab]) || "all"}
            note={comparing ? "Your saved look" : peeking ? "Locked, just a look" : null}
          />
        )
      }
      tabs={TABS.filter(([id]) => id !== "more" || settings !== undefined)}
      tab={tab}
      onTab={(next) => {
        setTab(next as Tab);
        setQuery("");
      }}
      searching={q !== ""}
      tools={<FindParts query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} locks={locks.size > 0} />}
      bar={
        <div className="flex flex-col gap-1.5 px-2.5 pt-1.5 pb-2.5">
          <p className="min-h-4 text-12 leading-4 text-secondary" role="status">
            {status}
          </p>
          <div className="flex items-center gap-1">
            <Hint label="Undo (Ctrl+Z)">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Undo"
                aria-keyshortcuts="Control+Z"
                disabled={history.past.length === 0 || saving}
                onClick={() => step(undo)}
              >
                <Undo2 aria-hidden />
              </Button>
            </Hint>
            <Hint label="Redo (Ctrl+Shift+Z)">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Redo"
                aria-keyshortcuts="Control+Shift+Z"
                disabled={history.future.length === 0 || saving}
                onClick={() => step(redo)}
              >
                <Redo2 aria-hidden />
              </Button>
            </Hint>
            <Hint label="See the look you have saved">
              <Button
                variant="ghost"
                size="icon"
                className="aria-pressed:bg-accent-subtle aria-pressed:text-accent-primary"
                aria-label="Compare with your saved look"
                aria-pressed={comparing}
                disabled={!dirty}
                onClick={() => setComparing(!comparing)}
              >
                <SplitSquareHorizontal aria-hidden />
              </Button>
            </Hint>
            <Button variant="ghost" className="ml-auto" disabled={!dirty || saving} onClick={cancel}>
              Cancel
            </Button>
            <Button className="min-w-16" disabled={!dirty || saving} onClick={() => void save()}>
              Save
            </Button>
          </div>
        </div>
      }
    >
      {q ? (
        <div className="flex flex-col gap-4" role="region" aria-label="Search results">
          {results.length === 0 && <p className="text-13 text-secondary">Nothing matches “{query.trim()}”.</p>}
          {results.map((c) => (
            <PartChoices
              key={c.field}
              field={c.field}
              legend={c.legend}
              options={c.options as readonly LobbyAvatar[typeof c.field][]}
              zoom={c.zoom}
              onPick={pickPart(c)}
              {...(c.drawn ? { ...grid, draft: { ...draft, face: "drawn" as const } } : grid)}
            />
          ))}
        </div>
      ) : (
        pages[tab]()
      )}
    </LookFrame>
  );

  if (!studio) return editor;
  return (
    <>
      <p className="grid flex-1 place-items-center p-6 text-center text-13 text-secondary">Open in the Look studio.</p>
      <Dialog open onOpenChange={setStudio}>
        <DialogPortal>
          <DialogPrimitive.Content
            data-lobby-app
            data-look-studio
            aria-describedby={undefined}
            // Focus on the studio itself: on its first button a tooltip would open, and take the first Esc.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
            }}
            // A tooltip under the mouse takes Esc for itself; it leaves the studio all the same.
            onKeyDownCapture={(event) => {
              if (event.key === "Escape" && event.currentTarget.contains(event.target as Node)) setStudio(false);
            }}
            className={cn(
              "fixed inset-0 z-50 flex h-dvh w-screen flex-col bg-surface-1 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-primary outline-none",
              TOUCH_PANEL,
            )}
          >
            <DialogTitle className="sr-only">Look studio</DialogTitle>
            {/* The docked column's "Make wider" means nothing here. */}
            <PanelChromeContext.Provider value={null}>{editor}</PanelChromeContext.Provider>
          </DialogPrimitive.Content>
        </DialogPortal>
      </Dialog>
    </>
  );
}

/** The pet in the preview's place on the Pet page. */
function PetStage({ avatar, mode }: { avatar: LobbyAvatar; mode: PetMode }) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="origin-top" style={{ height: "var(--stage-open, 100%)", transform: "scale(var(--stage-k, 1))" }}>
        <PetPreview avatar={avatar} mode={mode} height="100%" />
      </div>
    </div>
  );
}

/** Search by name, and a filter by what you own and by rarity. */
function FindParts({
  query,
  onQuery,
  filter,
  onFilter,
  locks,
}: {
  query: string;
  onQuery: (query: string) => void;
  filter: LookFilter;
  onFilter: (filter: LookFilter) => void;
  /** Something is locked, so owned and locked are worth telling apart. */
  locks: boolean;
}) {
  const active = filterCount(filter);
  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
        />
        <Input
          type="search"
          aria-label="Search parts"
          placeholder="Search parts: bob, hijab, boots…"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          className="pl-9"
        />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant={active ? "secondary" : "outline"}
            className="shrink-0"
            aria-label={active ? `Filter parts, ${active} on` : "Filter parts"}
          >
            <ListFilter aria-hidden />
            Filter
            {active > 0 && <span className="tabular-nums">{active}</span>}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" data-lobby-app className="max-h-[60dvh] min-w-44 overflow-y-auto">
          {locks && (
            <>
              <DropdownMenuLabel>Show</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={filter.own}
                onValueChange={(own) => onFilter({ ...filter, own: own as LookFilter["own"] })}
              >
                {(["all", "owned", "locked"] as const).map((own) => (
                  <DropdownMenuRadioItem key={own} value={own} className="min-h-10 pointer-coarse:min-h-11">
                    {own === "all" ? "Everything" : own === "owned" ? "Yours" : "Still locked"}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuLabel>Rarity</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={filter.rarity}
            onValueChange={(rarity) => onFilter({ ...filter, rarity: rarity as LookFilter["rarity"] })}
          >
            <DropdownMenuRadioItem value="any" className="min-h-10 pointer-coarse:min-h-11">
              Any rarity
            </DropdownMenuRadioItem>
            {LOOK_RARITIES.map((rarity) => (
              <DropdownMenuRadioItem key={rarity} value={rarity} className="min-h-10 pointer-coarse:min-h-11">
                <span
                  aria-hidden
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: RARITY_INFO[rarity].color }}
                />
                {RARITY_INFO[rarity].label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
