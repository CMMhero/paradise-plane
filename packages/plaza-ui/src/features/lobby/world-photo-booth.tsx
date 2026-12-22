import {
  PHOTO_BACKDROPS,
  PHOTO_EXPRESSIONS,
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  PHOTO_LAYOUTS,
  PHOTO_MAX_PEOPLE,
  PHOTO_POSES,
  PHOTO_STICKERS,
  PHOTO_BUBBLE_MAX,
  type PhotoConfig,
} from "@plaza/contracts";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { BoothPreview } from "./photobooth/booth-preview";
import { useBooth } from "./photobooth/booth-hooks";
import { BACKDROP_NAMES, FRAME_NAMES } from "./photobooth/looks";
import { PhotoGallery } from "./photobooth/photo-gallery";
import { EXPRESSIONS, POSES } from "./photobooth/poses";
import { downloadPhoto, sharePhoto } from "./photobooth/save";
import { uploadPhoto, useRefreshPhotos } from "./photobooth/photos-api";
import { type Scene } from "./photobooth/scene";
import { useLobbyView } from "./use-lobby-session";
import type { ObjectPanelProps } from "./world-objects";
import { markUse } from "./world-play";
import { PersonLink } from "../profiles/profile-popup";

const LAYOUT_NAMES = { single: "Single", grid4: "2x2 strip", vertical4: "4 in a column", wide: "Wide group" } as const;
const FILTER_NAMES = {
  none: "None",
  sepia: "Sepia",
  mono: "Mono",
  cool: "Cool",
  warm: "Warm",
  vivid: "Vivid",
  vintage: "Vintage",
} as const;
const STICKER_NAMES = {
  partyhat: "🎉 Party hat",
  sunglasses: "🕶️ Sunglasses",
  crown: "👑 Crown",
  speech: "💬 Speech bubble",
  confetti: "🎊 Confetti",
  hearts: "💕 Hearts",
} as const;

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
      className={`rounded-md border px-2 py-1 text-12 outline-none focus-visible:ring-2 focus-visible:ring-accent-primary ${
        on ? "border-accent-primary bg-accent-primary/10 text-primary" : "border-subtle bg-layer-2 text-secondary"
      }`}
    >
      {children}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-12 font-medium text-secondary">{label}</legend>
      <div className="flex flex-wrap gap-1">{children}</div>
    </fieldset>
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
    const session = store.getView().session;
    if (!session) return null;
    const shot = session.people.map((p) => {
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
    if (shot.some((p) => !p.avatar)) return null;
    return {
      config: session.config,
      shots: [shot as Scene["shots"][number]],
      takenAt: new Date(),
      roomName: "Lounge",
    };
  }, [lobby.people, lobby.me?.avatar, store]);

  const me = view.session?.people.find((p) => p.sub === lobby.you);
  const config = view.session?.config;
  const setConfig = (patch: Partial<PhotoConfig>) => store.config(patch);
  const countdown = counting ? store.countdownNow() : null;
  void now;
  const flash = view.flashAt !== null && Date.now() - view.flashAt < 350;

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
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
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
        <img
          src={view.result.url}
          alt="Your photo"
          className="max-h-[48vh] w-auto max-w-full rounded-md shadow-overlay-100"
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button disabled={saving} onClick={() => void save()}>
            Save to my gallery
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
          {view.host ? (
            <Button variant="secondary" onClick={() => store.retake()}>
              Retake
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

  const busy = view.phase === "countdown" || view.phase === "composing";
  return (
    <div className="flex flex-col gap-3 p-4">
      {header}
      <div className="relative flex justify-center">
        <BoothPreview scene={sceneNow} />
        {flash ? <div className="pointer-events-none absolute inset-0 rounded-md bg-white/90" aria-hidden /> : null}
        {countdown?.phase === "count" ? (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-[96px] font-bold text-white drop-shadow-lg"
            aria-live="assertive"
          >
            {countdown.label}
          </div>
        ) : null}
        {view.phase === "composing" ? (
          <div className="absolute inset-0 flex items-center justify-center rounded-md bg-black/40 text-14 text-white">
            Developing...
          </div>
        ) : null}
        {view.phase === "error" ? (
          <p className="absolute inset-0 flex items-center justify-center rounded-md bg-black/50 p-4 text-center text-14 text-white">
            The picture could not be made in this browser.
          </p>
        ) : null}
      </div>

      <ol className="flex flex-wrap gap-1 text-12" aria-label="People in the studio">
        {people.map((p, i) => (
          <li key={p.sub} className="max-w-full truncate rounded-full bg-layer-2 px-2 py-0.5">
            {i + 1}. <PersonLink sub={p.sub} name={p.name} />
            {p.sub === view.session?.host ? " ★" : ""}
          </li>
        ))}
      </ol>

      <Group label="Your pose">
        {PHOTO_POSES.map((id) => (
          <Chip key={id} on={me?.pose === id} onClick={() => store.pose(id)}>
            {POSES[id].emoji} {POSES[id].name}
          </Chip>
        ))}
      </Group>
      <Group label="Your face">
        {PHOTO_EXPRESSIONS.map((id) => (
          <Chip key={id} on={me?.expression === id} onClick={() => store.expression(id)}>
            {EXPRESSIONS[id].emoji} {EXPRESSIONS[id].name}
          </Chip>
        ))}
      </Group>

      {view.host && config ? (
        <details open className="flex flex-col gap-2">
          <summary className="cursor-pointer text-13 font-medium">Look of the picture</summary>
          <div className="mt-2 flex flex-col gap-2">
            <Group label="Layout">
              {PHOTO_LAYOUTS.map((id) => (
                <Chip key={id} on={config.layout === id} onClick={() => setConfig({ layout: id })}>
                  {LAYOUT_NAMES[id]}
                </Chip>
              ))}
            </Group>
            <Group label="Backdrop">
              {PHOTO_BACKDROPS.map((id) => (
                <Chip key={id} on={config.backdrop === id} onClick={() => setConfig({ backdrop: id })}>
                  {BACKDROP_NAMES[id]}
                </Chip>
              ))}
            </Group>
            <Group label="Frame">
              {PHOTO_FRAMES.map((id) => (
                <Chip key={id} on={config.frame === id} onClick={() => setConfig({ frame: id })}>
                  {FRAME_NAMES[id]}
                </Chip>
              ))}
            </Group>
            <Group label="Filter">
              {PHOTO_FILTERS.map((id) => (
                <Chip key={id} on={config.filter === id} onClick={() => setConfig({ filter: id })}>
                  {FILTER_NAMES[id]}
                </Chip>
              ))}
            </Group>
            <Group label="Stickers and props">
              {PHOTO_STICKERS.map((id) => (
                <Chip
                  key={id}
                  on={config.stickers.includes(id)}
                  onClick={() =>
                    setConfig({
                      stickers: config.stickers.includes(id)
                        ? config.stickers.filter((s) => s !== id)
                        : [...config.stickers, id],
                    })
                  }
                >
                  {STICKER_NAMES[id]}
                </Chip>
              ))}
            </Group>
            {config.stickers.includes("speech") ? (
              <BubbleInput value={config.bubble} onCommit={(bubble) => setConfig({ bubble })} />
            ) : null}
          </div>
        </details>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {view.host ? (
          <Button disabled={busy} onClick={() => store.start()}>
            {view.phase === "countdown"
              ? "Smile..."
              : people.length > 1
                ? "📸 Take photo for everyone"
                : "📸 Take photo"}
          </Button>
        ) : (
          <p className="text-13 text-secondary">The host starts the countdown.</p>
        )}
        {view.host && busy ? (
          <Button variant="secondary" onClick={() => store.cancel()}>
            Stop
          </Button>
        ) : null}
        <Button variant="secondary" onClick={() => (view.host ? store.end() : store.leave())}>
          {view.host ? "Close studio" : "Leave"}
        </Button>
      </div>
      {galleryDialog}
    </div>
  );
}

function BubbleInput({ value, onCommit }: { value: string; onCommit: (text: string) => void }) {
  const [text, setText] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value);
    }
  }, [value]);
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <label className="flex flex-col gap-1 text-12 text-secondary">
      Speech bubble text
      {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
      <input
        className="rounded-md border border-subtle bg-layer-2 px-2 py-1 text-14 text-primary"
        value={text}
        maxLength={PHOTO_BUBBLE_MAX}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onCommit(text.trim())}
        onKeyDown={(e) => e.key === "Enter" && onCommit(text.trim())}
      />
    </label>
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
