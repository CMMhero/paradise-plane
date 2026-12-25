import {
  ROOM_FILE_ACCEPT,
  ROOM_FILE_MAX_BYTES,
  ROOM_FILES_PER_LINE,
  RoomFile,
  roomFilesText,
  type RoomFileRefusal,
} from "@plaza/contracts";
import { Download, FileText, ImagePlus, LoaderCircle, Paperclip, RotateCw, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { apiFetch } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import type { ChatFile } from "./lobby-state";

/*
 * Pictures and documents in the room's chat (contracts `lobby-files.ts`): added here, uploaded at once, sent with the line. They
 * go when the chat does. The api needs the sign-in header, so a picture is fetched and shown from memory.
 */

const REFUSED: Record<RoomFileRefusal, string> = {
  type: "This kind of file does not work here",
  too_big: "Too large. 8 MB at most",
  rate_limited: "Too many at once. Try again in a moment",
  muted: "You cannot send files right now",
  too_many: "Send or remove the others first",
  failed: "Did not upload",
};

export type Upload = {
  key: number;
  source: File;
  /** An object URL of a picture. */
  preview: string | null;
  /** Set once it is on the server. */
  file: RoomFile | null;
  /** Null while uploading or done. */
  error: string | null;
};

const pathOf = (id: string) => `/lobby/files/${id}`;
const isPicture = (file: File) => file.type.startsWith("image/");
export const sizeText = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** The event of a chat line. A line of files alone carries words for browsers that do not know files. */
export const chatEvent = (text: string, mentions?: string[], files?: readonly RoomFile[]) => ({
  kind: "chat" as const,
  text: text || roomFilesText(files ?? []),
  ...(mentions ? { mentions } : {}),
  ...(files?.length ? { files: files.map((file) => file.id), ...(text ? {} : { no_text: true as const }) } : {}),
});

const LONG_SIDE = 2560;
const SENT_AS_IS = 2 * 1024 * 1024;

/** A phone's photo made smaller, and one the room does not take (HEIC) made into a JPEG where the browser can read it. */
async function shrunk(file: File): Promise<File> {
  const known = /^image\/(jpeg|png|webp|gif)$/.test(file.type);
  if (!isPicture(file) || file.type === "image/gif" || file.type === "image/svg+xml") return file;
  if (known && file.size <= SENT_AS_IS) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || (known && blob.size >= file.size)) return file;
    return new File([blob], `${file.name.replace(/\.[^.]*$/, "")}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

async function upload(source: File): Promise<RoomFile | RoomFileRefusal> {
  const file = await shrunk(source);
  if (file.size > ROOM_FILE_MAX_BYTES) return "too_big";
  const form = new FormData();
  form.append("file", file, file.name);
  try {
    const response = await apiFetch("/lobby/files", { method: "POST", body: form });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) return RoomFile.parse(body);
    const error = (body as { error?: RoomFileRefusal } | null)?.error;
    return error && error in REFUSED ? error : response.status === 413 ? "too_big" : "failed";
  } catch {
    return "failed";
  }
}
const forget = (id: string) => void apiFetch(pathOf(id), { method: "DELETE" }).catch(() => {});

export type RoomUploads = ReturnType<typeof useRoomUploads>;

/** The files of the line being written. */
export function useRoomUploads() {
  const [items, setItems] = useState<Upload[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const live = useRef(items);
  live.current = items;
  const nextKey = useRef(0);
  const set = (change: (items: Upload[]) => Upload[]) => setItems((live.current = change(live.current)));

  const start = (item: Upload) =>
    void upload(item.source).then((result) => {
      // Removed, or the chat closed, while it was on its way.
      if (!live.current.some((one) => one.key === item.key)) {
        if (typeof result !== "string") forget(result.id);
        return;
      }
      const done = typeof result === "string" ? { error: REFUSED[result] } : { file: result };
      set((all) => all.map((one) => (one.key === item.key ? { ...one, ...done } : one)));
    });

  useEffect(
    () => () => {
      for (const { preview, file } of live.current) {
        if (preview) URL.revokeObjectURL(preview);
        if (file) forget(file.id);
      }
      live.current = [];
    },
    [],
  );

  return {
    items,
    tooMany,
    /** Everything is on the server (or there is nothing). */
    ready: items.every((item) => item.file),
    add(files: readonly File[]) {
      const room = ROOM_FILES_PER_LINE - live.current.length;
      setTooMany(files.length > room);
      const added = files.slice(0, Math.max(0, room)).map((source) => ({
        key: nextKey.current++,
        source,
        preview: isPicture(source) ? URL.createObjectURL(source) : null,
        file: null,
        error: null,
      }));
      set((all) => [...all, ...added]);
      added.forEach(start);
    },
    retry(key: number) {
      const item = live.current.find((one) => one.key === key);
      if (!item) return;
      set((all) => all.map((one) => (one.key === key ? { ...one, error: null } : one)));
      start(item);
    },
    remove(key: number) {
      const item = live.current.find((one) => one.key === key);
      if (item?.preview) URL.revokeObjectURL(item.preview);
      if (item?.file) forget(item.file.id);
      setTooMany(false);
      set((all) => all.filter((one) => one.key !== key));
    },
    /** They went out with a line: gone here, kept on the server. */
    clear() {
      for (const { preview } of live.current) if (preview) URL.revokeObjectURL(preview);
      setTooMany(false);
      set(() => []);
    },
  };
}

export function ChatAttachButtons({
  disabled,
  onFiles,
}: {
  disabled: boolean;
  onFiles: (files: readonly File[]) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const open = (accept: string) => {
    picker.current!.accept = accept;
    picker.current!.click();
  };
  return (
    <div className="flex shrink-0">
      {/* oxlint-disable-next-line react/forbid-elements -- a hidden file picker, opened by the buttons */}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label="Files for the chat"
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          // The same file can be picked again.
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-9 text-secondary pointer-coarse:h-11 pointer-coarse:w-9"
        aria-label="Attach a file"
        disabled={disabled}
        onClick={() => open(ROOM_FILE_ACCEPT)}
      >
        <Paperclip aria-hidden />
      </Button>
      {/* A phone offers its camera and gallery only when just pictures are asked for. */}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="hidden text-secondary pointer-coarse:inline-flex pointer-coarse:h-11 pointer-coarse:w-9"
        aria-label="Add a photo"
        disabled={disabled}
        onClick={() => open("image/*")}
      >
        <ImagePlus aria-hidden />
      </Button>
    </div>
  );
}

/** What goes out with the next line. */
export function ChatTray({ uploads }: { uploads: RoomUploads }) {
  if (uploads.items.length === 0) return null;
  return (
    <div className="flex shrink-0 flex-col gap-1">
      <ul className="flex gap-2 overflow-x-auto" aria-label="Files to send">
        {uploads.items.map(({ key, source, preview, file, error }) => (
          <li
            key={key}
            className={cn(
              "flex max-w-56 shrink-0 items-center gap-2 rounded-lg border bg-layer-1 p-1.5 text-12",
              error ? "border-danger-strong" : "border-subtle",
            )}
          >
            {preview ? (
              <img src={preview} alt="" className="size-10 shrink-0 rounded-md object-cover" />
            ) : (
              <FileText aria-hidden className="size-6 shrink-0 text-tertiary" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{source.name}</span>
              <span
                role={error ? "alert" : "status"}
                className={cn("flex items-center gap-1", error ? "text-danger-primary" : "text-secondary")}
              >
                {error ?? (file ? sizeText(file.size) : "Uploading")}
                {!file && !error && <LoaderCircle aria-hidden className="size-3 motion-safe:animate-spin" />}
              </span>
            </span>
            {error && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 pointer-coarse:size-11"
                aria-label={`Try ${source.name} again`}
                onClick={() => uploads.retry(key)}
              >
                <RotateCw aria-hidden />
              </Button>
            )}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8 pointer-coarse:size-11"
              aria-label={`Remove ${source.name}`}
              onClick={() => uploads.remove(key)}
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <p className="px-1 text-12 text-tertiary">
        Disappears with the chat{uploads.tooMany && `. ${ROOM_FILES_PER_LINE} files per message at most`}
      </p>
    </div>
  );
}

/** The bytes as an object URL: null while loading, false when they are gone. */
function usePicture(id: string, wanted: boolean): string | null | false {
  const [url, setUrl] = useState<string | null | false>(null);
  useEffect(() => {
    if (!wanted) return;
    let made: string | null = null;
    let over = false;
    void apiFetch(pathOf(id))
      .then((response) => (response.ok ? response.blob() : null))
      .catch(() => null)
      .then((blob) => {
        if (!over) setUrl(blob ? (made = URL.createObjectURL(blob)) : false);
      });
    return () => {
      over = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, wanted]);
  return url;
}

async function download(file: ChatFile): Promise<boolean> {
  const response = await apiFetch(pathOf(file.id)).catch(() => null);
  if (!response?.ok) return false;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

/** A line's pictures and documents. */
export function ChatFiles({ files, canRemove }: { files: readonly ChatFile[]; canRemove: boolean }) {
  return (
    <ul className="my-1 flex flex-wrap items-start gap-1.5">
      {files.map((file) => (
        <li key={file.id} className="relative max-w-full">
          {file.gone ? (
            <Gone />
          ) : file.kind === "image" ? (
            <ChatPicture file={file} single={files.length === 1} />
          ) : (
            <ChatDocument file={file} canRemove={canRemove} />
          )}
          {canRemove && !file.gone && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              // Bubbles recolor the usual surfaces: on a picture the button brings its own.
              className={cn(
                "absolute top-1 right-1 size-7 pointer-coarse:size-9",
                file.kind === "image" && "bg-black/55 text-white hover:bg-black/70 hover:text-white",
              )}
              aria-label={`Remove ${file.name} from the chat`}
              onClick={() => forget(file.id)}
            >
              <Trash2 aria-hidden className="size-3.5" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

const Gone = () => (
  <span className="block rounded-lg border border-dashed border-subtle px-3 py-2 text-12 text-tertiary">
    No longer available
  </span>
);

function ChatPicture({ file, single }: { file: ChatFile; single: boolean }) {
  const [open, setOpen] = useState(false);
  const url = usePicture(file.id, true);
  if (url === false) return <Gone />;
  const [w, h] = [file.w ?? 4, file.h ?? 3];
  // The place is there before the picture: its size follows from the pixels the server read.
  const height = single ? Math.min(200, Math.max(64, h), (240 * h) / w) : 96;
  return (
    <>
      {/* oxlint-disable-next-line react/forbid-elements -- the picture itself is the tap target; Button's chrome does not fit */}
      <button
        type="button"
        aria-label={`Open ${file.name}`}
        disabled={!url}
        onClick={() => setOpen(true)}
        style={{ height: Math.max(48, height), aspectRatio: single ? `${w} / ${h}` : "1" }}
        className="block max-w-full overflow-hidden rounded-lg bg-layer-2 outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
      >
        {url && <img src={url} alt={file.name} className="size-full object-cover" />}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] sm:w-fit sm:max-w-[92vw]">
          <DialogHeader>
            <DialogTitle className="truncate pr-8 text-14">{file.name}</DialogTitle>
            <DialogDescription>Disappears with the chat</DialogDescription>
          </DialogHeader>
          {url && (
            <img src={url} alt={file.name} className="mx-auto max-h-[72dvh] max-w-full rounded-md object-contain" />
          )}
          <Button type="button" variant="outline" className="self-center" onClick={() => void download(file)}>
            <Download aria-hidden />
            Download
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ChatDocument({ file, canRemove }: { file: ChatFile; canRemove: boolean }) {
  const [gone, setGone] = useState(false);
  if (gone) return <Gone />;
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={`Download ${file.name}`}
      className={cn("h-auto max-w-64 justify-start gap-2 py-2 text-left", canRemove && "pr-11")}
      onClick={() => void download(file).then((ok) => setGone(!ok))}
    >
      <FileText aria-hidden className="shrink-0" />
      <span className="min-w-0">
        <span className="block truncate">{file.name}</span>
        <span className="block text-12 text-secondary">{sizeText(file.size)}</span>
      </span>
    </Button>
  );
}
