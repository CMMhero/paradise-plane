import { LOBBY_PETS } from "@plaza/contracts";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { CUTE_HEADS } from "./figure-pets-cute-heads";
import { loadPets, petArt } from "./figure-pets-all";
import { coatOf } from "./figure-pets-coats";
import { HEADS } from "./figure-pets-head-table";
import { LATE_HEADS } from "./figure-pets-late-heads";
import { LEGEND_HEADS } from "./figure-pets-legend-heads";
import { atHead, headSeen, turnHead, type Head } from "./figure-pets-heads";
import type { PetPose } from "./figure-pets-kit";
import { petPose, stepCompanion, type Companion } from "./figure-pets";

const heads = Object.entries({ ...HEADS, ...LATE_HEADS, ...LEGEND_HEADS, ...CUTE_HEADS }) as [string, Head][];
const still: Companion = {
  pet: "cat",
  side: 1,
  t: 0,
  now: 1000,
  seed: 42,
  stride: 0,
  seated: false,
  reducedMotion: true,
};
const rest = { ...petPose(still, stepCompanion(still)) };
const pose = (over: Partial<PetPose>): PetPose => ({ ...rest, sit: 0, ...over });
const blank = () =>
  new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (t, key: string) => (key in t ? t[key] : key === "getTransform" ? undefined : () => undefined),
    set: (t, key: string, value) => {
      t[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

beforeAll(loadPets);

describe("table heads", () => {
  it("no two share a face: eyes, where they sit and what the head is built of differ", () => {
    const faces = heads.map(([, h]) =>
      JSON.stringify([h.eye.kind, h.eye.round, h.eye.up, h.eye.r, h.skull, h.lumps?.length]),
    );
    expect(new Set(faces).size).toBe(faces.length);
  });
  it("the hunted look to the sides, hunters and climbers ahead", () => {
    const round = (k: keyof typeof HEADS) => HEADS[k].eye.round;
    for (const side of ["mouse-deer", "rabbit", "lamb", "parrot", "snake", "komodo"] as const)
      for (const ahead of ["cat", "monkey", "fox", "panda"] as const)
        expect(round(side)).toBeGreaterThan(round(ahead) + 10);
  });
  it("a muzzle points at the side it faces, at us from the front, and the face is gone from behind", () => {
    for (const [name, h] of heads) {
      turnHead(pose({ head: 0 }), h);
      expect(atHead(1), name).toBeGreaterThan(0.4);
      turnHead(pose({ head: Math.PI / 2 }), h);
      expect(Math.abs(atHead(1)), name).toBeLessThan(1e-9);
      expect(headSeen(), name).toBe(true);
      turnHead(pose({ head: -Math.PI / 2 }), h);
      expect(headSeen(), name).toBe(false);
      // Past the front it is the mirror image.
      turnHead(pose({ head: 1.2 }), h);
      const one = atHead(1);
      turnHead(pose({ head: Math.PI - 1.2 }), h);
      expect(atHead(1), name).toBeCloseTo(-one, 6);
    }
  });
});

describe("glasses", () => {
  it("sit on the eyes of every kind from every side, one lens where one eye shows, none from behind", () => {
    for (const pet of LOBBY_PETS) {
      if (pet === "none") continue;
      for (const [f, e, head] of [
        [1, 0, 0],
        [0.7, 0.7, 0.75],
        [0.02, 1, 1.55],
      ] as const) {
        const m = petArt(pet)!.draw(blank(), pose({ f, e, head }), coatOf(pet, "natural", null));
        expect(m.front, `${pet} ${head}`).toBe(true);
        expect(Math.hypot(m.ex - m.hx, m.ey - m.hy), `${pet} ${head}`).toBeLessThan(m.hr * 2.3);
        expect(m.eg >= 0 && m.eg < m.hr * 1.2, `${pet} ${head} ${m.eg}`).toBe(true);
      }
    }
  });
});
