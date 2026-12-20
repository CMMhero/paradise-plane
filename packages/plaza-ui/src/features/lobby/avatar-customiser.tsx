import {
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EMOJI,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  randomLook,
  type AvatarUnlocks,
  type LobbyAvatar,
  type LobbyFace,
  type LockedPart,
  type UnlockField,
} from "@plaza/contracts";
import { Dices, Lock, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { AvatarPreview, AvatarThumb, type ThumbZoom } from "./avatar-preview";
import { COLOR_NAMES, HAIR_COLOR_NAMES, lockReason, lockShort, PARTS, partLabel, SKIN_NAMES } from "./avatar-parts";
import { lobbySession } from "./use-lobby-session";

type PartField = keyof typeof PARTS;

/** Saves this long after the last pick, so a run of taps is one request. */
const SAVE_AFTER_MS = 350;

/** The customiser's tabs, in order: value and label. */
const TABS = [
  ["body", "Body"],
  ["face", "Face"],
  ["hair", "Hair"],
  ["outfit", "Outfit"],
  ["wear", "Wear"],
  ["fun", "Pet & aura"],
] as const;

const option =
  "relative grid min-h-10 cursor-pointer place-items-center rounded-lg border bg-surface-1 px-3 text-14 transition-colors hover:bg-layer-1-hover has-checked:border-accent-strong has-checked:bg-accent-subtle has-checked:font-medium has-focus-visible:ring-3 has-focus-visible:ring-accent-strong/50";
const legendClass = "mb-1 text-12 font-medium text-secondary";
/** A locked tile: still focusable and previewable, but picking it only explains why it is shut. */
const lockedClass = "border-dashed text-secondary";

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
}) {
  const labels: Record<string, string> = PARTS[field];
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

/** Round colour swatches. `none` adds a first chip that picks null (the style's own colour). */
function Swatches<T extends string>({
  legend,
  name,
  field,
  value,
  options,
  names,
  onPick,
  none,
  gate = OPEN_GATE,
}: {
  legend: string;
  name: string;
  field: UnlockField;
  value: T | null;
  options: readonly T[];
  names: Record<T, string>;
  onPick: (value: T | null) => void;
  none?: string;
  gate?: Gate;
}) {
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
            <Hint key={color} label={tile.hint}>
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
    </fieldset>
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

/**
 * The look editor: a live preview that turns, and the parts in tabs. Every pick shows at once and
 * saves on its own a moment later; the room sees it as soon as the server has it.
 */
export function AvatarCustomiser({ avatar, initials, photoUrl, unlocks }: Props) {
  const [draft, setDraft] = useState(avatar);
  const [failed, setFailed] = useState(false);
  const [peeking, setPeeking] = useState<Peek>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef(false);

  // A save from another tab or the server's answer: follow it unless a pick is still waiting.
  useEffect(() => {
    if (!pending.current) setDraft(avatar);
  }, [avatar]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const change = (next: LobbyAvatar) => {
    setDraft(next);
    setFailed(false);
    setRefusal(null);
    setPeeking(null);
    pending.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      pending.current = false;
      lobbySession()
        .saveAvatar(next)
        .catch(() => {
          setFailed(true);
          // A 403 means the locks moved under us (a level lost, a season over): fetch them again.
          void lobbySession().refreshMe?.();
        });
    }, SAVE_AFTER_MS);
  };
  const locks = useMemo(
    () => new Map((unlocks?.locked ?? []).map((part) => [`${part.field}:${part.value}`, part])),
    [unlocks],
  );
  /** Shut and not already saved: what the server would refuse. */
  const lockOf = (field: UnlockField, value: string) =>
    String(avatar[field]) === value ? null : (locks.get(`${field}:${value}`) ?? null);
  const gate: Gate = {
    lockOf,
    kept: (field, value) => String(avatar[field]) === value && locks.has(`${field}:${value}`),
    onlyOpen,
    peek: setPeeking,
    refuse: (field, value, part) => {
      setPeeking({ field, value });
      setRefusal(`${partLabel(field, value)} is locked. ${lockReason(part)}.`);
    },
  };
  const shown = peeking ? ({ ...draft, [peeking.field]: peeking.value } as LobbyAvatar) : draft;
  const set =
    <K extends keyof LobbyAvatar>(key: K) =>
    (value: LobbyAvatar[K]) =>
      change({ ...draft, [key]: value });
  const faces: LobbyFace[] = ["drawn", "initials", ...(photoUrl !== null ? (["photo"] as const) : []), ...LOBBY_EMOJI];
  /** Props every thumbnail grid shares. */
  const grid = { draft, initials, photo: photoUrl, gate };

  return (
    <section aria-labelledby="avatar-heading" className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center gap-4">
        <AvatarPreview avatar={shown} initials={initials} photo={photoUrl} size={112} />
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
          <p className="text-12 text-secondary" role="status">
            {failed
              ? "That did not save. Pick again to retry."
              : (refusal ??
                (peeking ? `Previewing ${partLabel(peeking.field, peeking.value)}.` : "Changes save on their own."))}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-10"
              onClick={() =>
                change(
                  randomLook(Math.random, photoUrl !== null, (field, value) => lockOf(field, String(value)) === null),
                )
              }
            >
              <Dices aria-hidden />
              Randomise
            </Button>
            <Button variant="ghost" className="h-10" onClick={() => change(DEFAULT_AVATAR)}>
              <RotateCcw aria-hidden />
              Plain look
            </Button>
          </div>
        </div>
      </div>

      {locks.size > 0 && (
        <Label className="min-h-10 cursor-pointer items-center gap-3 font-regular">
          <Switch checked={onlyOpen} onCheckedChange={setOnlyOpen} />
          <span className="text-13">Show unlocked only</span>
        </Label>
      )}

      <Tabs defaultValue="body" className="flex min-w-0 flex-col gap-3">
        {/* Three to a row, never a scroller: in the narrow Look panel a sixth tab used to scroll out of sight. */}
        <TabsList className="grid w-full grid-cols-3 overflow-visible sm:w-full">
          {TABS.map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="min-w-0 px-2 text-13 sm:h-9 sm:flex-1">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="body" className="flex flex-col gap-4">
          <Swatches
            legend="Colour"
            name="lobby-color"
            field="color"
            gate={gate}
            value={draft.color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={(color) => color && set("color")(color)}
          />
          <Swatches
            legend="Skin tone"
            name="lobby-skin"
            field="skin"
            gate={gate}
            value={draft.skin}
            options={LOBBY_SKINS}
            names={SKIN_NAMES}
            onPick={set("skin")}
            none="Same as body"
          />
          <PartChoices
            field="shape"
            legend="Head"
            options={LobbyShape.options}
            zoom="head"
            onPick={set("shape")}
            {...grid}
          />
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
              face === "drawn" ? "Drawn" : face === "initials" ? "Initials" : face === "photo" ? "Profile photo" : face
            }
          />
          {photoUrl === null && (
            <p className="text-12 text-secondary">Add a profile photo in Space to use it as your face here.</p>
          )}
          {draft.face === "drawn" ? (
            <>
              <PartChoices field="eyes" legend="Eyes" options={LOBBY_EYES} zoom="face" onPick={set("eyes")} {...grid} />
              <PartChoices
                field="brows"
                legend="Eyebrows"
                options={LOBBY_BROWS}
                zoom="face"
                onPick={set("brows")}
                {...grid}
              />
              <PartChoices
                field="nose"
                legend="Nose"
                options={LOBBY_NOSES}
                zoom="face"
                onPick={set("nose")}
                {...grid}
              />
              <PartChoices
                field="mouth"
                legend="Mouth"
                options={LOBBY_MOUTHS}
                zoom="face"
                onPick={set("mouth")}
                {...grid}
              />
              <PartChoices
                field="cheeks"
                legend="Cheeks"
                options={LOBBY_CHEEKS}
                zoom="face"
                onPick={set("cheeks")}
                {...grid}
              />
              <PartChoices
                field="beard"
                legend="Facial hair"
                options={LOBBY_BEARDS}
                zoom="face"
                onPick={set("beard")}
                {...grid}
              />
              <p className="text-12 text-secondary">Facial hair uses your hair colour.</p>
            </>
          ) : (
            <p className="text-12 text-secondary">
              Pick Drawn to build your own face: eyes, brows, nose, mouth and more.
            </p>
          )}
        </TabsContent>

        <TabsContent value="hair" className="flex flex-col gap-4">
          <PartChoices
            field="hair"
            legend="Style"
            options={LOBBY_HAIR_STYLES}
            zoom="head"
            onPick={set("hair")}
            {...grid}
          />
          <Swatches
            legend="Hair colour"
            name="lobby-hair-color"
            field="hair_color"
            gate={gate}
            value={draft.hair_color}
            options={LOBBY_HAIR_COLORS}
            names={HAIR_COLOR_NAMES}
            onPick={(color) => color && set("hair_color")(color)}
          />
        </TabsContent>

        <TabsContent value="outfit" className="flex flex-col gap-4">
          <PartChoices
            field="outfit"
            legend="Style"
            options={LOBBY_OUTFITS}
            zoom="body"
            onPick={set("outfit")}
            {...grid}
          />
          <Swatches
            legend="Outfit colour"
            name="lobby-outfit-color"
            field="outfit_color"
            gate={gate}
            value={draft.outfit_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={set("outfit_color")}
            none="Same as body"
          />
          <PartChoices field="pants" legend="Pants" options={LOBBY_PANTS} zoom="legs" onPick={set("pants")} {...grid} />
          <Swatches
            legend="Pants colour"
            name="lobby-pants-color"
            field="pants_color"
            gate={gate}
            value={draft.pants_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={set("pants_color")}
            none="Style default"
          />
          <PartChoices field="shoes" legend="Shoes" options={LOBBY_SHOES} zoom="legs" onPick={set("shoes")} {...grid} />
          <Swatches
            legend="Shoe colour"
            name="lobby-shoes-color"
            field="shoes_color"
            gate={gate}
            value={draft.shoes_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={set("shoes_color")}
            none="Style default"
          />
        </TabsContent>

        <TabsContent value="wear" className="flex flex-col gap-4">
          <PartChoices field="hat" legend="Hat" options={LOBBY_HATS} zoom="head" onPick={set("hat")} {...grid} />
          <PartChoices
            field="glasses"
            legend="Glasses"
            options={LOBBY_GLASSES}
            zoom="head"
            onPick={set("glasses")}
            {...grid}
          />
          <PartChoices
            field="extra"
            legend="Extra"
            options={LOBBY_EXTRAS}
            zoom="body"
            onPick={set("extra")}
            {...grid}
          />
        </TabsContent>

        <TabsContent value="fun" className="flex flex-col gap-4">
          <PartChoices field="pet" legend="Pet" options={LOBBY_PETS} zoom="all" onPick={set("pet")} {...grid} />
          <PartChoices field="aura" legend="Aura" options={LOBBY_AURAS} zoom="all" onPick={set("aura")} {...grid} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
