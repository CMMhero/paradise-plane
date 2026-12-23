import { ArrowDownToLine, ChevronsUp, Hand, Repeat2, Smile } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useInteractTargets, type InteractStore } from "./interact-store";
import type { InteractTarget } from "./interact-targets";
import type { ActionsLayout } from "./touch-layout";

type ButtonProps = {
  label: string;
  size: number;
  style: CSSProperties;
  onPress: () => void;
  /** Act on touching it, not on letting go: a jump. Never for something that opens a panel under the finger. */
  instant?: boolean;
  main?: boolean;
  dim?: boolean;
  children: ReactNode;
};

/**
 * One round game button. Works on pointer events, not clicks: with the other thumb on the stick a
 * browser sends no click for this finger. A click without a pointer (a screen reader) still presses it.
 */
function GameButton({ label, size, style, onPress, instant, main, dim, children }: ButtonProps) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      className={cn(
        "pointer-events-auto absolute flex touch-none flex-col items-center justify-center gap-0.5 rounded-full select-none",
        "shadow-raised-100 transition-transform duration-75 active:scale-90 motion-reduce:transition-none",
        main ? "bg-accent-primary/90 text-on-color" : "bg-surface-1/75 text-primary",
        dim && "opacity-50",
      )}
      style={{ width: size, height: size, ...style }}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        // The room keeps the keys and focus.
        event.preventDefault();
        if (instant) onPress();
      }}
      onPointerUp={(event) => {
        if (instant) return;
        // Slid off it before letting go: a change of mind.
        const box = event.currentTarget.getBoundingClientRect();
        const inside =
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom;
        if (inside) onPress();
      }}
      onClick={(event) => {
        if (event.detail === 0) onPress();
      }}
    >
      {children}
    </button>
  );
}

type Props = {
  layout: ActionsLayout;
  store: InteractStore;
  onActivate: (target: InteractTarget) => void;
  onNext: () => void;
  onJump: () => void;
  onEmote: () => void;
  /** On someone's back, or with someone on yours: the main button ends it. */
  ride: { riding: boolean } | null;
  onEndRide: () => void;
};

/**
 * The touch controls under the right thumb: one big button that says what it does here (Sit, Open,
 * Wave) and goes quiet when nothing is in reach, with Jump, Emote and Next in an arc round it. The
 * thing it acts on has its edge lit in the room, so nothing has to float over it.
 */
export function TouchActions({ layout, store, onActivate, onNext, onJump, onEmote, ride, onEndRide }: Props) {
  const { targets, selectedId } = useInteractTargets(store);
  const target = targets.find((one) => one.id === selectedId) ?? null;
  const { main, side } = layout;
  const small = Math.max(40, side - 10);
  const icon = side * 0.46;
  return (
    <div
      role="group"
      aria-label="Actions"
      data-lobby-actions
      className="pointer-events-none absolute z-10"
      style={{ width: layout.width, height: layout.height, right: layout.css.right, bottom: layout.css.bottom }}
    >
      {ride ? (
        <GameButton
          main
          label={ride.riding ? "Hop off" : "Put them down"}
          size={main}
          style={{ right: 0, bottom: 0 }}
          onPress={onEndRide}
        >
          <ArrowDownToLine aria-hidden style={{ width: main * 0.34, height: main * 0.34 }} />
          <span className="text-10 leading-none font-semibold">{ride.riding ? "Hop off" : "Put down"}</span>
        </GameButton>
      ) : (
        <GameButton
          main={target !== null}
          dim={target === null}
          label={target?.label ?? "Nothing in reach"}
          size={main}
          style={{ right: 0, bottom: 0 }}
          onPress={() => {
            // The latest, not this render's: the room may have moved on under the finger.
            const now = store.selected();
            if (now) onActivate(now);
          }}
        >
          {target ? (
            <>
              <span aria-hidden className="leading-none" style={{ fontSize: main * 0.34 }}>
                {target.emoji}
              </span>
              <span
                className="line-clamp-2 px-1.5 text-center text-10 leading-tight font-semibold"
                style={{ maxWidth: main }}
              >
                {target.verb}
              </span>
            </>
          ) : (
            <Hand aria-hidden style={{ width: main * 0.36, height: main * 0.36 }} />
          )}
        </GameButton>
      )}
      <GameButton instant label="Jump" size={side} style={{ right: main + 6, bottom: 0 }} onPress={onJump}>
        <ChevronsUp aria-hidden style={{ width: icon, height: icon }} />
      </GameButton>
      <GameButton label="Emote" size={side} style={{ right: 0, bottom: main + 6 }} onPress={onEmote}>
        <Smile aria-hidden style={{ width: icon, height: icon }} />
      </GameButton>
      {!ride && targets.length > 1 && (
        <GameButton
          label={`Next of ${targets.length} things in reach`}
          size={small}
          style={{ right: main * 0.86, bottom: main * 0.86 }}
          onPress={onNext}
        >
          <Repeat2 aria-hidden style={{ width: small * 0.46, height: small * 0.46 }} />
        </GameButton>
      )}
    </div>
  );
}
