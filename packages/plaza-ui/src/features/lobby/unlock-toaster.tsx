import { partsOpenedAt } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { TOAST_ROOT_CLASS, ToastStackViewport } from "../../components/ui/toast-stack";
import { useEffect, useRef, useState } from "react";
import { ItemPreview } from "../../pages/collection/item-preview";
import { partLabel } from "./avatar-parts";
import { rulesJustChanged } from "../../lib/rules-changed";
import { fetchLobbyMe } from "./lobby-api";
import { LOBBY_ME_KEY } from "./use-lobby";

/** The highest level this browser has already announced. */
export const UNLOCK_SEEN_KEY = "plaza.unlock-level";

/** Names shown in one toast before "and N more". */
const SHOWN_NAMES = 3;

/**
 * The toast text for going from level `from` to `to`, or null when no look part opened on the way.
 * Only level openings count: a season or badge item is not "new" because of a level.
 */
export function unlockToastText(from: number, to: number): string | null {
  if (to <= from) return null;
  const opened: string[] = [];
  for (let level = from + 1; level <= to; level++) {
    for (const { field, value } of partsOpenedAt(level)) opened.push(partLabel(field, value));
  }
  if (opened.length === 0) return null;
  const names = opened.slice(0, SHOWN_NAMES).join(", ");
  const more = opened.length - SHOWN_NAMES;
  return more > 0 ? `${names} and ${more} more` : names;
}

const readSeen = (): number | null => {
  try {
    const raw = window.localStorage.getItem(UNLOCK_SEEN_KEY);
    const value = raw === null ? null : Number(raw);
    return value !== null && Number.isInteger(value) && value >= 1 ? value : null;
  } catch {
    return null;
  }
};

const writeSeen = (level: number) => {
  try {
    window.localStorage.setItem(UNLOCK_SEEN_KEY, String(level));
  } catch {
    // Storage off: the in-memory mark still stops a repeat in this tab.
  }
};

type Shown = { level: number; text: string; look: string | null };

/** The first part that opened on the way, as `<field>:<value>`: the toast shows it on your own figure. */
export function firstUnlock(from: number, to: number): string | null {
  for (let level = from + 1; level <= to; level++)
    for (const { field, value } of partsOpenedAt(level)) return `${field}:${value}`;
  return null;
}

/**
 * "New look unlocked: Crown hat" when the Plaza level rises past a level that opens look parts.
 * Shares the lobby `me` query (refetched every five minutes; levels move slowly). The first level
 * a browser sees is only remembered, never announced, so nobody gets a pile of toasts on day one.
 * The mark is the highest level announced, so losing and regaining a level does not repeat it.
 */
export function UnlockToaster() {
  const query = useQuery({ queryKey: LOBBY_ME_KEY, queryFn: fetchLobbyMe, refetchInterval: 5 * 60_000 });
  const level = query.data?.unlocks?.level;
  const since = query.data?.unlocks?.rules_since;
  const seen = useRef<number | null>(null);
  const [toasts, setToasts] = useState<Shown[]>([]);

  useEffect(() => {
    if (level === undefined) return;
    const quiet = rulesJustChanged(since, "plaza.unlock-rules");
    seen.current ??= readSeen();
    const before = seen.current;
    if (before !== null && level <= before) return;
    seen.current = level;
    writeSeen(level);
    if (before === null || quiet) return;
    const text = unlockToastText(before, level);
    if (text) setToasts((current) => [...current, { level, text, look: firstUnlock(before, level) }]);
  }, [level, since]);

  return (
    <Toast.Provider swipeDirection="right" duration={9000}>
      {toasts.map((toast) => (
        <Toast.Root
          key={toast.level}
          onOpenChange={(open) => {
            if (!open) setToasts((current) => current.filter((item) => item.level !== toast.level));
          }}
          className={TOAST_ROOT_CLASS}
        >
          <span
            className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent-primary/10 pointer-coarse:size-10"
            aria-hidden
          >
            {toast.look && (
              <ItemPreview subject={{ kind: "look", id: toast.look }} name="" className="h-full bg-transparent p-0" />
            )}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Toast.Title className="text-14 font-semibold">New look unlocked</Toast.Title>
            <Toast.Description className="text-14 text-secondary pointer-coarse:line-clamp-1 pointer-coarse:text-13">
              Level {toast.level}: {toast.text}
            </Toast.Description>
          </div>
        </Toast.Root>
      ))}
      <ToastStackViewport order={4} />
    </Toast.Provider>
  );
}
