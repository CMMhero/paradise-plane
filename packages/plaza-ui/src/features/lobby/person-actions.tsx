import { Backpack, MessageSquare, Shirt, UserRound, Video, VideoOff } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { useFeatures } from "../../hooks/use-features";
import { cn } from "../../lib/utils";
import { ProfilePopup } from "../profiles/profile-popup";
import { useLobbyMessaging } from "./lobby-messaging";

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
  /** After Message, for the caller to close its card (View profile keeps it open under the popup). */
  onDone?: () => void;
};

/**
 * "Message" and "View profile" for one person: the same two actions on the card that opens when
 * you tap a character and in each expanded row of the people list.
 *
 * - Message opens the lobby's Messages panel on them (the host's own direct messages, Space's
 *   Chat), through `LobbyMessagingProvider`. Without a host chat (Plaza on its own, or Chat off)
 *   the button is left out.
 * - View profile opens their profile in a popup over the room (`ProfilePopup`), so nobody leaves
 *   the lobby to look; the popup links on to the full page. Shown only while `profiles` is on.
 *   Closing the popup puts focus back on the button and leaves the card open.
 * - On yourself, Inventory and Look open those panels.
 */
export function PersonActions({ sub, name, variant, self = false, onDone }: Props) {
  const [viewing, setViewing] = useState(false);
  const profiles = useFeatures().isOn("profiles");
  const { onMessagePerson, camera, yours } = useLobbyMessaging();
  const mine = self ? (yours ?? null) : null;
  // The card has it among what you do together.
  const watch = variant === "row" && !self ? (camera?.(sub) ?? null) : null;
  const message = self ? null : onMessagePerson;
  if (!profiles && !message && !watch && !mine) return null;
  const card = variant === "card";

  return (
    <div
      data-person-actions
      className={cn(
        card ? "grid gap-1.5" : "contents",
        card && ((profiles && message) || mine ? "grid-cols-2" : "grid-cols-1"),
      )}
    >
      {mine && (
        <>
          <Button
            variant={card ? "default" : "outline"}
            className={ACTION_BUTTON}
            onClick={() => {
              mine.inventory();
              onDone?.();
            }}
          >
            <Backpack aria-hidden />
            <span>Inventory</span>
          </Button>
          <Button
            variant={card ? "default" : "outline"}
            className={ACTION_BUTTON}
            onClick={() => {
              mine.look();
              onDone?.();
            }}
          >
            <Shirt aria-hidden />
            <span>Look</span>
          </Button>
        </>
      )}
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
        <Button
          variant="outline"
          className={cn(ACTION_BUTTON, card && mine && "col-span-2")}
          aria-label={`View ${name}'s profile`}
          aria-haspopup="dialog"
          onClick={() => setViewing(true)}
        >
          <UserRound aria-hidden />
          <span>View profile</span>
        </Button>
      )}
      {watch && (
        <Button variant="outline" className={ACTION_BUTTON} aria-pressed={watch.on} onClick={() => watch.toggle(name)}>
          {watch.on ? <VideoOff aria-hidden /> : <Video aria-hidden />}
          <span>{watch.on ? "Camera back to you" : "Follow with camera"}</span>
        </Button>
      )}
      {viewing && <ProfilePopup sub={sub} name={name} onClose={() => setViewing(false)} />}
    </div>
  );
}
