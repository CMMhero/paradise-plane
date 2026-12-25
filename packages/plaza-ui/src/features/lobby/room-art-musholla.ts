import {
  MUSHOLLA_WALK,
  RUG_SIZE,
  RUG_XS,
  SHAF_TOPS,
  WUDHU,
  WUDHU_STOOLS,
  type LobbyRoomDef,
  type RoomObject,
} from "@plaza/contracts";
import { celShade } from "./cel";
import { CHROME, EDGE, slab } from "./prop-kit";
import { plant, rgba, rug, shade, type Paint, type Palette, type PathPen } from "./room-art-kit";

/**
 * The musholla's still art (v2.36): a tiled entrance with a coir mat, a green carpeted prayer hall
 * with three rows of sajadah facing the mihrab, a gold Kiblat arrow inlaid in the carpet, and the
 * wudhu area behind its low tiled wall with blue stools and a drain. The mihrab, the Qur'an shelf,
 * the jadwal board and the taps are objects (their art is below, their text and drips are live in
 * world-musholla.tsx). Warm, soft light; no windows.
 *
 * Contracts: lobby-musholla.ts. room-art.ts spreads the tables below in, as it does for the annex.
 */

export const MUSHOLLA_PALETTE: Palette = {
  // Cream stone tiles at the entrance and a soft sage wall with a pale trim.
  floorA: "#ece3d0",
  floorB: "#e1d6bf",
  wall: "#cfdccb",
  wallTrim: "#9db39f",
  window: "#e8f0e4",
};

export const MUSHOLLA_GRADE: [string, number] = ["#ffdba3", 0.07];

const GOLD = "#d9b04a";
const GOLD_DARK = "#a57f26";
const CARPET = ["#1f5f46", "#2f7d5b", "#3b8f68", "#e9d9a8"] as const;
/** Sajadah colours: maroon, navy, forest, brown, plum. */
const SAJADAH = ["#7a1f2b", "#1f4e79", "#2e6b4a", "#6b4a1f", "#4a2f6b"] as const;

/** One sajadah standing at `cx`, its top at `top`: a field, a border, an arch at the mihrab end and tassels. */
function sajadah(p: Paint, cx: number, top: number, colour: string) {
  const { w, h } = RUG_SIZE;
  const x = cx - w / 2;
  const pile = shade(colour, 0.05);
  const thread = "#ecd9a4";
  if (!p.rich) return p.box(x, top, w, h, colour, 4, 1.2);
  // Knotted fringes first, so the rug lies on their roots.
  p.stroke("#efe4c8", 1, (c) => {
    for (let i = 0; i < 12; i++) {
      const tx = x + 2 + (i * (w - 4)) / 11;
      c.moveTo(tx, top + 1);
      c.lineTo(tx + (i % 2 ? 0.6 : -0.6), top - 4);
      c.moveTo(tx, top + h - 1);
      c.lineTo(tx + (i % 2 ? -0.6 : 0.6), top + h + 4);
    }
  });
  p.box(x - 0.4, top + 1, w + 1.8, h + 0.8, "rgba(20,14,30,0.3)", 1);
  p.box(x, top, w, h, celShade(colour, 0.1), 1);
  // A border of small diamonds between two threads.
  p.stroke(rgba(thread, 0.85), 0.8, (c) => {
    c.rect(x + 1.8, top + 1.8, w - 3.6, h - 3.6);
    c.rect(x + 6.6, top + 6.6, w - 13.2, h - 13.2);
  });
  p.stroke(rgba(thread, 0.8), 1.7, (c) => {
    for (let i = 0; i < 7; i++) {
      const dx = x + 6 + (i * (w - 12)) / 6;
      for (const dy of [top + 4.2, top + h - 4.2]) {
        c.moveTo(dx - 0.7, dy);
        c.lineTo(dx + 0.7, dy);
      }
    }
    for (let i = 0; i < 13; i++) {
      const dy = top + 9 + (i * (h - 18)) / 12;
      for (const dx of [x + 4.2, x + w - 4.2]) {
        c.moveTo(dx, dy - 0.7);
        c.lineTo(dx, dy + 0.7);
      }
    }
  });
  p.rect(x + 7, top + 7, w - 14, h - 14, pile);
  // The mihrab: pillars, a pointed arch open to the Kiblat, a lamp hanging in it.
  const niche = (c: PathPen, i: number, d: number) => {
    c.moveTo(x + 10 + i, top + h - 10);
    c.lineTo(x + 10 + i, top + 32 + d);
    c.quadraticCurveTo(x + 11 + i, top + 19 + d, cx, top + 11 + d);
    c.quadraticCurveTo(x + w - 11 - i, top + 19 + d, x + w - 10 - i, top + 32 + d);
    c.lineTo(x + w - 10 - i, top + h - 10);
    c.closePath();
  };
  const box = { x: x + 10, y: top + 11, w: w - 20, h: h - 21 };
  p.shape(box, thread, (c) => niche(c, 0, 0));
  p.shape(box, celShade(colour, 0.26), (c) => niche(c, 1.5, 2));
  p.stroke(thread, 0.8, (c) => {
    c.moveTo(cx, top + 15);
    c.lineTo(cx, top + 26);
  });
  p.shape({ x: cx - 4, y: top + 26, w: 8, h: 9 }, thread, (c) => {
    c.moveTo(cx - 2.4, top + 26);
    c.lineTo(cx + 2.4, top + 26);
    c.lineTo(cx + 4, top + 31);
    c.lineTo(cx, top + 35.6);
    c.lineTo(cx - 4, top + 31);
    c.closePath();
  });
  p.stroke(rgba(thread, 0.55), 0.9, (c) => {
    for (const dy of [50, 60, 70]) {
      c.moveTo(cx - 5, top + dy);
      c.lineTo(cx, top + dy - 4);
      c.lineTo(cx + 5, top + dy);
      c.lineTo(cx, top + dy + 4);
      c.closePath();
    }
  });
}

/** A plastic stool for washing, seen from the front. */
function wudhuStool(p: Paint, x: number, y: number) {
  const blue = "#4b9bcb";
  p.contact(x, y + 13, 13, 4.4, 0.3);
  for (const [lx, ly] of [
    [x - 8.4, y + 1],
    [x + 5.4, y + 1],
  ] as const) {
    p.box(lx, ly, 3, 12, celShade(blue, 0.4), 1);
    p.box(lx, ly, 1.8, 12, celShade(blue, 0.12), 1);
  }
  p.rect(x - 7, y + 7, 14, 1.6, celShade(blue, 0.4));
  p.ellipse(x, y + 2.4, 12, 6.4, celShade(blue, 0.32));
  p.ellipse(x, y, 12, 6.4, shade(blue, 0.06));
  p.ellipse(x, y + 0.2, 9, 4.4, blue);
  // The grip hole and drain slots.
  p.box(x - 3.4, y - 0.8, 6.8, 2, celShade(blue, 0.5), 1);
}

export function paintMusholla(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  const { maxX } = MUSHOLLA_WALK;

  // A picture rail of gold over the panelling (room-finish.ts).
  p.rect(14, 62, width - 28, 2, "rgba(217,176,74,0.55)");

  // The entrance: a coir mat inside the door, a threshold strip where the carpet begins.
  p.box(54, 462, 70, 76, { v: ["#b89a6a", "#9c7f52"] }, 4, 1);
  p.stroke("rgba(60,40,20,0.3)", 1, (c) => {
    for (let y = 470; y < 536; y += 8) {
      c.moveTo(58, y);
      c.lineTo(120, y);
    }
  });
  p.rect(236, 130, 8, 424, "#c3a672");

  // The prayer hall's carpet and the lines the rows (shaf) stand on.
  rug(p, 250, 130, 510, 424, CARPET, 10);
  if (p.rich) {
    p.stroke("rgba(233,217,168,0.22)", 1.2, (c) => {
      for (const top of SHAF_TOPS) {
        c.moveTo(280, top - 6);
        c.lineTo(730, top - 6);
      }
    });
  }
  // The Kiblat arrow inlaid in the carpet, pointing at the mihrab.
  p.shape({ x: 485, y: 492, w: 40, h: 52 }, "rgba(233,217,168,0.65)", (c) => {
    c.moveTo(505, 494);
    c.lineTo(525, 520);
    c.lineTo(512, 520);
    c.lineTo(512, 544);
    c.lineTo(498, 544);
    c.lineTo(498, 520);
    c.lineTo(485, 520);
    c.closePath();
  });

  // The rows of sajadah.
  SHAF_TOPS.forEach((top, row) =>
    RUG_XS.forEach((cx, col) => sajadah(p, cx, top, SAJADAH[(row * 2 + col) % SAJADAH.length]!)),
  );

  // The wudhu area: pale blue tiles, a floor drain and the wall's tiled cap.
  const wx = WUDHU.x;
  p.rect(wx, 124, maxX - wx, WUDHU.frontY - 124, "#cfe5ec");
  if (p.rich) {
    p.stroke("rgba(255,255,255,0.7)", 1, (c) => {
      for (let x = wx; x <= maxX; x += 32) {
        c.moveTo(x, 124);
        c.lineTo(x, WUDHU.frontY);
      }
      for (let y = 124; y <= WUDHU.frontY; y += 32) {
        c.moveTo(wx, y);
        c.lineTo(maxX, y);
      }
    });
  }
  p.box(920, 300, 40, 24, { v: ["#9aa3ab", "#6b737b"] }, 3);
  if (p.rich) for (let i = 0; i < 5; i++) p.rect(926 + i * 7, 304, 2, 16, "rgba(30,40,50,0.45)");
  for (const stool of WUDHU_STOOLS) wudhuStool(p, stool.x, stool.y);
  // The low tiled wall round it: white tiles with a blue cap.
  p.box(WUDHU.wallX, 124, 12, WUDHU.gapY0 - 124, { h: ["#f4f7f7", "#c8d6da"] }, 2, 2);
  p.box(WUDHU.wallX - 1, 124, 14, 4, "#3f8fc2", 1.5);
  p.box(WUDHU.wallX, WUDHU.frontY, maxX - WUDHU.wallX, 10, { v: ["#f4f7f7", "#c8d6da"] }, 2, 2);
  p.box(WUDHU.wallX, WUDHU.frontY, maxX - WUDHU.wallX, 3, "#3f8fc2", 1.5);

  // A bench by the entrance wall to sit on while taking shoes off is the rack's own cushion.
  // Soft light: a pool over the hall, a warmer one by the mihrab and a cool one over the taps.
  p.glow(505, 330, 300, "#ffe4b0", 0.2, 0.72);
  p.glow(505, 120, 120, "#ffd98a", 0.28, 0.7);
  p.glow(930, 220, 160, "#e9f6ff", 0.14, 0.7);
  p.glow(110, 520, 120, "#fff0cc", 0.12, 0.7);

  // Plants: one by the entrance, one in the hall's far corner.
  plant(p, 60, 150);
  plant(p, 220, 640);
}

// ---------------------------------------------------------------------------------------------
// The objects' still art, by `bind`
// ---------------------------------------------------------------------------------------------

type Painter = (p: Paint, o: RoomObject) => void;

/** The mihrab: a gold frame round a deep green pointed niche, a hanging lamp, and the Kiblat plaque above. */
const kiblat: Painter = (p, o) => {
  const { x, y, w, h } = o;
  const cx = x + w / 2;
  if (!p.rich) {
    p(x, y, w, h, "#2f7d5b");
    p(x + 14, y + 22, w - 28, h - 22, "#17402f");
    return;
  }
  // The plaque over it (its words are live).
  p.shadow(cx - 36, y, 72, 15, 2);
  p.box(cx - 36, y, 72, 15, celShade(GOLD, 0.24), 2);
  p.box(cx - 35, y + 0.8, 69, 12.6, GOLD, 1.6);
  p.box(cx - 33.6, y + 2, 66.4, 10.4, "#1f5f46", 1.2);
  // Pale stone surround, a gold moulding, then the niche stepping back in the dark.
  const arch = (c: PathPen, i: number, d: number) => {
    c.moveTo(x + i, y + h);
    c.lineTo(x + i, y + 46 + d);
    c.quadraticCurveTo(x + i + 2, y + 25 + d, cx, y + 17 + d);
    c.quadraticCurveTo(x + w - i - 2, y + 25 + d, x + w - i, y + 46 + d);
    c.lineTo(x + w - i, y + h);
    c.closePath();
  };
  const box = { x, y: y + 17, w, h: h - 17 };
  p.shadow(x + 6, y + 40, w - 12, h - 42, 3);
  p.shape(box, "#d8cdb4", (c) => arch(c, 3, 0));
  p.shape(box, "#efe6d2", (c) => arch(c, 4, 1.4));
  // Voussoirs of the arch.
  p.stroke("rgba(120,100,70,0.35)", 0.8, (c) => {
    for (let i = 1; i < 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      c.moveTo(cx + Math.cos(a) * 34, y + 52 + Math.sin(a) * 26);
      c.lineTo(cx + Math.cos(a) * 48, y + 52 + Math.sin(a) * 35);
    }
    for (const gy of [y + 60, y + 74]) {
      c.moveTo(x + 4, gy);
      c.lineTo(x + 12, gy);
      c.moveTo(x + w - 12, gy);
      c.lineTo(x + w - 4, gy);
    }
  });
  p.shape(box, GOLD_DARK, (c) => arch(c, 11, 6));
  p.shape(box, GOLD, (c) => arch(c, 11.8, 7.2));
  p.shape(box, "#1a4a36", (c) => arch(c, 15, 10));
  p.shape(box, "#236048", (c) => arch(c, 22, 17));
  // Zellige on the back wall, faint.
  p.clip(
    (c) => arch(c, 22, 17),
    () =>
      p.stroke(rgba("#e9d9a8", 0.26), 0.7, (c) => {
        for (let gx = x + 18; gx < x + w; gx += 9)
          for (let gy = y + 30; gy < y + h; gy += 9) {
            c.moveTo(gx - 4, gy);
            c.lineTo(gx, gy - 4);
            c.lineTo(gx + 4, gy);
            c.lineTo(gx, gy + 4);
            c.closePath();
          }
      }),
  );
  p.rect(x + 15, y + h - 4, w - 30, 4, "#143a2b");
  // A brass lamp on its chain.
  p.stroke(GOLD, 0.8, (c) => {
    c.moveTo(cx, y + 34);
    c.lineTo(cx, y + 44);
  });
  p.box(cx - 2.6, y + 43, 5.2, 2.4, GOLD, 0.8);
  p.ellipse(cx, y + 50, 5, 5.4, celShade("#f2c84e", 0.16));
  p.ellipse(cx - 0.5, y + 49.4, 4, 4.6, "#fff0b8");
  p.box(cx - 1.6, y + 54.6, 3.2, 2, GOLD_DARK, 0.8);
  p.glow(cx, y + 52, 40, "#ffe08a", 0.35, 1);
};

/** The shelf: boards on the wall with a Qur'an on its stand, folded mukena and a basket of peci. */
const quranshelf: Painter = (p, o) => {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#8a6240");
    return;
  }
  const wood = "#94643f";
  p.shadow(x, y, w, h, 4);
  p.box(x, y + 2, w, h - 2, celShade(wood, 0.3), 2);
  p.box(x, y + 2, w - 1.8, h - 4, wood, 2);
  slab(p, x - 1, y - 1, w + 2, 5, 1.6, shade(wood, 0.09), 1.6);
  const mid = y + h * 0.5;
  for (const [top, bottom] of [
    [y + 7, mid - 3],
    [mid + 2, y + h - 6],
  ] as const) {
    p.rect(x + 4, top, w - 9.4, bottom - top, "#5a3d2c");
    p.rect(x + 4, top, w - 9.4, 3, "rgba(20,10,20,0.35)");
    p.rect(x + 4, bottom, w - 9.4, 2.6, shade(wood, 0.12));
  }
  // Above: the Qur'an open on its rehal, more of them standing, one in its green cloth.
  const base = mid - 3;
  p.stroke("#c39460", 2.2, (c) => {
    c.moveTo(x + 18, base);
    c.lineTo(x + 40, base - 12);
    c.moveTo(x + 40, base);
    c.lineTo(x + 18, base - 12);
  });
  for (const s of [-1, 1])
    p.shape({ x: s < 0 ? x + 13 : x + 29, y: base - 21, w: 16, h: 13 }, s < 0 ? "#fdf8e8" : "#efe6cc", (c) => {
      c.moveTo(x + 29, base - 10);
      c.quadraticCurveTo(x + 29 + s * 6, base - 13, x + 29 + s * 15, base - 14);
      c.lineTo(x + 29 + s * 15, base - 21);
      c.quadraticCurveTo(x + 29 + s * 6, base - 21, x + 29, base - 18);
      c.closePath();
    });
  p.stroke("rgba(60,80,60,0.5)", 0.6, (c) => {
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        c.moveTo(x + 29 + s * 3, base - 16.6 + i * 2.2);
        c.lineTo(x + 29 + s * 12.6, base - 19 + i * 2.2);
      }
  });
  ["#1f5f46", "#7a1f2b", "#1f4e79", "#6b4a1f", "#2e6b4a", "#1f5f46"].forEach((colour, i) => {
    const bh = 21 - (i % 3);
    p.box(x + 52 + i * 7.6, base - bh, 7, bh, celShade(colour, 0.28), 0.7);
    p.box(x + 52 + i * 7.6, base - bh, 5.4, bh, shade(colour, 0.06), 0.7);
    p.rect(x + 53.4 + i * 7.6, base - bh + 4, 2.8, 1, GOLD);
    p.rect(x + 53.4 + i * 7.6, base - bh + 6, 2.8, 5, rgba(GOLD, 0.6));
  });
  p.box(x + 104, base - 11, 38, 11, celShade("#2f7d5b", 0.24), 1.6);
  p.box(x + 104, base - 11, 36, 9.4, "#2f7d5b", 1.6);
  p.box(x + 106, base - 18, 32, 7.6, "#7a1f2b", 1);
  p.rect(x + 110, base - 15.4, 24, 1, GOLD);
  p.rect(x + 104, base - 7.4, 37, 1.2, GOLD);
  // Below: folded mukena with a lace edge, a basket of peci.
  const low = y + h - 6;
  for (let i = 0; i < 3; i++) {
    const sx = x + 8 + i * 32;
    for (let t = 0; t < 4; t++) {
      const cloth = ["#ffffff", "#efe6f3", "#fbf3e2", "#e4eef0"][(t + i) % 4]!;
      p.box(sx, low - 5.4 - t * 5.4, 29, 5.4, celShade(cloth, 0.2), 1.8);
      p.box(sx, low - 5.4 - t * 5.4, 28, 4.2, cloth, 1.8);
    }
  }
  for (let i = 0; i < 3; i++) {
    p.ellipse(x + 114 + i * 10, low - 12.6, 5.4, 4.6, "#24272c");
    p.ellipse(x + 113.4 + i * 10, low - 13.8, 4.6, 2.6, "#454b54");
  }
  p.box(x + 106, low - 12, 37, 12, celShade("#c39460", 0.26), [1, 1, 3, 3]);
  p.box(x + 106, low - 12, 35.6, 10.6, "#c39460", [1, 1, 3, 3]);
  p.stroke("rgba(100,64,30,0.45)", 0.7, (c) => {
    for (const gy of [low - 9, low - 6, low - 3]) {
      c.moveTo(x + 107, gy);
      c.lineTo(x + 141, gy);
    }
    for (let gx = x + 111; gx < x + 141; gx += 5) {
      c.moveTo(gx, low - 11);
      c.lineTo(gx, low - 1);
    }
  });
};

/** The jadwal board: a green board in a gold edge; the text is drawn live. */
const prayertimes: Painter = (p, o) => {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#1f5f46");
    return;
  }
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, GOLD_DARK, 1.8);
  p.box(x, y, w - 1.4, h - 1.6, GOLD, 1.8);
  p.rect(x + 1.6, y + 0.6, w - 5, 0.9, EDGE);
  p.box(x + 3, y + 3, w - 6, h - 6, "#1a4a36", 1.2);
  p.box(x + 3, y + 3.8, w - 6.6, h - 7.2, "#24634a", 1.2);
  p.rect(x + 7, y + 16, w - 14, 0.9, rgba(GOLD, 0.8));
  // Every other row on a paler band, so the times read straight across.
  for (const i of [0, 2, 4]) p.box(x + 6, y + 19.8 + i * 8.6, w - 12, 8.4, "rgba(255,255,255,0.06)", 1);
};

/** The taps: a tiled wall strip, three steel taps over a long steel trough. */
const wudhu: Painter = (p, o) => {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#9aa3ab");
    return;
  }
  const top = y - 14;
  const foot = y + h - 22;
  p.box(x, top, w, foot - top + 8, "#dfeaec", 1.6);
  p.stroke("#b7cbd0", 0.8, (c) => {
    for (let tx = x + 14; tx < x + w; tx += 14) {
      c.moveTo(tx, top + 5);
      c.lineTo(tx, foot);
    }
    for (let ty = top + 19; ty < foot; ty += 14) {
      c.moveTo(x, ty);
      c.lineTo(x + w, ty);
    }
  });
  // A few tiles a shade off, a patterned course, the blue capping.
  for (let i = 0; i < 9; i++)
    p.rect(x + 0.6 + ((i * 5) % 16) * 14, top + 5.6 + (i % 4) * 14, 12.8, 12.8, "rgba(63,143,194,0.1)");
  p.rect(x, top, w, 5, celShade("#3f8fc2", 0.24));
  p.rect(x, top, w, 3.4, "#5aa6d4");
  p.rect(x, top + 0.4, w, 0.8, "rgba(255,255,255,0.5)");
  // Three taps on one pipe, their spouts over the stools. Drips and streams are live at each spout's lip.
  p.rect(x + 12, y + 3.6, w - 24, 2.4, celShade(CHROME, 0.26));
  p.rect(x + 12, y + 3.6, w - 24, 1.4, CHROME);
  for (const tx of [850, 920, 990]) {
    p.ellipse(tx, y + 5, 5.4, 5.4, celShade(CHROME, 0.32));
    p.ellipse(tx - 0.4, y + 4.6, 4.4, 4.4, CHROME);
    p.box(tx - 1.8, y + 6, 4.2, 8, celShade(CHROME, 0.26), 1.4);
    p.box(tx - 1.8, y + 6, 2.6, 8, "#e4e9ed", 1.2);
    p.box(tx - 1.6, y + 12.6, 5.4, 3.6, celShade(CHROME, 0.3), 1.2);
    p.box(tx - 6, y + 0.4, 12, 2.6, celShade(CHROME, 0.3), 1.3);
    p.box(tx - 6, y + 0.4, 11, 1.6, "#f2f5f7", 0.8);
    p.ellipse(tx, y + 4.6, 1.3, 1.3, "#3f8fc2");
  }
  // The trough: a deep steel channel, its far lip, the dark inside with water in it, the near side.
  p.shadow(x + 4, foot, w - 8, 14, 4);
  p.box(x + 3, foot - 3, w - 6, 17, celShade(CHROME, 0.34), 2.4);
  p.box(x + 3, foot - 3, w - 6, 9, "#dce2e7", 2.4);
  p.box(x + 7, foot - 0.4, w - 14, 5.4, "#7b8792", 2);
  p.box(x + 9, foot + 1.8, w - 18, 2.8, "#9fd0ea", 1.4);
  p.box(x + 3, foot + 6, w - 7.4, 6.4, CHROME, [0, 0, 2, 2]);
  p.rect(x + 8, foot + 7, w - 18, 1, "rgba(255,255,255,0.6)");
};

/** Binds with still art here, spread into room-art-props.ts's table. */
export const MUSHOLLA_ART: Record<string, Painter> = { kiblat, quranshelf, prayertimes, wudhu };
