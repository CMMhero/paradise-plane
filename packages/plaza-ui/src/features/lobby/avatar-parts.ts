import type {
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LobbyColor,
  LobbyHairColor,
  LobbyShape,
  LobbySkin,
} from "@plaza/contracts";

/** The words for every choice in the look editor. Kept apart from the component so tests and labels can share them. */
export const COLOR_NAMES: Record<LobbyColor, string> = {
  "#c81e2c": "Red",
  "#2f7d5b": "Green",
  "#3c64b1": "Blue",
  "#8a5a2b": "Brown",
  "#7a4fa3": "Purple",
  "#b2477d": "Pink",
  "#0f7686": "Teal",
  "#b45309": "Amber",
  "#4b5563": "Slate",
  "#1d6f42": "Forest",
  "#e5533d": "Coral",
  "#f08a24": "Orange",
  "#e9b824": "Yellow",
  "#7fb23b": "Lime",
  "#3fb68b": "Mint",
  "#38a3d8": "Sky",
  "#1e3a8a": "Navy",
  "#8b7fe0": "Lavender",
  "#e879a8": "Rose",
  "#d9c3a0": "Sand",
  "#f4f1ea": "Cream",
  "#1f2937": "Charcoal",
  "#7c2d12": "Rust",
  "#94a3b8": "Fog",
};

export const SKIN_NAMES: Record<LobbySkin, string> = {
  "#ffe0c7": "Fair",
  "#f6cfa8": "Light",
  "#e8b88a": "Warm",
  "#d39a6a": "Tan",
  "#b97a4b": "Caramel",
  "#935d38": "Brown",
  "#6b4226": "Deep brown",
  "#4a2c1a": "Espresso",
};

export const HAIR_COLOR_NAMES: Record<LobbyHairColor, string> = {
  "#1b1612": "Black",
  "#3b2a1f": "Dark brown",
  "#6b4423": "Brown",
  "#a0703f": "Light brown",
  "#d4a24c": "Blond",
  "#b5412a": "Ginger",
  "#9aa3ab": "Grey",
  "#f4f1ea": "White",
  "#3c64b1": "Blue",
  "#b2477d": "Pink",
  "#7a4fa3": "Purple",
  "#2f7d5b": "Green",
};

/** Every part and the words for its choices. The tabs and the labels read this; keys match the look's fields. */
export const PARTS = {
  shape: {
    circle: "Round",
    blob: "Blob",
    cat: "Cat ears",
    bear: "Bear ears",
    bunny: "Bunny ears",
  },
  hair: {
    none: "Bald",
    buzz: "Buzz cut",
    short: "Short",
    side: "Side part",
    spiky: "Spiky",
    curly: "Curly",
    long: "Long",
    bob: "Bob",
    ponytail: "Ponytail",
    bun: "Bun",
    afro: "Afro",
    mohawk: "Mohawk",
  },
  eyes: {
    dots: "Dots",
    round: "Round",
    happy: "Happy",
    sleepy: "Sleepy",
    wink: "Wink",
    lashes: "Lashes",
    wide: "Wide",
    star: "Stars",
  },
  brows: { none: "None", soft: "Soft", thick: "Thick", angry: "Angry", raised: "Raised" },
  nose: { none: "None", dot: "Dot", button: "Button", pointy: "Pointy" },
  mouth: {
    smile: "Smile",
    grin: "Grin",
    open: "Open",
    flat: "Flat",
    smirk: "Smirk",
    tongue: "Tongue out",
    oh: "Oh",
  },
  cheeks: { none: "None", blush: "Blush", freckles: "Freckles" },
  beard: { none: "None", stubble: "Stubble", moustache: "Moustache", goatee: "Goatee", beard: "Full beard" },
  outfit: {
    tee: "T-shirt",
    hoodie: "Hoodie",
    shirt: "Shirt",
    suit: "Suit",
    dress: "Dress",
    overalls: "Overalls",
    jacket: "Jacket",
    polo: "Polo",
    sweater: "Sweater",
    batik: "Batik",
    vest: "Vest",
    labcoat: "Lab coat",
    tank: "Tank top",
  },
  pants: {
    none: "Original",
    jeans: "Jeans",
    trousers: "Trousers",
    shorts: "Shorts",
    skirt: "Skirt",
    joggers: "Joggers",
    cargo: "Cargo",
  },
  shoes: {
    none: "Original",
    sneakers: "Sneakers",
    boots: "Boots",
    sandals: "Sandals",
    loafers: "Loafers",
    heels: "Heels",
  },
  hat: {
    none: "None",
    cap: "Cap",
    beanie: "Beanie",
    hardhat: "Hard hat",
    party: "Party hat",
    crown: "Crown",
    flower: "Flower",
    bucket: "Bucket hat",
    cowboy: "Cowboy hat",
    beret: "Beret",
    headband: "Headband",
    tophat: "Top hat",
    wizard: "Wizard hat",
  },
  glasses: {
    none: "None",
    round: "Round",
    shades: "Shades",
    visor: "Visor",
    square: "Square",
    cateye: "Cat-eye",
    monocle: "Monocle",
  },
  extra: {
    none: "None",
    headphones: "Headphones",
    scarf: "Scarf",
    bowtie: "Bow tie",
    backpack: "Backpack",
    lanyard: "Lanyard",
    cape: "Cape",
    earrings: "Earrings",
    mask: "Face mask",
  },
  pet: {
    none: "None",
    cat: "Cat",
    dog: "Dog",
    duck: "Duck",
    bot: "Robot",
    rabbit: "Rabbit",
    fox: "Fox",
    penguin: "Penguin",
    slime: "Slime",
  },
  aura: {
    none: "None",
    glow: "Glow",
    sparkle: "Sparkles",
    hearts: "Hearts",
    leaves: "Leaves",
    flames: "Flames",
    notes: "Music notes",
    snow: "Snow",
  },
} as const satisfies {
  shape: Record<LobbyShape, string>;
  hair: Record<(typeof LOBBY_HAIR_STYLES)[number], string>;
  eyes: Record<(typeof LOBBY_EYES)[number], string>;
  brows: Record<(typeof LOBBY_BROWS)[number], string>;
  nose: Record<(typeof LOBBY_NOSES)[number], string>;
  mouth: Record<(typeof LOBBY_MOUTHS)[number], string>;
  cheeks: Record<(typeof LOBBY_CHEEKS)[number], string>;
  beard: Record<(typeof LOBBY_BEARDS)[number], string>;
  outfit: Record<(typeof LOBBY_OUTFITS)[number], string>;
  pants: Record<(typeof LOBBY_PANTS)[number], string>;
  shoes: Record<(typeof LOBBY_SHOES)[number], string>;
  hat: Record<(typeof LOBBY_HATS)[number], string>;
  glasses: Record<(typeof LOBBY_GLASSES)[number], string>;
  extra: Record<(typeof LOBBY_EXTRAS)[number], string>;
  pet: Record<(typeof LOBBY_PETS)[number], string>;
  aura: Record<(typeof LOBBY_AURAS)[number], string>;
};
