import {
  DEFAULT_AVATAR,
  type CollectionId,
  type ItemPackKind,
  type LobbyAvatar,
  type PackCategory,
} from "@plaza/contracts";
import type { ReactNode } from "react";
import { cardArtUrl, cardThumbUrl, CARD_ART_W, CARD_THUMB_W } from "../../components/cards/card-art";
import type { CardDef } from "../../components/cards/card-model";
import { CARD_BY_ID } from "../../components/cards/catalog";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { AvatarBorder, ProfileFrame } from "../../components/cosmetics";
import { FigureArt, GadgetArt } from "./lazy-art";
import { TitlePlate } from "./title-plate";
import "./pack-cover.css";

/*
 * What is printed on a pack is what is in it. A card pack shows three cards of its own collection (the cards'
 * own pictures); an item pack shows things from its own set, drawn by the app's own item drawing. Nothing here is a
 * picture of its own, so a cover can never drift from the content. `pack-cover.test.tsx` holds every id to its pack.
 */

/** The cards on a category's cover: the one in front, then left and right behind it. Never above legendary. */
export const COVER_CARDS: Record<CollectionId, readonly [string, string, string]> = {
  fittings: ["S1-005", "S1-021", "S1-034"],
  flanges: ["S1-094", "S1-117", "S1-106"],
  valves: ["S1-147", "S1-174", "S1-182"],
  sealing: ["S1-208", "S1-227", "S1-236"],
  pipe: ["S1-256", "S5-059", "S1-288"],
  plate: ["S1-311", "S1-297", "S1-301"],
  rawstock: ["S6-063", "S6-055", "S6-074"],
  yard: ["S1-345", "S1-330", "S1-354"],
  vehicles: ["S4-074", "S4-064", "S4-076"],
  facility: ["S4-091", "S4-086", "S4-099"],
  tools: ["S2-107", "S2-119", "S2-113"],
  handtools: ["S4-036", "S4-046", "S4-057"],
  gadgets: ["S4-009", "S4-003", "S4-015"],
  office: ["S1-377", "S1-387", "S1-385"],
  safety: ["S2-131", "S2-136", "S2-133"],
  deskgear: ["S2-003", "S2-019", "S2-009"],
  everyday: ["S6-034", "S6-001", "S6-044"],
  breakroom: ["S2-144", "S2-142", "S2-147"],
  deskfun: ["S2-152", "S2-157", "S2-158"],
  certs: ["S5-083", "S5-076", "S5-071"],
  labels: ["S5-097", "S5-091", "S5-095"],
  paperwork: ["S2-093", "S2-099", "S2-092"],
  stationery: ["S2-053", "S2-049", "S2-061"],
};
/** A Mixed pack: a valve, a forklift and a hard hat, from three collections. The God Pack: gold and nickel alloy. */
export const MIXED_COVER = ["S1-147", "S1-345", "S1-378"] as const;
export const GOD_COVER = ["S1-150", "S1-348", "S2-114"] as const;

/** The cards printed on a pack, front one first. */
export function coverCards(category: PackCategory | undefined, kind?: string): CardDef[] {
  const ids = (category && COVER_CARDS[category]) || (kind === "god" ? GOD_COVER : MIXED_COVER);
  return ids.flatMap((id) => CARD_BY_ID.get(id) ?? []);
}

const PLACE = ["front", "left", "right"] as const;

/**
 * The plate behind the things, the card back's own: engraved lines in the tier's metal, a ring in the collection's
 * colour, the mark in its middle. It is complete by itself, so a cover whose pictures are still on their way looks
 * like a quieter print, never like a hole.
 */
function Plate({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={`pkc ${className ?? ""}`} aria-hidden>
      <span className="pkc-ring" />
      <span className="pkc-lines" />
      <ParadiseMark fill="currentColor" className="pkc-mark" />
      {children}
    </span>
  );
}

/** Three cards' pictures standing before the plate. `large` (the opening stage) may load the full pictures. */
export function CardCover({
  category = null,
  kind,
  large = false,
}: {
  category?: PackCategory;
  kind?: string;
  large?: boolean;
}) {
  return (
    <Plate className={category ? `tcg-col-${category}` : undefined}>
      {coverCards(category, kind).map((card, i) => (
        <img
          key={card.id}
          className="pkc-art"
          data-place={PLACE[i]}
          data-cover-card={card.id}
          src={cardThumbUrl(card.art)}
          srcSet={
            large ? `${cardThumbUrl(card.art)} ${CARD_THUMB_W}w, ${cardArtUrl(card.art)} ${CARD_ART_W}w` : undefined
          }
          sizes={large ? "300px" : undefined}
          alt=""
          draggable={false}
          loading={large ? "eager" : "lazy"}
          decoding="async"
          // The mark holds the middle until the front picture is there, then steps back.
          onLoad={i === 0 ? (event) => (event.currentTarget.parentElement!.dataset.loaded = "") : undefined}
          // A missing file leaves the plate as it is, never a broken-image icon.
          onError={(event) => (event.currentTarget.style.visibility = "hidden")}
        />
      ))}
    </Plate>
  );
}

const look = (parts: Partial<LobbyAvatar>): LobbyAvatar => ({
  ...DEFAULT_AVATAR,
  skin: "#ecc596",
  hair: "short",
  ...parts,
});

/** What is on each item pack's cover, as pack item keys. All of it is really in the pack. */
export const COVER_ITEMS: Record<ItemPackKind, readonly string[]> = {
  wardrobe: [
    "outfit:varsity",
    "hat:bowler",
    "glasses:flower-frames",
    "hat:unicorn-horn",
    "glasses:brass-goggles",
    "hat:ushanka",
    "glasses:vr-white",
  ],
  gadget: ["item:toy-robot", "item:lava-lamp", "pet:capybara"],
  style: ["background:nebula", "border:crystal", "title:spec-sage"],
};

const WARDROBE = {
  middle: look({ outfit: "varsity", hat: "bowler", glasses: "flower-frames" }),
  left: look({ hat: "unicorn-horn", glasses: "brass-goggles", skin: "#c08460", color: "#3fb68b" }),
  right: look({ hat: "ushanka", glasses: "vr-white", skin: "#e8b88a", color: "#38a3d8" }),
};
const CAPYBARA = look({ pet: "capybara" });

/** An item pack's own things, laid out on a 200 x 200 stage that scales with the pack. Still: a cover never moves. */
export function ItemCover({ kind }: { kind: ItemPackKind }) {
  return (
    <Plate className="pkc-items">
      <span className="pkc-stage" data-cover-scene={kind}>
        {kind === "wardrobe" && (
          <>
            <span className="pkc-item pkc-left">
              <FigureArt avatar={WARDROBE.left} photo={null} zoom="head" size={96} />
            </span>
            <span className="pkc-item pkc-right">
              <FigureArt avatar={WARDROBE.right} photo={null} zoom="head" size={96} />
            </span>
            <span className="pkc-item pkc-front">
              <FigureArt avatar={WARDROBE.middle} photo={null} zoom="body" size={150} />
            </span>
          </>
        )}
        {kind === "gadget" && (
          <>
            <span className="pkc-item pkc-left">
              <GadgetArt id="lava-lamp" size={100} />
            </span>
            <span className="pkc-item pkc-right">
              <FigureArt avatar={CAPYBARA} photo={null} zoom="pet" size={104} />
            </span>
            <span className="pkc-item pkc-front">
              <GadgetArt id="toy-robot" size={132} />
            </span>
          </>
        )}
        {kind === "style" && (
          <>
            <ProfileFrame cardStyle="default" background="nebula" className="pkc-backdrop">
              <span />
            </ProfileFrame>
            <span className="pkc-avatar">
              <AvatarBorder border="crystal" size={88}>
                <span className="pkc-face">
                  <ParadiseMark />
                </span>
              </AvatarBorder>
            </span>
            <span className="pkc-plate">
              <TitlePlate id="spec-sage" name="Paradise" size="tile" />
            </span>
          </>
        )}
      </span>
    </Plate>
  );
}

/** The collections' names on a small pack, short enough to read at 44px: at most two words, a line each. */
const SHORT: Partial<Record<CollectionId, string>> = {
  sealing: "Sealing",
  pipe: "Pipe",
  plate: "Plate & Bar",
  rawstock: "Raw Stock",
  yard: "Yard",
  facility: "Facility",
  tools: "Tools",
  handtools: "Hand Tools",
  gadgets: "Gadgets",
  office: "Office",
  safety: "Safety",
  deskfun: "Toys",
  certs: "Certs",
  labels: "Labels",
  paperwork: "Paper",
  everyday: "Everyday",
};
/** A small pack's name as lines: "Hand Tools" is two, "Plate & Bar" is "Plate" and "& Bar". */
export const shortName = (name: string, category?: PackCategory): string[] => {
  const words = ((category && SHORT[category]) || name).toUpperCase().replace(" & ", " &\u00a0").split(" ");
  return words.length > 2 ? [words[0]!, words.slice(1).join(" ")] : words;
};
/** Letters of the condensed face that are far from its usual 0.49 em (measured from the font). */
const WIDTH: Record<string, number> = { I: 0.24, M: 0.57, W: 0.72, "&": 0.63, "\u00a0": 0.21 };
const widthOf = (line: string) => [...line].reduce((sum, letter) => sum + (WIDTH[letter] ?? 0.49), 0);
/** Its size in cqw: as big as the widest line (88% of the pack) and the number of lines allow. */
export const shortSize = (lines: readonly string[]): number =>
  Math.floor(Math.min(lines.length > 1 ? 19 : 25, 88 / Math.max(...lines.map(widthOf))) * 10) / 10;
