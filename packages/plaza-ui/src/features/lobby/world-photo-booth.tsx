import { PHOTO_MAX_PEOPLE } from "@plaza/contracts";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { BoothControls } from "./photobooth/booth-controls";
import { GridCells, ReviewCells } from "./photobooth/booth-grid";
import { BoothStage } from "./photobooth/booth-stage";
import { BoothPreview } from "./photobooth/booth-preview";
import { useBooth } from "./photobooth/booth-hooks";
import { planLayout } from "./photobooth/layout";
import { PhotoGallery } from "./photobooth/photo-gallery";
import { downloadPhoto, sharePhoto } from "./photobooth/save";
import { uploadPhoto, useRefreshPhotos } from "./photobooth/photos-api";
import { type Scene, type ScenePerson } from "./photobooth/scene";
import { captureSequence, cellCountdown, previewScene } from "./photobooth/sequence";
import { useLobbyView } from "./use-lobby-session";
import type { ObjectPanelProps } from "./world-objects";
import { markUse } from "./world-play";

function Chip({
  on,
  onClick,
  children,
  title,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      type="button"
      // oxlint-disable-next-line react/forbid-dom-props -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
      title={title}
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-9 shrink-0 rounded-md px-2.5 py-1 text-12 whitespace-nowrap outline-none pointer-coarse:min-h-11 focus-visible:ring-2 focus-visible:ring-accent-primary ${
        on
          ? "bg-accent-subtle text-accent-primary"
          : "bg-layer-transparent-hover text-secondary hover:bg-layer-transparent-active"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * The lounge's photo studio. One click starts a session (solo works as it always did: step up,
 * press Take photo); anyone nearby is invited and walks to a numbered spot; everybody picks a pose
 * and a face; the host sets the look and starts the 3-2-1; then each person can download, share
 * or save the picture to their gallery.
 */
export function PhotoBoothPanel({ object }: ObjectPanelProps) {
  const lobby = useLobbyView();
  const { view, store } = useBooth();
  const refresh = useRefreshPhotos();
  const [gallery, setGallery] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [replace, setReplace] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => markUse(object.id, view.flashAt ?? 0), [object.id, view.flashAt]);

  // The countdown's digits and the flash tick on animation frames, from the synced clock.
  const counting = view.phase === "countdown";
  useEffect(() => {
    if (!counting) return;
    let raf = 0;
    const loop = () => {
      setNow(store.serverNow());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [counting, store]);

  const people = view.session?.people ?? [];
  const sceneNow = useCallback((): Scene | null => {
    const current = store.getView();
    const session = current.session;
    if (!session) return null;
    const live = session.people.map((p) => {
      const look = lobby.people.find((person) => person.sub === p.sub);
      return {
        sub: p.sub,
        name: p.name,
        avatar: look?.avatar ?? lobby.me?.avatar,
        initials: look?.initials ?? p.name.slice(0, 2).toUpperCase(),
        pose: p.pose,
        expression: p.expression,
      };
    });
    if (live.some((p) => !p.avatar)) return null;
    const sequence = captureSequence({
      layout: session.config.layout,
      phase: current.phase,
      captured: current.stills.map((s) => s !== null),
      retake: current.retake,
    });
    return previewScene(
      { config: session.config, takenAt: new Date(), roomName: "Lounge" },
      live as ScenePerson[],
      sequence,
      current.stills,
      current.stillTimes,
    );
  }, [lobby.people, lobby.me?.avatar, store]);

  const me = view.session?.people.find((p) => p.sub === lobby.you);
  const config = view.session?.config;
  const countdown = counting ? store.countdownNow() : null;
  void now;
  const flash = view.flashAt !== null && Date.now() - view.flashAt < 350;
  const sequence = captureSequence({
    layout: config?.layout ?? "single",
    phase: view.phase,
    captured: view.stills.map((s) => s !== null),
    retake: view.retake,
  });

  async function save(replaceOldest = false) {
    const result = view.result;
    if (!result) return;
    setSaving(true);
    const out = await uploadPhoto(result.blob, {
      taken_at: result.scene.takenAt.toISOString(),
      participants: result.participants,
      layout: result.scene.config.layout,
      caption: "",
      poses: result.poses,
      replace_oldest: replaceOldest,
    });
    setSaving(false);
    if (out.ok) {
      setReplace(null);
      setNote("Saved to your gallery.");
      void refresh();
    } else if (out.reason === "full") setReplace(out.oldest.taken_at);
    else setNote(out.reason === "rate_limited" ? "Slow down a little, then save again." : "Could not save. Try again.");
  }

  if (!lobby.you) return <p className="p-6 text-center text-14 text-secondary">Step into the room first.</p>;

  const header = (
    <div className="flex items-center justify-between gap-2">
      <p className="text-13 text-secondary">
        {people.length > 0 ? `${people.length} of ${PHOTO_MAX_PEOPLE} in the studio` : "Photo studio"}
      </p>
      <div className="flex gap-1">
        {/* oxlint-disable-next-line react/forbid-component-props -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
        <Chip on={view.muted} onClick={() => store.setMuted(!view.muted)} title="Countdown and shutter sounds">
          {view.muted ? "🔇 Muted" : "🔔 Sound"}
        </Chip>
        <Button variant="secondary" size="sm" onClick={() => setGallery(true)}>
          My photos
        </Button>
      </div>
    </div>
  );

  const galleryDialog = (
    <Dialog open={gallery} onOpenChange={setGallery}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
        <DialogTitle>My photos</DialogTitle>
        <PhotoGallery />
      </DialogContent>
    </Dialog>
  );

  if (!view.session && !view.result) {
    return (
      <div className="flex flex-col gap-3 p-4">
        {header}
        <p className="text-14 text-secondary">
          Pose with up to eight people, pick a backdrop and a frame, and keep the picture. Anyone nearby gets an invite.
        </p>
        {view.refusal ? (
          <p role="status" className="text-13 text-danger-primary">
            {refusalText(view.refusal)}
          </p>
        ) : null}
        <Button onClick={() => store.open()}>📸 Start a photo</Button>
        {galleryDialog}
      </div>
    );
  }

  if (view.invited && !view.joined) {
    return (
      <div className="flex flex-col gap-3 p-4">
        {header}
        <p className="text-14">Join photo at the booth? ({people.length} so far)</p>
        <div className="flex gap-2">
          <Button onClick={() => store.join()}>Join</Button>
          <Button variant="secondary" onClick={() => store.decline()}>
            Not now
          </Button>
        </div>
        {galleryDialog}
      </div>
    );
  }

  if (view.phase === "review" && view.result) {
    return (
      <div className="flex flex-col items-center gap-3 p-4">
        {header}
        <div className="relative w-fit max-w-full" data-testid="booth-review">
          <img
            src={view.result.url}
            alt="Your photo"
            className="block max-h-[56dvh] w-auto max-w-full rounded-md shadow-overlay-100"
          />
          {view.host && view.session ? (
            <ReviewCells
              plan={planLayout(view.result.scene.config.layout, view.result.scene.config.frame)}
              onRetake={(cell) => store.retake(cell)}
            />
          ) : null}
        </div>
        {view.host && view.session && view.result.scene.shots.length > 1 ? (
          <p className="text-12 text-secondary">Tap a shot to retake just that one.</p>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2">
          <Button disabled={saving} aria-busy={saving} onClick={() => void save()}>
            {saving ? "Saving..." : "Save to my gallery"}
          </Button>
          <Button variant="secondary" onClick={() => downloadPhoto(view.result!.url, view.result!.blob.type)}>
            Download
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              void sharePhoto(view.result!.url, view.result!.blob.type).then((o) =>
                setNote(
                  o === "copied"
                    ? "Copied to the clipboard."
                    : o === "unsupported"
                      ? "Sharing is not available here."
                      : null,
                ),
              )
            }
          >
            Share
          </Button>
          {view.host && view.session ? (
            <Button variant="secondary" onClick={() => store.retake()}>
              {view.result.scene.shots.length > 1 ? "Retake all" : "Retake"}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => store.leave()}>
            Done
          </Button>
        </div>
        {replace ? (
          <div role="alert" className="flex flex-col items-center gap-2 rounded-md bg-layer-2 p-3 text-13">
            <p>Your gallery is full. Replace your oldest photo ({new Date(replace).toLocaleDateString()})?</p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void save(true)}>
                Replace it
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setReplace(null)}>
                Keep it
              </Button>
            </div>
          </div>
        ) : null}
        {note ? (
          <p role="status" className="text-13 text-secondary">
            {note}
          </p>
        ) : null}
        {galleryDialog}
      </div>
    );
  }

  const plan = planLayout(config?.layout ?? "single", config?.frame ?? "classic");
  return (
    <div className="flex flex-col">
      <BoothStage
        preview={
          <BoothPreview scene={sceneNow} width={384}>
            <GridCells
              plan={plan}
              sequence={sequence}
              countLabel={cellCountdown(countdown)}
              flashCell={flash ? view.shot : null}
            />
          </BoothPreview>
        }
        toolbar={
          <BoothControls
            host={view.host}
            hostSub={view.session?.host ?? null}
            people={people}
            me={me}
            config={config}
            muted={view.muted}
            onPose={(pose) => store.pose(pose)}
            onExpression={(expression) => store.expression(expression)}
            onConfig={(patch) => store.config(patch)}
            onMuted={(muted) => store.setMuted(muted)}
            onGallery={() => setGallery(true)}
            onExit={() => (view.host ? store.end() : store.leave())}
          />
        }
        phase={view.phase}
        host={view.host}
        people={people.length}
        sequence={sequence}
        onStart={() => store.start()}
        onCancel={() => store.cancel()}
      />
      <div className="flex flex-col gap-3 p-4 pt-2">
        <section data-testid="booth-gallery" aria-label="My photos" className="flex flex-col gap-2">
          <h3 className="text-13 font-medium text-secondary">My photos</h3>
          <PhotoGallery />
        </section>
        {galleryDialog}
      </div>
    </div>
  );
}

const refusalText = (reason: string) =>
  reason === "far"
    ? "Step closer to the booth."
    : reason === "full"
      ? "The studio is full."
      : reason === "cooldown"
        ? "Just a moment, you only just arrived."
        : "That did not work. Try again.";
