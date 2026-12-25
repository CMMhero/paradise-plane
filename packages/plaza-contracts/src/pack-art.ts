/**
 * The painted pack covers there are, and each picture's digest (the large one, then the small one). Written by
 * `apps/server/scripts/cards-art/covers/render.mjs`; a server test keeps it true. Browsers keep a picture for a year,
 * so its address changes when it is painted again.
 */
export const PACK_ART: Readonly<Record<string, readonly [string, string]>> = {
  breakroom: ["9410a4e8", "5dba06a9"],
  certs: ["13e9a517", "d323db1c"],
  deskfun: ["2c0e995b", "073ab6dd"],
  deskgear: ["8eec5429", "6bd35d8a"],
  everyday: ["a5975adf", "5d3178f1"],
  facility: ["7b3d0437", "2264e068"],
  fittings: ["5f60b658", "01d185fd"],
  flanges: ["f8fb0053", "5a574685"],
  gadget: ["765962a3", "ede609a7"],
  gadgets: ["7dd86e86", "9c6ab948"],
  god: ["d236ecfa", "4f5258ec"],
  handtools: ["f9422319", "bdba88c8"],
  labels: ["434d42df", "56035176"],
  mixed: ["0e885836", "f61cd4ed"],
  office: ["c6ab8efd", "485e1a97"],
  paperwork: ["2d862a05", "08fc9daf"],
  pipe: ["e5aa40eb", "48e892d4"],
  plate: ["9545cef2", "d8b83282"],
  rawstock: ["96fea959", "ec2eb6c1"],
  safety: ["2aaedef3", "2fc03750"],
  sealing: ["31affb33", "ea458477"],
  spares: ["ed21c386", "16c2a2b9"],
  stationery: ["9c1e18e6", "77e6a9a3"],
  style: ["72bf8c18", "20dcf54b"],
  tools: ["4789ea98", "67b80a2e"],
  valves: ["8b12db7a", "973317a2"],
  vehicles: ["8e8465ae", "cf8badb4"],
  wardrobe: ["54c5832e", "f4604ae8"],
  yard: ["c1bf85e4", "fc9b6e9a"],
};

/** `flanges.webp?v=...` (or `small/...`), or null for a pack without a painted cover. */
export function packArtFile(name: string, small = false): string | null {
  const digest = PACK_ART[name]?.[small ? 1 : 0];
  return digest ? `${small ? "small/" : ""}${name}.webp?v=${digest}` : null;
}
