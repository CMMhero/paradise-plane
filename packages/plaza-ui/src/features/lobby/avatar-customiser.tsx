import {
  CUSTOM_TINT_LEVEL,
  DEFAULT_AVATAR,
  DEFAULT_STYLES,
  contextFrom,
  rulesLabel,
  rulesOpen,
  TITLES,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EARS,
  LOBBY_EMOJI,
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
  type LobbyAvatar,
  type LobbyFace,
  type LobbyFacing,
  type PresetLook,
  type LockedPart,
  type UnlockField,
} from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Dices, Lock, RotateCcw, Search, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Slider } from "../../components/ui/slider";
import { Switch } from "../../components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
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
import { AvatarPreview, AvatarThumb, type ThumbZoom } from "./avatar-preview";
import { coatName } from "./figure-pets-coats";
import { PetPreview, type PetMode } from "./pet-preview";
import { AutosaveSlot, PresetList } from "./look-presets";
import { ThemePicks } from "./theme-picker";
import { StylePicks, type StyleOption } from "./look-styles";
import {
  AUTOSAVE_MS,
  markStashed,
  refusalText,
  resetStash,
  stashLastLook,
  styleTriple,
  type StyleTriple,
} from "./use-look-autosave";
import { lobbySession } from "./use-lobby-session";

type PartField = keyof typeof PARTS;

/** The customiser's tabs, in order: value and label. */
const TABS = [
  ["looks", "Looks"],
  ["body", "Body"],
  ["face", "Face"],
  ["hair", "Hair"],
  ["clothes", "Clothes"],
  ["wear", "Wear"],
  ["fun", "Pet"],
  ["styles", "Styles"],
] as const;

/** Every part chooser: its field, legend, options, framing and the tab it lives on (search reads this). */
const CHOOSERS: readonly {
  field: PartField;
  legend: string;
  options: readonly string[];
  zoom: ThumbZoom;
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
  { field: "extra", legend: "Extra", options: LOBBY_EXTRAS, zoom: "body" },
  { field: "pet", legend: "Pet", options: LOBBY_PETS, zoom: "pet" },
  { field: "pet_extra", legend: "Pet accessory", options: LOBBY_PET_EXTRAS, zoom: "pet" },
  { field: "aura", legend: "Aura", options: LOBBY_AURAS, zoom: "all" },
];
const chooser = (field: PartField) => CHOOSERS.find((c) => c.field === field)!;

/** Style picks waiting to save. The title is not part of presets or the autosave slot. */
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

/**
 * Kept for the panel's close button (lobby-page). Picks now save by themselves, and closing the
 * panel sends whatever is still waiting, so there is never anything to ask about.
 */
export const lookHasUnsavedChanges = () => false;

const option =
  "relative grid min-h-10 cursor-pointer place-items-center rounded-lg bg-layer-transparent-hover px-3 text-14 transition-colors hover:bg-layer-transparent-active has-checked:bg-accent-subtle has-checked:font-medium has-checked:ring-2 has-checked:ring-accent-strong has-focus-visible:ring-2 has-focus-visible:ring-accent-strong";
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
  /** Hide locked values (the one worn always stays). */
  onlyOpen: boolean;
  peek: (next: Peek) => void;
  refuse: (field: UnlockField, value: string, part: LockedPart) => void;
};

const OPEN_GATE: Gate = { lockOf: () => null, kept: () => false, onlyOpen: false, peek: () => {}, refuse: () => {} };

/** The lock chip in a tile's corner, and the reason for screen readers and the tooltip. */
function LockChip({ part }: { part: LockedPart }) {
  return (
    <>
      <span
        aria-hidden
        className="absolute top-0.5 right-0.5 inline-flex items-center gap-0.5 rounded-sm bg-layer-3 px-1 text-11 leading-4 font-medium text-secondary"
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
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
        {options.map((choice) => {
          const value = String(choice);
          const tile = gatedTile(gate, field, value, () => onPick(choice));
          if (tile.part && gate.onlyOpen && draft[field] !== choice) return null;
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
                  <AvatarThumb
                    avatar={{ ...draft, [field]: choice } as LobbyAvatar}
                    initials={initials}
                    photo={photo}
                    zoom={zoom}
                  />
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
          if (tile.part && gate.onlyOpen && value !== color) return null;
          return (
            <Hint key={color} label={tile.hint ?? names[color]}>
              {/* oxlint-disable-next-line react/forbid-elements -- thumbnail tile around a visually hidden native radio; keeps arrow-key and label behaviour */}
              <label
                data-locked={tile.part ? "" : undefined}
                className={cn(option, "size-10 p-0", tile.part && lockedClass)}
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

/** The pet, large and moving, and its name. The name is kept once you stop typing, press Enter or leave the box. */
function PetCard({
  look,
  name,
  onName,
}: {
  look: LobbyAvatar;
  name: string | null;
  onName: (name: string | null) => void;
}) {
  const [mode, setMode] = useState<PetMode>("sit");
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
      {/* Stays in view while the choices scroll under it. */}
      <div className="sticky -top-4 z-10 -mx-1 bg-surface-1 px-1 pt-2 pb-1">
        <PetPreview avatar={look} mode={mode} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="What the pet does in the preview">
          {PET_MODES.map(([value, label]) => (
            <Button
              key={value}
              variant={mode === value ? "secondary" : "ghost"}
              className="h-9 px-3 text-13"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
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
};

const numberFormat = new Intl.NumberFormat("en");
const SIDES_OF: LobbyFacing[] = ["down", "right", "up", "left"];
const same = (a: LobbyAvatar, b: LobbyAvatar) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The look editor: a large live preview that turns (or holds a side), the parts in tabs, a search
 * across every part, one-tap outfits and recently used picks. Every pick saves by itself 600 ms
 * after the last one (the look through the session, the border and name style through the
 * collection API). The first save of a session keeps the look you had in the "Autosaved last look"
 * slot, and Undo there brings it back. Saved looks hold up to eight whole looks. Closing the panel sends what is still waiting.
 */
export function AvatarCustomiser({ avatar, initials, photoUrl, unlocks }: Props) {
  const client = useQueryClient();
  const me = useMe().data;
  const collection = useCollectionMe();
  const equipped = collection.data?.equipped;
  const [draft, setDraft] = useState(avatar);
  const [picked, setPicked] = useState<Partial<Picks>>({});
  const [history, setHistory] = useState<LobbyAvatar[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [peeking, setPeeking] = useState<Peek>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [facing, setFacing] = useState<LobbyFacing | null>(null);
  const [recent, setRecent] = useState<Recent[]>(() => readRecent());
  const based = useRef(avatar);
  const tabsRef = useRef<HTMLDivElement>(null);

  // The latest values for the debounced save, which outlives the render that scheduled it.
  const draftRef = useRef(draft);
  const pickedRef = useRef(picked);
  const equippedRef = useRef(equipped);
  draftRef.current = draft;
  pickedRef.current = picked;
  equippedRef.current = equipped;
  /** The look the server holds, the one the draft goes back to when a save is refused. */
  const savedLook = useRef(avatar);
  /** What this editing session opened with: the autosave slot's content. */
  const openLook = useRef(avatar);
  const openStyles = useRef<StyleTriple | null>(null);
  if (equipped && !openStyles.current) openStyles.current = styleTriple(equipped);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    resetStash();
  }, []);

  const worn: StyleTriple = { ...(equipped ? styleTriple(equipped) : styleTriple(DEFAULT_STYLES)), ...picked };
  const lookDirty = !same(draft, savedLook.current);
  const stylesDirty = Object.entries(picked).some(([key, value]) => value !== equipped?.[key as keyof Picks]);
  const pending = lookDirty || stylesDirty;

  // A save from another tab or the server's answer: follow it unless there are unsaved picks.
  useEffect(() => {
    if (same(draft, based.current)) {
      setDraft(avatar);
      savedLook.current = avatar;
    }
    based.current = avatar;
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only a new saved look should move the draft
  }, [avatar]);
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  /** Sends what differs from the server: the autosave slot first (once per session), then the look, then the styles. */
  const run = async () => {
    const look = draftRef.current;
    const want = pickedRef.current;
    const patch: Partial<Picks> = {};
    for (const key of Object.keys(want) as (keyof Picks)[])
      if (want[key] !== undefined && want[key] !== equippedRef.current?.[key])
        Object.assign(patch, { [key]: want[key] });
    const lookChanged = !same(look, savedLook.current);
    const stylesChanged = Object.keys(patch).length > 0;
    if (!lookChanged && !stylesChanged) return;
    setSaveState("saving");
    if (await stashLastLook(openLook.current, openStyles.current ?? undefined, Number.POSITIVE_INFINITY))
      void client.invalidateQueries({ queryKey: PRESETS_KEY });
    try {
      if (lookChanged) {
        await lobbySession().saveAvatar(look);
        savedLook.current = look;
      }
      if (stylesChanged) {
        const result = await putEquip(patch);
        client.setQueryData(COLLECTION_ME_KEY, (old: typeof collection.data) =>
          old ? { ...old, equipped: { ...old.equipped, ...result } } : old,
        );
        void client.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      }
      setSaveState("saved");
    } catch (err) {
      // The locks moved under us (a level lost, a season over): back to what is saved, and say why.
      draftRef.current = savedLook.current;
      pickedRef.current = {};
      setDraft(savedLook.current);
      setPicked({});
      setHistory([]);
      setSaveState("idle");
      setFailure(refusalText(err));
      void lobbySession().refreshMe?.();
      void client.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
    }
  };
  const runRef = useRef(run);
  runRef.current = run;
  /** Saves now, after anything already on its way. */
  const flush = () => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(() => runRef.current());
  };
  useEffect(() => {
    if (!pending) return;
    timer.current = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(timer.current);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new draft or pick restarts the wait
  }, [draft, picked, pending, equipped]);
  // Closing the panel sends what is still waiting.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      flush();
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only on unmount
    [],
  );

  const change = (next: LobbyAvatar, pick?: Recent) => {
    if (same(next, draft)) return;
    setHistory((list) => [...list.slice(-49), draft]);
    setDraft(next);
    setFailure(null);
    setNotice(null);
    setPeeking(null);
    if (pick) {
      const list = pushRecent(recent, pick);
      setRecent(list);
      writeRecent(list);
    }
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((list) => list.slice(0, -1));
    setDraft(prev);
    setNotice("Stepped back.");
  };
  /** Wears a whole look (a saved look, or the autosave slot) and saves it now, not after the wait. */
  const wear = (next: PresetLook, message: string) => {
    setHistory((list) => [...list.slice(-49), draft]);
    draftRef.current = next.look;
    pickedRef.current = { ...pickedRef.current, ...styleTriple(next) };
    setDraft(next.look);
    setPicked(pickedRef.current);
    setFailure(null);
    setNotice(message);
    flush();
  };
  const locks = useMemo(
    () => new Map((unlocks?.locked ?? []).map((part) => [`${part.field}:${part.value}`, part])),
    [unlocks],
  );
  /** Shut and not already saved: what the server would refuse. Custom hues are checked by level here. */
  const levelNow = unlocks?.level;
  const lockOf = (field: UnlockField, value: string): LockedPart | null => {
    if (String(avatar[field]) === value) return null;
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
    kept: (field, value) => String(avatar[field]) === value && locks.has(`${field}:${value}`),
    onlyOpen,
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
  const shown = peeking ? ({ ...draft, [peeking.field]: peeking.value } as LobbyAvatar) : draft;
  const set =
    <K extends keyof LobbyAvatar>(key: K) =>
    (value: LobbyAvatar[K]) =>
      change({ ...draft, [key]: value }, key in PARTS ? { field: key as PartField, value: String(value) } : undefined);
  const setTint =
    (key: "hair_color" | "eye_color" | "outfit_color" | "pants_color" | "shoes_color" | "pet_tint") =>
    (value: string | null) => {
      if (key === "hair_color" && value === null) return;
      if (value !== null) {
        const part = lockOf(key, value);
        if (part) return gate.refuse(key, value, part);
      }
      change({ ...draft, [key]: value } as LobbyAvatar);
    };
  const faces: LobbyFace[] = ["drawn", "initials", ...(photoUrl !== null ? (["photo"] as const) : []), ...LOBBY_EMOJI];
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
        onPick={set(field)}
        {...grid}
      />
    );
  };
  const q = query.trim().toLowerCase();
  const results = q
    ? CHOOSERS.flatMap((c) => {
        if (c.drawn && draft.face !== "drawn") return [];
        const labels = PARTS[c.field] as Record<string, string>;
        const hits = c.options.filter(
          (value) => labels[value]?.toLowerCase().includes(q) || c.legend.toLowerCase().includes(q),
        );
        return hits.length > 0 ? [{ ...c, options: hits }] : [];
      })
    : [];
  const skinOrder = useMemo(() => LOBBY_SKINS.slice().sort((a, b) => lightness(b) - lightness(a)), []);
  const hairOrder = LOBBY_HAIR_COLORS;
  const turn = (step: number) => {
    const at = SIDES_OF.indexOf(facing ?? "down");
    setFacing(SIDES_OF[(at + step + 4) % 4]!);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT" && (target as HTMLInputElement).type === "search") return;
      event.preventDefault();
      undo();
    }
  };
  const busy = pending || saveState === "saving";
  const status =
    failure ??
    (busy ? "Saving…" : null) ??
    notice ??
    (peeking
      ? `Previewing ${partLabel(peeking.field, peeking.value)}.`
      : saveState === "saved"
        ? "Saved"
        : "Picks save by themselves.");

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
    setFailure(null);
    setNotice(null);
    setPicked((now) => ({ ...now, [key]: id }));
  };

  return (
    <section
      aria-labelledby="avatar-heading"
      className="flex min-w-0 flex-col gap-4 [@media(max-height:480px)]:gap-2"
      onKeyDown={onKeyDown}
    >
      <div className="flex items-center gap-4 [@media(max-height:480px)]:gap-2">
        <div className="flex shrink-0 flex-col items-center gap-1">
          <AvatarPreview avatar={shown} initials={initials} photo={photoUrl} size={128} facing={facing} />
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="size-8" aria-label="Turn left" onClick={() => turn(-1)}>
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="ghost"
              className="h-8 px-2 text-12"
              aria-pressed={facing === null}
              onClick={() => setFacing(facing === null ? "down" : null)}
            >
              {facing === null ? "Turning" : "Turn"}
            </Button>
            <Button variant="ghost" size="icon" className="size-8" aria-label="Turn right" onClick={() => turn(1)}>
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 id="avatar-heading" className="text-16 font-semibold">
            Your look
          </h2>
          {unlocks && (
            <p className="text-12 text-secondary">
              Level {unlocks.level} · {numberFormat.format(unlocks.xp)} XP
              {unlocks.next_level_xp !== null && ` · next at ${numberFormat.format(unlocks.next_level_xp)}`}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-9"
              onClick={() =>
                change(
                  randomLook(Math.random, photoUrl !== null, (field, value) => lockOf(field, String(value)) === null),
                )
              }
            >
              <Dices aria-hidden />
              Randomise
            </Button>
            <Button variant="ghost" className="h-9" onClick={() => change(DEFAULT_AVATAR)}>
              <RotateCcw aria-hidden />
              Plain look
            </Button>
          </div>
        </div>
      </div>

      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
        />
        <Input
          type="search"
          aria-label="Search parts"
          placeholder="Search parts: bob, hijab, boots…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="pl-9"
        />
      </div>

      {locks.size > 0 && (
        <Label className="min-h-10 cursor-pointer items-center gap-3 font-regular">
          <Switch checked={onlyOpen} onCheckedChange={setOnlyOpen} />
          <span className="text-13">Show unlocked only</span>
        </Label>
      )}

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
              onPick={set(c.field)}
              {...grid}
            />
          ))}
        </div>
      ) : (
        <Tabs
          defaultValue="body"
          className="flex min-w-0 flex-col gap-3"
          onValueChange={(tab) => {
            // The pet has a preview of its own: bring it up, a phone would cut it off.
            if (tab === "fun") requestAnimationFrame(() => tabsRef.current?.scrollIntoView?.({ block: "start" }));
          }}
        >
          {/* Four to a row, never a scroller: in the narrow Look panel a tab used to scroll out of sight. */}
          <div ref={tabsRef} className="scroll-mt-4">
            <TabsList className="grid w-full grid-cols-4 overflow-visible sm:w-full">
              {TABS.map(([value, label]) => (
                <TabsTrigger key={value} value={value} className="min-w-0 px-1 text-13 sm:h-9 sm:flex-1">
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="looks" className="flex flex-col gap-4">
            <AutosaveSlot
              initials={initials}
              photo={photoUrl}
              onUndo={(slot) => {
                markStashed();
                wear(slot, "Put your earlier look back.");
              }}
            />
            <PresetList
              current={{ look: draft, ...worn }}
              initials={initials}
              photo={photoUrl}
              onApply={(preset) => wear(preset, `Wearing ${preset.name}.`)}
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
          </TabsContent>

          <TabsContent value="body" className="flex flex-col gap-4">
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
          </TabsContent>

          <TabsContent value="face" className="flex flex-col gap-4">
            <Choices
              legend="Face"
              name="lobby-face"
              value={draft.face}
              options={faces}
              onPick={set("face")}
              className={(face) =>
                face === "drawn" || face === "initials" || face === "photo" ? "" : "size-10 p-0 text-20"
              }
              render={(face) =>
                face === "drawn"
                  ? "Drawn"
                  : face === "initials"
                    ? "Initials"
                    : face === "photo"
                      ? "Profile photo"
                      : face
              }
            />
            {photoUrl === null && (
              <p className="text-12 text-secondary">Add a profile photo in Space to use it as your face here.</p>
            )}
            {draft.face === "drawn" ? (
              <>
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
            ) : (
              <p className="text-12 text-secondary">
                Pick Drawn to build your own face: eyes, brows, nose, mouth and more.
              </p>
            )}
          </TabsContent>

          <TabsContent value="hair" className="flex flex-col gap-4">
            {parts("hair")}
            <Swatches
              legend="Hair colour"
              name="lobby-hair-color"
              field="hair_color"
              gate={gate}
              value={draft.hair_color}
              options={hairOrder}
              names={HAIR_COLOR_NAMES}
              onPick={setTint("hair_color")}
              custom={{ sat: 0.5, light: 0.45, locked: customLock("hair_color") }}
            />
          </TabsContent>

          <TabsContent value="clothes" className="flex flex-col gap-4">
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
          </TabsContent>

          <TabsContent value="wear" className="flex flex-col gap-4">
            {parts("hat")}
            {parts("glasses")}
            {parts("extra")}
            {parts("aura")}
          </TabsContent>

          <TabsContent value="fun" className="flex flex-col gap-4">
            {draft.pet !== "none" && (
              <>
                <PetCard look={shown} name={draft.pet_name} onName={(pet_name) => change({ ...draft, pet_name })} />
                <PartChoices
                  field="pet_coat"
                  legend="Coat"
                  options={LOBBY_PET_COATS}
                  zoom="pet"
                  names={Object.fromEntries(
                    LOBBY_PET_COATS.map((coat) => [
                      coat,
                      coatName(draft.pet as Exclude<typeof draft.pet, "none">, coat),
                    ]),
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
          </TabsContent>

          <TabsContent value="styles" className="flex flex-col gap-4">
            <ThemePicks
              background={(id) => {
                const item = collection.data?.background?.find((entry) => entry.id === id);
                return item && { open: item.owned || item.grandfathered, requirement: item.requirement };
              }}
            />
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
          </TabsContent>
        </Tabs>
      )}

      {/* Always in view at the bottom of the panel, even on a short landscape phone. */}
      {/* -bottom-4 with pb-4 fills the scroll panel's own bottom padding, so nothing shows under the bar. */}
      <div className="sticky -bottom-4 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-surface-1 px-1 pt-2 pb-4">
        <p className="min-w-0 flex-1 text-12 text-secondary" role="status">
          {status}
        </p>
        <Button
          variant="ghost"
          className="h-9"
          disabled={history.length === 0}
          onClick={undo}
          aria-keyshortcuts="Control+Z"
        >
          <Undo2 aria-hidden />
          Step back
        </Button>
      </div>
    </section>
  );
}
