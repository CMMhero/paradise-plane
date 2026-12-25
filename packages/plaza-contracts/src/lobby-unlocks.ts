import {
  LOBBY_ARRIVALS,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHAT_BUBBLES,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EARS,
  LOBBY_FACES,
  LOBBY_EYE_COLORS,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_FACE_MASKS,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PET_COATS,
  LOBBY_PET_EXTRAS,
  LOBBY_PET_SIZES,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  UNLOCK_FIELDS,
  type AvatarUnlocks,
  type LobbyAvatar,
  type LockedPart,
  type UnlockField,
} from "./lobby.ts";
import {
  questCode,
  rule,
  rulesLabel,
  rulesOpen,
  rulesPrice,
  type UnlockContext,
  type UnlockRule,
} from "./collection-unlocks.ts";
import { SEASON_IDS, SEASONAL_PARTS, seasonalParts } from "./seasons.ts";
import { lookRarity, waysOf } from "./unlock-ways.ts";
import { MAX_LEVEL, xpForLevel } from "./xp.ts";

/**
 * Level-gated looks. Every value of every look part has an entry here: the rules that open it.
 * A value opens when ANY of its rules passes, so "level 30, or the Juara Harian badge" is one
 * entry. Values not worth gating (skin tones, colours, faces, natural hair and beards) are level 1
 * on purpose: a new account can still build a look that is recognisably theirs, and nobody waits
 * for XP to wear their own skin tone, glasses or hair.
 *
 * Colours stay free because the outfit, pants and shoes fall back to the body colour (or the
 * style's own), so a locked colour would be one tap away anyway. Hair dyes are the exception.
 *
 * The server enforces this on `PUT /api/lobby/avatar` (with grandfathering: a value already
 * saved may be kept), and sends what is still shut with `GET /api/lobby/me`.
 */

/*
 * The rules themselves (`level`, `season`, `achievement`, ...) are the shared Collection registry's
 * (`collection-unlocks.ts`): avatar borders, name styles and profile styles read the same rules,
 * and the server builds one context for all of them.
 */

/** Every value a field can take, `null` aside. */
export const UNLOCK_VALUES = {
  color: LOBBY_COLORS,
  shape: LobbyShape.options,
  face: LOBBY_FACES,
  outfit: LOBBY_OUTFITS,
  outfit_color: LOBBY_COLORS,
  hat: LOBBY_HATS,
  glasses: LOBBY_GLASSES,
  extra: LOBBY_EXTRAS,
  pet: LOBBY_PETS,
  aura: LOBBY_AURAS,
  skin: LOBBY_SKINS,
  hair: LOBBY_HAIR_STYLES,
  hair_color: LOBBY_HAIR_COLORS,
  eye_color: LOBBY_EYE_COLORS,
  ears: LOBBY_EARS,
  eyes: LOBBY_EYES,
  brows: LOBBY_BROWS,
  nose: LOBBY_NOSES,
  mouth: LOBBY_MOUTHS,
  cheeks: LOBBY_CHEEKS,
  beard: LOBBY_BEARDS,
  pants: LOBBY_PANTS,
  pants_color: LOBBY_COLORS,
  shoes: LOBBY_SHOES,
  shoes_color: LOBBY_COLORS,
  pet_coat: LOBBY_PET_COATS,
  pet_tint: LOBBY_COLORS,
  pet_extra: LOBBY_PET_EXTRAS,
  pet_size: LOBBY_PET_SIZES,
  chat_bubble: LOBBY_CHAT_BUBBLES,
  arrival: LOBBY_ARRIVALS,
  face_mask: LOBBY_FACE_MASKS,
  face_mask_color: LOBBY_COLORS,
} as const satisfies { [F in UnlockField]: readonly NonNullable<LobbyAvatar[F]>[] };

type ValueOf<F extends UnlockField> = (typeof UNLOCK_VALUES)[F][number];

/**
 * Where a custom hue (any `#rrggbb` off the palette) opens, for a field whose shades are gated. None is since v2.48,
 * when hair and eye colours became free, so every field takes any hue from level 1.
 */
export const CUSTOM_TINT_LEVEL: Partial<Record<UnlockField, number>> = {};

/** Level only, as a short number in the table; `PACK` for a pack-only part (its key is `field:value`). */
type Entry = number | readonly UnlockRule[] | typeof PACK;

/** A part that opens only by drawing it from an item pack (2.44, `item-pack-pool.ts`). */
const PACK = "pack";

const free = <F extends UnlockField>(field: F): Record<ValueOf<F>, Entry> =>
  Object.fromEntries(UNLOCK_VALUES[field].map((value) => [value, 1])) as Record<ValueOf<F>, Entry>;

const level = (n: number): UnlockRule => ({ kind: "level", level: n });
const badge = (code: string): UnlockRule => ({ kind: "achievement", code });

/**
 * Where a seasonal exclusive (`SEASONAL_PARTS[season].exclusive`) opens year-round. Every item must
 * open by level eventually, so a season is a shortcut; this keeps the shortcut worth having.
 */
export const SEASONAL_LEVEL = 19;

/**
 * The table. A number is "from this level"; a list is any-of. Refit for the 2.39 level curve
 * (`xpForLevel(n) = 12 (n² - 1)`): levels 1 to 6 kept their gates (the median active person is
 * about level 6), everything above was squeezed from 7..30 onto 7..22, so the top of the board
 * (about level 21) wears nearly everything from that fit and the crown sits at 22. The first handful
 * arrive in the first days (level 5 is 288 XP); the showpieces (wizard hat, crown, flames, halo) take
 * months.
 *
 * 2.43 refit to a full year of real XP (about 33 people over 5 months, scaled by 2.4): the median
 * person ends a year near level 6, the 80th percentile near 15, the top near 32. Levels 2 to 7 were
 * already full from the released table, so the p243 looks pack starts at 8 and fills the middle
 * (8 to 22) and the long top (23 to 35, by showiness), with a few goals at 40 and 50. Released values
 * may only move down, never up (`tests/unlock-no-raise.test.ts` holds the released levels).
 */
const TABLE: { [F in UnlockField]: Record<ValueOf<F>, Entry> } = {
  color: free("color"),
  outfit_color: free("outfit_color"),
  pants_color: free("pants_color"),
  shoes_color: free("shoes_color"),
  // The companion's look (v2.46): its colour and size are free, like clothes' colours.
  pet_tint: free("pet_tint"),
  pet_size: free("pet_size"),
  pet_coat: { natural: 1, second: 1, third: 1, fourth: 3, candy: 10, galaxy: 24 },
  pet_extra: {
    none: 1,
    collar: 1,
    bandana: 1,
    bow: 1,
    flower: 2,
    scarf: 4,
    "party-hat": 6,
    glasses: 8,
    "hard-hat": 9,
    headphones: 13,
    cape: 17,
    crown: 25,
    wings: 32,
  },
  // Chat bubble styles and arrival effects (v2.47).
  chat_bubble: {
    classic: 1,
    dark: 1,
    tint: 1,
    sticky: 3,
    wood: 5,
    cloud: 7,
    comic: 9,
    blueprint: 11,
    pixel: 12,
    terminal: [level(15), badge("tukang-ngobrol")],
    steel: 18,
    neon: PACK,
    wave: PACK,
    sakura: PACK,
    aurora: PACK,
    gold: 28,
  },
  arrival: {
    none: 1,
    poof: 1,
    splash: 6,
    parcel: 10,
    lift: [level(14), badge("naik-turun")],
    beam: PACK,
    fireworks: PACK,
    stomp: 24,
    portal: PACK,
    // v2.48.
    pipe: 4,
    whirlwind: 8,
    curtain: 12,
    crane: [level(16), badge("angkat-berat")],
    ice: 20,
    gunungan: 27,
    balloons: PACK,
    blueprint: PACK,
    glitch: PACK,
    weld: PACK,
  },
  // Face masks (v2.47): the everyday two are free, in any colour.
  face_mask_color: free("face_mask_color"),
  face_mask: {
    dragon: 15,
    none: 1,
    surgical: 1,
    cloth: 1,
    street: 2,
    boat: 3,
    stripes: 4,
    gingham: 5,
    duckbill: 6,
    denim: 7,
    smile: 8,
    floral: PACK,
    sport: [level(10), badge("rajin-olahraga")],
    batik: 12,
    cat: PACK,
    fangs: [level(14), badge("penghuni-malam")],
    lace: PACK,
    paradise: [level(16), badge("jam-terbang")],
    sequin: PACK,
    leather: 20,
    equaliser: PACK,
    holo: 30,
  },
  skin: free("skin"),
  face: free("face"),
  brows: {
    ...free("brows"),
    // Packs (p244).
    flame: PACK,
    // Looks pack (p243).
    wavy: 8,
    slit: 14,
    bolt: 27,
  },
  nose: {
    ...free("nose"),
    // v2.45.
    "heart-nose": 4,
    clown: 7,
  },
  cheeks: {
    ...free("cheeks"),
    // Packs (p244).
    "sun-kissed": 3,
    tiger: PACK,
    glitter: PACK,
    constellation: PACK,
    // Paint and costume marks; everyday blush, freckles, moles, scars and make-up stay free.
    whiskers: 2,
    hearts: 3,
    eyepatch: 4,
    stars: 5,
  },
  beard: {
    ...free("beard"),
    // v2.45.
    "braided-beard": 6,
    "wizard-beard": 11,
  },
  ears: {
    ...free("ears"),
    // v2.45.
    elf: 6,
    goblin: 9,
  },
  // Colours of your own are never something to unlock or collect (v2.48).
  eye_color: free("eye_color"),
  shape: { circle: 1, blob: 1, cat: 3, bear: 5, bunny: 7, fox: 6, mouse: 4, panda: 8, puppy: 3, koala: 10 },
  eyes: {
    // v2.48.
    monolid: 1,
    gentle: 1,
    crinkle: 1,
    "bold-lash": 1,
    determined: 1,
    // Packs (p244).
    tired: 1,
    teary: PACK,
    glow: PACK,
    dots: 1,
    round: 1,
    happy: 1,
    lashes: 1,
    sleepy: 1,
    almond: 1,
    sharp: 1,
    doe: 1,
    hooded: 1,
    calm: 1,
    wink: 2,
    cat: 2,
    wide: 3,
    sparkle: 5,
    star: 7,
    // Looks pack (p243).
    squint: 1,
    cross: 1,
    pixel: 9,
    hearts: 12,
    spiral: 23,
  },
  mouth: {
    // v2.48.
    "soft-smile": 1,
    dimples: 1,
    lipstick: 1,
    "big-laugh": 1,
    // Packs (p244).
    gap: 1,
    grr: PACK,
    smile: 1,
    grin: 1,
    open: 1,
    flat: 1,
    oh: 1,
    teeth: 1,
    pout: 1,
    lips: 1,
    small: 1,
    smirk: 2,
    cat: 2,
    tongue: 3,
    fang: 4,
    // Looks pack (p243).
    buck: 1,
    wavy: 1,
    kiss: 10,
    braces: 11,
    zip: 17,
  },
  hair: {
    flame: 32,
    // v2.48.
    receding: 1,
    balding: 1,
    "comb-over": 1,
    "side-fade": 1,
    "mini-afro": 1,
    "box-braids": 1,
    "man-bun": 1,
    "claw-clip": 1,
    "low-ponytail": 1,
    "long-layers": 1,
    "c-curl": 1,
    "french-braid": 1,
    sanggul: 8,
    "jasmine-braid": PACK,
    // v2.46.
    "side-braid": 1,
    "bubble-tail": 1,
    "loose-bun": 1,
    "curly-mullet": 7,
    "aurora-waves": PACK,
    // v2.45.
    "two-block": 1,
    "butterfly-cut": 1,
    "high-pigtails": 1,
    "soft-perm": 1,
    "hero-spikes": 5,
    // Packs (p244).
    "buzz-part": 1,
    lob: 1,
    "messy-bun": 5,
    "wolf-cut": PACK,
    "puff-top": PACK,
    "warrior-tail": PACK,
    "beaded-braids": PACK,
    "victory-rolls": PACK,
    "cloud-bun": PACK,
    comet: PACK,
    none: 1,
    buzz: 1,
    short: 1,
    side: 1,
    curly: 1,
    long: 1,
    bob: 1,
    ponytail: 1,
    bun: 1,
    afro: 1,
    fringe: 1,
    wavy: 1,
    pigtails: 1,
    braids: 1,
    locs: 1,
    cornrows: 1,
    undercut: 1,
    pixie: 1,
    curtains: 1,
    quiff: 1,
    slick: 1,
    topknot: 1,
    "space-buns": 3,
    spiky: 4,
    mohawk: 9,
    // Looks pack (p243).
    bowl: 1,
    mullet: 1,
    shag: 1,
    "low-bun": 1,
    "half-up": 1,
    "side-ponytail": 8,
    "flat-top": 11,
    swoop: 12,
    hime: 14,
    "halo-braid": 19,
    ringlets: 25,
    liberty: 31,
    "crew-cut": 1,
    "french-crop": 1,
    "textured-fringe": 1,
    "fade-curls": 1,
    twists: 1,
    "line-up": 1,
    bedhead: 9,
    "waves-360": 1,
    "faux-hawk": 16,
    pompadour: 20,
  },
  // Colours of your own are never something to unlock or collect (v2.48).
  hair_color: free("hair_color"),
  outfit: {
    "neon-jacket": 22,
    // v2.48.
    "office-shirt": 1,
    "batik-kawung": 1,
    "batik-truntum": 1,
    "batik-papua": 4,
    "koko-modern": 1,
    "kebaya-kutubaru": 1,
    gamis: 1,
    tunic: 1,
    "long-cardigan": 1,
    "zip-hoodie": 1,
    "shirt-dress": 1,
    "turtle-blazer": 6,
    "yard-coverall": 1,
    "welding-jacket": 10,
    songket: PACK,
    gatotkaca: PACK,
    // v2.46.
    "batik-parang": 1,
    "batik-mega": 1,
    "kebaya-encim": 1,
    "site-vest": 1,
    blazer: 3,
    beskap: 9,
    "frog-suit": 13,
    ninja: 20,
    "pilot-suit": PACK,
    // v2.45.
    henley: 1,
    pajamas: 1,
    colorblock: 1,
    argyle: 1,
    "sunset-tee": 4,
    bomber: 6,
    // Packs (p244).
    scrubs: 1,
    windbreaker: 1,
    gilet: 6,
    "chef-coat": PACK,
    varsity: PACK,
    poncho: PACK,
    "bee-costume": PACK,
    "robot-suit": PACK,
    "star-robe": PACK,
    "royal-coat": PACK,
    tee: 1,
    hoodie: 1,
    shirt: 1,
    dress: 1,
    polo: 1,
    sweater: 1,
    batik: 1,
    jacket: 2,
    overalls: 3,
    tank: 4,
    vest: 5,
    labcoat: 7,
    suit: 8,
    cheongsam: SEASONAL_LEVEL,
    koko: SEASONAL_LEVEL,
    kebaya: SEASONAL_LEVEL,
    turtleneck: 1,
    blouse: 1,
    cardigan: 1,
    flannel: 1,
    stripes: 1,
    apron: 1,
    denim: 2,
    jersey: 2,
    puffer: 3,
    raincoat: 4,
    // Looks pack (p243).
    tracksuit: 1,
    hawaiian: 1,
    sailor: 1,
    hivis: 1,
    coverall: 9,
    biker: 13,
    kimono: 17,
    tuxedo: 23,
    spacesuit: 30,
    armor: 35,
  },
  pants: {
    "light-line": 16,
    "twirl-skirt": 16,
    // v2.48.
    tailored: 1,
    linen: 1,
    sirwal: 1,
    "pencil-skirt": 1,
    "maxi-pleat": 1,
    "kain-batik": 1,
    // v2.46.
    "site-pants": 1,
    "batik-parang": 1,
    "plaid-sarung": 1,
    "galaxy-leggings": PACK,
    none: 1,
    jeans: 1,
    trousers: 1,
    shorts: 1,
    skirt: 1,
    wide: 1,
    leggings: 1,
    "long-skirt": 1,
    pleated: 1,
    sarong: 1,
    culottes: 1,
    joggers: 2,
    cargo: 4,
    // v2.45.
    chinos: 1,
    cropped: 1,
    "denim-shorts": 1,
    "bike-shorts": 1,
    batik: 1,
    "midi-skirt": 1,
    "track-pants": 1,
    plaid: 1,
    "ripped-jeans": 1,
    harem: 3,
    "bell-bottoms": 4,
    tutu: 5,
  },
  shoes: {
    // v2.48.
    derby: 1,
    canvas: 1,
    "trail-sandals": 1,
    wedges: 1,
    "steel-shoes": 1,
    chunky: 3,
    // v2.46.
    selop: 1,
    "trail-boots": 2,
    "glow-runners": 15,
    "hover-shoes": PACK,
    // v2.48: they move in a jump (jump-moves.ts).
    "rocket-boots": PACK,
    "spring-shoes": 14,
    "cloud-steps": 22,
    "thunder-boots": PACK,
    // v2.45.
    "slip-ons": 1,
    "mary-janes": 1,
    chelsea: 1,
    geta: 1,
    "football-boots": 1,
    ballet: 1,
    "bunny-slippers": 4,
    "cowboy-boots": 5,
    "moon-boots": 6,
    "roller-skates": 8,
    "light-ups": 10,
    none: 1,
    sneakers: 1,
    sandals: 1,
    loafers: 1,
    heels: 1,
    flipflops: 1,
    flats: 1,
    oxfords: 1,
    runners: 1,
    hightops: 2,
    boots: 3,
    rainboots: 4,
    platforms: 6,
    // The shoe racks: slippers and the guest sandals are free; clogs and safety boots are earned.
    slippers: 1,
    guest: 1,
    clogs: 2,
    safetyboots: 3,
  },
  hat: {
    "beacon-helmet": 14,
    "magic-hat": PACK,
    // v2.48.
    pashmina: 1,
    "hijab-match": 1,
    "hijab-print": 1,
    bergo: 1,
    "hijab-syari": 1,
    "hijab-sport": 1,
    "hijab-turban": 1,
    "hijab-cap": 1,
    "hijab-helmet": 1,
    songkok: 1,
    "songkok-gold": 7,
    "company-cap": 1,
    "ikat-sunda": 3,
    "welding-mask": 9,
    "gatotkaca-crown": PACK,
    // v2.46.
    "site-helmet": 1,
    udeng: 1,
    headlamp: 3,
    laurel: 10,
    "bee-antennae": 11,
    "astro-bubble": 26,
    "shark-hood": PACK,
    "rain-cloud": PACK,
    siger: PACK,
    // v2.45.
    sprout: 1,
    "big-bow": 1,
    deerstalker: 5,
    sombrero: 7,
    "panda-hat": 9,
    cupcake: 12,
    // Packs (p244).
    newsboy: 1,
    headwrap: 1,
    earmuffs: 4,
    bowler: PACK,
    safari: PACK,
    "sun-visor": PACK,
    ushanka: PACK,
    "unicorn-horn": PACK,
    "dino-hood": PACK,
    "star-circlet": PACK,
    none: 1,
    cap: 2,
    beanie: 3,
    headband: 4,
    hardhat: 5,
    bucket: 6,
    flower: 7,
    beret: 8,
    party: 9,
    cowboy: 11,
    tophat: 13,
    wizard: [level(18), badge("tebakan-dewa")],
    crown: [level(22), badge("juara-harian")],
    // Seasonal exclusives: open to everyone while their season is on (SEASON_RULES), and
    // otherwise only at SEASONAL_LEVEL, so they stay a holiday thing.
    santa: SEASONAL_LEVEL,
    reindeer: SEASONAL_LEVEL,
    "glitter-tiara": SEASONAL_LEVEL,
    "heart-band": SEASONAL_LEVEL,
    "imlek-cap": SEASONAL_LEVEL,
    peci: SEASONAL_LEVEL,
    "bunny-ears": SEASONAL_LEVEL,
    lotus: SEASONAL_LEVEL,
    "merdeka-band": SEASONAL_LEVEL,
    witch: SEASONAL_LEVEL,
    pumpkin: SEASONAL_LEVEL,
    // Head coverings people wear every day: never gated.
    hijab: 1,
    turban: 1,
    kopiah: 1,
    bandana: 1,
    straw: 1,
    snapback: 2,
    "cat-band": 5,
    fedora: 6,
    chef: 7,
    grad: [level(10), badge("beres")],
    horns: 13,
    halo: [level(17), badge("pemburu-rahasia")],
    // Looks pack (p243).
    caping: 1,
    blangkon: 1,
    earflap: 1,
    propeller: 10,
    "frog-hat": 12,
    "mushroom-cap": 15,
    pirate: 20,
    "moto-helmet": 24,
    jester: 27,
    viking: 33,
  },
  // Everyday glasses are free: people wear their own.
  glasses: {
    "sun-smart": 17,
    "status-visor": 21,
    // v2.48.
    "half-rim": 1,
    "clear-frame": 1,
    reading: 1,
    oversize: 3,
    // v2.46.
    "safety-specs": 1,
    "thin-gold": 1,
    bamboo: 5,
    equaliser: PACK,
    // v2.45.
    rimless: 1,
    hexagon: 1,
    "butterfly-frames": 6,
    "ski-goggles": 8,
    masquerade: 14,
    // Packs (p244).
    oval: 1,
    browline: 5,
    "flower-frames": PACK,
    "sport-shades": PACK,
    snorkel: PACK,
    "brass-goggles": PACK,
    "led-visor": PACK,
    "crystal-specs": PACK,
    "smart-glasses": PACK,
    "smart-shades": PACK,
    "smart-sand": PACK,
    "vr-cardboard": 5,
    "vr-white": PACK,
    "vr-gaming": PACK,
    none: 1,
    round: 1,
    square: 1,
    half: 1,
    aviator: 2,
    shades: 3,
    heart: 4,
    cateye: 6,
    star: 6,
    goggles: 7,
    visor: 7,
    monocle: [level(12), badge("sap-ahli")],
    // Looks pack (p243).
    nerd: 1,
    tinted: 1,
    wraparound: 1,
    threed: 9,
    swirl: 14,
    shutter: 18,
    pixel: 25,
    scouter: 32,
  },
  extra: {
    "sky-pendant": 35,
    "tape-measure": 18,
    "weld-gloves": 23,
    // v2.48.
    watch: 1,
    "smart-watch": 5,
    crossbody: 1,
    tumbler: 1,
    laptop: 3,
    "id-reel": 1,
    earbuds: 1,
    "tool-belt": 4,
    brooch: 1,
    // v2.46.
    boba: 1,
    "sarung-drape": 1,
    toolbox: 2,
    "laptop-bag": 3,
    "blueprint-tube": 5,
    angklung: 12,
    "star-wand": PACK,
    "dragon-wings": PACK,
    // v2.48: they move in a jump (jump-moves.ts).
    "rotor-pack": PACK,
    "hang-glider": 17,
    "balloon-bundle": 15,
    "paper-wings": 18,
    "steam-pack": 20,
    "crane-hook": PACK,
    "drone-pack": PACK,
    "phoenix-wings": 33,
    praba: 30,
    // Packs (p244).
    "belt-bag": 1,
    clipboard: 1,
    headset: [level(7), badge("kerja-bareng")],
    umbrella: PACK,
    plushie: PACK,
    skateboard: PACK,
    lantern: PACK,
    "spirit-orb": PACK,
    "mech-wings": PACK,
    "floating-books": PACK,
    "vr-controllers": PACK,
    none: 1,
    earrings: 1,
    mask: 1,
    lanyard: 2,
    headphones: 3,
    backpack: 4,
    scarf: 5,
    bowtie: 9,
    cape: [level(15), badge("maraton-fokus")],
    tote: 1,
    satchel: 1,
    necklace: 1,
    pearls: 1,
    pin: 1,
    tie: 1,
    lei: 2,
    camera: 4,
    tail: 6,
    guitar: 7,
    medal: [level(14), badge("juara-harian")],
    wings: [level(18), badge("hantu-lobi")],
    // Looks pack (p243).
    coffee: 1,
    bouquet: 1,
    walkie: 1,
    balloon: 8,
    sash: 11,
    parrot: 16,
    shield: 21,
    katana: 26,
    butterfly: 29,
    jetpack: 40,
  },
  pet: {
    // v2.48. The snowman, the gingerbread man, the bat and the pumpkin also open in their season (seasons.ts).
    pig: 1,
    "mouse-deer": 3,
    cactus: 4,
    crab: 6,
    snowman: 7,
    monkey: [level(8), badge("rajin-olahraga")],
    gingerbread: 10,
    parrot: 12,
    pumpkin: 14,
    snake: 16,
    bat: [level(20), badge("penghuni-malam")],
    wayang: [level(23), badge("tebakan-dewa")],
    elephant: 26,
    cassowary: 31,
    golem: 35,
    "robot-vacuum": PACK,
    "sugar-glider": PACK,
    chameleon: PACK,
    tarsier: PACK,
    octopus: PACK,
    // The second lot: home and zoo animals.
    "guinea-pig": 1,
    rooster: 1,
    goat: 3,
    cow: 4,
    squirrel: 8,
    buffalo: 12,
    deer: 16,
    wolf: 20,
    shiba: 2,
    lovebird: 3,
    gecko: 4,
    siamese: 5,
    goldfish: 6,
    ferret: 7,
    cockatiel: 8,
    persian: 9,
    poodle: 11,
    pony: 13,
    zebra: 14,
    bear: 15,
    crocodile: 17,
    hippo: 18,
    rhino: 19,
    orangutan: [level(20), badge("naik-turun")],
    giraffe: 21,
    lion: 24,
    tiger: 25,
    gorilla: [level(27), badge("jam-terbang")],
    koala: PACK,
    flamingo: PACK,
    sloth: PACK,
    kangaroo: PACK,
    peacock: PACK,
    // Festivals, toys, skies and legends. The barongsai and the ondel-ondel also open in their season.
    ladybug: 3,
    butterfly: 7,
    cloud: 16,
    astronaut: 19,
    "ondel-ondel": 21,
    barongsai: [level(24), badge("tukang-ngobrol")],
    triceratops: 28,
    "t-rex": 30,
    griffin: 33,
    garuda: [level(34), badge("maraton-fokus")],
    kaiju: [level(35), badge("burung-hantu")],
    fireflies: PACK,
    ufo: PACK,
    unicorn: PACK,
    fairy: PACK,
    "nine-tailed-fox": PACK,
    pegasus: PACK,
    kraken: PACK,
    // The cute lot: soft ones early, the shy ones late.
    "lop-rabbit": 2,
    dachshund: 3,
    beaver: 5,
    pomeranian: 6,
    alpaca: 8,
    quokka: [level(10), badge("banyak-kenalan")],
    puffin: 12,
    meerkat: 13,
    platypus: 17,
    "polar-bear": 18,
    pangolin: [level(23), badge("pemburu-rahasia")],
    chinchilla: PACK,
    fennec: PACK,
    "seal-pup": PACK,
    // The company mascots: earned through Pipo's quests, never sold or packed (lobby-quests.ts).
    pipo: [badge(questCode("pipo"))],
    flo: [badge(questCode("flo"))],
    flavo: [badge(questCode("flavo"))],
    // v2.46.
    lamb: 2,
    corgi: 6,
    otter: 10,
    raccoon: 12,
    bee: 15,
    "red-panda": 18,
    panda: 23,
    komodo: 34,
    forklift: PACK,
    "paradise-bird": PACK,
    // Packs (p244).
    snail: 3,
    chick: 4,
    hamster: PACK,
    hedgehog: PACK,
    capybara: PACK,
    axolotl: PACK,
    jellyfish: PACK,
    phoenix: PACK,
    none: 1,
    cat: 5,
    dog: 5,
    duck: 7,
    rabbit: 9,
    fox: 11,
    penguin: 14,
    bot: 17,
    slime: 19,
    frog: 8,
    turtle: 13,
    owl: 21,
    ghost: 28,
    dragon: 40,
  },
  aura: {
    // v2.48.
    ripple: 1,
    blueprint: 5,
    sparks: 7,
    frangipani: 9,
    hardware: 11,
    gamelan: [level(15), badge("musim-ke-musim")],
    megamendung: 17,
    wayang: 23,
    eclipse: 26,
    ribbon: PACK,
    weldarc: PACK,
    koi: PACK,
    // v2.46.
    butterflies: 7,
    gears: 14,
    mandala: 25,
    aurora: PACK,
    // Packs (p244).
    steam: 1,
    confetti: [level(9), badge("beres")],
    fireflies: PACK,
    pixels: PACK,
    rainbow: PACK,
    vortex: PACK,
    none: 1,
    glow: 6,
    leaves: 8,
    notes: 10,
    hearts: 12,
    sparkle: 15,
    snow: 16,
    flames: 21,
    // Looks pack (p243).
    bubbles: 9,
    petals: 18,
    orbit: 30,
    lightning: 50,
  },
};

const rulesOf = (entry: Exclude<Entry, typeof PACK>): readonly UnlockRule[] =>
  typeof entry === "number" ? [level(entry)] : entry;

/**
 * `field:value` → the seasons that open it, from the seasonal module's `SEASONAL_PARTS` (featured
 * and exclusive).
 */
const SEASON_RULES: ReadonlyMap<string, readonly UnlockRule[]> = (() => {
  const byKey = new Map<string, UnlockRule[]>();
  for (const id of SEASON_IDS) {
    for (const key of seasonalParts(id)) byKey.set(key, [...(byKey.get(key) ?? []), { kind: "season", season: id }]);
  }
  return byKey;
})();

/** Parts made for a season: a holiday thing, never sold in the shop. */
const EXCLUSIVE: ReadonlySet<string> = new Set(
  SEASON_IDS.flatMap((id) => SEASONAL_PARTS[id].exclusive.map((part) => `${part.slot}:${part.id}`)),
);

/** Rules of the table's values, worked out once. */
const RULES = new Map<string, readonly UnlockRule[]>();

/**
 * The rules that open `value` of `field`: its table entry plus a `season` rule for each season
 * that features it, its extra ways and the shop (`unlock-ways.ts`). A value missing from the table
 * (should not happen) is level 1.
 */
export function unlockRules<F extends UnlockField>(field: F, value: LobbyAvatar[F]): readonly UnlockRule[] {
  if (value === null) return [level(1)];
  const key = `${field}:${String(value)}`;
  const known = RULES.get(key);
  if (known) return known;
  const entry = (TABLE[field] as Record<string, Entry>)[String(value)];
  // Any custom hue: not a listed value, so it is neither kept nor sold.
  if (entry === undefined) return [level(CUSTOM_TINT_LEVEL[field] ?? 1)];
  const own = entry === PACK ? [rule.pack(key)] : rulesOf(entry);
  const base = [...own, ...(SEASON_RULES.get(key) ?? [])];
  const rules = waysOf(key, base, lookRarity(own), EXCLUSIVE.has(key));
  RULES.set(key, rules);
  return rules;
}

/** The lowest level that opens `value` regardless of season or badge, or null when no level does. */
export function unlockLevel<F extends UnlockField>(field: F, value: LobbyAvatar[F]): number | null {
  const levels = unlockRules(field, value).flatMap((rule) => (rule.kind === "level" ? [rule.level] : []));
  return levels.length === 0 ? null : Math.min(...levels);
}

/** True when `value` of `field` is open to `ctx`. */
export function isUnlocked<F extends UnlockField>(field: F, value: LobbyAvatar[F], ctx: UnlockContext): boolean {
  return rulesOpen(unlockRules(field, value), ctx);
}

/** A brand-new account: level 1, no season, no badges. `lookFor` and the free baseline use it. */
export const FREE_CONTEXT: UnlockContext = { level: 1 };

/** Every (field, value) pair, for tests and for listing what is shut. */
export function allUnlockPairs(): { field: UnlockField; value: string }[] {
  return UNLOCK_FIELDS.flatMap((field) =>
    (UNLOCK_VALUES[field] as readonly string[]).map((value) => ({ field, value })),
  );
}

/** Whether a picker should offer `value`: a predicate `randomLook` takes. */
export type PartFilter = <F extends UnlockField>(field: F, value: NonNullable<LobbyAvatar[F]>) => boolean;

export const unlockedFilter =
  (ctx: UnlockContext): PartFilter =>
  (field, value) =>
    isUnlocked(field, value, ctx);

/** Everything still shut for `ctx`. `badgeName` gives a code's display name. */
export function lockedParts(ctx: UnlockContext, badgeName: (code: string) => string = (code) => code): LockedPart[] {
  return allUnlockPairs().flatMap(({ field, value }) => {
    const typed = value as LobbyAvatar[typeof field];
    if (isUnlocked(field, typed, ctx)) return [];
    const rules = unlockRules(field, typed);
    const badgeRule = rules.find((rule) => rule.kind === "achievement");
    const packRule = rules.find((rule) => rule.kind === "pack");
    return [
      {
        field,
        value,
        level: unlockLevel(field, typed),
        seasons: rules.flatMap((rule) => (rule.kind === "season" ? [rule.season] : [])),
        badge: badgeRule ? { code: badgeRule.code, name: badgeName(badgeRule.code) } : null,
        pack: packRule ? packRule.pack : null,
        price: rulesPrice(rules),
        requirement: rulesLabel(rules, badgeName, ctx),
      },
    ];
  });
}

/** The parts that open exactly on reaching `level` by level alone (for the "new look unlocked" toast). */
export function partsOpenedAt(levelReached: number): { field: UnlockField; value: string }[] {
  if (levelReached <= 1) return [];
  return allUnlockPairs().filter(
    ({ field, value }) => unlockLevel(field, value as LobbyAvatar[typeof field]) === levelReached,
  );
}

/** Build the `/api/lobby/me` block. */
export function avatarUnlocksFor(
  xp: number,
  levelNow: number,
  ctx: Omit<UnlockContext, "level">,
  badgeName?: (code: string) => string,
  balanced = true,
): AvatarUnlocks {
  return {
    level: levelNow,
    xp,
    next_level_xp: levelNow >= MAX_LEVEL ? null : xpForLevel(levelNow + 1, balanced),
    locked: lockedParts({ ...ctx, level: levelNow }, badgeName),
  };
}

/**
 * The picks in `next` the viewer may not save: shut for `ctx`, and not already what `current`
 * wears (grandfathering: a look saved before an item was gated, or before a level was lost, keeps
 * it until the person changes that part).
 */
export function lockedPicks(
  next: LobbyAvatar,
  current: LobbyAvatar | null,
  ctx: UnlockContext,
): { field: UnlockField; value: string; level: number | null }[] {
  const shut = UNLOCK_FIELDS.flatMap((field) => {
    const value = next[field];
    if (value === null || (current !== null && current[field] === value)) return [];
    if (isUnlocked(field, value, ctx)) return [];
    return [{ field, value: String(value), level: unlockLevel(field, value) }];
  });
  // Leaving and teleporting open with the arrival they borrow, and answer in its name.
  for (const slot of ["leaving", "teleport"] as const) {
    const value = next[slot];
    if (
      value === "follow" ||
      current?.[slot] === value ||
      current?.arrival === value ||
      isUnlocked("arrival", value, ctx)
    )
      continue;
    if (!shut.some((one) => one.field === "arrival" && one.value === value))
      shut.push({ field: "arrival", value, level: unlockLevel("arrival", value) });
  }
  return shut;
}
