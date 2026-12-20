import { objectKind, objectLabel, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { objectHandler, type ObjectPanelProps } from "./world-objects";

const PLACEHOLDER: Record<string, string> = {
  screen: "Nothing is showing on this screen yet.",
  shelf: "Stock levels for this rack are not connected yet.",
  terminal: "The stock terminal is not connected yet.",
};

/** What a screen, board, rack or terminal shows until a feature registers a panel for it. */
function Placeholder({ object }: ObjectPanelProps) {
  return (
    <div className="flex flex-col items-center gap-2 p-6 text-center">
      <span aria-hidden className="text-40">
        {objectKind(object.kind).emoji}
      </span>
      <p className="text-14 text-secondary">{PLACEHOLDER[object.kind] ?? "Nothing here yet."}</p>
    </div>
  );
}

type Props = {
  object: RoomObject;
  room: LobbyRoomDef;
  onClose: () => void;
  closeTitle: string;
  /** A short stage: no header, the bar button closes it. */
  compact: boolean;
};

/** The side panel (or sheet) of a room object you used: the registered handler's panel, or a placeholder. */
export function ObjectPanel({ object, room, onClose, closeTitle, compact }: Props) {
  const Body = objectHandler(object)?.Panel ?? Placeholder;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex items-center justify-between gap-2 border-b px-4 py-2", compact && "hidden")}>
        <h2 className="truncate text-16 font-semibold">
          <span aria-hidden>{objectKind(object.kind).emoji}</span> {objectLabel(object)}
        </h2>
        <Hint label={closeTitle}>
          <Button variant="ghost" size="icon" className="size-10" aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </Hint>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Body object={object} room={room} onClose={onClose} />
      </div>
    </div>
  );
}
