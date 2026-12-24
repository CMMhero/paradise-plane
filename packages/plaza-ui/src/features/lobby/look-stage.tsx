import { AVATAR_RADIUS, type LobbyAvatar, type LobbyEmote, type LobbyFacing } from "@plaza/contracts";
import { Footprints, RotateCcw, RotateCw, Smile } from "lucide-react";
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
import { arrivalMs, arrivalPhase, drawArriving } from "./arrival-fx";
import { drawChatBubble, type BubbleScene } from "./bubble-styles";
import { emoteBody, emoteInfo, gestureOf } from "./emotes";
import { animateFigure, animInput, forgetFigureAnim } from "./figure-anim";
import { drawContactShadow, drawFigure, emoteMood } from "./figure-draw";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import { EMOTE_MS } from "./lobby-state";
import { photoCache } from "./photo-cache";
import { approach } from "./procedural";

const R = AVATAR_RADIUS;

/** What the preview comes close to: the whole figure, the face, or room for a bubble over the head. */
export type StageFocus = "all" | "head" | "talk";
type Framing = { span: number; cy: number };
const FRAMES: Record<StageFocus, Framing> = {
  all: { span: R * 4.7, cy: -R * 0.78 },
  head: { span: R * 3.1, cy: -R * 1.25 },
  talk: { span: R * 7.6, cy: -R * 0.6 },
};
/** Fireworks and beams go high: the view steps back while they play. */
const ARRIVING: Framing = { span: R * 10.4, cy: -R * 1.6 };

const SIDES: readonly LobbyFacing[] = ["down", "right", "up", "left"];
const EMOTES: readonly LobbyEmote[] = ["wave", "cheer", "dance", "clap", "laugh", "thinking", "salute", "sleepy"];
/** A person of its own for the preview's animation, never a real one. */
const KEY = "look-stage";
const SEED = 424_247;
const TYPING_MS = 1_100;
const LINE_MS = 5_200;
const LINE = "Lunch at 12?";
/** Dragged this far across the preview, the figure turns a side. */
const DRAG_TURN = 44;

type Props = {
  avatar: LobbyAvatar;
  initials: string;
  photo: string | null;
  focus: StageFocus;
  /** A word over the preview: "Saved look", "Trying on". */
  note: string | null;
};

/**
 * The look editor's live preview, drawn as the room draws you: it breathes, turns, walks, plays
 * emotes, talks in the picked bubble and arrives with the picked effect. Fills its box; with
 * `--stage-open` and `--stage-k` set the picture keeps that height and scales, so a box that shrinks
 * while you scroll never repaints it. A drag across it turns the figure.
 */
export function LookStage({ avatar, initials, photo, focus, note }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [side, setSide] = useState(0);
  const [walking, setWalking] = useState(false);
  const live = useRef({ avatar, initials, photo, focus, facing: SIDES[0]!, walking });
  useLayoutEffect(() => {
    live.current = { avatar, initials, photo, focus, facing: SIDES[side]!, walking };
  });
  /** What plays now, by when it began (ms, 0 for nothing). */
  const play = useRef({ emote: null as LobbyEmote | null, emoteAt: 0, sayAt: 0, arriveAt: 0 });
  const turn = (step: number) => setSide((now) => (now + step + SIDES.length) % SIDES.length);
  const say = () => {
    play.current.sayAt = Date.now();
  };
  const arrive = () => {
    play.current.arriveAt = Date.now() + 250;
    play.current.sayAt = 0;
  };

  // A new bubble or effect shows itself.
  const { chat_bubble: bubble, arrival } = avatar;
  const was = useRef({ bubble, arrival });
  useEffect(() => {
    if (was.current.arrival !== arrival && arrival !== "none") arrive();
    else if (was.current.bubble !== bubble) play.current.sayAt = Date.now() - TYPING_MS;
    was.current = { bubble, arrival };
  }, [bubble, arrival]);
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
      const still = motion.matches;
      const who = live.current;
      const playing = play.current;
      const effect = who.avatar.arrival;
      const run = { at: playing.arriveAt };
      const phase = playing.arriveAt ? arrivalPhase(run, effect, now, still) : null;
      const waiting = !still && effect !== "none" && playing.arriveAt > now;
      const arriving = waiting || phase !== null;

      const talking =
        who.focus === "talk" || (playing.sayAt > 0 && now - playing.sayAt < TYPING_MS + LINE_MS) ? "talk" : null;
      const want = arriving ? ARRIVING : FRAMES[talking ?? who.focus];
      camera.span = still ? want.span : approach(camera.span, want.span, 0.16, dt / 1000);
      camera.cy = still ? want.cy : approach(camera.cy, want.cy, 0.16, dt / 1000);
      // Never cut the pet off at the sides of a narrow box.
      const k = Math.min(h / camera.span, w / (camera.span * 0.82));

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(k, 0, 0, k, w / 2, h / 2 - camera.cy * k);

      const age = now - playing.emoteAt;
      const emote = playing.emote && age < EMOTE_MS ? playing.emote : null;
      const body = emote && !still ? emoteBody(emoteInfo(emote).motion, age, EMOTE_MS) : null;
      const input = animInput(0, 0, now, dt, still);
      input.walking = who.walking && !still;
      input.gesture = emote ? gestureOf({ emote, glyph: "" }) : null;
      input.gestureMs = age;
      input.lift = body?.lift ?? 0;
      input.turn = body?.turn ?? 0;
      const anim = animateFigure(KEY, input, SEED);
      const figure = () => {
        drawContactShadow(ctx, anim.lift);
        ctx.save();
        ctx.translate(0, -anim.lift);
        ctx.rotate(anim.turn);
        drawFigure(ctx, {
          avatar: who.avatar,
          initials: who.initials,
          photo: who.photo,
          facing: who.facing,
          seated: false,
          walking: input.walking,
          now,
          reducedMotion: still,
          font,
          photos: photoCache,
          seed: SEED,
          mood: emoteMood(emote),
          pose: anim.pose,
        });
        ctx.restore();
      };
      if (waiting) return;
      if (phase !== null && effect !== "none") drawArriving(ctx, effect, phase, origin, origin, figure);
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
      {note && (
        <p className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-2.5 py-0.5 text-12 font-medium whitespace-nowrap text-white">
          {note}
        </p>
      )}
      <Side at="left">
        <StageButton label="Turn left" onClick={() => turn(-1)}>
          <RotateCw aria-hidden />
        </StageButton>
        <StageButton label="Walk" pressed={walking} onClick={() => setWalking(!walking)}>
          <Footprints aria-hidden />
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
              <span aria-hidden>💬</span> Say something
            </DropdownMenuItem>
            {arrival !== "none" && (
              <DropdownMenuItem className="min-h-11" onSelect={arrive}>
                <span aria-hidden>🎬</span> Play the arrival
              </DropdownMenuItem>
            )}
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
            disabled={arrivalMs(arrival) === 0}
            onClick={arrive}
          >
            Replay arrival
          </Button>
        </div>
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
