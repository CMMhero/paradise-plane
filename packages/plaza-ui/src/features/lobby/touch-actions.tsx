import { ArrowDownToLine, ChevronsUp, Hand } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useInteractTargets, type InteractStore } from "./interact-store";
import { glyphArt, type InteractTarget } from "./interact-targets";
import { TargetGlyph } from "./target-glyph";
import type { LobbyEmote } from "@plaza/contracts";
import { EmoteWheel } from "./emote-wheel";
import { HoldButton } from "./hold-button";
import { holdChoices } from "./interact-choices";
import type { ActionsLayout, StageSize } from "./touch-layout";

type ButtonProps = {
  label: string;
  size: number;
  style: CSSProperties;
  onPress: () => void;
  /** Act on touching it, not on letting go: a jump. Never for something that opens a panel under the finger. */
  instant?: boolean;
  children: ReactNode;
};

/**
 * One round game button. Works on pointer events, not clicks: with the other thumb on the stick a
 * browser sends no click for this finger. A click without a pointer (a screen reader) still presses it.
 */
function GameButton({ label, size, style, onPress, instant, children }: ButtonProps) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      className={cn(
        "pointer-events-auto absolute flex touch-none flex-col items-center justify-center gap-0.5 rounded-full select-none",
        "shadow-raised-100 transition-transform duration-75 active:scale-90 motion-reduce:transition-none",
        "bg-surface-1/75 text-primary",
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
  stage: StageSize;
  store: InteractStore;
  onActivate: (target: InteractTarget, choice?: string) => void;
  /** Opens someone's card, from "More with ..." in the bubble. */
  onPerson: (sub: string, name: string) => void;
  onJump: () => void;
  /** The full emote picker (a tap on Emote, or "More" on its wheel). */
  onEmote: () => void;
  /** Hold Emote and pick from the wheel of favourites. */
  favourites: readonly LobbyEmote[];
  emotesDisabled: boolean;
  onPlayEmote: (emote: LobbyEmote) => void;
  /** On someone's back, or with someone on yours: the main button ends it. */
  ride: { riding: boolean; name: string } | null;
  onEndRide: () => void;
};

/**
 * The touch controls under the right thumb: one big button that says what it does here (Sit, Open,
 * Join train) and goes quiet when nothing is in reach, with Jump and Emote in an arc round it. Held,
 * it opens everything else there is to do (hold-button.tsx); Emote held opens a wheel of favourites (emote-wheel.tsx). The thing it acts on has its edge lit in
 * the room, so nothing has to float over it.
 */
export function TouchActions({
  layout,
  stage,
  store,
  onActivate,
  onPerson,
  onJump,
  onEmote,
  favourites,
  emotesDisabled,
  onPlayEmote,
  ride,
  onEndRide,
}: Props) {
  const { targets, selectedId } = useInteractTargets(store);
  const target = targets.find((one) => one.id === selectedId) ?? null;
  const { main, side } = layout;
  const icon = side * 0.46;
  const endLabel = ride ? (ride.riding ? "Hop off" : `Put ${ride.name} down`) : "";
  return (
    <div
      role="group"
      aria-label="Actions"
      data-lobby-actions
      className="pointer-events-none absolute z-10"
      style={{ width: layout.width, height: layout.height, right: layout.css.right, bottom: layout.css.bottom }}
    >
      <HoldButton
        main={ride !== null || target !== null}
        dim={!ride && target === null}
        label={ride ? endLabel : (target?.label ?? "Nothing in reach")}
        layout={layout}
        stage={stage}
        count={ride?.riding ? 1 : targets.length + (ride ? 1 : 0)}
        onTap={() => {
          if (ride) return onEndRide();
          // The latest, not this render's: the room may have moved on under the finger.
          const now = store.selected();
          if (now) onActivate(now);
        }}
        choicesNow={() => {
          const latest = store.latest();
          return holdChoices({
            // On a back there is only getting off it: your feet are not on the floor.
            targets: ride?.riding ? [] : latest.targets,
            selectedId: latest.selectedId,
            pos: store.view()?.self ?? null,
            onActivate,
            onPerson,
            first: ride ? [{ id: "ride", label: endLabel, emoji: "🎒", run: onEndRide }] : [],
          });
        }}
      >
        {ride ? (
          <>
            <ArrowDownToLine aria-hidden style={{ width: main * 0.34, height: main * 0.34 }} />
            <span className="text-10 leading-none font-semibold">{ride.riding ? "Hop off" : "Put down"}</span>
          </>
        ) : target ? (
          <>
            <TargetGlyph emoji={target.emoji} art={glyphArt(target)} size={main * 0.34} />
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
      </HoldButton>
      <GameButton instant label="Jump" size={side} style={{ right: main + 6, bottom: 0 }} onPress={onJump}>
        <ChevronsUp aria-hidden style={{ width: icon, height: icon }} />
      </GameButton>
      <EmoteWheel
        size={side}
        style={{ right: 0, bottom: main + 6 }}
        disabled={emotesDisabled}
        favourites={favourites}
        onPlay={onPlayEmote}
        onMore={onEmote}
      />
    </div>
  );
}
