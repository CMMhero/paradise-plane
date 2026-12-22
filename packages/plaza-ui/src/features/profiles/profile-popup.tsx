import { isFeatureOn } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { useContext, useState, type ReactNode } from "react";
import { Link, useInRouterContext } from "react-router";
import { PersonName, stylesOf, usePeopleStyles } from "../../components/cosmetics";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { cn } from "../../lib/utils";
import { ProfileShowcase } from "../../pages/collection/showcase-strip";
import { PlazaFeaturesContext, usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { ProfileCard } from "./profile-card";
import { fetchProfile, profileErrorText, profileKey } from "./profiles-api";

/**
 * "Open full page". A router link where Plaza sits inside a router (the app, Space's home board);
 * a plain link where it does not, so the popup never needs router context to render.
 */
function FullPageLink({ to, onClose }: { to: string; onClose: () => void }) {
  const routed = useInRouterContext();
  return (
    <Button asChild variant="outline" size="sm">
      {routed ? (
        <Link to={to} onClick={onClose}>
          Open full page
        </Link>
      ) : (
        <a href={to}>Open full page</a>
      )}
    </Button>
  );
}

/**
 * The profile of one person in a dialog, with a link to their full page. Mounted only while open.
 * The card wears their own equipped cosmetics (card style, background, border, name style).
 */
export function ProfilePopup({ sub, name, onClose }: { sub: string; name: string; onClose: () => void }) {
  const { href } = usePlazaLocation();
  const query = useQuery({ queryKey: profileKey(sub), queryFn: () => fetchProfile(sub), retry: false });
  const styles = stylesOf(usePeopleStyles([sub]), sub);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-3xl"
        data-testid="profile-popup"
      >
        <DialogTitle className="sr-only">{name}</DialogTitle>
        <DialogDescription className="sr-only">Profile of {name}</DialogDescription>
        {query.isPending && <Skeleton className="h-64 rounded-xl bg-layer-1" aria-label="Loading" />}
        {query.isError && (
          <p className="py-6 text-center text-secondary" role="alert">
            {profileErrorText(query.error instanceof ApiError ? query.error.code : null)}
          </p>
        )}
        {query.data && (
          <div className="flex min-w-0 flex-col gap-3">
            <ProfileCard
              view={query.data}
              styles={styles}
              actions={<FullPageLink to={href(`/profile/${encodeURIComponent(sub)}`)} onClose={onClose} />}
            />
            {!query.data.hold && <ProfileShowcase sub={sub} name={query.data.name} />}
          </div>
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
