import type { PackKind } from "@plaza/contracts";
import { Toast } from "radix-ui";
import { TOAST_ROOT_CLASS, ToastStackViewport } from "../ui/toast-stack";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useCardsMe, type CardsMe } from "../../lib/cards-api";
import { PackMini } from "../../pages/collection/pack-face";
import { usePlazaLocation } from "../../plaza-context";
import { Button } from "../ui/button";

type Pack = CardsMe["packs"][number];

const STORED = "plaza.cards-pack-ids-seen";

const read = (): string[] | null => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORED) ?? "null");
    return Array.isArray(value) ? value.map(String) : null;
  } catch {
    return null;
  }
};
const write = (ids: readonly string[]) => {
  try {
    localStorage.setItem(STORED, JSON.stringify(ids));
  } catch {
    /* private mode: the toast still shows once per page load */
  }
};

/** The packs that arrived since the last look. The first look (`seen === null`) only sets the mark. */
export const newPacks = <P extends Pick<Pack, "id">>(seen: readonly string[] | null, packs: readonly P[]): P[] =>
  seen === null ? [] : packs.filter((pack) => !seen.includes(pack.id));

/** An older server sends no source: a level-up pack. */
const isLevelPack = ({ source }: Pick<Pack, "source">) =>
  source === null || source === "level" || source === "premium_level";

/** What the toast says about packs that just arrived: where they came from, "Level up!" only for a level. */
export function packToastTitle(gained: readonly Pick<Pack, "source">[]): string {
  const got = gained.length === 1 ? "You got a pack" : `You got ${gained.length} packs`;
  if (gained.some(isLevelPack)) return `Level up! ${got}`;
  const sources = new Set(gained.map((pack) => pack.source));
  if (sources.size > 1) return got;
  if (sources.has("daily")) return "Daily pack claimed";
  if (sources.has("season")) return `Season reward! ${got}`;
  if (sources.has("admin") || sources.has("gift")) return `A gift! ${got}`;
  return got;
}

/**
 * Says so when the viewer has unopened packs they have not seen, and where those came from. It shares
 * the `["cards","me"]` query (polled every minute and on focus). Packs are told apart by id, so opening
 * some never hides or repeats a gain. Mount once at the root of Plaza.
 */
export function PackToaster() {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  const seen = useRef<string[] | null>(read());
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<PackKind | null>(null);

  const packs = me.data?.packs;
  const count = packs?.length;
  useEffect(() => {
    if (!packs) return;
    const gained = newPacks(seen.current, packs);
    seen.current = packs.map((pack) => pack.id);
    write(seen.current);
    if (gained.length === 0) return;
    setTitle(packToastTitle(gained));
    setKind(gained[0]!.kind);
    setOpen(true);
  }, [packs]);

  return (
    <Toast.Provider swipeDirection="right" duration={10_000}>
      <Toast.Root open={open} onOpenChange={setOpen} className={TOAST_ROOT_CLASS}>
        {kind && <PackMini kind={kind} className="w-7!" />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Toast.Title className="text-14 font-semibold text-accent-primary">{title}</Toast.Title>
          <Toast.Description className="text-14 text-secondary">
            {count === 1 ? "1 pack is waiting." : `${count ?? 0} packs are waiting.`}
          </Toast.Description>
        </div>
        <Toast.Action altText="Open the pack" asChild>
          <Button asChild size="sm">
            <Link to={href("/collection/open")} onClick={() => setOpen(false)}>
              Open it
            </Link>
          </Button>
        </Toast.Action>
      </Toast.Root>
      <ToastStackViewport order={1} />
    </Toast.Provider>
  );
}
