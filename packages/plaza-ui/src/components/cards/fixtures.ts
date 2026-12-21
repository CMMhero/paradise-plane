import type { CardDef } from "@plaza/contracts";

/** Cards for the tests: the catalog itself lives in `@plaza/contracts` and is not needed to render one. */
export const gateValve: CardDef = {
  id: "S1-131",
  no: 131,
  collection: "valves",
  name: "Gate Valve",
  rarity: "legendary",
  material: "A995 6A",
  stat: { label: "CL", value: "1500#" },
  typeLine: "Valve · Full bore · API 600 · duplex body",
  moves: [
    { icon: "▲", name: "Shut-Off", text: "Full bore and zero leak once it seats", value: 120 },
    { icon: "↻", name: "Handwheel", text: "28 turns from open to shut", value: 60 },
  ],
  flavor: "Ordered for one project. Became the yard’s favourite.",
  art: "gate-valve-duplex.webp",
  firstEdition: true,
};

export const elbow: CardDef = {
  id: "S1-014",
  no: 14,
  collection: "fittings",
  name: "Elbow 90° LR",
  rarity: "common",
  material: "A234 WPB",
  stat: { label: "SCH", value: "40" },
  typeLine: "Fitting · Butt-weld · 1.5D long radius",
  moves: [
    { icon: "↻", name: "Smooth Turn", text: "Turns the line 90° without the drama", value: 20 },
    { icon: "⚙", name: "Bevel End", text: "Ready to weld, 37.5° bevel", value: 10 },
  ],
  flavor: "Every line in the yard has one somewhere.",
  art: "elbow-cs.webp",
};

export const ballValve: CardDef = {
  ...gateValve,
  id: "S1-160",
  no: 160,
  name: "Ball Valve",
  rarity: "mythic",
  art: "ball-valve-ti.webp",
  firstEdition: undefined,
};
