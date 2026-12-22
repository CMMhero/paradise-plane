import type { PhotoItem } from "@plaza/contracts";
import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../../components/ui/dialog";
import { downloadPhoto, sharePhoto } from "./save";
import { useDeletePhoto, usePhotos, usePhotoUrl } from "./photos-api";

function Thumb({ photo, onOpen }: { photo: PhotoItem; onOpen: () => void }) {
  const url = usePhotoUrl(photo.image);
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      type="button"
      onClick={onOpen}
      className="aspect-[4/5] overflow-hidden rounded-md bg-layer-transparent-hover outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
      aria-label={`Open photo from ${new Date(photo.taken_at).toLocaleDateString()}`}
    >
      {url ? <img src={url} alt="" loading="lazy" className="size-full object-cover" /> : null}
    </button>
  );
}

function Viewer({ photo, onClose }: { photo: PhotoItem; onClose: () => void }) {
  const url = usePhotoUrl(photo.image);
  const remove = useDeletePhoto();
  const [confirm, setConfirm] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="sr-only">Photo</DialogTitle>
        {url ? (
          <img
            src={url}
            alt={photo.caption || "A photo from the Plaza studio"}
            className="max-h-[70vh] w-full rounded-md object-contain"
          />
        ) : null}
        <p className="text-13 text-secondary">
          {new Date(photo.taken_at).toLocaleString()} · {photo.participants.map((p) => p.name).join(", ")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!url} onClick={() => url && downloadPhoto(url, photo.mime)}>
            Download
          </Button>
          <Button
            variant="secondary"
            disabled={!url}
            onClick={() => url && void sharePhoto(url, photo.mime, photo.caption)}
          >
            Share
          </Button>
          {confirm ? (
            <Button
              variant="secondary"
              disabled={remove.isPending}
              onClick={() => remove.mutate(photo.id, { onSuccess: onClose })}
            >
              Really delete?
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setConfirm(true)}>
              Delete
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * My photo gallery: a grid, a viewer with download, share and delete. Mount it where it belongs
 * (the Collection page's Photos tab); it fetches its own data.
 */
export function PhotoGallery() {
  const photos = usePhotos();
  const [open, setOpen] = useState<PhotoItem | null>(null);
  const items = photos.data?.pages.flatMap((page) => page.photos) ?? [];
  const first = photos.data?.pages[0];
  if (photos.isPending) return <p className="p-4 text-14 text-secondary">Loading photos...</p>;
  if (photos.isError) return <p className="p-4 text-14 text-secondary">Could not load your photos.</p>;
  return (
    <section aria-label="My photos" className="flex flex-col gap-3">
      <p className="text-13 text-secondary tabular-nums">
        {first?.total ?? 0} of {first?.max ?? 50} saved
      </p>
      {items.length === 0 ? (
        <p className="text-14 text-secondary">No photos yet. Take one at the studio in the Lounge.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((photo) => (
            <Thumb key={photo.id} photo={photo} onOpen={() => setOpen(photo)} />
          ))}
        </div>
      )}
      {photos.hasNextPage ? (
        <Button variant="secondary" disabled={photos.isFetchingNextPage} onClick={() => void photos.fetchNextPage()}>
          Load more
        </Button>
      ) : null}
      {open ? <Viewer photo={open} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
