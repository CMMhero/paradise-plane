import { objectKind, objectLabel, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { PanelHeader } from "./panel-header";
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
  /** A short stage (a phone on its side, full screen): a tighter header, the close button stays. */
  compact: boolean;
  goToRoom?: ObjectPanelProps["goToRoom"];
};

/** The side panel (or sheet) of a room object you used: the registered handler's panel, or a placeholder. */
export function ObjectPanel({ object, room, onClose, closeTitle, compact, goToRoom }: Props) {
  const Body = objectHandler(object)?.Panel ?? Placeholder;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeader
        heading={
          <>
            <span aria-hidden>{objectKind(object.kind).emoji}</span>
            <span className="truncate">{objectLabel(object)}</span>
          </>
        }
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        <Body object={object} room={room} onClose={onClose} goToRoom={goToRoom} />
      </div>
    </div>
  );
}
