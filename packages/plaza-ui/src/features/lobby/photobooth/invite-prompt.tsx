import { Button } from "../../../components/ui/button";
import { useBooth } from "./booth-hooks";

/**
 * "Join photo at the booth?" for anyone in the room within reach of a running session. Mount it
 * once in the lobby page (it renders nothing without an invitation), so the prompt reaches people
 * who do not have the studio panel open.
 */
export function PhotoInvitePrompt() {
  const { view, store } = useBooth();
  if (!view.invited || !view.session) return null;
  const host = view.session.people.find((p) => p.sub === view.session!.host);
  return (
    <div
      role="alertdialog"
      aria-label="Photo invitation"
      className="pointer-events-auto fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-layer-1 px-4 py-3 shadow-overlay-100"
    >
      <p className="text-14">
        {host ? `${host.name} is taking a photo.` : "A photo is being taken."} Join photo at the booth?
      </p>
      <Button size="sm" onClick={() => store.join()}>
        Join
      </Button>
      <Button size="sm" variant="secondary" onClick={() => store.decline()}>
        Not now
      </Button>
    </div>
  );
}
