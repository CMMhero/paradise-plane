import { MessageSquare, UserRound } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { useFeatures } from "../../hooks/use-features";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { useLobbyMessaging } from "./lobby-messaging";

/** A colleague's Plaza profile page, under the mount (`/profile/<sub>`; the page takes a sub or a handle). */
const profilePath = (sub: string) => `/profile/${encodeURIComponent(sub)}`;

/** One labelled action: 44px tall, icon on the left, and it shrinks with its column instead of overflowing. */
export const ACTION_BUTTON = "h-11 min-w-0 gap-1.5 px-3 max-sm:h-11 [&>span]:truncate";

type Props = {
  sub: string;
  name: string;
  /**
   * `card`: two equal columns, filling the person card. `row`: the same buttons at their own width,
   * for the expanded row of the people list (`contents`, so they wrap with the row's other actions).
   */
  variant: "card" | "row";
  /** Leave out Message (your own row: you cannot message yourself). */
  self?: boolean;
  /** After either action, for the caller to close its card. */
  onDone?: () => void;
};

/**
 * "Message" and "View profile" for one person: the same two actions on the card that opens when
 * you tap a character and in each expanded row of the people list.
 *
 * - Message opens the lobby's Messages panel on them (the host's own direct messages, Space's
 *   Chat), through `LobbyMessagingProvider`. Without a host chat (Plaza on its own, or Chat off)
 *   the button is left out.
 * - View profile goes to their Plaza profile through the host's router (a `Link` under the Plaza
 *   mount, like every other Plaza page link), shown only while the `profiles` feature is on.
 */
export function PersonActions({ sub, name, variant, self = false, onDone }: Props) {
  const { href } = usePlazaLocation();
  const profiles = useFeatures().isOn("profiles");
  const { onMessagePerson } = useLobbyMessaging();
  const message = self ? null : onMessagePerson;
  if (!profiles && !message) return null;
  const card = variant === "card";

  return (
    <div
      data-person-actions
      className={cn(card ? "grid gap-1.5" : "contents", card && (profiles && message ? "grid-cols-2" : "grid-cols-1"))}
    >
      {message && (
        <Button
          variant={card ? "default" : "outline"}
          className={ACTION_BUTTON}
          aria-label={`Message ${name}`}
          onClick={() => {
            message(sub);
            onDone?.();
          }}
        >
          <MessageSquare aria-hidden />
          <span>Message</span>
        </Button>
      )}
      {profiles && (
        <Button asChild variant="outline" className={ACTION_BUTTON}>
          <Link to={href(profilePath(sub))} aria-label={`View ${name}'s profile`} onClick={onDone}>
            <UserRound aria-hidden />
            <span>View profile</span>
          </Link>
        </Button>
      )}
    </div>
  );
}
