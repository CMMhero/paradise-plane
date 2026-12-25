import type { Rarity } from "./cards.ts";
import { rule, type UnlockRule } from "./collection-unlocks.ts";
import { packItem, type PackRarity } from "./item-pack-pool.ts";

/*
 * More ways in (2.46). An item keeps the rule it was released with (a level, an achievement, a pack);
 * this file adds the rest, and every registry reads it through `waysOf`:
 *
 * 1. `EXTRA_WAYS`: earned ways, one line per item. To give an item a new way in, add its key here:
 *      "hat:my-hat": [rule.streak(15)],                                  // or a 15-day streak
 *      "pet:my-pet": [rule.all(rule.level(12), rule.gamesWon(40))],      // or both together
 *    The key is `<look field>:<value>`, `border|name_style|card_style|background:<id>`, `title:<id>` or
 *    `item:<inventory id>`. Ways are any-of, so one can only make an item easier to get. A pack-only
 *    item must not get a plain level (put it in `rule.all`), so its pack keeps meaning something.
 * 2. The shop: every pack item and every item with a level rule above 1 also opens for coins. It
 *    needs no line here. Items without a level or pack rule (achievement, trophy, season rank, card
 *    count) and seasonal exclusives are never sold.
 */

/** Shop price in coins by rarity. A pack stays 15 (`ITEM_PACK_SPECS`). */
export const SHOP_PRICES: Record<PackRarity, number> = {
  common: 20,
  uncommon: 30,
  rare: 50,
  epic: 90,
  legendary: 160,
};
/** Rarities above legendary (the top levels) cost what a legendary does. */
export const shopPrice = (rarity: Rarity): number =>
  (SHOP_PRICES as Partial<Record<Rarity, number>>)[rarity] ?? SHOP_PRICES.legendary;

const { all, level, streak, activeDays, gamesWon, perfectGames, packsOpened, coinsSpent, cardsIn, achievement } = rule;

export const EXTRA_WAYS: Readonly<Record<string, readonly UnlockRule[]>> = {
  // ----- Level items: another way in, or a lower level with something else done -----
  // Hats.
  "hat:panda-hat": [all(level(6), streak(5))],
  "hat:propeller": [gamesWon(20)],
  "hat:cowboy": [streak(10)],
  "hat:frog-hat": [all(level(8), streak(10))],
  "hat:cupcake": [packsOpened(10)],
  "hat:tophat": [coinsSpent(100)],
  "hat:horns": [all(level(9), perfectGames(5))],
  "hat:mushroom-cap": [cardsIn("deskfun", 14)],
  "hat:pirate": [all(level(14), gamesWon(40))],
  "hat:moto-helmet": [activeDays(120)],
  "hat:jester": [perfectGames(40)],
  "hat:viking": [all(level(22), streak(30))],
  // Hair.
  "hair:mohawk": [perfectGames(5)],
  "hair:faux-hawk": [gamesWon(30)],
  "hair:halo-braid": [streak(25)],
  "hair:pompadour": [packsOpened(25)],
  "hair:ringlets": [activeDays(120)],
  "hair:liberty": [all(level(20), gamesWon(80))],
  // Faces.
  "eyes:pixel": [gamesWon(12)],
  "eyes:spiral": [perfectGames(30)],
  "mouth:zip": [gamesWon(40)],
  "brows:bolt": [all(level(18), perfectGames(20))],
  // Glasses.
  "glasses:threed": [gamesWon(15)],
  "glasses:swirl": [perfectGames(15)],
  "glasses:masquerade": [coinsSpent(150)],
  "glasses:shutter": [packsOpened(20)],
  "glasses:pixel": [cardsIn("deskgear", 40)],
  "glasses:scouter": [all(level(22), perfectGames(25))],
  // Clothes and shoes.
  "outfit:labcoat": [cardsIn("safety", 8)],
  "outfit:suit": [streak(10)],
  "outfit:coverall": [activeDays(30)],
  "outfit:biker": [streak(20)],
  "outfit:kimono": [coinsSpent(200)],
  "outfit:tuxedo": [all(level(16), activeDays(100))],
  "outfit:spacesuit": [all(level(20), perfectGames(30))],
  "outfit:armor": [all(level(24), streak(45))],
  "shoes:roller-skates": [packsOpened(5)],
  "shoes:light-ups": [streak(10)],
  // Extras.
  "extra:guitar": [gamesWon(10)],
  "extra:balloon": [streak(5)],
  "extra:sash": [activeDays(40)],
  "extra:parrot": [all(level(10), packsOpened(15))],
  "extra:shield": [all(level(15), streak(20))],
  "extra:katana": [all(level(18), gamesWon(60))],
  "extra:butterfly": [activeDays(150)],
  "extra:jetpack": [all(level(28), streak(40))],
  // Pets and auras.
  "pet:fox": [streak(15)],
  "pet:turtle": [cardsIn("breakroom", 13)],
  "pet:penguin": [activeDays(60)],
  "pet:bot": [perfectGames(20)],
  "pet:slime": [all(level(12), streak(10))],
  "pet:owl": [all(level(15), activeDays(100))],
  "pet:ghost": [all(level(20), gamesWon(75))],
  "pet:dragon": [all(level(28), cardsIn("fittings", 90))],
  "aura:notes": [gamesWon(20)],
  "aura:hearts": [streak(15)],
  "aura:sparkle": [perfectGames(15)],
  "aura:petals": [coinsSpent(200)],
  "aura:flames": [all(level(14), streak(25))],
  "aura:orbit": [all(level(20), cardsIn("pipe", 40))],
  "aura:lightning": [all(level(30), streak(60))],
  // Gadgets.
  "item:yo-yo": [streak(5)],
  "item:paper-crane": [cardsIn("stationery", 15)],
  "item:magic-8-ball": [perfectGames(10)],
  "item:pocket-pet": [all(level(13), streak(15))],
  "item:desk-hoop": [gamesWon(50)],
  "item:kite": [activeDays(120)],
  "item:mini-drone": [all(level(22), coinsSpent(300))],
  // Borders.
  "border:stitch": [streak(10)],
  "border:shimmer": [coinsSpent(100)],
  "border:double": [all(level(9), packsOpened(10))],
  "border:flange": [cardsIn("flanges", 57)],
  "border:pixel": [gamesWon(30)],
  "border:gradient-sea": [cardsIn("pipe", 20)],
  "border:sakura": [activeDays(100)],
  "border:radar": [all(level(20), perfectGames(30))],
  "border:voltage": [all(level(30), streak(60))],
  // Name styles.
  "name_style:stencil": [streak(10)],
  "name_style:aurora": [streak(15)],
  "name_style:neon": [gamesWon(25)],
  "name_style:arcade": [perfectGames(25)],
  "name_style:candy": [packsOpened(15)],
  "name_style:chrome": [all(level(22), gamesWon(100))],
  "name_style:glitch": [all(level(28), perfectGames(50))],
  // Card styles and backgrounds.
  "card_style:silver": [streak(15)],
  "card_style:blueprint": [cardsIn("paperwork", 19)],
  "card_style:gold": [all(level(10), streak(20))],
  "card_style:aurora": [activeDays(80)],
  "background:forest": [activeDays(40)],
  "background:sunset": [streak(15)],
  "background:arcade": [gamesWon(30)],
  "background:aurora": [all(level(11), perfectGames(10))],
  "background:cyber": [all(level(14), gamesWon(40))],
  // Titles.
  "title:pack-rat": [packsOpened(5)],
  "title:unboxing-expert": [packsOpened(20)],
  "title:meeting-reducer": [streak(15)],
  "title:weld-inspector": [cardsIn("tools", 25)],
  "title:schedule-80": [activeDays(80)],
  "title:torque-boss": [all(level(13), streak(20))],
  "title:head-of-reducers": [cardsIn("fittings", 60)],
  "title:pipe-dream-architect": [cardsIn("pipe", 40)],
  "title:chief-flange-officer": [all(level(18), cardsIn("flanges", 57))],
  "title:mill-certified": [all(level(20), activeDays(150))],
  "title:pressure-rated": [all(level(22), streak(40))],
  "title:grandmaster-of-gaskets": [all(level(26), cardsIn("sealing", 47))],
  "title:the-last-bolt": [all(level(30), activeDays(200))],

  // ----- Pack-only items (2.44): an earned way beside the pack and the shop -----
  "hair:warrior-tail": [streak(15)],
  "hair:beaded-braids": [activeDays(50)],
  "hair:victory-rolls": [all(level(12), streak(15))],
  "hair:cloud-bun": [perfectGames(30)],
  "hair:comet": [all(level(25), streak(40))],
  "outfit:chef-coat": [cardsIn("breakroom", 8)],
  "outfit:varsity": [gamesWon(25)],
  "outfit:bee-costume": [all(level(10), gamesWon(40))],
  "outfit:robot-suit": [perfectGames(25)],
  "outfit:star-robe": [all(level(18), streak(30))],
  "outfit:royal-coat": [all(level(25), activeDays(180))],
  "hat:safari": [cardsIn("yard", 25)],
  "hat:sun-visor": [streak(10)],
  "hat:ushanka": [activeDays(45)],
  "hat:unicorn-horn": [all(level(12), perfectGames(15))],
  "hat:dino-hood": [gamesWon(90)],
  "hat:star-circlet": [all(level(25), perfectGames(50))],
  "glasses:smart-glasses": [streak(10)],
  "glasses:smart-shades": [coinsSpent(120)],
  "glasses:brass-goggles": [cardsIn("tools", 20)],
  "glasses:led-visor": [all(level(12), gamesWon(40))],
  "glasses:vr-gaming": [all(level(16), perfectGames(30))],
  "brows:flame": [all(level(22), streak(45))],
  "extra:plushie": [streak(5)],
  "extra:skateboard": [gamesWon(35)],
  "extra:lantern": [activeDays(60)],
  "extra:mech-wings": [all(level(18), packsOpened(40))],
  "extra:floating-books": [all(level(22), cardsIn("stationery", 44))],
  "item:spinning-top": [gamesWon(10)],
  "item:squeaky-chicken": [streak(5)],
  "item:music-box": [all(level(10), streak(15))],
  "item:toy-robot": [perfectGames(20)],
  "item:crystal-ball": [all(level(16), gamesWon(75))],
  "item:dragon-egg": [all(level(25), packsOpened(60))],
  "pet:hamster": [streak(20)],
  "pet:hedgehog": [activeDays(50)],
  "pet:capybara": [all(level(12), activeDays(70))],
  "pet:axolotl": [coinsSpent(250)],
  "pet:phoenix": [all(level(25), streak(50))],
  "border:gears": [cardsIn("tools", 12)],
  "border:neon-tube": [perfectGames(10)],
  "border:crystal": [all(level(12), coinsSpent(200))],
  "border:galaxy": [all(level(18), perfectGames(35))],
  "border:dragon-coil": [all(level(25), gamesWon(120))],
  "name_style:typewriter": [cardsIn("stationery", 20)],
  "name_style:bubble": [gamesWon(20)],
  "name_style:frost": [all(level(12), activeDays(70))],
  "name_style:hologram": [all(level(25), perfectGames(45))],
  "background:honeycomb": [streak(10)],
  "background:circuit": [perfectGames(20)],
  "background:nebula": [all(level(18), activeDays(120))],
  "title:lunch-captain": [cardsIn("breakroom", 10)],
  "title:stapler-keeper": [cardsIn("office", 20)],
  "title:forklift-poet": [cardsIn("yard", 30)],
  "title:inbox-zero": [streak(20)],
  "title:night-owl": [achievement("burung-hantu")],
  "title:spec-sage": [achievement("spek-jitu")],
  "title:loading-bay-legend": [all(level(18), cardsIn("yard", 47))],
  "aura:fireflies": [activeDays(45)],
  "aura:pixels": [all(level(12), perfectGames(15))],
  "aura:rainbow": [gamesWon(100)],
  "aura:vortex": [all(level(25), streak(45))],

  // ----- New in 2.46 -----
  // Gadgets: keep the toy's own spirit.
  "item:bouncy-ball": [gamesWon(3)],
  "item:lato-lato": [gamesWon(12)],
  "item:takraw-ball": [all(level(8), streak(10))],
  "item:diabolo": [all(level(12), gamesWon(45))],
  "item:glow-poi": [all(level(18), streak(30))],
  "item:pop-it": [packsOpened(3)],
  "item:slime": [coinsSpent(60)],
  "item:angklung": [activeDays(40)],
  "item:kendama": [perfectGames(15)],
  "item:newtons-cradle": [cardsIn("deskfun", 10)],
  "item:party-popper": [all(level(12), gamesWon(50))],
  "item:walkie-talkie": [streak(5)],
  // Pets and what they wear.
  "pet:corgi": [streak(5)],
  "pet:otter": [cardsIn("pipe", 10)],
  "pet:raccoon": [packsOpened(12)],
  "pet:bee": [all(level(10), streak(20))],
  "pet:panda": [all(level(16), activeDays(90))],
  "pet:komodo": [all(level(24), streak(45))],
  "pet:forklift": [cardsIn("yard", 35)],
  "pet:paradise-bird": [all(level(18), activeDays(100))],
  // Pets of 2.48.
  "pet:cactus": [activeDays(12)],
  "pet:crab": [packsOpened(6)],
  "pet:snowman": [streak(7)],
  "pet:gingerbread": [cardsIn("breakroom", 8)],
  "pet:parrot": [gamesWon(18)],
  "pet:pumpkin": [perfectGames(12)],
  "pet:snake": [cardsIn("pipe", 16)],
  "pet:elephant": [all(level(18), activeDays(110))],
  "pet:cassowary": [all(level(22), streak(35))],
  "pet:golem": [all(level(27), cardsIn("flanges", 40))],
  "pet:robot-vacuum": [coinsSpent(120)],
  "pet:sugar-glider": [all(level(12), streak(15))],
  "pet:chameleon": [all(level(14), packsOpened(18))],
  "pet:tarsier": [all(level(18), perfectGames(25))],
  "pet:octopus": [all(level(25), gamesWon(90))],
  "pet:shiba": [gamesWon(3)],
  "pet:lovebird": [streak(3)],
  "pet:gecko": [activeDays(6)],
  "pet:siamese": [gamesWon(8)],
  "pet:goldfish": [coinsSpent(20)],
  "pet:ferret": [packsOpened(5)],
  "pet:cockatiel": [streak(6)],
  "pet:persian": [coinsSpent(60)],
  "pet:poodle": [coinsSpent(90)],
  "pet:pony": [activeDays(30)],
  "pet:zebra": [perfectGames(10)],
  "pet:bear": [activeDays(45)],
  "pet:crocodile": [gamesWon(28)],
  "pet:hippo": [coinsSpent(160)],
  "pet:rhino": [packsOpened(24)],
  "pet:giraffe": [all(level(14), activeDays(75))],
  "pet:lion": [all(level(16), streak(25))],
  "pet:tiger": [all(level(17), gamesWon(50))],
  "pet:goat": [gamesWon(4)],
  "pet:cow": [activeDays(7)],
  "pet:squirrel": [packsOpened(6)],
  "pet:buffalo": [activeDays(26)],
  "pet:deer": [streak(13)],
  "pet:wolf": [all(level(13), streak(18))],
  "pet:koala": [coinsSpent(140)],
  "pet:flamingo": [activeDays(55)],
  "pet:kangaroo": [all(level(12), activeDays(50))],
  "pet:sloth": [all(level(12), coinsSpent(200))],
  "pet:peacock": [all(level(18), packsOpened(30))],
  "pet:ladybug": [streak(4)],
  "pet:butterfly": [activeDays(14)],
  "pet:cloud": [streak(14)],
  "pet:astronaut": [perfectGames(16)],
  "pet:ondel-ondel": [activeDays(80)],
  "pet:triceratops": [all(level(20), coinsSpent(320))],
  "pet:t-rex": [all(level(21), gamesWon(70))],
  "pet:griffin": [all(level(24), streak(40))],
  "pet:fireflies": [streak(12)],
  "pet:ufo": [all(level(14), perfectGames(18))],
  "pet:unicorn": [all(level(19), coinsSpent(360))],
  "pet:fairy": [all(level(18), activeDays(120))],
  "pet:nine-tailed-fox": [all(level(20), streak(30))],
  "pet:pegasus": [all(level(26), activeDays(180))],
  "pet:kraken": [all(level(26), packsOpened(60))],
  "pet_coat:candy": [packsOpened(8)],
  "pet_coat:galaxy": [all(level(16), perfectGames(25))],
  "pet_extra:hard-hat": [cardsIn("safety", 6)],
  "pet_extra:headphones": [gamesWon(18)],
  "pet_extra:crown": [all(level(18), coinsSpent(300))],
  // Looks.
  "hair:aurora-waves": [all(level(25), activeDays(160))],
  "outfit:beskap": [activeDays(35)],
  "outfit:frog-suit": [all(level(9), streak(10))],
  "outfit:ninja": [all(level(14), perfectGames(20))],
  "outfit:pilot-suit": [all(level(12), streak(20))],
  "pants:galaxy-leggings": [perfectGames(12)],
  "shoes:glow-runners": [streak(20)],
  "shoes:hover-shoes": [all(level(18), gamesWon(70))],
  "hat:laurel": [perfectGames(10)],
  "hat:astro-bubble": [all(level(20), cardsIn("fittings", 45))],
  "hat:shark-hood": [gamesWon(22)],
  "hat:siger": [all(level(18), coinsSpent(250))],
  "glasses:equaliser": [all(level(10), packsOpened(10))],
  "extra:toolbox": [cardsIn("tools", 5)],
  "extra:angklung": [activeDays(30)],
  "extra:star-wand": [all(level(12), perfectGames(12))],
  "extra:dragon-wings": [all(level(20), streak(35))],
  "aura:gears": [cardsIn("tools", 18)],
  "aura:mandala": [all(level(18), activeDays(110))],
  "aura:aurora": [all(level(18), perfectGames(30))],
  // Chat bubbles and arrivals (2.47).
  "chat_bubble:sticky": [cardsIn("stationery", 5)],
  "chat_bubble:wood": [cardsIn("yard", 8)],
  "chat_bubble:cloud": [streak(5)],
  "chat_bubble:comic": [gamesWon(12)],
  "chat_bubble:blueprint": [cardsIn("paperwork", 10)],
  "chat_bubble:pixel": [perfectGames(8)],
  "chat_bubble:steel": [cardsIn("plate", 15)],
  "chat_bubble:neon": [all(level(10), gamesWon(30))],
  "chat_bubble:wave": [activeDays(40)],
  "chat_bubble:sakura": [all(level(14), activeDays(70))],
  "chat_bubble:aurora": [all(level(22), streak(35))],
  "chat_bubble:gold": [all(level(20), coinsSpent(400))],
  "arrival:splash": [activeDays(15)],
  "arrival:parcel": [packsOpened(8)],
  "arrival:beam": [all(level(8), perfectGames(10))],
  "arrival:fireworks": [all(level(14), gamesWon(50))],
  "arrival:stomp": [all(level(16), streak(30))],
  "arrival:portal": [all(level(22), activeDays(140))],
  // Auras and arrivals (2.48).
  "aura:blueprint": [cardsIn("paperwork", 8)],
  "aura:sparks": [cardsIn("tools", 10)],
  "aura:frangipani": [activeDays(25)],
  "aura:hardware": [cardsIn("flanges", 20)],
  "aura:megamendung": [all(level(11), activeDays(60))],
  "aura:wayang": [all(level(15), activeDays(100))],
  "aura:eclipse": [all(level(18), streak(35))],
  "aura:ribbon": [streak(12)],
  "aura:weldarc": [all(level(12), cardsIn("tools", 22))],
  "aura:koi": [all(level(20), coinsSpent(400))],
  "arrival:pipe": [cardsIn("pipe", 5)],
  "arrival:whirlwind": [gamesWon(15)],
  "arrival:curtain": [activeDays(30)],
  "arrival:ice": [all(level(13), perfectGames(18))],
  "arrival:gunungan": [all(level(18), activeDays(120))],
  "arrival:balloons": [streak(10)],
  "arrival:blueprint": [cardsIn("paperwork", 14)],
  "arrival:glitch": [all(level(10), gamesWon(35))],
  "arrival:weld": [all(level(16), streak(28))],
  // Face masks (2.47).
  "face_mask:stripes": [streak(3)],
  "face_mask:gingham": [cardsIn("breakroom", 6)],
  "face_mask:duckbill": [cardsIn("safety", 5)],
  "face_mask:denim": [activeDays(20)],
  "face_mask:smile": [gamesWon(8)],
  "face_mask:floral": [streak(8)],
  "face_mask:batik": [activeDays(50)],
  "face_mask:cat": [gamesWon(28)],
  "face_mask:lace": [coinsSpent(140)],
  "face_mask:sequin": [all(level(14), packsOpened(25))],
  "face_mask:leather": [all(level(14), streak(25))],
  "face_mask:equaliser": [all(level(22), gamesWon(90))],
  "face_mask:holo": [all(level(24), perfectGames(45))],
  // Borders, names and backgrounds.
  "border:checker": [gamesWon(5)],
  "border:pixel-marquee": [gamesWon(10)],
  "border:flange-spin": [cardsIn("flanges", 30)],
  "border:wayang": [all(level(18), activeDays(120))],
  "border:molten-steel": [all(level(22), streak(50))],
  "border:kawung": [activeDays(60)],
  "border:koi": [coinsSpent(300), all(level(16), streak(25))],
  "border:liquid-gold": [all(level(25), coinsSpent(500))],
  "name_style:chalk": [streak(5)],
  "name_style:foil": [coinsSpent(180)],
  "name_style:stardust": [all(level(15), perfectGames(18))],
  "name_style:molten": [all(level(18), streak(35))],
  "name_style:wave": [streak(10)],
  "name_style:ink": [cardsIn("paperwork", 12)],
  "name_style:storm": [all(level(25), streak(55))],
  "background:fireflies": [activeDays(50)],
  "background:pond": [all(level(16), streak(25))],
  "background:forge": [all(level(25), cardsIn("plate", 41))],
};

/**
 * Everything that opens `key`: its released rules (`base`), its line in `EXTRA_WAYS`, and the shop when
 * it is sold. `exclusive` marks a seasonal exclusive, which is never sold.
 */
export function waysOf(key: string, base: readonly UnlockRule[], rarity: Rarity, exclusive = false): UnlockRule[] {
  const drawn = packItem(key);
  const gated = base.some((r) => r.kind === "level") && !base.some((r) => r.kind === "level" && r.level <= 1);
  const ways = [...base, ...(EXTRA_WAYS[key] ?? [])];
  if (exclusive || !(drawn || gated)) return ways;
  return [...ways, { kind: "shop", item: key, price: shopPrice(drawn?.rarity ?? rarity) }];
}

/** The same for a list of definitions whose keys are `<kind>:<id>`. */
export const withWays = <T extends { id: string; rarity: Rarity; rules: readonly UnlockRule[] }>(
  kind: string,
  defs: readonly T[],
): T[] => defs.map((def) => ({ ...def, rules: waysOf(`${kind}:${def.id}`, def.rules, def.rarity) }));

/** A look part's rarity, from how far up its cheapest level sits; the rarity its pack rolls it at when it is one. */
export function lookRarity(rules: readonly UnlockRule[]): Rarity {
  const pack = rules.find((r) => r.kind === "pack");
  if (pack) return packItem(pack.item)?.rarity ?? "rare";
  const levels = rules.flatMap((r) => (r.kind === "level" ? [r.level] : []));
  if (levels.length === 0) return "epic";
  const lowest = Math.min(...levels);
  if (lowest <= 3) return "common";
  if (lowest <= 7) return "uncommon";
  if (lowest <= 12) return "rare";
  if (lowest <= 18) return "epic";
  if (lowest <= 24) return "legendary";
  return "mythic";
}
