/**
 * What the item packs (2.44) can hold. Plain data with no imports, so every registry can name a pack
 * rule without an import cycle: `collection-unlocks.ts` builds `rule.pack(key)` from it, the look
 * table (`lobby-unlocks.ts`), the cosmetics (`cosmetics.ts`) and the inventory (`lobby-inventory.ts`)
 * mark their pack-only entries with it, and `item-packs.ts` rolls packs from it.
 *
 * A key is `<kind>:<id>`: a look field and value (`hat:bowler`, `pet:hamster`, `aura:vortex`), a
 * profile cosmetic (`border:vines`, `name_style:frost`, `background:nebula`), a title
 * (`title:forklift-poet`) or an inventory item (`item:crystal-ball`). Keys are stored
 * (`item_owned.item_key`, `item_pull.item_key`), so one never changes meaning once shipped.
 *
 * Only items added in 2.44 and later are here: everything older keeps its level or achievement rule. An item
 * here opens only by owning it from a pack.
 */

export const ITEM_PACK_KINDS = ["wardrobe", "gadget", "style"] as const;
export type ItemPackKind = (typeof ITEM_PACK_KINDS)[number];

/** The rarity ladder of pack items, lowest first. Same words as the cards and inventory items. */
export const PACK_RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export type PackRarity = (typeof PACK_RARITIES)[number];

export type PackItemDef = {
  key: string;
  pack: ItemPackKind;
  rarity: PackRarity;
  name: string;
};

const w = (key: string, rarity: PackRarity, name: string): PackItemDef => ({ key, pack: "wardrobe", rarity, name });
const g = (key: string, rarity: PackRarity, name: string): PackItemDef => ({ key, pack: "gadget", rarity, name });
const s = (key: string, rarity: PackRarity, name: string): PackItemDef => ({ key, pack: "style", rarity, name });

/** Every pack item, grouped by pack. Order is the book order inside a pack. */
export const PACK_ITEMS: readonly PackItemDef[] = [
  // Wardrobe: hair.
  w("hair:wolf-cut", "common", "Wolf cut"),
  w("hair:puff-top", "common", "Puff top"),
  w("hair:warrior-tail", "uncommon", "Warrior tail"),
  w("hair:beaded-braids", "uncommon", "Beaded braids"),
  w("hair:victory-rolls", "rare", "Victory rolls"),
  w("hair:cloud-bun", "epic", "Cloud bun"),
  w("hair:comet", "legendary", "Comet"),
  // Wardrobe: clothes.
  w("outfit:chef-coat", "common", "Chef coat"),
  w("outfit:varsity", "common", "Varsity jacket"),
  w("outfit:poncho", "uncommon", "Poncho"),
  w("outfit:bee-costume", "rare", "Bee costume"),
  w("outfit:robot-suit", "rare", "Robot suit"),
  w("outfit:star-robe", "epic", "Star robe"),
  w("outfit:royal-coat", "legendary", "Royal coat"),
  // Wardrobe: hats.
  w("hat:bowler", "common", "Bowler"),
  w("hat:safari", "common", "Safari helmet"),
  w("hat:sun-visor", "uncommon", "Sun visor"),
  w("hat:ushanka", "uncommon", "Fur trapper"),
  w("hat:unicorn-horn", "rare", "Unicorn horn"),
  w("hat:dino-hood", "epic", "Dino hood"),
  w("hat:star-circlet", "legendary", "Star circlet"),
  // Wardrobe: glasses.
  w("glasses:flower-frames", "common", "Flower frames"),
  w("glasses:sport-shades", "uncommon", "Sport shades"),
  w("glasses:snorkel", "uncommon", "Snorkel mask"),
  w("glasses:brass-goggles", "rare", "Brass goggles"),
  w("glasses:led-visor", "rare", "LED visor"),
  w("glasses:crystal-specs", "epic", "Crystal specs"),
  w("glasses:smart-glasses", "common", "Smart glasses"),
  w("glasses:smart-shades", "uncommon", "Smart shades"),
  w("glasses:smart-sand", "uncommon", "Smart glasses, sand"),
  w("glasses:vr-white", "rare", "VR headset, white"),
  w("glasses:vr-gaming", "epic", "VR headset, gaming"),
  // Wardrobe: faces.
  w("eyes:teary", "common", "Teary eyes"),
  w("mouth:grr", "common", "Grr"),
  w("cheeks:tiger", "uncommon", "Tiger stripes"),
  w("cheeks:glitter", "uncommon", "Glitter"),
  w("eyes:glow", "rare", "Glowing eyes"),
  w("cheeks:constellation", "epic", "Constellation"),
  w("brows:flame", "legendary", "Flame brows"),
  // Wardrobe: extras.
  w("extra:umbrella", "common", "Umbrella"),
  w("extra:plushie", "common", "Plush bear"),
  w("extra:skateboard", "uncommon", "Skateboard"),
  w("extra:lantern", "uncommon", "Paper lantern"),
  w("extra:spirit-orb", "rare", "Spirit orb"),
  w("extra:mech-wings", "epic", "Mech wings"),
  w("extra:floating-books", "legendary", "Floating books"),
  w("extra:vr-controllers", "rare", "VR controllers"),
  // Wardrobe: v2.46.
  w("hair:aurora-waves", "legendary", "Aurora waves"),
  w("outfit:pilot-suit", "rare", "Pilot suit"),
  w("pants:galaxy-leggings", "uncommon", "Galaxy leggings"),
  w("shoes:hover-shoes", "epic", "Hover shoes"),
  w("hat:shark-hood", "uncommon", "Shark hood"),
  w("hat:rain-cloud", "rare", "Rain cloud"),
  w("hat:siger", "epic", "Siger crown"),
  w("glasses:equaliser", "rare", "Equaliser shades"),
  w("extra:star-wand", "rare", "Star wand"),
  w("extra:dragon-wings", "epic", "Dragon wings"),
  // Wardrobe: face masks (v2.47).
  w("face_mask:floral", "uncommon", "Flower mask"),
  w("face_mask:cat", "rare", "Cat mask"),
  w("face_mask:lace", "rare", "Lace mask"),
  w("face_mask:sequin", "epic", "Sequin mask"),
  w("face_mask:equaliser", "legendary", "Equaliser mask"),
  // Wardrobe: v2.48.
  w("hair:jasmine-braid", "epic", "Jasmine braid"),
  w("outfit:songket", "epic", "Songket"),
  w("outfit:gatotkaca", "legendary", "Gatotkaca armor"),
  w("hat:gatotkaca-crown", "legendary", "Gatotkaca crown"),

  // Wardrobe: v2.48, what moves in a jump.
  w("shoes:rocket-boots", "epic", "Rocket boots"),
  w("extra:rotor-pack", "epic", "Rotor pack"),
  w("shoes:thunder-boots", "legendary", "Thunder boots"),
  w("extra:crane-hook", "legendary", "Crane hook"),
  w("extra:drone-pack", "legendary", "Drone pack"),
  w("hat:magic-hat", "legendary", "Magic hat"),

  // Gadget: inventory items.
  g("item:spinning-top", "common", "Spinning top"),
  g("item:squeaky-chicken", "common", "Squeaky chicken"),
  g("item:pinwheel", "uncommon", "Pinwheel"),
  g("item:maracas", "uncommon", "Maracas"),
  g("item:music-box", "rare", "Music box"),
  g("item:toy-robot", "rare", "Wind-up robot"),
  g("item:crystal-ball", "epic", "Crystal ball"),
  g("item:lava-lamp", "epic", "Lava lamp"),
  g("item:dragon-egg", "legendary", "Dragon egg"),
  g("item:pop-it", "common", "Pop-it"),
  g("item:slime", "uncommon", "Slime"),
  g("item:angklung", "uncommon", "Angklung"),
  g("item:kendama", "rare", "Kendama"),
  g("item:newtons-cradle", "rare", "Newton's cradle"),
  g("item:party-popper", "epic", "Party popper"),
  // Gadget: pets.
  g("pet:hamster", "uncommon", "Hamster"),
  g("pet:hedgehog", "uncommon", "Hedgehog"),
  g("pet:capybara", "rare", "Capybara"),
  g("pet:axolotl", "rare", "Axolotl"),
  g("pet:jellyfish", "epic", "Jellyfish"),
  g("pet:phoenix", "legendary", "Phoenix"),
  g("pet:forklift", "rare", "Mini forklift"),
  g("pet:paradise-bird", "epic", "Bird of paradise"),
  g("pet:robot-vacuum", "uncommon", "Robot vacuum"),
  g("pet:sugar-glider", "rare", "Sugar glider"),
  g("pet:chameleon", "rare", "Chameleon"),
  g("pet:tarsier", "epic", "Tarsier"),
  g("pet:octopus", "legendary", "Octopus"),
  g("pet:koala", "uncommon", "Koala"),
  g("pet:flamingo", "uncommon", "Flamingo"),
  g("pet:kangaroo", "rare", "Kangaroo"),
  g("pet:sloth", "rare", "Sloth"),
  g("pet:peacock", "epic", "Peacock"),
  g("pet:fireflies", "uncommon", "Fireflies"),
  g("pet:ufo", "rare", "UFO"),
  g("pet:unicorn", "epic", "Unicorn"),
  g("pet:fairy", "epic", "Fairy"),
  g("pet:nine-tailed-fox", "epic", "Nine-tailed fox"),
  g("pet:pegasus", "legendary", "Pegasus"),
  g("pet:kraken", "legendary", "Kraken"),
  g("pet:chinchilla", "uncommon", "Chinchilla"),
  g("pet:fennec", "rare", "Fennec fox"),
  g("pet:seal-pup", "epic", "Seal pup"),

  // Style: avatar borders.
  s("border:vines", "common", "Ivy vines"),
  s("border:gears", "common", "Gear train"),
  s("border:neon-tube", "uncommon", "Neon tube"),
  s("border:crystal", "rare", "Crystal facets"),
  s("border:galaxy", "epic", "Galaxy"),
  s("border:dragon-coil", "legendary", "Dragon coil"),
  s("border:snow", "common", "Snowfall"),
  s("border:neon-breath", "uncommon", "Breathing neon"),
  s("border:equaliser", "uncommon", "Equaliser"),
  s("border:kawung", "rare", "Batik kawung"),
  s("border:koi", "epic", "Koi pond"),
  s("border:sakura-fall", "epic", "Falling sakura"),
  s("border:liquid-gold", "legendary", "Liquid gold"),
  // Style: name styles.
  s("name_style:typewriter", "common", "Typewriter"),
  s("name_style:bubble", "uncommon", "Bubble letters"),
  s("name_style:frost", "rare", "Frost"),
  s("name_style:lava", "epic", "Lava"),
  s("name_style:hologram", "legendary", "Hologram"),
  s("name_style:wave", "uncommon", "Wave letters"),
  s("name_style:ink", "rare", "Ink"),
  s("name_style:cinder", "rare", "Cinder"),
  s("name_style:thread", "epic", "Rainbow thread"),
  s("name_style:storm", "legendary", "Storm"),
  // Style: profile backgrounds.
  s("background:honeycomb", "common", "Honeycomb"),
  s("background:clouds", "common", "Clouds"),
  s("background:mosaic", "uncommon", "Mosaic tiles"),
  s("background:circuit", "rare", "Circuit board"),
  s("background:nebula", "epic", "Nebula"),
  s("background:pond", "epic", "Koi pond"),
  s("background:forge", "legendary", "Forge"),
  // Style: titles.
  s("title:pallet-jockey", "common", "Pallet Jockey"),
  s("title:lunch-captain", "common", "Lunch Order Captain"),
  s("title:stapler-keeper", "common", "Keeper of the Stapler"),
  s("title:forklift-poet", "uncommon", "Forklift Poet"),
  s("title:inbox-zero", "uncommon", "Inbox Zero Hero"),
  s("title:night-owl", "rare", "Night Owl Engineer"),
  s("title:spec-sage", "rare", "Spec Sheet Sage"),
  s("title:loading-bay-legend", "epic", "Legend of the Loading Bay"),
  // Style: auras.
  s("aura:fireflies", "uncommon", "Fireflies"),
  s("aura:pixels", "rare", "Pixel storm"),
  s("aura:rainbow", "epic", "Rainbow"),
  s("aura:vortex", "legendary", "Vortex"),
  s("aura:aurora", "epic", "Aurora"),
  // Style: chat bubbles and arrival effects (v2.47).
  s("chat_bubble:neon", "rare", "Neon sign bubble"),
  s("chat_bubble:wave", "rare", "Ocean wave bubble"),
  s("chat_bubble:sakura", "epic", "Sakura bubble"),
  s("chat_bubble:aurora", "legendary", "Aurora bubble"),
  s("arrival:beam", "uncommon", "Beam down"),
  s("arrival:fireworks", "epic", "Fireworks"),
  s("arrival:portal", "legendary", "Portal"),
  // Style: auras and arrival effects (v2.48).
  s("aura:ribbon", "uncommon", "Silk ribbon"),
  s("aura:weldarc", "rare", "Weld arc"),
  s("aura:koi", "legendary", "Koi pond"),
  s("arrival:balloons", "common", "Balloon ride"),
  s("arrival:blueprint", "uncommon", "Drawn to scale"),
  s("arrival:glitch", "rare", "Glitch in"),
  s("arrival:weld", "epic", "Welded up"),
];

const BY_KEY = new Map(PACK_ITEMS.map((item) => [item.key, item]));

/** The pack item `key`, or undefined for a key this build does not know. */
export const packItem = (key: string): PackItemDef | undefined => BY_KEY.get(key);

/** The pack that holds `key`, or null when it is not a pack item. */
export const packOf = (key: string): ItemPackKind | null => BY_KEY.get(key)?.pack ?? null;

/** What a pack is called in the UI. */
export const ITEM_PACK_NAMES: Record<ItemPackKind, string> = {
  wardrobe: "Wardrobe pack",
  gadget: "Gadget pack",
  style: "Style pack",
};
