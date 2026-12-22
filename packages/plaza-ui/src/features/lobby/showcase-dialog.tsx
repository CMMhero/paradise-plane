import { SHOWCASE_MAX, type ShowcaseItem, type ShowcaseKind, type ShowcaseRef } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { cn } from "../../lib/utils";
import { ApiError } from "../common/http";
import { useSaveShowcase, useShowcase, useShowcaseCandidates } from "./showcase-api";
import { toneColour } from "./showcase-draw";

/** Pick keys: kind and ref in one string, stable across the lists. */
export const pickKey = (item: Pick<ShowcaseRef, "kind" | "ref">): string => `${item.kind}\u0000${item.ref}`;
const refOf = (key: string): ShowcaseRef => {
  const [kind, ref] = key.split("\u0000") as [ShowcaseKind, string];
  return { kind, ref };
};

/** Adds or removes `key`; a fourth pick is ignored (the caller shows the limit). */
export function togglePick(picked: readonly string[], key: string, max = SHOWCASE_MAX): string[] {
  if (picked.includes(key)) return picked.filter((k) => k !== key);
  return picked.length >= max ? [...picked] : [...picked, key];
}

const GROUPS: { kind: ShowcaseKind; title: string }[] = [
  { kind: "card", title: "Cards" },
  { kind: "trophy", title: "Trophies" },
  { kind: "badge", title: "Badges" },
  { kind: "achievement", title: "Achievements" },
  { kind: "look", title: "Look parts" },
  { kind: "border", title: "Avatar borders" },
  { kind: "name_style", title: "Name styles" },
  { kind: "card_style", title: "Card styles" },
  { kind: "background", title: "Backgrounds" },
  { kind: "cover", title: "Book covers" },
];

/** The candidates in their groups, empty groups left out. */
export function groupCandidates(candidates: readonly ShowcaseItem[]) {
  return GROUPS.map((group) => ({ ...group, items: candidates.filter((item) => item.kind === group.kind) })).filter(
    (group) => group.items.length > 0,
  );
}

/** What to tell the person when saving failed. */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409 || error.code === "not_owned") return "One of those is no longer yours. Pick again.";
    if (error.status === 429) return "Too many changes. Wait a moment and try again.";
  }
  return "That did not save. Try again.";
}

function Chip({ item, className }: { item: ShowcaseItem; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-9 shrink-0 place-items-center rounded-full text-18", className)}
      style={{ boxShadow: `inset 0 0 0 2px ${toneColour(item.tone)}`, background: "rgba(24,26,34,0.08)" }}
    >
      {item.kind === "card" ? "🃏" : item.emoji || "★"}
    </span>
  );
}

function Choose({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const mine = useShowcase();
  const candidates = useShowcaseCandidates(open);
  const save = useSaveShowcase();
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  // Each time it opens, start from what is pinned now.
  const current = mine.data?.items;
  useEffect(() => {
    if (!open) return;
    setPicked((current ?? []).map(pickKey));
    setMessage(null);
    save.reset();
    // Only on open: later refetches must not undo a pick in progress.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const list = candidates.data?.candidates ?? [];
  const groups = groupCandidates(list);
  const owned = new Set(list.map(pickKey));
  // A pin the person no longer owns drops out of the picks (the server would refuse it).
  const valid = picked.filter((key) => owned.has(key) || candidates.data === undefined);
  const full = valid.length >= SHOWCASE_MAX;

  const submit = () => {
    setMessage(null);
    save.mutate(valid.map(refOf), {
      onSuccess: () => onOpenChange(false),
      onError: (error) => setMessage(saveErrorMessage(error)),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="showcase-choose-description" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Choose your showcase</DialogTitle>
          <DialogDescription id="showcase-choose-description">
            Pick up to {SHOWCASE_MAX}. They float beside your figure and anyone can look at them up close.
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[50dvh] min-h-24 flex-col gap-4 overflow-y-auto pr-1">
          {candidates.isPending ? (
            <p role="status" className="py-6 text-center text-14 text-secondary">
              Loading what you own…
            </p>
          ) : candidates.isError ? (
            <p role="alert" className="py-6 text-center text-14 text-secondary">
              Could not load your collection. Close this and try again.
            </p>
          ) : groups.length === 0 ? (
            <p className="py-6 text-center text-14 text-secondary">
              Nothing to show yet. Open card packs, earn badges and win season trophies, and they will show up here.
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.kind} aria-label={group.title} className="flex flex-col gap-1.5">
                <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">{group.title}</h3>
                <ul className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const key = pickKey(item);
                    const at = valid.indexOf(key);
                    const on = at >= 0;
                    return (
                      <li key={key}>
                        {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
                        <button
                          type="button"
                          aria-pressed={on}
                          disabled={!on && full}
                          onClick={() => setPicked((now) => togglePick(now, key))}
                          className={cn(
                            "flex min-h-11 w-full items-center gap-3 rounded-lg bg-layer-1 p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-strong/60 disabled:opacity-45",
                            on && "ring-2 ring-accent-primary",
                          )}
                        >
                          <Chip item={item} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-14 font-medium">{item.label}</span>
                            {item.detail && <span className="truncate text-12 text-secondary">{item.detail}</span>}
                          </span>
                          {on && (
                            <span
                              aria-label={`Pinned ${at + 1} of ${SHOWCASE_MAX}`}
                              className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-primary text-12 font-semibold text-on-color"
                            >
                              {at + 1}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
        {message && (
          <p role="alert" className="text-13 text-danger-primary">
            {message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.isPending || candidates.isPending || candidates.isError}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The Look panel's showcase: the three slots as they are now, and a Choose button for the dialog.
 */
export function ShowcaseSection() {
  const mine = useShowcase();
  const [open, setOpen] = useState(false);
  const items = mine.data?.items ?? [];
  return (
    <section aria-labelledby="showcase-heading" className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <h3 id="showcase-heading" className="text-14 font-medium">
            Showcase
          </h3>
          <span className="text-12 text-secondary">
            Up to {SHOWCASE_MAX} things you own that float beside your figure. Reorder them in the Collection.
          </span>
        </span>
        <Button variant="outline" size="sm" className="shrink-0" onClick={() => setOpen(true)}>
          Choose
        </Button>
      </div>
      <ul className="grid grid-cols-3 gap-2" aria-label="Pinned now">
        {Array.from({ length: SHOWCASE_MAX }, (_, i) => {
          const item = items[i];
          return (
            <li
              key={i}
              data-slot-filled={item ? "true" : "false"}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg p-1.5 text-center",
                item ? "bg-surface-1" : "border border-dashed text-12 text-secondary",
              )}
            >
              {item ? (
                <>
                  <Chip item={item} />
                  <span className="line-clamp-2 text-12 leading-tight break-words">{item.label}</span>
                </>
              ) : (
                <span>Empty</span>
              )}
            </li>
          );
        })}
      </ul>
      <Choose open={open} onOpenChange={setOpen} />
    </section>
  );
}
