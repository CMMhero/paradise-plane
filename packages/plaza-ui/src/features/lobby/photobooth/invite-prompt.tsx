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
      // In the stage, above the action bar (never over it), and as wide as a phone allows.
      className="pointer-events-auto absolute bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-lg bg-layer-1 px-4 py-3 shadow-overlay-100"
    >
      <p className="min-w-0 flex-[1_1_12rem] text-14">
        {host ? `${host.name} is taking a photo.` : "A photo is being taken."} Join photo at the booth?
      </p>
      <span className="flex shrink-0 gap-2">
        <Button size="sm" className="pointer-coarse:h-11" onClick={() => store.join()}>
          Join
        </Button>
        <Button size="sm" variant="secondary" className="pointer-coarse:h-11" onClick={() => store.decline()}>
          Not now
        </Button>
      </span>
    </div>
  );
}
