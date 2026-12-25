import {
  canStopShare,
  SHARE_MAX_VIEWERS,
  SHARE_QUALITIES,
  SHARE_QUALITY_INFO,
  shareScreenOf,
  shareViewerCap,
  type ShareQuality,
} from "@plaza/contracts";
import { Eye, Hand, Monitor, Pause, PictureInPicture2, Play, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { Hint } from "../../components/ui/tooltip";
import { useMe } from "../../hooks/use-me";
import { useNow } from "../common/use-now";
import { hasSeenShareNotice, markShareNoticeSeen, shareController, useShareLocal, type ShareErrorCode } from "./share";
import { ShareScreen } from "./share-screen";
import { setShareDock, shareDock, useShare, useShareDock } from "./share-store";
import { useLobbyView } from "./use-lobby-session";
import type { ObjectPanelProps } from "./world-objects";
import { PersonLink } from "../profiles/profile-popup";

/**
 * The Share panel of the meeting room and the training room (lobby-share.ts): the shared screen,
 * who presents and who watches, and the controls. Opened from the wall display, the presenter spot
 * or a table screen (the training room: its big TV or the lectern); all belong to the room's one
 * share screen. Mirrors the Watch panel: a mini player keeps
 * the picture in a corner while you walk round the room.
 */

export const SHARE_NOTICE =
  "Everyone in this room will see your screen, including notifications and other windows. Pick a single window if unsure.";

export const SHARE_ERROR_TEXT: Record<ShareErrorCode, string> = {
  unsupported: "This browser cannot share a screen (phones and tablets cannot). You can still watch.",
  denied: "Screen sharing was canceled or blocked. Allow it in the browser to share.",
  failed: "Sharing could not start. Try again.",
  ended: "Your share ended.",
  stopped: "Your share was stopped.",
  declined: "The presenter kept the screen.",
  muted: "You are muted, so you cannot present right now.",
  busy: "Someone else started sharing first. Ask to take over instead.",
  full: `${SHARE_MAX_VIEWERS} people are watching already.`,
  not_allowed: "Only the presenter can do that.",
  stale: "That share has ended.",
  pending: "Someone else has asked to take over already.",
};

/** The "full" refusal for a screen that takes `cap` viewers. */
export const fullText = (cap: number) =>
  `${cap} people are watching already. You will get the picture when someone stops watching.`;

export function SharePanel({ object, room, onClose }: ObjectPanelProps) {
  // Every share object of the room opens the room's one meeting screen.
  const screen = shareScreenOf(room) ?? object;
  const heard = useShare(screen.id);
  const local = useShareLocal();
  const view = useLobbyView();
  const me = useMe();
  const dock = useShareDock();
  const now = useNow(15_000).getTime();
  const [notice, setNotice] = useState<"share" | "takeover" | null>(null);
  const controller = shareController();
  const moderator = me.data?.role === "admin";
  const state = heard?.state ?? null;
  const you = view.you;
  const muted = view.mutedUntil !== null && Date.parse(view.mutedUntil) > now;
  const live = state?.sid != null;
  const presenting = local.phase === "presenting" && live && local.sid === state?.sid;
  const names = new Map(view.people.map((person) => [person.sub, person.name]));
  const canPresent = controller.canPresent();
  const busy = local.phase === "picking" || local.phase === "starting";
  const cap = shareViewerCap(room.id, screen.id);

  // Opening the panel takes over from the mini player (only on opening: "Mini player" here sets it again).
  useEffect(() => {
    if (shareDock()?.object === screen.id) setShareDock(null);
  }, [screen.id]);

  const begin = (kind: "share" | "takeover") => {
    controller.clearError();
    if (!hasSeenShareNotice()) return setNotice(kind);
    go(kind);
  };
  const go = (kind: "share" | "takeover") => {
    setNotice(null);
    markShareNoticeSeen();
    if (kind === "share") void controller.start(screen.id);
    else if (state?.sid) void controller.takeOver(screen.id, state.sid);
  };

  return (
    <div data-lobby-app className="flex flex-col gap-4 p-4">
      {live && (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-12 text-secondary">{state?.paused ? "Paused" : "Presenting now"}</p>
            <p className="truncate text-14 font-medium">
              {presenting ? "You are sharing" : (state?.presenter_name ?? "Someone")}
            </p>
          </div>
          {!presenting && dock?.object !== screen.id && (
            <Hint label="Keep watching in a corner while you walk round the room">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShareDock({ room: room.id, object: screen.id });
                  onClose();
                }}
              >
                <PictureInPicture2 aria-hidden /> Mini player
              </Button>
            </Hint>
          )}
        </div>
      )}

      <ShareScreen object={screen.id} />

      {notice && (
        <div
          role="alertdialog"
          aria-label="Before you share"
          className="flex flex-col gap-2 rounded-lg bg-layer-transparent-hover p-3"
        >
          <p className="text-13">{SHARE_NOTICE}</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => go(notice)}>
              Continue
            </Button>
            <Button size="sm" variant="outline" onClick={() => setNotice(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {local.error && (
        <p role="alert" className="text-12 text-danger-primary">
          {local.error === "full" ? fullText(cap) : SHARE_ERROR_TEXT[local.error]}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!live && local.phase !== "asking" && (
          <Button disabled={!canPresent || muted || busy || notice !== null} onClick={() => begin("share")}>
            <Monitor aria-hidden /> {busy ? "Choose what to share…" : "Share screen"}
          </Button>
        )}
        {presenting && (
          <>
            <Button variant="secondary" size="sm" onClick={() => controller.pause(!local.paused)}>
              {local.paused ? <Play aria-hidden /> : <Pause aria-hidden />}
              {local.paused ? "Resume sharing" : "Pause sharing"}
            </Button>
            <Button variant="destructive" size="sm" onClick={() => controller.stop()}>
              <Square aria-hidden /> Stop
            </Button>
          </>
        )}
        {live && !presenting && local.phase === "idle" && (
          <Hint label="The presenter is asked to hand over; you pick your screen first">
            <span className="inline-flex">
              <Button
                variant="outline"
                size="sm"
                disabled={!canPresent || muted || (state?.request != null && state.request.by !== you)}
                onClick={() => begin("takeover")}
              >
                <Hand aria-hidden /> Take over
              </Button>
            </span>
          </Hint>
        )}
        {local.phase === "asking" && (
          <>
            <p className="text-13 text-secondary">
              Waiting for {state?.presenter_name ?? "the presenter"} to hand over…
            </p>
            <Button variant="outline" size="sm" onClick={() => controller.cancelAsk()}>
              Cancel
            </Button>
          </>
        )}
        {live && !presenting && state && you && canStopShare(state, you, moderator) && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => state.sid && controller.stopShare(screen.id, state.sid)}
          >
            <Square aria-hidden /> Stop this share
          </Button>
        )}
        {live && !presenting && local.optedOut !== state?.sid && local.phase !== "asking" && (
          <Button variant="ghost" size="sm" onClick={() => controller.stopWatching()}>
            Stop watching
          </Button>
        )}
        {live && !presenting && local.optedOut === state?.sid && (
          <Button variant="outline" size="sm" onClick={() => controller.watchAgain()}>
            Watch again
          </Button>
        )}
      </div>

      {presenting && state?.request && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-layer-transparent-hover p-3">
          <p className="min-w-0 flex-1 text-13">{state.request.name} asks to take over the screen.</p>
          <Button size="sm" onClick={() => controller.answer(true)}>
            Hand over
          </Button>
          <Button size="sm" variant="outline" onClick={() => controller.answer(false)}>
            Keep sharing
          </Button>
        </div>
      )}

      {live && (presenting || local.viewer) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-12 text-secondary">Quality</span>
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={local.quality}
            onValueChange={(value) => value && controller.setQuality(value as ShareQuality)}
            aria-label="Picture quality"
          >
            {SHARE_QUALITIES.map((quality) => (
              <ToggleGroupItem key={quality} value={quality}>
                {SHARE_QUALITY_INFO[quality].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {live && state && (
        <section aria-label="Watching" className="flex flex-col gap-1">
          <h3 className="text-13 font-semibold">
            Watching ({state.viewers.length}/{cap})
          </h3>
          <ul className="flex flex-col gap-0.5 text-13">
            {view.people
              .filter((person) => person.sub !== state.presenter)
              .map((person) => (
                <li key={person.sub} className="flex items-center gap-2">
                  {state.viewers.includes(person.sub) ? (
                    <Eye aria-hidden className="size-4 text-secondary" />
                  ) : (
                    <span aria-hidden>·</span>
                  )}
                  <span className="min-w-0 truncate">
                    <PersonLink sub={person.sub} name={names.get(person.sub) ?? "Someone"} />
                  </span>
                  {!state.viewers.includes(person.sub) && <span className="text-12 text-tertiary">not watching</span>}
                </li>
              ))}
          </ul>
        </section>
      )}

      {!live && canPresent && (
        <p className="text-12 text-secondary">
          Tip: pick a single window rather than the whole screen, so only that window is shown.
        </p>
      )}
      {!canPresent && <p className="text-12 text-secondary">{SHARE_ERROR_TEXT.unsupported}</p>}
      {muted && !presenting && <p className="text-12 text-secondary">{SHARE_ERROR_TEXT.muted}</p>}
      <p className="text-12 text-tertiary">
        The picture goes straight from the presenter's browser to the people in this room. Plaza does not record or keep
        it.
      </p>
    </div>
  );
}
