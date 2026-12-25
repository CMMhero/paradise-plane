import { DEFAULT_AVATAR, LOBBY_SKINS, type LobbyAvatar } from "@plaza/contracts";
import { staffExtra, staffHat } from "./figure-staff";

/**
 * What the building's own people wear. They are drawn by the players' figure with the players' wardrobe, so a
 * look here is a whole one: hair, brows, face, uniform, name tag, trousers and shoes. Company navy over white,
 * the name tag on its lanyard.
 */
const staff = (look: Partial<LobbyAvatar>): LobbyAvatar => ({
  ...DEFAULT_AVATAR,
  color: "#22426f" as LobbyAvatar["color"],
  face: "drawn",
  brows: "soft",
  nose: "button",
  mouth: "soft-smile",
  extra: "lanyard",
  pants: "tailored",
  shoes: "loafers",
  ...look,
});

/** The guard at the security desk: a white shirt with a dark tie and shoulder tabs, a peaked navy cap with a badge, his radio. */
export const GUARD_LOOK = staff({
  color: "#e9eef5" as LobbyAvatar["color"],
  outfit: "office-shirt",
  hat: staffHat("guard-cap"),
  extra: staffExtra("guard-kit"),
  skin: LOBBY_SKINS[4],
  hair: "crew-cut",
  hair_color: "#1b1612",
  brows: "thick",
  nose: "wide",
  beard: "moustache",
  pants_color: "#1b2740" as LobbyAvatar["pants_color"],
  shoes: "boots",
});

/** The server room's operator: a navy polo, a headset, trainers. */
export const OPERATOR_LOOK = staff({
  outfit: "polo",
  extra: "headset",
  glasses: "thin-gold",
  skin: LOBBY_SKINS[2],
  hair: "textured-fringe",
  hair_color: "#2b211c",
  pants: "chinos",
  shoes: "sneakers",
});

export const RECEPTIONIST_LOOK = staff({
  outfit: "blazer",
  skin: LOBBY_SKINS[2],
  hair: "loose-bun",
  hair_color: "#3b2a1f",
  eyes: "almond",
  cheeks: "blush",
  ears: "studs",
  shoes: "flats",
  shoes_color: "#1f2937" as LobbyAvatar["shoes_color"],
});
