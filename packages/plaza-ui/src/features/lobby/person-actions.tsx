import { MessageSquare, UserRound } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { useFeatures } from "../../hooks/use-features";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { useLobbyMessaging } from "./lobby-messaging";

/** A colleague's Plaza profile page, under the mount (`/profile/<sub>`; the page takes a sub or a handle). */
const profilePath = (sub: string) => `/profile/${encodeURIComponent(sub)}`;

type Props = {
  sub: string;
  name: string;
  /** `card`: full-width labelled buttons in the person card. `row`: icon buttons (44px, labelled) on a people-list row. */
  variant: "card" | "row";
  /** After either action, for the caller to close its card. */
  onDone?: () => void;
};

/**
 * "View profile" and "Message" for one person: the same two actions on the card that opens when
 * you tap a character and on each row of the people list.
 *
 * - View profile goes to their Plaza profile through the host's router (a `Link` under the Plaza
 *   mount, like every other Plaza page link), shown only while the `profiles` feature is on.
 * - Message opens the lobby's Messages panel on them (the host's own direct messages, Space's
 *   Chat), through `LobbyMessagingProvider`. Without a host chat (Plaza on its own, or Chat off)
 *   the button is left out.
 */
export function PersonActions({ sub, name, variant, onDone }: Props) {
  const { href } = usePlazaLocation();
  const profiles = useFeatures().isOn("profiles");
  const { onMessagePerson } = useLobbyMessaging();
  if (!profiles && !onMessagePerson) return null;
  const card = variant === "card";

  return (
    <div data-person-actions className={cn(card ? "grid grid-cols-2 gap-1" : "flex items-center gap-1")}>
      {profiles && (
        <Button
          asChild
          variant="outline"
          size={card ? "default" : "icon"}
          className={cn(
            card ? "h-11 gap-1.5 max-sm:h-11" : "size-11 max-sm:size-11",
            card && !onMessagePerson && "col-span-2",
          )}
        >
          <Hint label={card ? undefined : "View profile"}>
            <Link to={href(profilePath(sub))} aria-label={`View ${name}'s profile`} onClick={onDone}>
              <UserRound aria-hidden />
              {card && "View profile"}
            </Link>
          </Hint>
        </Button>
      )}
      {onMessagePerson && (
        <Hint label={card ? undefined : "Message"}>
          <Button
            variant={card ? "default" : "outline"}
            size={card ? "default" : "icon"}
            className={cn(
              card ? "h-11 gap-1.5 max-sm:h-11" : "size-11 max-sm:size-11",
              card && !profiles && "col-span-2",
            )}
            aria-label={`Message ${name}`}
            onClick={() => {
              onMessagePerson(sub);
              onDone?.();
            }}
          >
            <MessageSquare aria-hidden />
            {card && "Message"}
          </Button>
        </Hint>
      )}
    </div>
  );
}
