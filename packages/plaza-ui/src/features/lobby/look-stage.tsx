import {
  AVATAR_RADIUS,
  type InventoryItemId,
  type LobbyAvatar,
  type LobbyEmote,
  type LobbyFacing,
  type LobbyPerson,
  type LobbyRoomId,
  roomById,
} from "@plaza/contracts";
import { ArrowUpFromLine, Footprints, RotateCcw, RotateCw, Smile } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { arrivalMs, arrivalPhase, comingEffect, departurePhase, drawArriving, type Coming } from "./arrival-fx";
import { drawChatBubble, type BubbleScene } from "./bubble-styles";
import { emoteBody, emoteInfo, gestureOf } from "./emotes";
import { animateFigure, animInput, forgetFigureAnim } from "./figure-anim";
import { drawContactShadow, drawFigure, emoteMood } from "./figure-draw";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import { EMOTE_MS } from "./lobby-state";
import { type Who } from "./act";
import { stepAirborne } from "./act-move";
import { wornOf } from "./figure-worn-art";
import { jumpNow, moveMs, startJump, stopJump } from "./jump";
import { drawJumpGround, liftJump, spinFacing } from "./jump-fx";
import { cueInput, forgetCue, stepCue, type Cue } from "./live-cues";
import { MOVE_FIELDS, TRIGGER_WORDS, triggersOf, type MomentTrigger, type Trigger } from "./live-moves";
import { HOP, jumpMoveFor } from "./jump-moves";
import { photoCache } from "./photo-cache";
import { approach } from "./procedural";
import { drawHeldItem, itemFrame, poseItem, poseItemHead, replayItem, STAGE_SUB } from "./world-items";

const R = AVATAR_RADIUS;

/** What the preview comes close to: the whole figure, the face, room for a bubble over the head, or for coming and going. */
export type StageFocus = "all" | "head" | "talk" | "coming";
type Framing = { span: number; cy: number };
/** Fireworks and beams go high: the view steps back while they play. */
const ARRIVING: Framing = { span: R * 10.4, cy: -R * 1.6 };
const FRAMES: Record<StageFocus, Framing> = {
  all: { span: R * 4.7, cy: -R * 0.78 },
  head: { span: R * 3.1, cy: -R * 1.25 },
  talk: { span: R * 7.6, cy: -R * 0.6 },
  coming: ARRIVING,
};
/** Room to go up in, once a jump is higher than a hop. */
const JUMPING: Framing = { span: R * 8.8, cy: -R * 2.75 };

const SIDES: readonly LobbyFacing[] = ["down", "right", "up", "left"];
const EMOTES: readonly LobbyEmote[] = ["wave", "cheer", "dance", "clap", "laugh", "thinking", "salute", "sleepy"];
/** A person of its own for the preview's animation, never a real one. */
const KEY = STAGE_SUB;
const SEED = 424_247;
const TYPING_MS = 1_100;
const LINE_MS = 5_200;
const LINE = "Lunch at 12?";
const COMINGS = [
  ["in", "Arrive"],
  ["exit", "Leave"],
  ["tp", "Teleport"],
] as const satisfies readonly (readonly [Coming, string])[];
/** Dragged this far across the preview, the figure turns a side. */
const DRAG_TURN = 44;

/** You are away this long before you come back in, after leaving and in the middle of a teleport. */
const AWAY_MS = 700;
const HOP_MS = 260;
/** What a play of `how`, begun at `at`, shows at `now`: an effect's phase, nobody (`gone`), or null once over. */
function playAt(who: LobbyAvatar, how: Coming, at: number, now: number): { p: number } | "gone" | null {
  const effect = comingEffect(who, how);
  if (!at || effect === "none") return null;
  if (how === "in") {
    if (now < at) return "gone";
    const p = arrivalPhase({ at }, effect, now, false);
    return p === null ? null : { p };
  }
  if (now < at) return { p: 0.999 };
  const out = departurePhase(at, effect, now);
  if (out !== null) return { p: out };
  const back = at + arrivalMs(effect) * 0.9 + (how === "tp" ? HOP_MS : AWAY_MS);
  if (now < back) return "gone";
  if (how === "exit") return null;
  const p = arrivalPhase({ at: back }, effect, now, false);
  return p === null ? null : { p };
}

/** Something tried on that moves: it plays over and over until `play` goes, or `once` (a new `id` plays it again). */
export type StagePlay = {
  /** `moves`: what the item does by itself, one after the other (`moves`, live-moves.ts). */
  what: Coming | "talk" | "moves";
  id: string;
  once?: boolean;
  moves?: readonly Trigger[];
};
/** How long a move is given in a preview, ms; a jump takes its own time. */
const MOVE_MS: Record<Trigger, number> = {
  jump: 0,
  run: 2_400,
  talk: 3_000,
  wave: 2_600,
  music: 2_800,
  rain: 3_600,
  dark: 3_600,
  sun: 3_600,
  stop: 2_000,
  turn: 1_300,
  idle: 2_900,
  sit: 1_300,
  arrive: 1_600,
};
/** Running up to a stop. */
const RUN_UP_MS = 1_100;
const MOMENT_ASKS: ReadonlySet<Trigger> = new Set(["turn", "idle", "sit", "arrive"]);
const EMOTE_FOR: Partial<Record<Trigger, LobbyEmote>> = { wave: "wave", music: "dance" };
const NO_MOVES: readonly Trigger[] = [];
/** Between two rounds of an effect being tried on, the person just stands there. */
const AGAIN_MS = 900;

type Props = {
  avatar: LobbyAvatar;
  photo: string | null;
  focus: StageFocus;
  play?: StagePlay | null;
  /** A word over the preview: "Saved look", "Trying on". */
  note: string | null;
  /** The picture alone, without the buttons over it. */
  bare?: boolean;
  /** A gadget in the hand, used again and again. */
  holding?: InventoryItemId | null;
  /** Moves under reduced motion too: the person pressed Play. */
  asked?: boolean;
};

/** A place of its own for a gadget's play, so nothing of it lands in the room the lobby shows. */
const STAGE_ROOM = { ...roomById("hallway"), id: "stage" as LobbyRoomId };
/** Who the preview is, to the acts that move a body (act.ts); only its look, time and walk change. */
const STAGE_PERSON: Who = {
  person: { sub: KEY, x: 0, y: 0, facing: "down", seat: null } as LobbyPerson,
  room: STAGE_ROOM,
  now: 0,
  walking: false,
  seated: false,
};
/** What the preview's person is doing, for what they wear (live-cues.ts). */
const stageCue = cueInput();
/** The breath between two moves shown in a row, ms. */
const REST_MS = 500;
/** The dark, the rain or the sun a move answers to, behind them. */
function drawScenery(ctx: CanvasRenderingContext2D, cue: Cue, now: number, still: boolean, wide: number) {
  const { dark, rain, sun } = cue;
  if (dark + rain + sun < 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.max(dark * 0.62, rain * 0.2, sun * 0.4);
  // Fades out toward the edges: the picture is narrower than its box once the page is scrolled.
  const wash = ctx.createRadialGradient(0, -R, wide * 0.45, 0, -R, wide * 0.98);
  const tone = dark > 0 ? "10,15,38" : rain > 0 ? "63,90,120" : "255,211,106";
  wash.addColorStop(0, `rgba(${tone},1)`);
  wash.addColorStop(1, `rgba(${tone},0)`);
  ctx.fillStyle = wash;
  ctx.fillRect(-R * 20, -R * 20, R * 40, R * 40);
  if (rain > 0) {
    ctx.globalAlpha = rain * 0.7;
    ctx.strokeStyle = "#7db8e8";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const p = ((still ? 0 : now / 620) + i * 0.618) % 1;
      const x = ((i * 37) % 130) - 65;
      const y = -R * 6 + p * R * 8;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 1.4, y + 7);
    }
    ctx.stroke();
  }
  ctx.restore();
}
/** Between two uses of the gadget in the hand. */
const USE_EVERY_MS = 3_400;

/**
 * The look editor's live preview, drawn as the room draws you: it breathes, turns, walks, plays
 * emotes, talks in the picked bubble and arrives with the picked effect. Fills its box; with
 * `--stage-open` and `--stage-k` set the picture keeps that height and scales, so a box that shrinks
 * while you scroll never repaints it. A drag across it turns the figure.
 */
export function LookStage({
  avatar,
  photo,
  focus,
  play: trying = null,
  note,
  bare = false,
  holding = null,
  asked = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [side, setSide] = useState(0);
  const [walking, setWalking] = useState(false);
  const live = useRef({ avatar, photo, focus, facing: SIDES[0]!, walking, holding, asked });
  useLayoutEffect(() => {
    live.current = { avatar, photo, focus, facing: SIDES[side]!, walking, holding, asked };
  });
  /** What plays now, by when it began (ms, 0 for nothing). */
  const play = useRef({
    emote: null as LobbyEmote | null,
    emoteAt: 0,
    sayAt: 0,
    arriveAt: 0,
    how: "in" as Coming,
    loop: false,
    doneAt: 0,
    jumpAt: 0,
    /** What the item does: the moves to show, which one, and since when. */
    moves: [] as readonly Trigger[],
    at: 0,
    move: null as Trigger | null,
    moveAt: 0,
  });
  /** Shows these moves, one after the other. */
  const show = (moves: readonly Trigger[]) => {
    const now = play.current;
    now.arriveAt = 0;
    now.moves = moves;
    now.at = 0;
    now.move = null;
    now.moveAt = 0;
  };
  const jump = () => {
    play.current.arriveAt = 0;
    play.current.jumpAt = Date.now();
    startJump(KEY, play.current.jumpAt, jumpMoveFor(live.current.avatar));
  };
  const turn = (step: number) => setSide((now) => (now + step + SIDES.length) % SIDES.length);
  const say = () => {
    play.current.sayAt = Date.now();
  };
  const arrive = (how: Coming = "in") => {
    play.current.how = how;
    play.current.doneAt = 0;
    play.current.arriveAt = Date.now() + 250;
    play.current.sayAt = 0;
  };

  // A new bubble or effect shows itself, and one tried on under the mouse plays until it is let go.
  const { chat_bubble: bubble, arrival, leaving, teleport } = avatar;
  const what = trying?.what;
  const tryingId = trying?.id ?? null;
  const once = trying?.once === true;
  const moves = trying?.moves ?? NO_MOVES;
  const was = useRef({ bubble, arrival, leaving, teleport, tryingId });
  useEffect(() => {
    const before = was.current;
    was.current = { bubble, arrival, leaving, teleport, tryingId };
    play.current.loop = tryingId !== null && !once;
    if (what === "talk") {
      play.current.arriveAt = 0;
      play.current.sayAt = Date.now() - (once ? 0 : TYPING_MS);
    } else if (what === "moves") show(moves);
    else if (what) arrive(what);
    else if (before.tryingId !== null) {
      // Let go: back to standing there. Picked instead, it is the look now and plays out.
      const kept =
        before.arrival === arrival &&
        before.leaving === leaving &&
        before.teleport === teleport &&
        before.bubble === bubble;
      if (!kept) play.current.arriveAt = 0;
    } else if (before.arrival !== arrival && arrival !== "none") arrive();
    else if (before.leaving !== leaving) arrive("exit");
    else if (before.teleport !== teleport) arrive("tp");
    else if (before.bubble !== bubble) play.current.sayAt = Date.now() - TYPING_MS;
  }, [bubble, arrival, leaving, teleport, what, tryingId, once]);
  useEffect(() => {
    if (focus === "talk") say();
  }, [focus]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let font = FALLBACK_FONT;
    const stopFont = watchFont(
      () => canvas,
      (family) => {
        font = family;
      },
    );
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scene: BubbleScene = { size: 11, width: 0, font, now: 0, reducedMotion: false };
    const origin = { x: 0, y: 0 };
    const camera = { ...FRAMES[live.current.focus] };
    let raf = 0;
    let last = 0;
    let usedAt = 0;
    let uses = 0;
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      // Thirty frames a second are plenty here, on a 120 Hz phone too.
      if (last && ts - last < 1000 / 30 - 4) return;
      const dt = last ? Math.min(100, ts - last) : 16;
      last = ts;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.offsetWidth * dpr));
      const h = Math.max(1, Math.round(canvas.offsetHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const now = Date.now();
      const still = motion.matches && !live.current.asked;
      const who = live.current;
      const playing = play.current;
      const effect = comingEffect(who.avatar, playing.how);
      const show = still ? null : playAt(who.avatar, playing.how, playing.arriveAt, now);
      const arriving = show !== null;
      if (playing.loop && !arriving && playing.arriveAt && effect !== "none") {
        if (!playing.doneAt) playing.doneAt = now;
        else if (now - playing.doneAt > AGAIN_MS) {
          playing.doneAt = 0;
          playing.arriveAt = now + 250;
        }
      }

      const move = jumpMoveFor(who.avatar);
      // The next of its moves, once the last is over.
      const doing = playing.move;
      const length = doing === "jump" ? moveMs(move) + 200 : doing ? MOVE_MS[doing] : 0;
      let ask: MomentTrigger | null = null;
      if (playing.moves.length > 0 && now - playing.moveAt > length) {
        const next = playing.moves[playing.at % playing.moves.length]!;
        if (playing.at >= playing.moves.length && !playing.loop) {
          playing.moves = NO_MOVES;
          playing.move = null;
        } else if (doing !== null && now - playing.moveAt < length + REST_MS) {
          // A breath between two.
        } else {
          playing.at++;
          playing.move = next;
          playing.moveAt = now;
          // What the last one left (a line still up, an emote) would answer in its place.
          playing.sayAt = 0;
          playing.emote = null;
          if (next === "jump") {
            playing.jumpAt = now;
            startJump(KEY, now, move);
          } else if (next === "talk") playing.sayAt = now - TYPING_MS;
          else if (MOMENT_ASKS.has(next)) ask = next as MomentTrigger;
          const act = EMOTE_FOR[next];
          if (act) {
            playing.emote = act;
            playing.emoteAt = now;
          }
        }
      }
      const showing = playing.move !== null && now - playing.moveAt < MOVE_MS[playing.move] ? playing.move : null;
      const hop = jumpNow(KEY, now, still);
      const jumping = playing.jumpAt > 0 && move !== HOP && now - playing.jumpAt < moveMs(move) + 300;

      const talking =
        who.focus === "talk" || (playing.sayAt > 0 && now - playing.sayAt < TYPING_MS + LINE_MS) ? "talk" : null;
      const want = arriving ? ARRIVING : jumping && !still ? JUMPING : FRAMES[talking ?? who.focus];
      camera.span = still ? want.span : approach(camera.span, want.span, jumping ? 0.07 : 0.16, dt / 1000);
      camera.cy = still ? want.cy : approach(camera.cy, want.cy, jumping ? 0.07 : 0.16, dt / 1000);
      // Never cut the pet off at the sides of a narrow box.
      const k = Math.min(h / camera.span, w / (camera.span * 0.82));

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(k, 0, 0, k, w / 2, h / 2 - camera.cy * k);

      const age = now - playing.emoteAt;
      const emote = playing.emote && age < EMOTE_MS ? playing.emote : null;
      const body = emote && !still ? emoteBody(emoteInfo(emote).motion, age, EMOTE_MS) : null;
      const input = animInput(0, 0, now, dt, still);
      input.walking =
        (who.walking || showing === "run" || (showing === "stop" && now - playing.moveAt < RUN_UP_MS)) && !still;
      input.gesture = emote ? gestureOf({ emote, glyph: "" }) : null;
      input.gestureMs = age;
      input.lift = body?.lift ?? 0;
      input.turn = body?.turn ?? 0;
      let rig = null;
      if (who.holding) {
        if (!still && now - usedAt > USE_EVERY_MS) {
          usedAt = now;
          replayItem(
            STAGE_ROOM,
            {
              kind: "item",
              item: who.holding,
              act: "use",
              seed: `s${uses++}`,
              sub: KEY,
              at: now,
              x: 0,
              y: 0,
              f: who.facing,
            },
            null,
            now,
          );
        }
        rig = itemFrame({
          sub: KEY,
          carry: who.holding,
          x: 0,
          y: 0,
          facing: who.facing,
          walking: input.walking,
          seed: SEED,
          now,
          reduced: still,
        });
        if (rig) poseItem(rig, input);
      }
      const anim = animateFigure(KEY, input, SEED);
      poseItemHead(rig, anim.pose);
      const mover = STAGE_PERSON;
      mover.person.avatar = who.avatar;
      mover.now = now;
      mover.walking = input.walking;
      const acted = stepAirborne({
        who: mover,
        x: 0,
        y: 0,
        facing: who.facing,
        busy: !hop,
        full: rig !== null || wornOf(who.avatar.extra)?.grip !== undefined,
        holding: rig !== null,
        reduced: still,
        lite: false,
        dt: dt / 1000,
        pose: anim.pose,
        base: null,
      });
      const up = anim.lift + (acted?.body.lift ?? 0);
      const heard = stageCue;
      heard.walking = input.walking;
      heard.facing = who.facing;
      heard.run = input.walking ? 1 : 0;
      heard.talk = talking ? 1 : 0;
      heard.wave = emote === "wave" || emote === "clap" || emote === "cheer" || emote === "salute" ? 1 : 0;
      heard.music = emote === "dance" ? 1 : 0;
      heard.rain = showing === "rain" ? 1 : 0;
      heard.dark = showing === "dark" ? 1 : 0;
      heard.sun = showing === "sun" ? 1 : 0;
      heard.ask = ask;
      const cue = stepCue(KEY, who.avatar, heard, now, dt, SEED, still);
      if (cue) drawScenery(ctx, cue, now, still, w / k / 2);
      const figure = () => {
        if (hop) drawJumpGround(ctx, hop, up, who.facing, false);
        else drawContactShadow(ctx, up);
        ctx.save();
        ctx.translate(0, -up);
        if (hop) liftJump(ctx, hop);
        ctx.rotate(anim.turn);
        if (rig?.back) drawHeldItem(ctx, rig, up);
        drawFigure(ctx, {
          avatar: who.avatar,
          photo: who.photo,
          facing: spinFacing(hop, who.facing),
          seated: false,
          walking: input.walking,
          now,
          reducedMotion: still,
          jump: hop,
          cue,
          keepHeld: hop !== null && !rig,
          font,
          photos: photoCache,
          seed: SEED,
          mood: acted?.body.mood ?? emoteMood(emote),
          pose: anim.pose,
        });
        if (rig && !rig.back) drawHeldItem(ctx, rig, up);
        ctx.restore();
      };
      if (show === "gone") return;
      if (show && effect !== "none") drawArriving(ctx, effect, show.p, origin, origin, figure);
      else figure();
      if (emote) {
        ctx.save();
        ctx.globalAlpha = still ? 1 : 1 - Math.max(0, age / EMOTE_MS - 0.7) / 0.3;
        ctx.font = `${15 * (still ? 1 : Math.min(1, 0.6 + age / 200))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(emoteInfo(emote).glyph, R * 1.25, -R * 2.1 - (still ? 0 : (age / EMOTE_MS) * 8));
        ctx.restore();
      } else if (talking && !arriving) {
        // The bubble stays up on the Talk page; elsewhere it says its line once.
        const typing = playing.sayAt > 0 && now - playing.sayAt < TYPING_MS && !still;
        scene.width = w / k;
        scene.font = font;
        scene.now = now;
        scene.reducedMotion = still;
        // Bubbles keep to the scene's edges, so theirs starts at 0.
        ctx.save();
        ctx.translate(-scene.width / 2, 0);
        drawChatBubble(
          ctx,
          scene,
          who.avatar.chat_bubble,
          who.avatar.color,
          typing ? null : LINE,
          scene.width / 2,
          -R * 2.15,
        );
        ctx.restore();
      }
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", start);
    start();
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", start);
      stopFont();
      forgetFigureAnim(KEY);
      stopJump(KEY);
      forgetCue(KEY);
    };
  }, []);

  const drag = useRef<number | null>(null);
  return (
    <div className="absolute inset-0">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Preview of your character"
        className="absolute inset-x-0 top-0 w-full origin-top cursor-grab touch-none"
        style={{ height: "var(--stage-open, 100%)", transform: "scale(var(--stage-k, 1))" }}
        onPointerDown={(event) => {
          drag.current = event.clientX;
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (drag.current === null || Math.abs(event.clientX - drag.current) < DRAG_TURN) return;
          turn(event.clientX > drag.current ? 1 : -1);
          drag.current = event.clientX;
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      <StageNote note={note} />
      {!bare && (
        <>
          <Side at="left">
            <StageButton label="Turn left" onClick={() => turn(-1)}>
              <RotateCw aria-hidden />
            </StageButton>
            <StageButton label="Walk" pressed={walking} onClick={() => setWalking(!walking)}>
              <Footprints aria-hidden />
            </StageButton>
            <StageButton label="Jump" onClick={jump}>
              <ArrowUpFromLine aria-hidden />
            </StageButton>
          </Side>
          <Side at="right">
            <StageButton label="Turn right" onClick={() => turn(1)}>
              <RotateCcw aria-hidden />
            </StageButton>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className={stageButton} aria-label="Try an emote">
                  <Smile aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" data-lobby-app className="max-h-[60dvh] min-w-44 overflow-y-auto">
                <DropdownMenuItem className="min-h-11" onSelect={say}>
                  Say something
                </DropdownMenuItem>
                {COMINGS.map(
                  ([how, label]) =>
                    comingEffect(avatar, how) !== "none" && (
                      <DropdownMenuItem key={how} className="min-h-11" onSelect={() => arrive(how)}>
                        {label}
                      </DropdownMenuItem>
                    ),
                )}
                {MOVE_FIELDS.flatMap((field) =>
                  triggersOf(field, String(avatar[field])).map((trigger) => ({ field, trigger })),
                )
                  .filter(({ trigger }, i, all) => all.findIndex((one) => one.trigger === trigger) === i)
                  .map(({ trigger }) => (
                    <DropdownMenuItem key={trigger} className="min-h-11" onSelect={() => show([trigger])}>
                      {TRIGGER_WORDS[trigger]}
                    </DropdownMenuItem>
                  ))}
                {EMOTES.map((id) => (
                  <DropdownMenuItem
                    key={id}
                    className="min-h-11"
                    onSelect={() => {
                      play.current.emote = id;
                      play.current.emoteAt = Date.now();
                    }}
                  >
                    <span aria-hidden>{emoteInfo(id).glyph}</span> {emoteInfo(id).label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </Side>
          {/* Where these two are picked, they are one tap away. */}
          {focus === "talk" && (
            <div className="absolute inset-x-12 bottom-1 flex justify-center gap-1.5">
              <Button variant="secondary" className="h-9 bg-surface-1/85 px-3 pointer-coarse:h-11" onClick={say}>
                Say it
              </Button>
              <Button
                variant="secondary"
                className="h-9 bg-surface-1/85 px-3 pointer-coarse:h-11"
                disabled={COMINGS.every(([how]) => comingEffect(avatar, how) === "none")}
                onClick={() => arrive(play.current.how)}
              >
                Replay
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const stageButton =
  "size-10 rounded-full bg-surface-1/85 aria-pressed:bg-accent-primary aria-pressed:text-on-color pointer-coarse:size-11";

function Side({ at, children }: { at: "left" | "right"; children: React.ReactNode }) {
  return (
    <div
      className={cn("absolute inset-y-0 flex flex-col justify-center gap-1", at === "left" ? "left-1.5" : "right-1.5")}
    >
      {children}
    </div>
  );
}

function StageButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        size="icon"
        className={stageButton}
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
      >
        {children}
      </Button>
    </Hint>
  );
}

/** The word over a preview: "Preview", "Your saved look". */
export function StageNote({ note }: { note: string | null }) {
  return note ? (
    <p
      data-stage-note
      className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-2.5 py-0.5 text-12 font-medium whitespace-nowrap text-white"
    >
      {note}
    </p>
  ) : null;
}
