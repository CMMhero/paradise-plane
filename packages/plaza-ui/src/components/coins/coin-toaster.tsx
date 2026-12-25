import { jakartaDay, LOBBY_COIN_MINUTES, LOGIN_CARD_DAYS, type VisitState } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { useEffect, useState, type ReactNode } from "react";
import { ITEM_PACKS_KEY, postVisit } from "../../lib/packs-api";
import { TOAST_ROOT_CLASS, ToastStackViewport } from "../ui/toast-stack";
import { CoinArt } from "./coin";
import { nextVisitText, VisitDots } from "./visit-dots";

/** While somebody uses Plaza, how often it asks again: for lobby coins, and for a new day. */
export const VISIT_CHECK_MS = 5 * 60_000;

/** Whether to ask now: on a new Jakarta day at once, otherwise once per `VISIT_CHECK_MS`. */
export const visitDue = (asked: { day: string; at: number } | null, now: number): boolean =>
  asked === null || asked.day !== jakartaDay(new Date(now)) || now - asked.at >= VISIT_CHECK_MS;

/** Lobby coins earned since the last look. The first look of a day only sets the mark. */
export const newLobbyCoins = (seen: VisitState | null, visit: VisitState): number =>
  seen && seen.day === visit.day ? Math.max(0, visit.lobby_coins - seen.lobby_coins) : 0;

// Kept across remounts (the frame mounts again on every page), so nothing is announced twice.
let asked: { day: string; at: number } | null = null;
let seen: VisitState | null = null;

type Shown = { id: number; title: string; text: string; extra?: ReactNode };

// An answer can arrive while one page's frame is gone and the next is not there yet: it waits for the next one.
let shownCount = 0;
let waiting: Shown[] = [];
let deliver: (() => void) | null = null;
const announce = (item: Omit<Shown, "id">) => {
  shownCount += 1;
  waiting.push({ id: shownCount, ...item });
  deliver?.();
};

const plus = (coins: number) => `+${coins} ${coins === 1 ? "coin" : "coins"}`;

/**
 * Puts the day's visit on the card and says what it paid, and says when time in the lobby made a coin. It only
 * asks after somebody does something, so a tab left open overnight does not collect a visit.
 */
export function CoinToaster() {
  const queries = useQueryClient();
  const [queue, setQueue] = useState<Shown[]>([]);

  useEffect(() => {
    const take = () => {
      const items = waiting;
      waiting = [];
      if (items.length > 0) setQueue((current) => [...current, ...items]);
    };
    deliver = take;
    take();
    const check = async () => {
      const now = Date.now();
      if (document.visibilityState === "hidden" || !visitDue(asked, now)) return;
      // Marked before the answer, so a burst of key presses asks once and a failure waits for the next round.
      asked = { day: jakartaDay(new Date(now)), at: now };
      const answer = await postVisit().catch(() => null);
      if (!answer) return;
      const { created, visit } = answer;
      const lobby = newLobbyCoins(seen, visit);
      seen = visit;
      if (created || lobby > 0) void queries.invalidateQueries({ queryKey: ITEM_PACKS_KEY });
      if (created)
        announce({
          title: visit.coins > 0 ? plus(visit.coins) : "Visit stamped",
          text:
            visit.coins > 0
              ? `Daily visit, day ${visit.stamp} of ${LOGIN_CARD_DAYS}`
              : `Day ${visit.stamp} of ${LOGIN_CARD_DAYS}. ${nextVisitText(visit)}`,
          extra: <VisitDots visit={visit} fresh />,
        });
      if (lobby > 0)
        announce({
          title: plus(lobby),
          text: `For ${visit.lobby_coins * (visit.rules?.lobbyMinutes ?? LOBBY_COIN_MINUTES)} active minutes in the lobby today`,
        });
    };
    const onUse = () => void check();
    onUse();
    window.addEventListener("pointerdown", onUse, { capture: true, passive: true });
    window.addEventListener("keydown", onUse, { capture: true, passive: true });
    return () => {
      if (deliver === take) deliver = null;
      window.removeEventListener("pointerdown", onUse, { capture: true });
      window.removeEventListener("keydown", onUse, { capture: true });
    };
  }, [queries]);

  return (
    <Toast.Provider swipeDirection="right" duration={6000}>
      {queue.map((item) => (
        <Toast.Root
          key={item.id}
          onOpenChange={(open) => {
            if (!open) setQueue((current) => current.filter((other) => other.id !== item.id));
          }}
          className={TOAST_ROOT_CLASS}
          data-testid="coin-toast"
        >
          <CoinArt className="size-9 pointer-coarse:size-8" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Toast.Title className="text-14 font-semibold tabular-nums">{item.title}</Toast.Title>
            <Toast.Description className="text-13 text-secondary">{item.text}</Toast.Description>
            {item.extra}
          </div>
        </Toast.Root>
      ))}
      <ToastStackViewport order={5} />
    </Toast.Provider>
  );
}
