import { initialsOf, type LobbyAvatar } from "@plaza/contracts";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { AvatarBorder, usePersonStyles } from "./cosmetics";
import { ringWidth } from "./cosmetics/avatar-border";

/** The lobby character's head. Loaded only when someone has no picture: the figure code is large. */
const CharacterHead = lazy(async () => {
  const { AvatarThumb } = await import("../features/lobby/avatar-preview");
  return { default: AvatarThumb };
});

/** Named sizes, in px. A number is taken as px. */
const NAMED_PX = { sm: 24, default: 32, lg: 40 } as const;
export type PersonAvatarSize = keyof typeof NAMED_PX | number;

export const personAvatarPx = (size: PersonAvatarSize) => (typeof size === "number" ? size : NAMED_PX[size]);

/**
 * A person's real Space profile picture, everywhere Plaza lists a person outside the game canvas
 * (presence, chat and message lists, leaderboards, radio, the phone). Without a picture, or when it
 * fails to load, their lobby character's head stands in when `look` is given, else their initials: Radix swaps the image for the fallback on error, so
 * a broken image never shows. The picture loads lazily. The ring they wear (Collection border)
 * comes from the surrounding `PeopleStyles` when `sub` is given. `dot` is the online-status slot:
 * it sits on the bottom-right corner, outside the ring.
 *
 * The lobby canvas keeps drawing characters; this is the DOM counterpart.
 */
export function PersonAvatar({
  name,
  url,
  look: givenLook,
  size = "default",
  sub,
  dot,
  className,
}: {
  name: string;
  /** The checked Space picture (`avatar_url`, `picture`), or null for initials. */
  url: string | null | undefined;
  /** Their lobby look, drawn when there is no picture. Without it, the one the surrounding `PeopleStyles` knows. */
  look?: LobbyAvatar | null;
  size?: PersonAvatarSize;
  /** Their Collection border comes from the surrounding `PeopleStyles`. */
  sub?: string;
  /** The online dot (or any small badge) for the bottom-right corner. */
  dot?: ReactNode;
  className?: string;
}) {
  const styles = usePersonStyles(sub);
  const { border } = styles;
  const [failed, setFailed] = useState<string | null>(null);
  // Not while a picture is still loading: the character would flash up and give way to it.
  const look = !url || failed === url ? (givenLook ?? styles.look) : null;
  const px = personAvatarPx(size);
  // Inside a ring the face shrinks by the ring's thickness so the whole stays `px` wide.
  const face = border === "none" ? px : px - 2 * ringWidth(px, border);
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: px, height: px }}>
      <AvatarBorder border={border} size={px}>
        <Avatar style={{ width: face, height: face }} data-testid="person-avatar">
          {url && (
            <AvatarImage
              src={url}
              alt=""
              loading="lazy"
              decoding="async"
              onLoadingStatusChange={(status) => status === "error" && setFailed(url)}
            />
          )}
          <AvatarFallback className="overflow-hidden" style={{ fontSize: Math.max(10, Math.round(face * 0.38)) }}>
            {look ? (
              <Suspense fallback={initialsOf(name)}>
                <CharacterHead avatar={look} initials={initialsOf(name)} photo={null} zoom="portrait" size={face} />
              </Suspense>
            ) : (
              initialsOf(name)
            )}
          </AvatarFallback>
        </Avatar>
      </AvatarBorder>
      {dot}
    </span>
  );
}

/** The usual presence dot for `PersonAvatar`'s `dot` slot. */
export function StatusDot({ status, size = 12 }: { status: "online" | "away"; size?: number }) {
  return (
    <span
      role="img"
      aria-label={status === "away" ? "Away" : "Online"}
      className={cn(
        "absolute -right-0.5 -bottom-0.5 rounded-full ring-2 ring-surface-1",
        status === "away" ? "bg-warning-primary" : "bg-success-primary",
      )}
      style={{ width: size, height: size }}
    />
  );
}
