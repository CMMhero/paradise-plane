import { expect, test, vi } from "vite-plus/test";

/** The drawing files use each other in circles, so any may be the first one loaded: none may need another at once. */
const FILES = {
  air: () => import("./air"),
  clouds: () => import("./clouds"),
  grass: () => import("./grass"),
  motes: () => import("./motes"),
  nudge: () => import("./nudge"),
  "nudge-kinds": () => import("./nudge-kinds"),
  "prop-sway": () => import("./prop-sway"),
  "prop-green": () => import("./prop-green"),
  "prop-roof": () => import("./prop-roof"),
  "room-art": () => import("./room-art"),
  "screens-live": () => import("./screens-live"),
  "screen-idle": () => import("./screen-idle"),
  "world-ambient": () => import("./world-ambient"),
  "world-draw": () => import("./world-draw"),
  fronts: () => import("./fronts"),
  "thing-outline": () => import("./thing-outline"),
  umbrella: () => import("./umbrella"),
  "lobby-draw": () => import("./lobby-draw"),
  "room-art-world": () => import("./room-art-world"),
  "prop-office": () => import("./prop-office"),
};

test.each(Object.entries(FILES))("%s loads first", { timeout: 60_000 }, async (_name, load) => {
  vi.resetModules();
  await expect(load()).resolves.toBeTruthy();
});
