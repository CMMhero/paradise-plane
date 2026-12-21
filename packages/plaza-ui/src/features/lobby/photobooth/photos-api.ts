import { PhotoGalleryFull, PhotoItem, PhotoList, type PhotoUploadMeta } from "@plaza/contracts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiFetch } from "../../../lib/api-client";

export const PHOTOS_KEY = ["photos"] as const;

export async function fetchPhotos(cursor: string | null): Promise<PhotoList> {
  const response = await apiFetch(`/photos${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
  if (!response.ok) throw new Error(`photos ${response.status}`);
  return PhotoList.parse(await response.json());
}

export type UploadResult =
  | { ok: true; item: PhotoItem }
  | { ok: false; reason: "full"; oldest: PhotoItem }
  | { ok: false; reason: "failed" | "rate_limited" };

/** Saves a composed photo to my gallery. `replaceOldest` answers the "gallery full" prompt. */
export async function uploadPhoto(
  blob: Blob,
  meta: Omit<PhotoUploadMeta, "replace_oldest" | "poses"> & {
    poses?: PhotoUploadMeta["poses"];
    replace_oldest?: boolean;
  },
): Promise<UploadResult> {
  const form = new FormData();
  form.set(
    "image",
    new File([blob], `plaza-photo.${blob.type === "image/webp" ? "webp" : "png"}`, { type: blob.type }),
  );
  form.set("meta", JSON.stringify({ poses: [], replace_oldest: false, ...meta }));
  const response = await apiFetch("/photos", { method: "POST", body: form });
  if (response.status === 201) return { ok: true, item: PhotoItem.parse(await response.json()) };
  if (response.status === 429) return { ok: false, reason: "rate_limited" };
  if (response.status === 409) {
    const full = PhotoGalleryFull.safeParse(await response.json().catch(() => null));
    if (full.success) return { ok: false, reason: "full", oldest: full.data.oldest };
  }
  return { ok: false, reason: "failed" };
}

export async function deletePhotoRequest(id: string): Promise<void> {
  const response = await apiFetch(`/photos/${id}`, { method: "DELETE" });
  if (!response.ok && response.status !== 404) throw new Error(`delete ${response.status}`);
}

/** My gallery, newest first, a page at a time. */
export function usePhotos() {
  return useInfiniteQuery({
    queryKey: PHOTOS_KEY,
    queryFn: ({ pageParam }) => fetchPhotos(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
    staleTime: 30_000,
  });
}

export function useDeletePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deletePhotoRequest,
    onSuccess: () => client.invalidateQueries({ queryKey: PHOTOS_KEY }),
  });
}

export function useRefreshPhotos() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: PHOTOS_KEY });
}

const urls = new Map<string, string>();

/** The image of a saved photo as an object URL (the API wants the bearer token, so `<img src>` cannot fetch it). */
export function usePhotoUrl(image: string | null): string | null {
  const [url, setUrl] = useState<string | null>(image ? (urls.get(image) ?? null) : null);
  useEffect(() => {
    if (!image) return setUrl(null);
    const cached = urls.get(image);
    if (cached) return setUrl(cached);
    let live = true;
    // `image` is `/api/photos/<id>/image`; the client's base already ends in `/api`.
    apiFetch(image.replace(/^\/api/, ""))
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!blob || !live) return;
        const next = URL.createObjectURL(blob);
        urls.set(image, next);
        setUrl(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [image]);
  return url;
}
