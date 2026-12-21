import {
  LOBBY_COLORS,
  LOBBY_EYES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  type LobbyAvatar,
  type LobbyFacing,
  type LobbyShoes,
  type LockedPart,
  type RoomObject,
  type UnlockField,
} from "@plaza/contracts";
import { Camera, Lock, RotateCcw, Save, Shirt } from "lucide-react";
import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Switch } from "../../components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { LOOK_PRESETS } from "./avatar-looks";
import { AvatarPreview, AvatarThumb, type ThumbZoom } from "./avatar-preview";
import { COLOR_NAMES, HAIR_COLOR_NAMES, lockReason, PARTS, partLabel } from "./avatar-parts";
import { drawFigure, figureSeed } from "./figure-draw";
import { canvasFont, FALLBACK_FONT } from "./lobby-font";
import type { DrawPerson } from "./lobby-draw";
import type { PhotoCache } from "./photo-cache";
import { photoCache } from "./photo-cache";
import { mirrorGlass, sheenPath } from "./room-art-wardrobe";
import { lobbySession, useLobbyView } from "./use-lobby-session";
import { stashLastLook } from "./use-look-autosave";
import { simStore } from "../../lib/collection-sim";
import {
  blockedPick,
  changedFields,
  onCanvas,
  poseMotion,
  rackFootwear,
  reflected,
  reflectedFacing,
  REFLECT_RANGE,
  SHELF_NAMES,
  slipperStep,
  SLIPPERS,
  tryOnReducer,
  withShoes,
  type Pose,
  type ShelfId,
} from "./wardrobe";
import type { ObjectHandler, ObjectPanelProps } from "./world-objects";
import { over, playFrame, readPlay, say, switched, writePlay } from "./world-play";

/**
 * The shoe racks and mirrors (v2.35): their handlers, panels and what they draw live. Placements
 * are in contracts `lobby-wardrobe.ts`, still art in room-art-wardrobe.ts, the pure logic in
 * wardrobe.ts. world-handlers-panels.tsx spreads `wardrobeHandlers()` into its table.
 *
 * Every look change saves through the session's `saveAvatar` (`PUT /api/lobby/avatar`), so the
 * server's validation and unlock gating apply exactly as in the customiser; picks are debounced
 * so a run of taps is one request. The person's own figure in the room changes at once (their
 * entry in the room state is patched, and the server's update confirms it for everyone).
 */

/** Saves this long after the last pick, like the customiser. */
const SAVE_AFTER_MS = 350;

// ---------------------------------------------------------------------------------------------
// Poses (local: only this browser sees the bend and the hair fix)
// ---------------------------------------------------------------------------------------------

let pose: Pose | null = null;
export const startPose = (kind: Pose["kind"], now = Date.now()) => {
  pose = { kind, at: now };
};

/** The body motion of your own pose, for lobby-draw.ts; null for everyone else or when none plays. */
export function wardrobeMotion(sub: string, facing: LobbyFacing, now: number): { lift: number; turn: number } | null {
  if (!pose || playFrame()?.you !== sub) return null;
  return poseMotion(pose, facing, now);
}

// ---------------------------------------------------------------------------------------------
// Saving a look
// ---------------------------------------------------------------------------------------------

/** Shows `avatar` on your own figure in the room right away (the server's update follows). */
function showInRoom(avatar: LobbyAvatar) {
  const state = lobbySession().state.current;
  const entry = state.you ? state.people.get(state.you) : undefined;
  if (entry) entry.person = { ...entry.person, avatar };
}

let timer: ReturnType<typeof setTimeout> | undefined;
let pending: LobbyAvatar | null = null;

/**
 * Puts `next` on now and saves it a moment later (later picks replace it). `onFail` runs when the
 * server refuses (a lock moved, a bad value): the room and the session go back to the saved look.
 */
export function wearLook(next: LobbyAvatar, onFail?: () => void) {
  // The admin simulation writes nothing, not even from the mirror.
  if (simStore.get().active) {
    onFail?.();
    return;
  }
  showInRoom(next);
  pending = next;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const look = pending;
    pending = null;
    if (!look) return;
    // The look being replaced goes to the "Autosaved last look" slot first (once per mirror session).
    const before = lobbySession().getView().me?.avatar;
    (before ? stashLastLook(before) : Promise.resolve(false))
      .then(() => lobbySession().saveAvatar(look))
      .catch(() => {
        const saved = lobbySession().getView().me?.avatar;
        if (saved) showInRoom(saved);
        void lobbySession().refreshMe?.();
        onFail?.();
      });
  }, SAVE_AFTER_MS);
}

/** The look the panels start from: the one waiting to save, else the session's. */
const currentLook = (): LobbyAvatar | null => pending ?? lobbySession().getView().me?.avatar ?? null;

/** Opens the full look editor (lobby-page.tsx listens). */
export const OPEN_LOOK_EVENT = "plaza:lobby-open-look";
const openCustomiser = () => window.dispatchEvent(new Event(OPEN_LOOK_EVENT));

// ---------------------------------------------------------------------------------------------
// Slippers in the cosy rooms
// ---------------------------------------------------------------------------------------------

const SLIPPER_KEY = "slippers";
const SLIPPER_BEFORE_KEY = "slippers.before";
let watching = false;
let lastRoom: string | null = null;

/** Runs the auto-swap for the room you are in now. */
export function applySlippers() {
  const view = lobbySession().getView();
  const look = currentLook();
  if (!look || view.phase !== "in" || !view.you) return;
  const open = !(view.me?.unlocks?.locked ?? []).some((part) => part.field === "shoes" && part.value === SLIPPERS);
  const step = slipperStep(
    readPlay(SLIPPER_KEY, false),
    view.room,
    look.shoes,
    readPlay<LobbyShoes | null>(SLIPPER_BEFORE_KEY, null),
    open,
  );
  if (!step) return;
  writePlay(SLIPPER_BEFORE_KEY, step.remember);
  if (step.put === look.shoes) return;
  startPose("shoes");
  wearLook(withShoes(look, step.put));
}

/** Starts watching room changes for the auto-swap (once; the racks of the cosy rooms call it). */
function watchSlippers() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const session = lobbySession();
  session.subscribe(() => {
    const view = session.getView();
    if (view.phase !== "in" || view.room === lastRoom) return;
    lastRoom = view.room;
    applySlippers();
  });
  lastRoom = null;
  applySlippers();
  lastRoom = session.getView().phase === "in" ? session.getView().room : null;
}

// ---------------------------------------------------------------------------------------------
// Drawing: the sign on the big rack, and reflections
// ---------------------------------------------------------------------------------------------

const visible = (ctx: CanvasRenderingContext2D, o: Pick<RoomObject, "x" | "y" | "w" | "h">) =>
  typeof ctx.getTransform !== "function" || onCanvas(ctx.getTransform(), o, ctx.canvas);

/** The "SANDAL KHUSUS TAMU" card propped on the big rack's bench (the art paints the card). */
const drawRackSign: NonNullable<ObjectHandler["draw"]> = (ctx, o) => {
  watchSlippers();
  if (!visible(ctx, o)) return;
  const cx = o.x + 36 + 21;
  ctx.font = canvasFont(playFrame()?.font ?? FALLBACK_FONT, 3.6, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#2b2b33";
  ctx.fillText("SANDAL", cx, o.y - 6.6);
  ctx.fillText("KHUSUS TAMU", cx, o.y - 2.2);
};

const NO_PHOTOS: PhotoCache = { get: () => null };

/** Counts reflections drawn, for the cost guard's tests. */
export const mirrorStats = { drawn: 0 };

/**
 * A mirror's live reflection: whoever stands in front of it, drawn with the normal figure painter,
 * flipped, dimmed and set back by how far they stand, with the glass's sheen over them and the
 * room's lights-off tint. Skipped entirely while the mirror is off screen or nobody is in range;
 * the glass under it (the room's reflection) is part of the cached still layer.
 */
export const drawReflection: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const frame = playFrame();
  const drawn = frame?.drawn;
  if (!frame || !drawn || drawn.length === 0) return;
  const near = reflected(o, drawn);
  if (near.length === 0 || !visible(ctx, o)) return;
  const g = mirrorGlass(o);
  ctx.save();
  ctx.beginPath();
  if (g.round) ctx.ellipse(g.x + g.w / 2, g.y + g.h / 2, g.w / 2, g.h / 2, 0, 0, Math.PI * 2);
  else ctx.roundRect(g.x, g.y, g.w, g.h, 2);
  ctx.clip();
  // Farthest first, so the nearest stands in front.
  for (let i = near.length - 1; i >= 0; i--) {
    const person = near[i]!;
    if (person.entry.person.seat !== null) continue;
    const depth = Math.min(1, Math.max(0, (person.pos.y - (o.y + o.h)) / REFLECT_RANGE));
    const k = (g.round ? 0.55 : 0.82) * (1 - 0.38 * depth);
    const feet = g.y + g.h * (g.round ? 1.05 : 0.97) - depth * g.h * 0.22;
    ctx.save();
    ctx.globalAlpha = 0.8 - depth * 0.25;
    ctx.translate(person.pos.x, feet);
    ctx.scale(-k, k);
    drawFigure(ctx, {
      avatar: person.entry.person.avatar,
      initials: person.entry.person.initials,
      photo: person.entry.person.photo,
      facing: reflectedFacing(person.facing),
      seated: false,
      walking: person.walking,
      now,
      reducedMotion: frame.reducedMotion,
      font: frame.font,
      photos: photoCache,
      seed: figureSeed(person.entry.person.sub),
    });
    ctx.restore();
    mirrorStats.drawn++;
  }
  // Cool glass over the figures, the sheen, and the room's lights.
  ctx.fillStyle = "rgba(190,214,228,0.16)";
  ctx.fillRect(g.x, g.y, g.w, g.h);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  sheenPath(ctx, g.x, g.y, g.w, g.h);
  ctx.fill();
  if (switched("lights", now)) {
    ctx.fillStyle = "rgba(10,14,30,0.4)";
    ctx.fillRect(g.x, g.y, g.w, g.h);
  }
  ctx.restore();
};

// ---------------------------------------------------------------------------------------------
// Shared bits of the panels
// ---------------------------------------------------------------------------------------------

/** The person's look, unlocks and face, or null before they joined. */
function useMe() {
  const view = useLobbyView();
  const person = view.people.find((entry) => entry.sub === view.you) ?? null;
  if (!view.me || !person) return null;
  return {
    avatar: view.me.avatar,
    locked: view.me.unlocks?.locked ?? [],
    initials: person.initials,
    photo: person.photo,
  };
}

function NotHere() {
  return <p className="p-6 text-center text-14 text-secondary">Step into the room first.</p>;
}

function CustomiserLink() {
  return (
    <Button variant="ghost" className="h-10 self-start" onClick={openCustomiser}>
      <Shirt aria-hidden />
      Open full customiser
    </Button>
  );
}

/** A tile with a thumbnail of the look and a label; locked tiles say why and do nothing else. */
function LookTile({
  look,
  initials,
  photo,
  zoom,
  label,
  pressed,
  locked,
  onPick,
}: {
  look: LobbyAvatar;
  initials: string;
  photo: string | null;
  zoom: ThumbZoom;
  label: string;
  pressed: boolean;
  locked: LockedPart | null;
  onPick: () => void;
}) {
  const tile = (
    <Button
      variant="outline"
      aria-pressed={pressed}
      aria-label={locked ? `${label}. Locked. ${lockReason(locked)}.` : label}
      className={cn(
        "relative flex h-auto flex-col gap-1 p-1.5 text-12",
        pressed && "border-accent-strong bg-accent-subtle font-medium",
        locked && "border-dashed text-secondary",
      )}
      onClick={onPick}
    >
      <AvatarThumb avatar={look} initials={initials} photo={photo} zoom={zoom} size={52} />
      <span className="max-w-16 truncate">{label}</span>
      {locked && <Lock aria-hidden className="absolute top-1 right-1 size-3" />}
    </Button>
  );
  return locked ? <Hint label={lockReason(locked)}>{tile}</Hint> : tile;
}

function Grid({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-1.5">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The shoe rack's quick panel
// ---------------------------------------------------------------------------------------------

export function ShoeRackPanel() {
  const me = useMe();
  // What was just tapped here; otherwise the look waiting to save, or the saved one.
  const [picked, setLook] = useState<LobbyAvatar | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [slippers, setSlippers] = useState(() => readPlay(SLIPPER_KEY, false));
  const look = picked ?? (me ? (pending ?? me.avatar) : null);
  if (!me || !look) return <NotHere />;

  const footwear = rackFootwear(me.avatar.shoes, me.locked);
  const shelves = (Object.keys(SHELF_NAMES) as ShelfId[]).filter((id) => footwear.some((item) => item.shelf === id));
  const wear = (next: LobbyAvatar, words: string) => {
    if (next.shoes !== look.shoes) startPose("shoes");
    setLook(next);
    setStatus(words);
    wearLook(next, () => {
      setLook(null);
      setStatus("That did not save. Try again.");
    });
  };

  return (
    <div data-lobby-app className="flex flex-col gap-3 p-3">
      <p className="text-12 text-secondary" role="status">
        {status ?? "Tap a pair to put it on. It saves on its own."}
      </p>
      {shelves.map((shelf) => (
        <section key={shelf} aria-label={SHELF_NAMES[shelf]} className="flex flex-col gap-1">
          <h3 className="text-12 font-medium text-secondary">{SHELF_NAMES[shelf]}</h3>
          <Grid label={SHELF_NAMES[shelf]}>
            {footwear
              .filter((item) => item.shelf === shelf)
              .map((item) => (
                <LookTile
                  key={item.value}
                  look={withShoes(look, item.value)}
                  initials={me.initials}
                  photo={me.photo}
                  zoom="legs"
                  label={item.label}
                  pressed={look.shoes === item.value}
                  locked={item.locked}
                  onPick={() =>
                    item.locked
                      ? setStatus(`${item.label} is locked. ${lockReason(item.locked)}.`)
                      : wear(withShoes(look, item.value), `${item.label} on.`)
                  }
                />
              ))}
          </Grid>
        </section>
      ))}
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-12 font-medium text-secondary">Shoe colour</legend>
        <div className="flex flex-wrap gap-1.5">
          <Button
            variant="outline"
            size="sm"
            aria-pressed={look.shoes_color === null}
            onClick={() => wear(withShoes(look, look.shoes, null), "Shoes in their own colour.")}
          >
            Own colour
          </Button>
          {LOBBY_COLORS.map((colour) => (
            <Hint key={colour} label={COLOR_NAMES[colour]}>
              <Button
                variant="outline"
                size="icon"
                aria-label={COLOR_NAMES[colour]}
                aria-pressed={look.shoes_color === colour}
                className={cn("size-8 rounded-full p-0", look.shoes_color === colour && "ring-2 ring-accent-strong")}
                style={{ backgroundColor: colour }}
                onClick={() => wear(withShoes(look, look.shoes, colour), `${COLOR_NAMES[colour]} shoes.`)}
              />
            </Hint>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-2">
        <Switch
          id="lobby-slippers"
          checked={slippers}
          onCheckedChange={(on) => {
            setSlippers(on);
            writePlay(SLIPPER_KEY, on);
            applySlippers();
          }}
        />
        <Label htmlFor="lobby-slippers" className="text-12">
          Slippers on in the rest area and garden
        </Label>
      </div>
      <CustomiserLink />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The mirror's panel
// ---------------------------------------------------------------------------------------------

/** Quick looks: the customiser's presets (avatar-looks.ts); each changes the clothes only. */
const MIRROR_LOOKS = LOOK_PRESETS.map((preset) => ({ id: preset.id, label: preset.label, look: preset.parts }));

/** The fields the Try on tab offers, with the thumbnail zoom that shows each best. */
const TRY_FIELDS: { field: keyof typeof PARTS; zoom: ThumbZoom }[] = [
  { field: "outfit", zoom: "body" },
  { field: "pants", zoom: "legs" },
  { field: "shoes", zoom: "legs" },
  { field: "hat", zoom: "head" },
  { field: "glasses", zoom: "face" },
  { field: "extra", zoom: "body" },
  { field: "hair", zoom: "head" },
  { field: "eyes", zoom: "face" },
  { field: "mouth", zoom: "face" },
  { field: "aura", zoom: "all" },
];

/** Draws your character into a PNG and hands it to the browser as a download. Nothing is uploaded. */
export function downloadSelfie(avatar: LobbyAvatar, initials: string, name = "plaza-selfie.png"): boolean {
  const canvas = document.createElement("canvas");
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, "#d8ecf7");
  bg.addColorStop(1, "#f4ecdb");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  const k = size / (18 * 4.6);
  ctx.setTransform(k, 0, 0, k, size / 2, size * 0.7);
  // No profile photo: drawing another origin's image would stop the canvas being saved.
  drawFigure(ctx, {
    avatar,
    initials,
    photo: null,
    facing: "down",
    seated: false,
    walking: false,
    now: 0,
    reducedMotion: true,
    font: FALLBACK_FONT,
    photos: NO_PHOTOS,
    mood: "happy",
  });
  try {
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    return true;
  } catch {
    return false;
  }
}

export function MirrorPanel({ object }: ObjectPanelProps) {
  const me = useMe();
  const start = currentLook();
  const [state, dispatch] = useReducer(tryOnReducer, start, (look) => ({
    saved: look as LobbyAvatar,
    draft: look as LobbyAvatar,
  }));
  const [field, setField] = useState<keyof typeof PARTS>("outfit");
  const [status, setStatus] = useState<string | null>(null);
  const greeted = useRef(false);

  useEffect(() => {
    if (me) dispatch({ kind: "saved", avatar: pending ?? me.avatar });
  }, [me?.avatar]); // oxlint-disable-line react-hooks/exhaustive-deps -- only the saved look matters
  // A quick pose and a thought bubble when you step up to the glass.
  useEffect(() => {
    if (greeted.current) return;
    greeted.current = true;
    startPose("mirror");
    const self = playFrame()?.self;
    say("💭 Looking good!", self ? { x: self.x, y: self.y - 46 } : over(object), 2_600);
  }, [object]);

  if (!me || !state.saved) return <NotHere />;
  const changed = changedFields(state);
  const blocked = blockedPick(state, me.locked);
  const lockOf = (f: UnlockField, value: string) =>
    String(state.saved[f]) === value ? null : (me.locked.find((p) => p.field === f && p.value === value) ?? null);
  const tryValue = (f: UnlockField, value: string | null) => {
    dispatch({ kind: "try", field: f, value });
    const part = value === null ? null : lockOf(f, value);
    setStatus(part ? `Trying ${partLabel(f, value!)}: locked. ${lockReason(part)}.` : null);
  };
  const save = () => {
    if (blocked || changed.length === 0) return;
    const next = state.draft;
    if (next.shoes !== state.saved.shoes) startPose("shoes");
    setStatus("Saved. Looking sharp!");
    wearLook(next, () => setStatus("That did not save. Try again."));
  };
  const tiles = (f: keyof typeof PARTS, zoom: ThumbZoom, values?: readonly string[]) => (
    <Grid label={`${PARTS[f] ? f : ""} choices`}>
      {(values ?? Object.keys(PARTS[f])).map((value) => (
        <LookTile
          key={value}
          look={{ ...state.draft, [f]: value } as LobbyAvatar}
          initials={me.initials}
          photo={me.photo}
          zoom={zoom}
          label={(PARTS[f] as Record<string, string>)[value] ?? value}
          pressed={String(state.draft[f]) === value}
          locked={lockOf(f, value)}
          onPick={() => tryValue(f, value)}
        />
      ))}
    </Grid>
  );

  return (
    <div data-lobby-app className="@container flex flex-col gap-3 p-3">
      <div className="flex flex-col items-center gap-2 @md:flex-row @md:items-start">
        <AvatarPreview avatar={state.draft} initials={me.initials} photo={me.photo} size={200} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-12 text-secondary" role="status">
            {status ??
              (blocked
                ? `${partLabel(blocked.field, blocked.value)} is locked. ${lockReason(blocked)}.`
                : changed.length > 0
                  ? "Trying it on. Nobody sees it until you save."
                  : "Pick something to try on.")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button className="h-10" disabled={changed.length === 0 || blocked !== null} onClick={save}>
              <Save aria-hidden />
              Save
            </Button>
            <Button
              variant="outline"
              className="h-10"
              disabled={changed.length === 0}
              onClick={() => {
                dispatch({ kind: "revert" });
                setStatus("Back to your saved look.");
              }}
            >
              <RotateCcw aria-hidden />
              Revert
            </Button>
            <Button
              variant="outline"
              className="h-10"
              onClick={() =>
                setStatus(
                  downloadSelfie(state.draft, me.initials)
                    ? "Selfie saved to your downloads."
                    : "Could not make the selfie.",
                )
              }
            >
              <Camera aria-hidden />
              Selfie
            </Button>
          </div>
        </div>
      </div>
      <Tabs defaultValue="looks">
        <TabsList>
          <TabsTrigger value="looks">Looks</TabsTrigger>
          <TabsTrigger value="try">Try on</TabsTrigger>
          <TabsTrigger value="hair">Hair &amp; eyes</TabsTrigger>
        </TabsList>
        <TabsContent value="looks">
          <Grid label="Quick looks">
            {MIRROR_LOOKS.map((preset) => {
              const look = { ...state.draft, ...preset.look } as LobbyAvatar;
              const locked = blockedPick({ saved: state.saved, draft: look }, me.locked);
              return (
                <LookTile
                  key={preset.id}
                  look={look}
                  initials={me.initials}
                  photo={me.photo}
                  zoom="all"
                  label={preset.label}
                  pressed={false}
                  locked={null}
                  onPick={() => {
                    dispatch({ kind: "look", look });
                    setStatus(
                      locked
                        ? `${preset.label}: ${partLabel(locked.field, locked.value)} is locked. ${lockReason(locked)}.`
                        : `Trying the ${preset.label} look.`,
                    );
                  }}
                />
              );
            })}
          </Grid>
        </TabsContent>
        <TabsContent value="try" className="flex flex-col gap-2">
          <Select value={field} onValueChange={(value) => setField(value as keyof typeof PARTS)}>
            <SelectTrigger aria-label="Part to try on" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent data-lobby-app>
              {TRY_FIELDS.map(({ field: f }) => (
                <SelectItem key={f} value={f}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {tiles(field, TRY_FIELDS.find((entry) => entry.field === field)?.zoom ?? "all")}
        </TabsContent>
        <TabsContent value="hair" className="flex flex-col gap-3">
          {tiles("hair", "head", LOBBY_HAIR_STYLES)}
          <div role="group" aria-label="Hair colour" className="flex flex-wrap gap-1.5">
            {LOBBY_HAIR_COLORS.map((colour) => {
              const part = lockOf("hair_color", colour);
              const name = (HAIR_COLOR_NAMES as Record<string, string>)[colour] ?? colour;
              return (
                <Hint key={colour} label={part ? `${name}: ${lockReason(part)}` : name}>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={part ? `${name}. Locked.` : name}
                    aria-pressed={state.draft.hair_color === colour}
                    className={cn(
                      "size-8 rounded-full p-0",
                      state.draft.hair_color === colour && "ring-2 ring-accent-strong",
                      part && "border-dashed",
                    )}
                    style={{ backgroundColor: colour }}
                    onClick={() => tryValue("hair_color", colour)}
                  />
                </Hint>
              );
            })}
          </div>
          {tiles("eyes", "face", LOBBY_EYES)}
        </TabsContent>
      </Tabs>
      <CustomiserLink />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------------------------

export function wardrobeHandlers() {
  return {
    "prop:shoerack": { verb: () => "Change shoes", Panel: ShoeRackPanel, draw: drawRackSign },
    "prop:shoerack-small": {
      verb: () => "Change shoes",
      Panel: ShoeRackPanel,
      draw: () => watchSlippers(),
    },
    "prop:mirror": { verb: () => "Look in the mirror", Panel: MirrorPanel, draw: drawReflection },
    "prop:vanity": { verb: () => "Look in the mirror", Panel: MirrorPanel, draw: drawReflection },
    // The gym lockers: the same try-on and save panel, to change into or out of workout clothes.
    "prop:locker": { verb: () => "Change clothes", Panel: MirrorPanel },
  } satisfies Record<string, ObjectHandler>;
}

export type { DrawPerson };
