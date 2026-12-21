const extOf = (mime: string) => (mime === "image/webp" ? "webp" : "png");

/** The saved file's name: `plaza-photo-2026-12-21-1530.png`. */
export function photoFileName(mime: string, at: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `plaza-photo-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}.${extOf(mime)}`;
}

/** Downloads an image behind an object URL. */
export function downloadPhoto(url: string, mime: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = photoFileName(mime);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export type ShareOutcome = "shared" | "copied" | "unsupported" | "cancelled";

/**
 * Shares the image with the Web Share API where files can be shared; otherwise copies it to the
 * clipboard (PNG only: that is what browsers accept); otherwise says it is unsupported.
 */
export async function sharePhoto(url: string, mime: string, text = ""): Promise<ShareOutcome> {
  const blob = await fetch(url).then((r) => r.blob());
  const file = new File([blob], photoFileName(mime), { type: mime });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text });
      return "shared";
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") return "cancelled";
    }
  }
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      const png = mime === "image/png" ? blob : await toPng(blob);
      if (png) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        return "copied";
      }
    }
  } catch {
    // Falls through.
  }
  return "unsupported";
}

async function toPng(blob: Blob): Promise<Blob | null> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
