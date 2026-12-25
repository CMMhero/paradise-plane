import { isFeatureOn } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { useContext, useState, type ReactNode } from "react";
import { PersonName, stylesOf, usePeopleStyles } from "../../components/cosmetics";
import { Button } from "../../components/ui/button";
import { XIcon } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { cn } from "../../lib/utils";
import { ProfileShowcase } from "../../pages/collection/showcase-strip";
import { PlazaFeaturesContext, usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { CustomiseButton, useCanCustomise } from "./customise/customise-page";
import { StylePanel } from "./customise/style-panel";
import { useStyleEditor } from "./customise/use-style-editor";
import { PlazaLink } from "./plaza-link";
import { ProfileCard } from "./profile-card";
import { fetchProfile, profileErrorText, profileKey } from "./profiles-api";

/**
 * The profile of one person as a sheet: a bottom sheet on a phone, a centred sheet from `sm` up.
 * The card wears their own equipped cosmetics (card style, background, border, name style): cover,
 * photo in its border, styled name, the stat tiles, then the plates. Never taller than the screen;
 * it scrolls inside, and the close button stays put while it does. Mounted only while open. On your own, Customize
 * opens the styles beside the card, or under it on a phone.
 */
export function ProfilePopup({ sub, name, onClose }: { sub: string; name: string; onClose: () => void }) {
  const { href } = usePlazaLocation();
  const query = useQuery({ queryKey: profileKey(sub), queryFn: () => fetchProfile(sub), retry: false });
  const styles = stylesOf(usePeopleStyles([sub]), sub);
  const own = query.data?.is_self === true;
  const editor = useStyleEditor(own ? sub : null);
  const can = useCanCustomise() && own;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 pb-0 sm:max-h-[88dvh] sm:max-w-3xl sm:pb-0",
          editor.part && "lg:max-w-6xl lg:flex-row",
        )}
        data-testid="profile-popup"
        // Escape puts the styles away first, the popup after.
        onEscapeKeyDown={(event) => {
          if (!editor.part) return;
          event.preventDefault();
          editor.close();
        }}
      >
        <DialogTitle className="sr-only">{name}</DialogTitle>
        <DialogDescription className="sr-only">Profile of {name}</DialogDescription>
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable_both-edges] [scrollbar-width:thin]"
          data-testid="profile-popup-scroll"
        >
          {/* Zero-height and sticky: the handle and close button ride over the cover and stay while the sheet scrolls. */}
          <div className="sticky top-0 z-20 h-0">
            <span
              aria-hidden
              className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-layer-3 sm:hidden"
            />
            <DialogClose asChild>
              <Button
                variant="outline"
                size="icon-sm"
                className="absolute top-3 right-3 rounded-full border-subtle bg-surface-1 shadow-raised-200 pointer-coarse:size-11"
                data-testid="profile-popup-close"
              >
                <XIcon aria-hidden />
                <span className="sr-only">Close</span>
              </Button>
            </DialogClose>
          </div>
          <div className="px-1 pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-1 sm:pt-3 sm:pb-3">
            {query.isPending && <Skeleton className="h-64 rounded-xl bg-layer-1" aria-label="Loading" />}
            {query.isError && (
              <p className="px-4 py-10 text-center text-secondary" role="alert">
                {profileErrorText(query.error instanceof ApiError ? query.error.code : null)}
              </p>
            )}
            {query.data && (
              <ProfileCard
                view={query.data}
                styles={own ? editor.shown : styles}
                onEditPart={can ? editor.open : undefined}
                onNavigate={onClose}
                actions={
                  <>
                    {can && <CustomiseButton editor={editor} />}
                    <Button asChild variant="outline">
                      <PlazaLink to={href(`/profile/${encodeURIComponent(sub)}`)} onClick={onClose}>
                        Open full page
                      </PlazaLink>
                    </Button>
                  </>
                }
                after={!query.data.hold && <ProfileShowcase sub={sub} name={query.data.name} />}
              />
            )}
          </div>
        </div>
        {editor.part && (
          <StylePanel
            editor={editor}
            part={editor.part}
            name={query.data?.display_name || name}
            onNavigate={onClose}
            className="h-[44dvh] shrink-0 border-t border-subtle lg:h-auto lg:w-84 lg:border-t-0 lg:border-l"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Whether a tap on a person can open their profile here: the host left the `profiles` feature on,
 * and Plaza runs with a session (a paired screen has none to load a profile with). Reads context
 * only, so rows render without a query client.
 */
export function useCanOpenProfiles(): boolean {
  const { mode } = usePlazaLocation();
  return mode === "app" && isFeatureOn(useContext(PlazaFeaturesContext), "profiles");
}

/**
 * `row`: a whole person (avatar and name) as one tap target. `inline`: a name inside a sentence or
 * a line of detail. `face`: an avatar on its own.
 */
export type OpenProfileVariant = "row" | "inline" | "face";

const LAYOUT: Record<OpenProfileVariant, string> = {
  row: "flex min-w-0 items-center gap-3 rounded-lg text-left",
  // `inline-block` so a long name still ellipsizes; `align-bottom` keeps it on the text's line.
  inline: "inline-block min-w-0 max-w-full truncate rounded-sm text-left align-bottom",
  face: "inline-flex shrink-0 rounded-full",
};
const HOVER: Record<OpenProfileVariant, string> = {
  row: "hover:bg-layer-1",
  inline: "underline-offset-2 hover:underline",
  face: "hover:brightness-110",
};
const FOCUS = "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent-strong/60";

/**
 * Wraps a person (avatar, name, or both) in a button that opens their profile popup. Where
 * profiles cannot open (feature off, paired screen) the same layout renders without the button.
 * Never put it inside another button or link: give that row a separate affordance instead.
 */
export function OpenProfile({
  sub,
  name,
  children,
  className,
  variant = "row",
  onClosed,
}: {
  sub: string;
  name: string;
  children: ReactNode;
  className?: string;
  variant?: OpenProfileVariant;
  /** After the popup closes, for a caller that wants to put its own card away too. */
  onClosed?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const can = useCanOpenProfiles();
  if (!can) return <span className={cn(LAYOUT[variant], className)}>{children}</span>;
  return (
    <>
      {/* oxlint-disable-next-line react/forbid-elements -- a person (row, name or face) is the tap target; Button's chrome does not fit */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open ${name}'s profile`}
        data-open-profile={sub}
        className={cn(LAYOUT[variant], HOVER[variant], FOCUS, className)}
      >
        {children}
      </button>
      {open && (
        <ProfilePopup
          sub={sub}
          name={name}
          onClose={() => {
            setOpen(false);
            onClosed?.();
          }}
        />
      )}
    </>
  );
}

/**
 * A person's name, in the style they wear (from the surrounding `PeopleStyles`), as a link-like
 * button that opens their profile popup. For names inside text: "Opened by Ann", "· Budi".
 */
export function PersonLink({
  sub,
  name,
  children,
  className,
}: {
  sub: string;
  name: string;
  /** What to show instead of the styled name, such as "Ann (you)". */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <OpenProfile sub={sub} name={name} variant="inline" className={className}>
      {children ?? <PersonName sub={sub}>{name}</PersonName>}
    </OpenProfile>
  );
}
