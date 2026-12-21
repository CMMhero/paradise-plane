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
import { plant, rug, shade, type Paint, type Palette } from "./room-art-kit";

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
  p.box(x, top, w, h, colour, 4, 1.2);
  if (!p.rich) return;
  p.box(x + 3, top + 4, w - 6, h - 8, shade(colour, 0.08), 3);
  p.stroke("rgba(240,225,170,0.7)", 1, (c) => c.roundRect(x + 5, top + 6, w - 10, h - 12, 3));
  // The arch: a pale pointed niche towards the front (the top), the way the person faces.
  p.shape(
    { x: x + 11, y: top + 12, w: w - 22, h: 26 },
    { v: ["rgba(245,232,185,0.8)", "rgba(245,232,185,0.4)"] },
    (c) => {
      c.moveTo(x + 11, top + 38);
      c.lineTo(x + 11, top + 26);
      c.quadraticCurveTo(x + 13, top + 14, cx, top + 11);
      c.quadraticCurveTo(x + w - 13, top + 14, x + w - 11, top + 26);
      c.lineTo(x + w - 11, top + 38);
      c.closePath();
    },
  );
  p.rect(cx - 1, top + 44, 2, 22, "rgba(245,232,185,0.55)");
  // Tassels on both short ends.
  p.stroke("rgba(235,225,200,0.8)", 0.8, (c) => {
    for (let i = 0; i < 6; i++) {
      const tx = x + 4 + i * 7.2;
      c.moveTo(tx, top - 0.5);
      c.lineTo(tx, top - 3.5);
      c.moveTo(tx, top + h + 0.5);
      c.lineTo(tx, top + h + 3.5);
    }
  });
}

/** A plastic stool for washing, seen from the front. */
function wudhuStool(p: Paint, x: number, y: number) {
  p.contact(x, y + 12, 14, 5, 0.3);
  p.box(x - 9, y + 2, 3, 11, "#2f6f9a", 1.5);
  p.box(x + 6, y + 2, 3, 11, "#2f6f9a", 1.5);
  p.ellipse(x, y, 12, 7, { v: ["#6fb4de", "#3f8fc2", "#2f6f9a"] });
  p.ellipse(x - 3, y - 2, 5, 1.8, "rgba(255,255,255,0.4)");
}

export function paintMusholla(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  const { maxX } = MUSHOLLA_WALK;
  const wallBottom = room.walk.minY - 26;

  // Skirting in a darker sage along the back wall, and a picture rail of gold.
  p.rect(0, wallBottom - 6, width, 6, "#b6c9b6");
  p.rect(0, 62, width, 2, "rgba(217,176,74,0.55)");

  // The entrance: a coir mat inside the door, a threshold strip where the carpet begins.
  p.box(54, 462, 70, 76, { v: ["#b89a6a", "#9c7f52"] }, 4, 1);
  p.stroke("rgba(60,40,20,0.3)", 1, (c) => {
    for (let y = 470; y < 536; y += 8) {
      c.moveTo(58, y);
      c.lineTo(120, y);
    }
  });
  p.rect(236, 130, 8, 424, { v: ["#c9ad7a", "#a98a58"] });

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
  p.rect(wx, 124, maxX - wx, WUDHU.frontY - 124, { v: ["#d6eaf0", "#c3dde7"] });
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
  // The plaque (the live text is drawn on it) and the frame.
  p.box(cx - 36, y, 72, 15, { v: ["#2f7d5b", "#1f5f46"] }, 3, 2);
  p.stroke(GOLD, 1.2, (c) => c.roundRect(cx - 35, y + 1, 70, 13, 2.5));
  p.shadow(x + 6, y + 18, w - 12, h - 18, 3);
  p.shape({ x: x + 6, y: y + 18, w: w - 12, h: h - 18 }, { v: [GOLD, GOLD_DARK] }, (c) => {
    c.moveTo(x + 6, y + h);
    c.lineTo(x + 6, y + 48);
    c.quadraticCurveTo(x + 8, y + 24, cx, y + 18);
    c.quadraticCurveTo(x + w - 8, y + 24, x + w - 6, y + 48);
    c.lineTo(x + w - 6, y + h);
    c.closePath();
  });
  // The niche: deep green with a lighter rim of light at the arch.
  p.shape({ x: x + 14, y: y + 26, w: w - 28, h: h - 26 }, { v: ["#2f7d5b", "#17402f", "#0f2c20"] }, (c) => {
    c.moveTo(x + 14, y + h);
    c.lineTo(x + 14, y + 52);
    c.quadraticCurveTo(x + 16, y + 32, cx, y + 26);
    c.quadraticCurveTo(x + w - 16, y + 32, x + w - 14, y + 52);
    c.lineTo(x + w - 14, y + h);
    c.closePath();
  });
  p.stroke("rgba(233,217,168,0.45)", 1, (c) => {
    c.moveTo(x + 20, y + h - 4);
    c.lineTo(x + 20, y + 54);
    c.quadraticCurveTo(x + 22, y + 38, cx, y + 33);
    c.quadraticCurveTo(x + w - 22, y + 38, x + w - 20, y + 54);
    c.lineTo(x + w - 20, y + h - 4);
  });
  // A small hanging lamp in the niche.
  p.rect(cx - 0.5, y + 34, 1, 12, GOLD_DARK);
  p.ellipse(cx, y + 50, 4, 5, { v: ["#fff0b8", "#f2c84e"] });
  p.glow(cx, y + 52, 40, "#ffe08a", 0.35, 1);
};

/** The shelf: boards on the wall with a Qur'an on its stand, folded mukena and a basket of peci. */
const quranshelf: Painter = (p, o) => {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#8a6240");
    return;
  }
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, { v: ["#9a6a3a", "#7a4e26"] }, 3, 3);
  // Two shelf boards.
  for (const by of [y + 34, y + h - 6]) {
    p.rect(x + 2, by, w - 4, 4, { v: ["#c08e5e", "#8a6240"] });
    p.rect(x + 2, by + 4, w - 4, 1.5, "rgba(0,0,0,0.25)");
  }
  // Top: a wooden rehal (an X stand) holding the open Qur'an, with a few books beside it.
  p.stroke("#5e3f29", 2, (c) => {
    c.moveTo(x + 22, y + 32);
    c.lineTo(x + 46, y + 12);
    c.moveTo(x + 46, y + 32);
    c.lineTo(x + 22, y + 12);
  });
  p.box(x + 20, y + 8, 28, 16, { v: ["#f7f1dc", "#e6dcb8"] }, 2);
  p.rect(x + 33, y + 8, 1.4, 16, "rgba(90,70,30,0.5)");
  for (let i = 0; i < 4; i++) {
    p.rect(x + 23, y + 12 + i * 3.4, 8, 0.9, "rgba(40,60,40,0.55)");
    p.rect(x + 36, y + 12 + i * 3.4, 8, 0.9, "rgba(40,60,40,0.55)");
  }
  const books = ["#1f5f46", "#7a1f2b", "#1f4e79", "#6b4a1f", "#2e6b4a"];
  books.forEach((colour, i) => {
    p.box(x + 62 + i * 9, y + 12 + (i % 2) * 2, 7.5, 20 - (i % 2) * 2, colour, 1);
    p.rect(x + 64 + i * 9, y + 17, 3, 1.2, GOLD);
  });
  p.box(x + 112, y + 10, 28, 22, "#1f5f46", 2);
  p.rect(x + 116, y + 18, 20, 2, GOLD);
  // Bottom: folded white mukena in stacks, and a basket of black peci.
  for (let i = 0; i < 3; i++) {
    const sx = x + 10 + i * 34;
    for (let t = 0; t < 4; t++) p.box(sx, y + h - 14 - t * 5, 30, 5.5, t % 2 ? "#f4f1ea" : "#ece6f2", 2);
  }
  p.box(x + 112, y + h - 20, 32, 14, { v: ["#c08e5e", "#94643c"] }, 3);
  for (let i = 0; i < 3; i++) p.ellipse(x + 120 + i * 9, y + h - 22, 5, 3.4, "#1b1b1f");
};

/** The jadwal board: a green board in a gold edge; the text is drawn live. */
const prayertimes: Painter = (p, o) => {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#1f5f46");
    return;
  }
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, { v: [GOLD, GOLD_DARK] }, 3, 3);
  p.box(x + 3, y + 3, w - 6, h - 6, { v: ["#2f7d5b", "#1f5f46"] }, 2);
  p.rect(x + 6, y + 16, w - 12, 1, "rgba(233,217,168,0.5)");
};

/** The taps: a tiled wall strip, three steel taps over a long steel trough. */
const wudhu: Painter = (p, o) => {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#9aa3ab");
    return;
  }
  p.box(x, y - 14, w, h - 10, { v: ["#f4f7f7", "#d6e3e6"] }, 2);
  if (p.rich) {
    p.stroke("rgba(120,150,160,0.35)", 0.8, (c) => {
      for (let tx = x; tx <= x + w; tx += 16) {
        c.moveTo(tx, y - 14);
        c.lineTo(tx, y + h - 24);
      }
      for (let ty = y - 14; ty <= y + h - 24; ty += 16) {
        c.moveTo(x, ty);
        c.lineTo(x + w, ty);
      }
    });
  }
  p.rect(x, y - 14, w, 4, "#3f8fc2");
  // The trough.
  p.shadow(x + 4, y + h - 24, w - 8, 14, 2);
  p.box(x + 4, y + h - 24, w - 8, 14, { v: ["#e6eaee", "#9aa3ab"] }, 4, 2);
  p.rect(x + 8, y + h - 20, w - 16, 3, "rgba(60,80,100,0.35)");
  // Three taps, one over each stool (x 850, 920, 990 minus the object's left edge).
  for (const tx of [850, 920, 990]) {
    p.rect(tx - 1.5, y + 4, 3, 12, { h: ["#e6eaee", "#9aa3ab"] });
    p.box(tx - 4, y + 2, 8, 5, { v: ["#e6eaee", "#9aa3ab"] }, 2);
    p.box(tx - 2, y + 14, 6, 3, { v: ["#e6eaee", "#7b838b"] }, 1.2);
    p.ellipse(tx, y + 8, 5, 1.6, "rgba(255,255,255,0.55)");
  }
};

/** Binds with still art here, spread into room-art-props.ts's table. */
export const MUSHOLLA_ART: Record<string, Painter> = { kiblat, quranshelf, prayertimes, wudhu };
