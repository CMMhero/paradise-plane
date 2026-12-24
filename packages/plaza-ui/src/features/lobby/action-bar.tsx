import type { LucideIcon } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { KeyCap, keyed } from "./lobby-menu";
import { shortcut, type ShortcutId } from "./shortcuts";

/**
 * The lobby's action bar, along the bottom of the stage and always in the same place: what you say,
 * where you go, what is yours. By the width of the stage it shows icons, icons with labels, or
 * labels with their key beside them; the key is always in the tooltip.
 */
export const ActionBar = forwardRef<HTMLElement, { children: ReactNode }>(function ActionBar({ children }, ref) {
  return (
    <nav
      ref={ref}
      aria-label="Lobby actions"
      className="pointer-events-auto flex max-w-full items-center overflow-x-auto rounded-2xl bg-surface-1/95 p-1 shadow-overlay-200 transition-opacity duration-200 focus-within:opacity-100! hover:opacity-100! has-aria-expanded:opacity-100! data-behind:opacity-55 motion-reduce:transition-none"
    >
      {children}
    </nav>
  );
});

/** Buttons that belong together, set apart from the next ones by a hairline. */
export function BarGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex items-center gap-0.5 not-first:before:mx-1.5 not-first:before:h-5 not-first:before:w-px not-first:before:shrink-0 not-first:before:bg-layer-3 not-first:before:content-['']"
    >
      {children}
    </div>
  );
}

type BarButtonProps = Omit<ComponentPropsWithoutRef<typeof Button>, "children" | "variant"> & {
  label: string;
  /** The text shown beside the icon on a wide bar, when shorter than `label`. */
  short?: string;
  icon: LucideIcon;
  /** What it opens is open. */
  active?: boolean;
  /** How many are unread. */
  badge?: number;
  keyId?: ShortcutId;
  /** Show the shortcut key (a keyboard is at hand). */
  hints: boolean;
  /** What holding it does, for the tooltip. */
  held?: string;
  /** False when what wraps it brings the tooltip (a menu's button). */
  tip?: boolean;
  "data-emote-toggle"?: boolean;
};

export const BarButton = forwardRef<HTMLButtonElement, BarButtonProps>(function BarButton(
  { label, short, icon: Icon, active = false, badge = 0, keyId, hints, held, tip = true, className, ...rest },
  ref,
) {
  const key = hints && keyId ? shortcut(keyId).label : null;
  const count = badge > 99 ? "99+" : String(badge);
  const button = (
    <Button
      ref={ref}
      variant="ghost"
      className={cn(
        "relative size-11 shrink-0 gap-2 rounded-xl p-0 text-13 max-sm:size-11 @3xl:w-auto @3xl:px-3",
        "focus-visible:ring-inset",
        active
          ? "bg-accent-subtle text-accent-primary hover:bg-accent-subtle-hover hover:text-accent-primary aria-expanded:bg-accent-subtle aria-expanded:text-accent-primary"
          : "text-secondary",
        className,
      )}
      aria-label={badge > 0 ? `${label}, ${badge} unread` : label}
      aria-keyshortcuts={keyId ? shortcut(keyId).label.replace("⇧", "Shift+") : undefined}
      aria-pressed={rest["aria-haspopup"] === "menu" ? undefined : active}
      data-active={active || undefined}
      {...rest}
    >
      <Icon className="size-5" aria-hidden />
      <span className={cn("hidden @3xl:inline", !active && "text-primary")}>{short ?? label}</span>
      {badge > 0 ? (
        <span
          aria-hidden
          className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent-primary px-1 text-[11px] leading-none font-semibold text-on-color tabular-nums @max-3xl:absolute @max-3xl:top-1 @max-3xl:right-1 @max-3xl:ring-2 @max-3xl:ring-surface-1"
        >
          {count}
        </span>
      ) : (
        key && <KeyCap className="hidden @5xl:inline-grid">{key}</KeyCap>
      )}
    </Button>
  );
  return tip ? <Hint label={keyed(held && key ? `${label}, ${held}` : label, key)}>{button}</Hint> : button;
});
