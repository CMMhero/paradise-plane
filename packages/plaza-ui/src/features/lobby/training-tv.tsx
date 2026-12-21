import { shareScreenDef, type RoomObject } from "@plaza/contracts";
import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { SharePanel } from "./panel-share";
import { WatchPanel } from "./panel-watch";
import { TRAINING_TV_BEZEL } from "./room-art-upstairs";
import { drawShareIdle, drawShareLive, liveShareOn } from "./share-draw";
import { useShare } from "./share-store";
import { drawTv, drawWatchTv } from "./watch-draw";
import { watchOf } from "./watch-store";
import type { ObjectHandler, ObjectPanelProps } from "./world-objects";
import { readPlay } from "./world-play";

/**
 * The training room's big wall TV (bind `training-display`, object `tv-training`). It is two
 * things at once: the room's watch-together TV (lobby-watch.ts) and its share screen
 * (`SHARE_SCREENS` in lobby-share.ts). A live share wins the glass; with nobody presenting it shows
 * the video the room is watching, else the pretend channel from a remote, else the idle card (the
 * time and the next session). The lectern (`meetingpodium`) opens the Share panel straight away.
 */

/** The glass of TV `o`, where the share and the idle card are drawn. */
export const trainingGlass = (o: RoomObject): RoomObject => ({
  ...o,
  x: o.x + TRAINING_TV_BEZEL,
  y: o.y + TRAINING_TV_BEZEL,
  w: o.w - TRAINING_TV_BEZEL * 2,
  h: o.h - TRAINING_TV_BEZEL * 2,
});

/** The box the watch layer draws into: it insets 5 itself, so this lands on the same glass. */
const watchBox = (o: RoomObject): RoomObject => ({
  ...o,
  x: o.x + TRAINING_TV_BEZEL - 5,
  y: o.y + TRAINING_TV_BEZEL - 5,
  w: o.w - (TRAINING_TV_BEZEL - 5) * 2,
  h: o.h - (TRAINING_TV_BEZEL - 5) * 2,
});

/** What the TV shows right now: a share beats a video, a video beats a channel, else idle. */
export function trainingTvMode(objectId: string): "share" | "watch" | "channel" | "idle" {
  if (liveShareOn(objectId)) return "share";
  if (watchOf(objectId)?.state.current) return "watch";
  return readPlay<boolean>("tvOn", false) ? "channel" : "idle";
}

export function drawTrainingTv(ctx: CanvasRenderingContext2D, o: RoomObject, now: number): void {
  const live = liveShareOn(o.id);
  if (live) {
    const glass = trainingGlass(o);
    drawShareLive(ctx, glass, live, now);
    // A thin lit rim while live, so the room sees the TV is on at a glance.
    ctx.strokeStyle = live.paused ? "rgba(242,208,107,0.55)" : "rgba(156,196,255,0.6)";
    ctx.lineWidth = 1;
    ctx.strokeRect(glass.x - 0.5, glass.y - 0.5, glass.w + 1, glass.h + 1);
    return;
  }
  if (drawWatchTv(ctx, watchBox(o), now)) return;
  if (readPlay<boolean>("tvOn", false)) return drawTv(ctx, watchBox(o), now);
  drawShareIdle(ctx, trainingGlass(o), now, shareScreenDef("training", o.id)?.idle ?? "Training room", true);
}

/** The TV's panel: presenting and watching together, one tab each. A live share opens on Present. */
export function TrainingTvPanel(props: ObjectPanelProps) {
  const live = useShare(props.object.id)?.state.sid != null;
  const [tab, setTab] = useState<"present" | "watch">(live ? "present" : "watch");
  return (
    <div className="flex flex-col">
      <div className="px-4 pt-4">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={tab}
          onValueChange={(value) => value && setTab(value as "present" | "watch")}
          aria-label="Training TV"
        >
          <ToggleGroupItem value="present">{live ? "🔴 Presentation" : "Present"}</ToggleGroupItem>
          <ToggleGroupItem value="watch">Watch together</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {tab === "present" ? <SharePanel {...props} /> : <WatchPanel {...props} />}
    </div>
  );
}

/** The handler for the training TV (registered by bind in world-handlers-panels.tsx). */
export const trainingTvHandler: ObjectHandler = {
  verb: (object) => (liveShareOn(object.id) ? "Watch the presentation" : "Watch together or present"),
  Panel: TrainingTvPanel,
  draw: drawTrainingTv,
};
