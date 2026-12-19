import { INTERACTION_GLYPH, type LobbyInteraction, type LobbyOnline } from "@plaza/contracts";
import { MessageSquare, X } from "lucide-react";
import { Button } from "../../../components/ui/button";

const ACTIONS: { action: LobbyInteraction; label: string }[] = [
  { action: "wave", label: "Wave" },
  { action: "high-five", label: "High five" },
  { action: "pat", label: "Pat" },
];

type Props = {
  sub: string;
  name: string;
  /** Their entry in the lobby directory, for the division badge. */
  person: LobbyOnline | null;
  /** Where the tap landed in the stage, so the card sits by the avatar. */
  at: { x: number; y: number };
  /** Waves and high fives need you in the room and not muted. */
  canInteract: boolean;
  onInteract: (action: LobbyInteraction) => void;
  /** Leave out when the host has no direct messages (Chat off): the Message button goes too. */
  onMessagePerson?: (sub: string) => void;
  onClose: () => void;
};

/** The small card that opens on tapping someone in the room: who they are, then Message, Wave, High five, Pat. */
export function PersonCard({ sub, name, person, at, canInteract, onInteract, onMessagePerson, onClose }: Props) {
  const badge = person?.badge ?? null;
  return (
    <div
      role="dialog"
      aria-label={name}
      className="absolute z-20 flex flex-col gap-2 rounded-xl bg-surface-1 p-2 shadow-overlay-100"
      style={{
        left: `clamp(8px, ${at.x - 112}px, calc(100% - 232px))`,
        top: `clamp(8px, ${at.y - 160}px, calc(100% - 184px))`,
        width: 224,
      }}
    >
      <div className="flex items-start justify-between gap-2 pl-1">
        <span className="min-w-0">
          <span className="block truncate text-14 font-medium">{name}</span>
          {badge && (
            <span className="block truncate text-12 text-secondary">
              {badge.emoji ? `${badge.emoji} ` : ""}
              {badge.code}
            </span>
          )}
        </span>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Close" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      {onMessagePerson && (
        <Button className="h-11 gap-2" onClick={() => onMessagePerson(sub)}>
          <MessageSquare className="size-4" aria-hidden />
          Message
        </Button>
      )}
      <div className="grid grid-cols-3 gap-1">
        {ACTIONS.map(({ action, label }) => (
          <Button
            key={action}
            variant="outline"
            className="h-14 flex-col gap-0.5 text-12"
            disabled={!canInteract}
            onClick={() => onInteract(action)}
          >
            <span aria-hidden className="text-20">
              {INTERACTION_GLYPH[action]}
            </span>
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
