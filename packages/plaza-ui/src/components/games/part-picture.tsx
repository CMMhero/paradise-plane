import type { PartRound, PuzzleDate } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";
import { fetchPartPicture } from "../../lib/games-api";

/** Every card render has this size. */
const ART = { width: 560, height: 400 };
/** The renders have a soft shadow under the part; only what is nearly solid is the part itself. */
const SOLID = 235;
const SAMPLE = 4;

type Picture = {
  url: string;
  /** The part's own box in the render, and its solid pixels to aim a crop at. */
  box: { x: number; y: number; width: number; height: number };
  solid: readonly (readonly [x: number, y: number])[];
};

/** Reads where the part is in its render, so any render, old or new, fills the stage and a crop never shows empty space. */
async function readPicture(blob: Blob): Promise<Picture> {
  const bitmap = await createImageBitmap(blob);
  const width = ART.width / SAMPLE;
  const height = ART.height / SAMPLE;
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const solid: [number, number][] = [];
  let [left, top, right, bottom] = [width, height, 0, 0];
  if (context) {
    context.drawImage(bitmap, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3]! < SOLID) continue;
        [left, top, right, bottom] = [
          Math.min(left, x),
          Math.min(top, y),
          Math.max(right, x + 1),
          Math.max(bottom, y + 1),
        ];
        if (x % 2 === 0 && y % 2 === 0) solid.push([x * SAMPLE, y * SAMPLE]);
      }
    }
  }
  const box =
    right > left
      ? { x: left * SAMPLE, y: top * SAMPLE, width: (right - left) * SAMPLE, height: (bottom - top) * SAMPLE }
      : { x: 0, y: 0, ...ART };
  return { url: URL.createObjectURL(blob), box, solid };
}

/** The picture of a round. Kept for the visit, so the reveal and the review do not fetch it again. */
export function usePartPicture(date: PuzzleDate, round: number, enabled = true) {
  return useQuery({
    queryKey: ["part-picture", date, round],
    queryFn: async () => readPicture(await fetchPartPicture(date, round)),
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** How far in a crop starts, per look. */
const ZOOM = [3.7, 1.9, 1];
const COVER_FILTER: Record<PartRound["cover"], readonly string[]> = {
  crop: ["none", "none", "none"],
  shadow: ["url(#pz-silhouette)", "grayscale(1) blur(15px)", "none"],
  blur: ["blur(30px)", "blur(13px)", "none"],
};

/** The stage: the render, hidden by a tight crop, as a silhouette or blurred, and shown a little more with every look. */
export function PartPicture({
  picture,
  round,
  label,
}: {
  picture: Picture;
  round: Pick<PartRound, "cover" | "look" | "focus" | "over" | "points">;
  label: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const node = stage.current;
    if (!node) return;
    const read = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const look = round.over ? 2 : round.look;
  const { box, solid } = picture;
  let style: React.CSSProperties = { visibility: "hidden" };
  if (size) {
    const fit = Math.min((size.width * 0.84) / box.width, (size.height * 0.84) / box.height);
    const zoom = round.cover === "crop" ? ZOOM[look]! : 1;
    const want = { x: box.x + box.width * round.focus.x, y: box.y + box.height * round.focus.y };
    let aim = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (zoom > 1) {
      let nearest = Infinity;
      for (const [x, y] of solid) {
        const distance = Math.hypot(x - want.x, y - want.y);
        if (distance < nearest) [nearest, aim] = [distance, { x, y }];
      }
    }
    const scale = fit * zoom;
    style = {
      transform: `translate(${size.width / 2 - aim.x * scale}px, ${size.height / 2 - aim.y * scale}px) scale(${scale})`,
      filter: COVER_FILTER[round.cover][look],
    };
  }
  return (
    <div
      ref={stage}
      className="pz-stage"
      data-named={(round.over && round.points > 0) || undefined}
      role="img"
      aria-label={label}
    >
      <svg width="0" height="0" className="absolute" aria-hidden>
        <filter id="pz-silhouette" colorInterpolationFilters="sRGB">
          <feColorMatrix values="0 0 0 0 .08  0 0 0 0 .1  0 0 0 0 .12  0 0 0 1 0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="8" intercept="-7" />
          </feComponentTransfer>
        </filter>
      </svg>
      <img src={picture.url} alt="" draggable={false} style={style} />
    </div>
  );
}
