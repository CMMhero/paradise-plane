import { RoomFile, RoomFileId, ROOM_FILES_PER_LINE } from "./lobby-files.ts";
import { z } from "zod";
import { LobbyInput, MAX_INPUTS_PER_MESSAGE, type WalkBlock } from "./lobby-motion.ts";
import { accessObjects } from "./lobby-access.ts";
import { aquarium, LobbyTankState } from "./lobby-aquarium.ts";
import { LobbySeason } from "./seasons.ts";
import {
  LobbyLiftRequest,
  LobbyObjectState,
  LobbyStatus,
  LobbyUseEvent,
  LobbyUseRefusedEvent,
  LobbyUseRequest,
  type RoomObject,
} from "./lobby-objects.ts";
import {
  bottomDoor,
  deskStand,
  DOOR_DEPTH,
  liftAt,
  lightSwitch,
  robotVacuum,
  seatRow,
  sideDoor,
  tallPlant,
  thing,
  topDoor,
  wallClock,
  WORLD_ROOMS,
} from "./lobby-rooms.ts";
import { wardrobeObjects } from "./lobby-wardrobe.ts";
import { ANNEX_ROOMS } from "./lobby-rooms-annex.ts";
import { MUSHOLLA_ROOMS } from "./lobby-musholla.ts";
import { isMeetingRoom, MEETING_ROOMS, NEW_MEETING_ROOMS } from "./lobby-meeting.ts";
import { RESTROOM_IDS, RESTROOM_ROOMS } from "./lobby-restrooms.ts";
import { STAIRWELL } from "./lobby-stairwell.ts";
import { fireDoor, type Flight } from "./lobby-stairs.ts";
import { TERRACE_SEATS, TERRACE_UMBRELLAS } from "./lobby-curve.ts";
import { withSolids } from "./lobby-solids.ts";
import { phoneObjects } from "./lobby-phone.ts";
import { paperStackObjects } from "./lobby-paper.ts";
import { stickyPadObjects } from "./lobby-stickies.ts";
import { officeKitObjects } from "./lobby-office-kit.ts";
import { mascotObjects } from "./lobby-mascots.ts";
import { LobbyGolfDoneRequest, LobbyGolfEvent, LobbyGolfRequest } from "./lobby-golf.ts";
import { LobbyActEvent, LobbyPropEvent, LobbyPropRequest } from "./lobby-props.ts";
import { LobbyCardShowEvent, LobbyCardShowRequest, LobbyHeldCard } from "./lobby-held-card.ts";
import { LobbyCarry, LobbyItemEvent, LobbyItemRequest } from "./lobby-inventory.ts";
import { ITEM_PACK_KINDS } from "./item-pack-pool.ts";
import {
  LobbyJumpEvent,
  LobbyJumpRequest,
  LobbyTypingEvent,
  LobbyTypingRequest,
  ShowcaseItem,
  ShowcaseOf,
  SHOWCASE_MAX,
} from "./lobby-gameplay.ts";
import { LobbyDeedRequest } from "./lobby-deeds.ts";
import {
  LobbyCommandRequest,
  LobbyCommandResultEvent,
  LobbyAnswerRequest,
  LobbyFollowingRequest,
  LobbyRideEndRequest,
  STATUS_NOTE_MAX,
} from "./lobby-commands.ts";
import { ChatMention, ChatMentionSubs } from "./lobby-mentions.ts";
import {
  LobbyDoodleClearEvent,
  LobbyDoodleClearRequest,
  LobbyDoodleEvent,
  LobbyDoodleRequest,
  LobbyDoodleState,
  LobbyFeatRequest,
  LobbySecretRequest,
} from "./lobby-play.ts";
import {
  LobbyWatchAddRequest,
  LobbyWatchControlRequest,
  LobbyWatchEvent,
  LobbyWatchJoinRequest,
  LobbyWatchRefusedEvent,
  WatchState,
} from "./lobby-watch.ts";
import {
  LobbyShareEvent,
  LobbyShareHandoverRequest,
  LobbySharePauseRequest,
  LobbyShareRefusedEvent,
  LobbyShareSignalEvent,
  LobbyShareSignalRequest,
  LobbyShareStartRequest,
  LobbyShareStopRequest,
  LobbyShareTakeoverRequest,
  LobbyShareWatchRequest,
  ShareState,
} from "./lobby-share.ts";
import { LobbyPhotoEvent, LobbyPhotoRefusedEvent, PHOTO_REQUESTS, PhotoSessionState } from "./photos.ts";

/**
 * The lobby (module M7): small shared rooms on the realtime hub. Each room is its own channel
 * `lobby:<room>`; the bare `lobby` channel is the directory (room counts and who is online).
 * Everyone is a little character. The server owns positions and seats: browsers send what the person
 * pressed (`input`), the server walks them with the same `stepMotion` the browser predicts with,
 * gives each seat to the first claim, and sends positions `TICK_HZ` times a second. Rooms are joined
 * by walking through a door from the Hallway, or by the room picker. Chat is never stored.
 */

/** The directory channel. Rooms are `lobby:<room>`; see `roomChannel`. */
export const LOBBY_CHANNEL = "lobby";
/** Radius of a character, and the margin it keeps from the walls. */
export const AVATAR_RADIUS = 18;
/** How often the server walks everyone and sends the positions that changed. */
export const TICK_HZ = 15;
/** No move, chat or emote for this long marks a person idle. */
export const IDLE_AFTER_MS = 5 * 60_000;
/**
 * No key, click, scroll or touch anywhere in the tab for this long (or the tab hidden) and the
 * browser reports the person away (`presence` below). Same length as `IDLE_AFTER_MS`.
 */
export const AWAY_AFTER_MS = IDLE_AFTER_MS;
/** While the person is active the browser repeats `presence` about this often, so they never turn idle. */
export const PRESENCE_PULSE_MS = 60_000;
export const CHAT_MAX = 140;
/** A speech bubble shows this long. The server keeps the last line this long, in memory only. */
export const BUBBLE_MS = 6_000;
/** How close to a seat's spot a person must be to sit on it. */
export const SIT_RANGE = 56;
/** A seated person who moves further than this from the seat stands up. */
export const STAND_DISTANCE = 4;
/** How close two people must be to wave, high-five or pat. */
export const INTERACT_RANGE = 140;

export const LOBBY_COLORS = [
  "#c81e2c",
  "#2f7d5b",
  "#3c64b1",
  "#8a5a2b",
  "#7a4fa3",
  "#b2477d",
  "#0f7686",
  "#b45309",
  "#4b5563",
  "#1d6f42",
  // Added with the character editor (ids are only ever added, so older looks stay valid).
  "#e5533d",
  "#f08a24",
  "#e9b824",
  "#7fb23b",
  "#3fb68b",
  "#38a3d8",
  "#1e3a8a",
  "#8b7fe0",
  "#e879a8",
  "#d9c3a0",
  "#f4f1ea",
  "#1f2937",
  "#7c2d12",
  "#94a3b8",
] as const;
export const LobbyColor = z.enum(LOBBY_COLORS);
export type LobbyColor = z.infer<typeof LobbyColor>;

/** Any colour as lowercase `#rrggbb`: what the customiser's custom-hue slider picks. */
export const HexColor = z.custom<`#${string}`>(
  (value) => typeof value === "string" && /^#[0-9a-f]{6}$/.test(value),
  "a color as #rrggbb",
);
/** A clothing (or eye) colour: one of the palette, or a custom hue. Body colour stays palette-only. */
export const LobbyTint = z.union([LobbyColor, HexColor]);
export type LobbyTint = z.infer<typeof LobbyTint>;

/** The head: a plain circle or blob, or one with ears. */
export const LobbyShape = z.enum(["circle", "blob", "cat", "bear", "bunny", "fox", "mouse", "panda", "puppy", "koala"]);
export type LobbyShape = z.infer<typeof LobbyShape>;

/**
 * Every face is drawn, from the eyes, brows, nose, mouth, cheeks and beard below. Profile photo and emoji
 * faces were retired in 2.47 and initials in 2.48: a stored one, or one from an older tab, reads as `drawn`.
 */
export const LOBBY_FACES = ["drawn"] as const;
/** `initials`, `photo`, or an emoji (nothing printable in ASCII). */
const RETIRED_FACE = /^(initials|photo|[^ -~]+)$/;
export const LobbyFace = z.preprocess(
  (face) => (typeof face === "string" && RETIRED_FACE.test(face) ? "drawn" : face),
  z.enum(LOBBY_FACES),
);
export type LobbyFace = z.infer<typeof LobbyFace>;

/** What the character wears. Drawn in the outfit colour, or the body colour when that is null. */
export const LOBBY_OUTFITS = [
  "tee",
  "hoodie",
  "shirt",
  "suit",
  "dress",
  "overalls",
  "jacket",
  "polo",
  "sweater",
  "batik",
  "vest",
  "labcoat",
  "tank",
  // Seasonal (see SEASONAL_PARTS in seasons.ts).
  "cheongsam",
  "koko",
  "kebaya",
  // Phase 3 (characters and customiser).
  "turtleneck",
  "blouse",
  "cardigan",
  "flannel",
  "stripes",
  "jersey",
  "denim",
  "puffer",
  "apron",
  "raincoat",
  // Looks pack (p243).
  "tracksuit",
  "hawaiian",
  "sailor",
  "hivis",
  "coverall",
  "biker",
  "kimono",
  "tuxedo",
  "spacesuit",
  "armor",
  // Packs (p244): free or levelled, then the Wardrobe pack's.
  "scrubs",
  "windbreaker",
  "gilet",
  "chef-coat",
  "varsity",
  "poncho",
  "bee-costume",
  "robot-suit",
  "star-robe",
  "royal-coat",
  // v2.45.
  "henley",
  "pajamas",
  "colorblock",
  "argyle",
  "sunset-tee",
  "bomber",
  // v2.46.
  "batik-parang",
  "batik-mega",
  "beskap",
  "kebaya-encim",
  "site-vest",
  "blazer",
  "ninja",
  "frog-suit",
  "pilot-suit",
  // v2.48.
  "office-shirt",
  "batik-kawung",
  "batik-truntum",
  "batik-papua",
  "koko-modern",
  "kebaya-kutubaru",
  "gamis",
  "tunic",
  "long-cardigan",
  "zip-hoodie",
  "shirt-dress",
  "turtle-blazer",
  "yard-coverall",
  "welding-jacket",
  "songket",
  "gatotkaca",
  "neon-jacket",
] as const;
export const LobbyOutfit = z.enum(LOBBY_OUTFITS);
export type LobbyOutfit = z.infer<typeof LobbyOutfit>;

export const LOBBY_HATS = [
  "none",
  "cap",
  "beanie",
  "hardhat",
  "party",
  "crown",
  "flower",
  "bucket",
  "cowboy",
  "beret",
  "headband",
  "tophat",
  "wizard",
  // Seasonal (see SEASONAL_PARTS in seasons.ts).
  "santa",
  "reindeer",
  "glitter-tiara",
  "heart-band",
  "imlek-cap",
  "peci",
  "bunny-ears",
  "lotus",
  "merdeka-band",
  "witch",
  "pumpkin",
  // Phase 3. Head coverings (hijab, turban, kopiah) hide the hair and are always free.
  "hijab",
  "turban",
  "kopiah",
  "bandana",
  "snapback",
  "fedora",
  "straw",
  "chef",
  "grad",
  "cat-band",
  "halo",
  "horns",
  // Looks pack (p243).
  "caping",
  "blangkon",
  "earflap",
  "propeller",
  "frog-hat",
  "mushroom-cap",
  "pirate",
  "moto-helmet",
  "jester",
  "viking",
  // Packs (p244).
  "newsboy",
  "headwrap",
  "earmuffs",
  "bowler",
  "safari",
  "sun-visor",
  "ushanka",
  "unicorn-horn",
  "dino-hood",
  "star-circlet",
  // v2.45.
  "sprout",
  "big-bow",
  "deerstalker",
  "sombrero",
  "panda-hat",
  "cupcake",
  // v2.46.
  "site-helmet",
  "udeng",
  "headlamp",
  "laurel",
  "bee-antennae",
  "astro-bubble",
  "shark-hood",
  "rain-cloud",
  "siger",
  // v2.48.
  "pashmina",
  "hijab-match",
  "hijab-print",
  "bergo",
  "hijab-syari",
  "hijab-sport",
  "hijab-turban",
  "hijab-cap",
  "hijab-helmet",
  "songkok",
  "songkok-gold",
  "company-cap",
  "ikat-sunda",
  "welding-mask",
  "gatotkaca-crown",
  "magic-hat",
  "beacon-helmet",
] as const;
export const LobbyHat = z.enum(LOBBY_HATS);
export type LobbyHat = z.infer<typeof LobbyHat>;

export const LOBBY_GLASSES = [
  "none",
  "round",
  "shades",
  "visor",
  "square",
  "cateye",
  "monocle",
  // Phase 3.
  "aviator",
  "half",
  "heart",
  "star",
  "goggles",
  // Looks pack (p243).
  "nerd",
  "tinted",
  "wraparound",
  "threed",
  "swirl",
  "shutter",
  "pixel",
  "scouter",
  // Packs (p244).
  "oval",
  "browline",
  "flower-frames",
  "sport-shades",
  "snorkel",
  "brass-goggles",
  "led-visor",
  "crystal-specs",
  "smart-glasses",
  "smart-shades",
  "smart-sand",
  "vr-cardboard",
  "vr-white",
  "vr-gaming",
  // v2.45.
  "rimless",
  "hexagon",
  "butterfly-frames",
  "ski-goggles",
  "masquerade",
  // v2.46.
  "safety-specs",
  "bamboo",
  "thin-gold",
  "equaliser",
  // v2.48.
  "half-rim",
  "clear-frame",
  "reading",
  "oversize",
  "status-visor",
  "sun-smart",
] as const;
export const LobbyGlasses = z.enum(LOBBY_GLASSES);
export type LobbyGlasses = z.infer<typeof LobbyGlasses>;

/** One more thing to wear: round the neck, over the ears or on the back. */
export const LOBBY_EXTRAS = [
  "none",
  "headphones",
  "scarf",
  "bowtie",
  "backpack",
  "lanyard",
  "cape",
  "earrings",
  "mask",
  // Phase 3.
  "tote",
  "satchel",
  "necklace",
  "pearls",
  "pin",
  "tie",
  "medal",
  "camera",
  "guitar",
  "wings",
  "tail",
  "lei",
  // Looks pack (p243).
  "coffee",
  "bouquet",
  "walkie",
  "balloon",
  "sash",
  "parrot",
  "shield",
  "katana",
  "butterfly",
  "jetpack",
  // Packs (p244).
  "belt-bag",
  "clipboard",
  "headset",
  "umbrella",
  "plushie",
  "skateboard",
  "lantern",
  "spirit-orb",
  "mech-wings",
  "floating-books",
  "vr-controllers",
  // v2.46.
  "boba",
  "toolbox",
  "laptop-bag",
  "blueprint-tube",
  "angklung",
  "sarung-drape",
  "star-wand",
  "dragon-wings",
  // v2.48.
  "watch",
  "smart-watch",
  "crossbody",
  "tumbler",
  "laptop",
  "id-reel",
  "earbuds",
  "tool-belt",
  "brooch",
  // v2.48: they move in a jump.
  "rotor-pack",
  "hang-glider",
  "balloon-bundle",
  "paper-wings",
  "steam-pack",
  "crane-hook",
  "drone-pack",
  "phoenix-wings",
  "praba",
  "weld-gloves",
  "tape-measure",
  "sky-pendant",
] as const;
export const LobbyExtra = z.enum(LOBBY_EXTRAS);
export type LobbyExtra = z.infer<typeof LobbyExtra>;

/** A little companion that walks beside the character. */
export const LOBBY_PETS = [
  "none",
  "cat",
  "dog",
  "duck",
  "bot",
  "rabbit",
  "fox",
  "penguin",
  "slime",
  "frog",
  "turtle",
  "owl",
  "ghost",
  "dragon",
  // Packs (p244): the snail and the chick open by level, the rest from the Gadget pack.
  "snail",
  "chick",
  "hamster",
  "hedgehog",
  "capybara",
  "axolotl",
  "jellyfish",
  "phoenix",
  // v2.46.
  "corgi",
  "lamb",
  "raccoon",
  "red-panda",
  "panda",
  "otter",
  "bee",
  "komodo",
  "forklift",
  "paradise-bird",
  // v2.48: more animals, then things that are not.
  "pig",
  "mouse-deer",
  "crab",
  "monkey",
  "parrot",
  "snake",
  "bat",
  "elephant",
  "cassowary",
  "sugar-glider",
  "tarsier",
  "chameleon",
  "octopus",
  "robot-vacuum",
  "cactus",
  "snowman",
  "gingerbread",
  "pumpkin",
  "wayang",
  "golem",
  "shiba",
  "poodle",
  "persian",
  "siamese",
  "guinea-pig",
  "lovebird",
  "cockatiel",
  "goldfish",
  "gecko",
  "ferret",
  "pony",
  "lion",
  "tiger",
  "giraffe",
  "zebra",
  "hippo",
  "rhino",
  "bear",
  "gorilla",
  "orangutan",
  "kangaroo",
  "koala",
  "crocodile",
  "flamingo",
  "peacock",
  "sloth",
  "cow",
  "goat",
  "rooster",
  "squirrel",
  "buffalo",
  "deer",
  "wolf",
  "unicorn",
  "pegasus",
  "t-rex",
  "triceratops",
  "kaiju",
  "griffin",
  "nine-tailed-fox",
  "kraken",
  "garuda",
  "barongsai",
  "ondel-ondel",
  "butterfly",
  "fairy",
  "ufo",
  "fireflies",
  "ladybug",
  "cloud",
  "astronaut",
  "pipo",
  "flo",
  "flavo",
  // The cute lot (2.48).
  "alpaca",
  "quokka",
  "fennec",
  "seal-pup",
  "polar-bear",
  "pomeranian",
  "dachshund",
  "lop-rabbit",
  "chinchilla",
  "beaver",
  "meerkat",
  "platypus",
  "puffin",
  "pangolin",
] as const;
export const LobbyPet = z.enum(LOBBY_PETS);
export type LobbyPet = z.infer<typeof LobbyPet>;

/**
 * How a companion's coat is painted: its natural colours, three more of its own kind (each species has
 * its own, see `figure-pets-coats.ts`), then two that turn any of them into something odd.
 */
export const LOBBY_PET_COATS = ["natural", "second", "third", "fourth", "candy", "galaxy"] as const;
export const LobbyPetCoat = z.enum(LOBBY_PET_COATS);
export type LobbyPetCoat = z.infer<typeof LobbyPetCoat>;

/** One thing a companion wears. */
export const LOBBY_PET_EXTRAS = [
  "none",
  "collar",
  "bandana",
  "bow",
  "flower",
  "scarf",
  "party-hat",
  "glasses",
  "hard-hat",
  "headphones",
  "cape",
  "crown",
  "wings",
] as const;
export const LobbyPetExtra = z.enum(LOBBY_PET_EXTRAS);
export type LobbyPetExtra = z.infer<typeof LobbyPetExtra>;

export const LOBBY_PET_SIZES = ["small", "normal", "big"] as const;
export const LobbyPetSize = z.enum(LOBBY_PET_SIZES);
export type LobbyPetSize = z.infer<typeof LobbyPetSize>;

/** The longest companion name, in characters as people count them. */
export const PET_NAME_MAX = 14;
/**
 * A companion's name: one line, trimmed, no control or invisible characters. The server also runs it
 * through the lobby's profanity filter before saving.
 */
export const LobbyPetName = z
  .string()
  .max(64)
  .transform((name) => name.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim())
  .refine((name) => name.length > 0 && graphemeCount(name) <= PET_NAME_MAX);

/** A soft effect around the feet. */
export const LOBBY_AURAS = [
  "none",
  "glow",
  "sparkle",
  "hearts",
  "leaves",
  "flames",
  "notes",
  "snow",
  "bubbles",
  "petals",
  "orbit",
  "lightning",
  // Packs (p244).
  "steam",
  "confetti",
  "fireflies",
  "pixels",
  "rainbow",
  "vortex",
  // v2.46.
  "gears",
  "butterflies",
  "mandala",
  "aurora",
  // v2.48.
  "ripple",
  "blueprint",
  "sparks",
  "frangipani",
  "hardware",
  "gamelan",
  "megamendung",
  "wayang",
  "eclipse",
  "ribbon",
  "weldarc",
  "koi",
] as const;
export const LobbyAura = z.enum(LOBBY_AURAS);
export type LobbyAura = z.infer<typeof LobbyAura>;

/** How your chat bubble is drawn over your head (`bubble-styles.ts`), the typing dots included (v2.47). */
export const LOBBY_CHAT_BUBBLES = [
  "classic",
  "dark",
  "tint",
  "sticky",
  "wood",
  "cloud",
  "comic",
  "blueprint",
  "pixel",
  "terminal",
  "steel",
  "neon",
  "wave",
  "sakura",
  "aurora",
  "gold",
] as const;
export const LobbyChatBubble = z.enum(LOBBY_CHAT_BUBBLES);
export type LobbyChatBubble = z.infer<typeof LobbyChatBubble>;

/** What the room sees for about a second when you appear in it (`arrival-fx.ts`, v2.47). */
export const LOBBY_ARRIVALS = [
  "none",
  "poof",
  "splash",
  "parcel",
  "lift",
  "beam",
  "fireworks",
  "stomp",
  "portal",
  // v2.48.
  "pipe",
  "whirlwind",
  "curtain",
  "crane",
  "ice",
  "gunungan",
  "balloons",
  "blueprint",
  "glitch",
  "weld",
] as const;
export const LobbyArrival = z.enum(LOBBY_ARRIVALS);
export type LobbyArrival = z.infer<typeof LobbyArrival>;

/**
 * What the room sees when you go away, and at both ends of a teleport (v2.48): one of the arrivals (going
 * away plays it backwards), or whatever the arrival is. They open together with the arrival they name.
 */
export const LOBBY_COMINGS = ["follow", ...LOBBY_ARRIVALS] as const;
export const LobbyComing = z.enum(LOBBY_COMINGS);
export type LobbyComing = z.infer<typeof LobbyComing>;

/**
 * A mask over the nose and mouth (`figure-masks.ts`, v2.47), a slot of its own so it goes with any extra. The old
 * extra "mask" stays valid and is drawn as the surgical one.
 */
export const LOBBY_FACE_MASKS = [
  "none",
  "surgical",
  "cloth",
  "street",
  "boat",
  "stripes",
  "gingham",
  "duckbill",
  "denim",
  "smile",
  "floral",
  "sport",
  "batik",
  "cat",
  "fangs",
  "lace",
  "paradise",
  "sequin",
  "leather",
  "equaliser",
  "holo",
  "dragon",
] as const;
export const LobbyFaceMask = z.enum(LOBBY_FACE_MASKS);
export type LobbyFaceMask = z.infer<typeof LobbyFaceMask>;

/** Skin tones, light to deep. A head painted with one keeps the body colour for the outfit. */
export const LOBBY_SKINS = [
  "#ffe0c7",
  "#f6cfa8",
  "#e8b88a",
  "#d39a6a",
  "#b97a4b",
  "#935d38",
  "#6b4226",
  "#4a2c1a",
  // Phase 3: undertones between the first eight (rosy and cool, golden and olive, deep cool).
  "#fbe4da",
  "#f2c9b1",
  "#ecc596",
  "#cfa57a",
  "#c08460",
  "#a3673f",
  "#7a4a33",
  "#5a3424",
  "#3a2117",
  // v2.48.
  "#dcab7c",
  "#c58f5f",
  "#ad7346",
  "#845132",
] as const;
export const LobbySkin = z.enum(LOBBY_SKINS);
export type LobbySkin = z.infer<typeof LobbySkin>;

export const LOBBY_HAIR_STYLES = [
  "none",
  "buzz",
  "short",
  "side",
  "spiky",
  "curly",
  "long",
  "bob",
  "ponytail",
  "bun",
  "afro",
  "mohawk",
  // Phase 3.
  "fringe",
  "wavy",
  "pigtails",
  "braids",
  "locs",
  "cornrows",
  "undercut",
  "pixie",
  "curtains",
  "space-buns",
  "quiff",
  "slick",
  "topknot",
  // Looks pack (p243).
  "bowl",
  "mullet",
  "shag",
  "low-bun",
  "half-up",
  "side-ponytail",
  "flat-top",
  "swoop",
  "hime",
  "halo-braid",
  "ringlets",
  "liberty",
  "crew-cut",
  "french-crop",
  "textured-fringe",
  "fade-curls",
  "twists",
  "line-up",
  "bedhead",
  "waves-360",
  "faux-hawk",
  "pompadour",
  // Packs (p244).
  "buzz-part",
  "lob",
  "messy-bun",
  "wolf-cut",
  "puff-top",
  "warrior-tail",
  "beaded-braids",
  "victory-rolls",
  "cloud-bun",
  "comet",
  // v2.45.
  "two-block",
  "butterfly-cut",
  "high-pigtails",
  "soft-perm",
  "hero-spikes",
  // v2.46.
  "side-braid",
  "bubble-tail",
  "curly-mullet",
  "loose-bun",
  "aurora-waves",
  // v2.48.
  "receding",
  "balding",
  "comb-over",
  "side-fade",
  "mini-afro",
  "box-braids",
  "man-bun",
  "claw-clip",
  "low-ponytail",
  "long-layers",
  "c-curl",
  "french-braid",
  "sanggul",
  "jasmine-braid",
  "flame",
] as const;
export const LobbyHair = z.enum(LOBBY_HAIR_STYLES);
export type LobbyHair = z.infer<typeof LobbyHair>;

export const LOBBY_HAIR_COLORS = [
  "#1b1612",
  "#3b2a1f",
  "#6b4423",
  "#a0703f",
  "#d4a24c",
  "#b5412a",
  "#9aa3ab",
  "#f4f1ea",
  "#3c64b1",
  "#b2477d",
  "#7a4fa3",
  "#2f7d5b",
  // Phase 3: more natural shades, then dyes.
  "#4e3121",
  "#8a4b2a",
  "#c05c2f",
  "#c8925a",
  "#ecd9a8",
  "#5e6369",
  "#7d2335",
  "#e07aa5",
  "#38a3d8",
  "#6fc9b8",
  "#c9b6f0",
  "#e9b824",
  // v2.48.
  "#2b211c",
  "#7d7872",
  "#cfcac3",
  "#5c3a2e",
  "#b9a089",
] as const;
export const LobbyHairColor = z.enum(LOBBY_HAIR_COLORS);
export type LobbyHairColor = z.infer<typeof LobbyHairColor>;

/** Iris colours for a drawn face. Null (the default, and every older look) is the classic near-black eye. */
export const LOBBY_EYE_COLORS = [
  "#3a2618",
  "#6b4423",
  "#8a6a2f",
  "#b5832f",
  "#4f7a3a",
  "#2f8a7a",
  "#3a78c2",
  "#86b6e0",
  "#6d7780",
  "#8a4fc8",
  "#c8324a",
  "#e0a526",
  "#1f1a17",
  "#5f7f5a",
  "#5b6f9a",
  "#a0563a",
  "#e07aa5",
  "#38c9c0",
  "#b9c4cf",
] as const;
export const LobbyEyeColor = z.enum(LOBBY_EYE_COLORS);
export type LobbyEyeColor = z.infer<typeof LobbyEyeColor>;

/** Ears on a round or blob head (cat, bear and bunny heads have their own). */
export const LOBBY_EARS = [
  "round",
  "small",
  "big",
  "pointy",
  "none",
  "lobes",
  "wing",
  "studs",
  "hoops",
  "elf",
  "goblin",
] as const;
export const LobbyEars = z.enum(LOBBY_EARS);
export type LobbyEars = z.infer<typeof LobbyEars>;

/** The parts of a `drawn` face. */
export const LOBBY_EYES = [
  "dots",
  "round",
  "happy",
  "sleepy",
  "wink",
  "lashes",
  "wide",
  "star",
  // Phase 3.
  "almond",
  "sharp",
  "cat",
  "doe",
  "hooded",
  "sparkle",
  "calm",
  // Looks pack (p243).
  "squint",
  "cross",
  "pixel",
  "hearts",
  "spiral",
  // Packs (p244).
  "tired",
  "teary",
  "glow",
  // v2.48.
  "monolid",
  "gentle",
  "crinkle",
  "bold-lash",
  "determined",
] as const;
export const LobbyEyes = z.enum(LOBBY_EYES);
export type LobbyEyes = z.infer<typeof LobbyEyes>;

export const LOBBY_BROWS = [
  "none",
  "soft",
  "thick",
  "angry",
  "raised",
  // Phase 3.
  "thin",
  "arched",
  "straight",
  "bushy",
  "worried",
  "dots",
  // Looks pack (p243).
  "unibrow",
  "quirk",
  "wavy",
  "slit",
  "bolt",
  // Packs (p244).
  "flame",
  "block",
  "comma",
  "feather",
  "sleek",
  // v2.48.
  "natural",
  "salt",
] as const;
export const LobbyBrows = z.enum(LOBBY_BROWS);
export type LobbyBrows = z.infer<typeof LobbyBrows>;

export const LOBBY_NOSES = [
  "none",
  "dot",
  "button",
  "pointy",
  "line",
  "wide",
  "snub",
  "round",
  "roman",
  "nostrils",
  "triangle",
  "hook",
  "cat-nose",
  "heart-nose",
  "clown",
] as const;
export const LobbyNose = z.enum(LOBBY_NOSES);
export type LobbyNose = z.infer<typeof LobbyNose>;

export const LOBBY_MOUTHS = [
  "smile",
  "grin",
  "open",
  "flat",
  "smirk",
  "tongue",
  "oh",
  // Phase 3.
  "teeth",
  "cat",
  "pout",
  "fang",
  "lips",
  "small",
  // Looks pack (p243).
  "buck",
  "wavy",
  "kiss",
  "braces",
  "zip",
  // Packs (p244).
  "gap",
  "grr",
  // v2.48.
  "soft-smile",
  "dimples",
  "lipstick",
  "big-laugh",
] as const;
export const LobbyMouth = z.enum(LOBBY_MOUTHS);
export type LobbyMouth = z.infer<typeof LobbyMouth>;

/** Face extras: blush and freckles first, then marks, make-up and paint. One at a time. */
export const LOBBY_CHEEKS = [
  "none",
  "blush",
  "freckles",
  // Phase 3.
  "blush-freckles",
  "mole",
  "beauty-mark",
  "scar",
  "eyeshadow",
  "liner",
  "facepaint",
  "hearts",
  "stars",
  "bandage",
  "eyepatch",
  "whiskers",
  // Packs (p244).
  "sun-kissed",
  "tiger",
  "glitter",
  "constellation",
  // v2.48.
  "vitiligo",
  "smile-lines",
] as const;
export const LobbyCheeks = z.enum(LOBBY_CHEEKS);
export type LobbyCheeks = z.infer<typeof LobbyCheeks>;

/** Drawn in the hair colour. */
export const LOBBY_BEARDS = [
  "none",
  "stubble",
  "moustache",
  "goatee",
  "beard",
  // Phase 3: beards, moustaches, sideburns.
  "short-beard",
  "long-beard",
  "chinstrap",
  "handlebar",
  "pencil",
  "walrus",
  "sideburns",
  "soul-patch",
  "van-dyke",
  "mutton-chops",
  "anchor",
  "fu-manchu",
  "braided-beard",
  "wizard-beard",
  // v2.48.
  "sunnah",
  "chin-beard",
  "wispy",
  "chevron",
  "boxed",
  "patchy",
] as const;
export const LobbyBeard = z.enum(LOBBY_BEARDS);
export type LobbyBeard = z.infer<typeof LobbyBeard>;

/** Legs. `none` is the original look: legs in the outfit colour, no trousers. */
export const LOBBY_PANTS = [
  "none",
  "jeans",
  "trousers",
  "shorts",
  "skirt",
  "joggers",
  "cargo",
  // Phase 3.
  "wide",
  "leggings",
  "long-skirt",
  "pleated",
  "sarong",
  "culottes",
  // v2.45.
  "chinos",
  "cropped",
  "denim-shorts",
  "bike-shorts",
  "batik",
  "midi-skirt",
  "track-pants",
  "plaid",
  "ripped-jeans",
  "harem",
  "bell-bottoms",
  "tutu",
  // v2.46.
  "site-pants",
  "batik-parang",
  "plaid-sarung",
  "galaxy-leggings",
  // v2.48.
  "tailored",
  "linen",
  "sirwal",
  "pencil-skirt",
  "maxi-pleat",
  "kain-batik",
  "twirl-skirt",
  "light-line",
] as const;
export const LobbyPants = z.enum(LOBBY_PANTS);
export type LobbyPants = z.infer<typeof LobbyPants>;

export const LOBBY_SHOES = [
  "none",
  "sneakers",
  "boots",
  "sandals",
  "loafers",
  "heels",
  // Phase 3.
  "hightops",
  "flipflops",
  "flats",
  "rainboots",
  "runners",
  "platforms",
  "oxfords",
  // v2.35: the shoe racks (lobby-wardrobe.ts). `guest` is the rack's basket of visitor sandals.
  "slippers",
  "clogs",
  "safetyboots",
  "guest",
  // v2.45.
  "slip-ons",
  "mary-janes",
  "chelsea",
  "geta",
  "football-boots",
  "ballet",
  "bunny-slippers",
  "cowboy-boots",
  "moon-boots",
  "roller-skates",
  "light-ups",
  // v2.46.
  "selop",
  "trail-boots",
  "glow-runners",
  "hover-shoes",
  // v2.48.
  "derby",
  "canvas",
  "trail-sandals",
  "wedges",
  "steel-shoes",
  "chunky",
  // v2.48: they move in a jump.
  "rocket-boots",
  "spring-shoes",
  "cloud-steps",
  "thunder-boots",
] as const;
export const LobbyShoes = z.enum(LOBBY_SHOES);
export type LobbyShoes = z.infer<typeof LobbyShoes>;

/**
 * `GET`/`PUT /api/lobby/avatar`. Saved per person. Every field is a whitelisted value. The parts
 * added after the first lobby default, so an older client that sends only colour, head and face
 * still saves.
 */
export const LobbyAvatar = z.object({
  color: LobbyColor,
  shape: LobbyShape,
  face: LobbyFace,
  outfit: LobbyOutfit.default("tee"),
  /** Null: the outfit takes the body colour. */
  outfit_color: LobbyTint.nullable().default(null),
  hat: LobbyHat.default("none"),
  glasses: LobbyGlasses.default("none"),
  extra: LobbyExtra.default("none"),
  pet: LobbyPet.default("none"),
  aura: LobbyAura.default("none"),
  /** Null: the head takes the body colour, as it did before skin tones. */
  skin: LobbySkin.nullable().default(null),
  hair: LobbyHair.default("none"),
  /** A palette shade or a custom hue (gated like the dyes, see `lobby-unlocks.ts`). */
  hair_color: z.union([LobbyHairColor, HexColor]).default("#3b2a1f"),
  /** Null: the classic near-black eye. A palette iris or a custom hue. */
  eye_color: z.union([LobbyEyeColor, HexColor]).nullable().default(null),
  ears: LobbyEars.default("round"),
  eyes: LobbyEyes.default("dots"),
  brows: LobbyBrows.default("none"),
  nose: LobbyNose.default("none"),
  mouth: LobbyMouth.default("smile"),
  cheeks: LobbyCheeks.default("none"),
  beard: LobbyBeard.default("none"),
  pants: LobbyPants.default("none"),
  /** Null: the style's own colour. */
  pants_color: LobbyTint.nullable().default(null),
  shoes: LobbyShoes.default("none"),
  /** Null: the style's own colour. */
  shoes_color: LobbyTint.nullable().default(null),
  /** The companion's look (v2.46): coat, a tint over it (null: the coat's own), what it wears, size and name. */
  pet_coat: LobbyPetCoat.default("natural"),
  pet_tint: LobbyTint.nullable().default(null),
  pet_extra: LobbyPetExtra.default("none"),
  pet_size: LobbyPetSize.default("normal"),
  pet_name: LobbyPetName.nullable().default(null),
  /** The chat bubble's style and the arrival effect (v2.47). */
  chat_bubble: LobbyChatBubble.default("classic"),
  arrival: LobbyArrival.default("none"),
  /** Going away and teleporting (v2.48); `follow` is the arrival above. */
  leaving: LobbyComing.default("follow"),
  teleport: LobbyComing.default("follow"),
  /** The face mask and its colour (v2.47). Null: the style's own. */
  face_mask: LobbyFaceMask.default("none"),
  face_mask_color: LobbyTint.nullable().default(null),
});
export type LobbyAvatar = z.infer<typeof LobbyAvatar>;

export const DEFAULT_AVATAR: LobbyAvatar = {
  color: LOBBY_COLORS[2],
  shape: "circle",
  face: "drawn",
  outfit: "tee",
  outfit_color: null,
  hat: "none",
  glasses: "none",
  extra: "none",
  pet: "none",
  aura: "none",
  skin: null,
  hair: "none",
  hair_color: "#3b2a1f",
  eye_color: null,
  ears: "round",
  eyes: "dots",
  brows: "none",
  nose: "none",
  mouth: "smile",
  cheeks: "none",
  beard: "none",
  pants: "none",
  pants_color: null,
  shoes: "none",
  shoes_color: null,
  pet_coat: "natural",
  pet_tint: null,
  pet_extra: "none",
  pet_size: "normal",
  pet_name: null,
  chat_bubble: "classic",
  arrival: "none",
  leaving: "follow",
  teleport: "follow",
  face_mask: "none",
  face_mask_color: null,
};

/**
 * A look as it arrives from the server. A part this build does not know (a newer release's hat, seen
 * from a tab opened before it) falls back to the default instead of failing the message: one
 * person's new hat must never cost an older tab the whole room.
 */
export const ShownAvatar = z.object(
  Object.fromEntries(
    Object.entries(LobbyAvatar.shape).map(([key, field]) => [
      key,
      (field as z.ZodType).catch(DEFAULT_AVATAR[key as keyof LobbyAvatar]),
    ]),
  ),
) as unknown as typeof LobbyAvatar;

/** Which way a character looks. The server takes it from the last step they walked. */
export const LobbyFacing = z.enum(["up", "down", "left", "right"]);
export type LobbyFacing = z.infer<typeof LobbyFacing>;

/**
 * Every emote and its glyph. The first six are the original set; ids are only ever added, so an
 * older browser's emote stays valid. Labels, groups and animations live in the UI.
 */
export const EMOTE_GLYPH = {
  wave: "👋",
  clap: "👏",
  coffee: "☕",
  fire: "🔥",
  heart: "❤️",
  laugh: "😂",
  "thumbs-up": "👍",
  party: "🎉",
  ok: "👌",
  thinking: "🤔",
  shrug: "🤷",
  surprised: "😮",
  cry: "😢",
  angry: "😠",
  sleepy: "😴",
  "high-five": "🙌",
  bow: "🙇",
  salute: "🫡",
  cheer: "🥳",
  dance: "💃",
  thanks: "🙏",
  focus: "🎯",
  idea: "💡",
  break: "🧋",
  lunch: "🍜",
  done: "✅",
  brb: "⏳",
  music: "🎵",
  sparkle: "✨",
  rocket: "🚀",
  ghost: "👻",
} as const;
export type LobbyEmote = keyof typeof EMOTE_GLYPH;
export const LobbyEmote = z.enum(Object.keys(EMOTE_GLYPH) as [LobbyEmote, ...LobbyEmote[]]);

/** Something one person does to another nearby. */
export const LobbyInteraction = z.enum([
  "wave",
  "high-five",
  "pat",
  // v2.46, played by both people (together.ts in the UI). Ids are only ever added.
  "hug",
  "fist-bump",
  "dance",
  "poke",
  "cheer",
  /** Hold out the item in your hand for them to look at; the server drops it with empty hands. */
  "show",
]);
export type LobbyInteraction = z.infer<typeof LobbyInteraction>;
export const INTERACTION_GLYPH: Record<LobbyInteraction, string> = {
  wave: "👋",
  "high-five": "🙌",
  pat: "🫶",
  hug: "🤗",
  "fist-bump": "👊",
  dance: "🕺",
  poke: "👉",
  cheer: "📣",
  show: "👀",
};

/** Ids are only ever added. Which floor each room is on: `ROOM_FLOOR` in lobby-floors.ts. */
export const LOBBY_ROOM_IDS = [
  "hallway",
  "lounge",
  "library",
  "cafe",
  "pantry",
  "rest",
  "garden",
  "office",
  "training",
  "warehouse",
  // v2.35.
  "garage",
  "gym",
  "meeting",
  // v2.35: the server room off the office, the archive off the warehouse (lobby-rooms-annex.ts).
  "server",
  "archive",
  // v2.36: the musholla off the rest area (lobby-musholla.ts).
  "musholla",
  // v2.48: two restrooms off the lobby (lobby-restrooms.ts). Browsers from before never hear these ids (`later` below).
  "restroom-men",
  "restroom-women",
  // v2.48: the fire stairs (lobby-stairwell.ts); `later` below, too.
  "stairwell",
  // v2.48: two more meeting rooms beside the first, which is Flange (lobby-meeting.ts).
  "meeting-valve",
  "meeting-pipe",
] as const;
export const LobbyRoomId = z.enum(LOBBY_ROOM_IDS);

/** Rooms only admins may enter (the server room). The server refuses everyone else at the door and on joining. */
export const ADMIN_ONLY_ROOMS: readonly string[] = ["server"];
export const adminOnlyRoom = (room: string): boolean => ADMIN_ONLY_ROOMS.includes(room);
export type LobbyRoomId = z.infer<typeof LobbyRoomId>;

/**
 * `bed` and `hammock` are rest spots: the person lies down and counts as away while there
 * (`isRestSeat`). `podium` is the presenter's spot: they stand on it. `bench` and `chair` sit like
 * a sofa and a stool. `stall` and `urinal` are the restrooms' (lobby-restrooms.ts).
 */
export const SeatKind = z.enum([
  "desk",
  "sofa",
  "stool",
  "bench",
  "chair",
  "bed",
  "hammock",
  "podium",
  "stall",
  "urinal",
]);
export type SeatKind = z.infer<typeof SeatKind>;

/** A spot a person can sit on. `facing` is where the furniture in front of them is. */
export type Seat = {
  id: string;
  x: number;
  y: number;
  kind: SeatKind;
  facing: LobbyFacing;
  /** Somebody of the building's own sits here (plaza-ui `staff.ts`): never offered, and refused by the server. */
  staff?: true;
};

/** Lying on it: asleep, shown as away until they walk off. */
export const isRestSeat = (seat: Pick<Seat, "kind"> | null | undefined): boolean =>
  seat?.kind === "bed" || seat?.kind === "hammock";

/** A part of a room that offers a Plaza page (`link`, under the PlazaApp mount) while you stand in it. */
export type RoomArea = {
  id: string;
  emoji: string;
  x: number;
  y: number;
  w: number;
  h: number;
  link: { path: string; label: string };
};

/**
 * A door: walking into its floor area (`x`, `y`, `w`, `h`, at a wall) takes you to room `to`. You
 * come out at the door of `to` that leads back here, standing on its `arrive` spot.
 */
export type RoomDoor = {
  id: string;
  to: LobbyRoomId;
  x: number;
  y: number;
  w: number;
  h: number;
  arrive: { x: number; y: number };
  facing: LobbyFacing;
  /** A fire door to or from the stairwell (lobby-stairs.ts); drawn as such. */
  kind?: "fire";
};

export type LobbyRoomDef = {
  id: LobbyRoomId;
  name: string;
  emoji: string;
  blurb: string;
  /** People allowed in at once. */
  capacity: number;
  /**
   * Bumped whenever seats, areas or the walkable area move. A saved place from another layout is
   * not restored: the person starts by the door instead.
   */
  layout: number;
  size: { width: number; height: number };
  /** Where a character's centre may go. Walls and the top shelf row are outside it. */
  walk: { minX: number; minY: number; maxX: number; maxY: number };
  /** Where people appear when they come by the room picker or for the first time. */
  spawn: { x: number; y: number; w: number; h: number };
  doors: readonly RoomDoor[];
  seats: readonly Seat[];
  areas: readonly RoomArea[];
  /** Things to use with E: coffee machines, screens, racks, the lift (see lobby-objects.ts). */
  objects: readonly RoomObject[];
  /** Floor a character's centre may not enter (a pond, racks), inside `walk`. None: open floor. */
  blocks?: readonly WalkBlock[];
  /** Its stairs (lobby-stairs.ts), walked a little slower. */
  flights?: readonly Flight[];
  /** The room runs the shared pomodoro clock (`pomodoroAt`). */
  pomodoro: boolean;
};

export { DOOR_DEPTH };
const HALL_TOP = 124;
const HALL_WALK = { minX: 34, minY: HALL_TOP, maxX: 1886, maxY: 742 };
/** The lobby's feature aquarium (lobby-aquarium.ts), on its cabinet by the waiting area, between the lift's path and the sofas. */
const HALL_AQUARIUM = aquarium("aquarium", "Aquarium", "feature", [1046, 318, 112, 112], { x: 1102, y: 474 });

/**
 * The rooms. Sizes are in lobby units; the art draws one tile per 32 units. Layout 2 made every
 * room about 1.6 times as large as the first lobby, with more seats and one more area each.
 */
/** The library's free-standing bookshelves: each row `w` long, 64 tall from `y`. */
export const LIBRARY_STACKS = [
  { x: 700, y: 470, w: 192 },
  { x: 700, y: 600, w: 192 },
] as const;
/** The cafe's square tables, by centre: two by the counter's end, two rows of three below. */
export const CAFE_TABLES = [
  { x: 620, y: 180 },
  { x: 840, y: 180 },
  { x: 620, y: 300 },
  { x: 840, y: 300 },
  { x: 620, y: 420 },
  { x: 840, y: 420 },
  { x: 400, y: 300 },
  { x: 400, y: 420 },
] as const;
const LOUNGE_SOFA_YS = [208, 264, 320] as const;

const ROOMS: readonly LobbyRoomDef[] = [
  {
    // The id stays "hallway" (saved places, links, the H key); since v2.35 it is the reception lobby.
    id: "hallway",
    name: "Lobby",
    emoji: "🛎️",
    blurb: "Where everyone arrives: reception, the waiting area and the lift. The warehouse and garage open off it.",
    capacity: 64,
    // Layout 3 (v2.35): taller, with the reception desk, waiting sofas, security gates and the
    // glass entrance. Saved spots from layout 2 start at the spawn once. 4: v2.43 blocks the
    // security desk. 5: v2.47 squared up the waiting area and put benches by the left wall.
    // 6: v2.48 put the shop between them and the reception.
    layout: 6,
    size: { width: 1920, height: 768 },
    walk: HALL_WALK,
    spawn: { x: 880, y: 630, w: 160, h: 50 },
    doors: [
      topDoor("warehouse", 360, HALL_TOP),
      topDoor("garage", 1480, HALL_TOP),
      // v2.48: the restrooms, side by side in the right wall.
      sideDoor("restroom-men", "right", HALL_WALK, 201),
      sideDoor("restroom-women", "right", HALL_WALK, 581),
      fireDoor("stairwell", 824, 54, HALL_TOP),
    ],
    seats: [
      // v2.43: nobody sits with their back to us. The south sofa became a column on the left,
      // facing right across the coffee table; the top sofa moved right to make room.
      ...seatRow("wait-n", "sofa", "down", 374, [1296, 1356, 1416]),
      ...[404, 460, 516].map((y, i): Seat => ({ id: `wait-s${i + 1}`, x: 1232, y, kind: "sofa", facing: "right" })),
      { id: "wait-e", x: 1484, y: 460, kind: "sofa", facing: "left" },
      // v2.48: the guard's own chair, behind the security desk.
      { id: "guard-1", x: 740, y: 470, kind: "chair", facing: "down", staff: true },
      // Benches along the left wall for whoever waits for a delivery, between the planters.
      ...[390, 460, 530].map((y, i): Seat => ({ id: `bench-${i + 1}`, x: 62, y, kind: "bench", facing: "right" })),
    ],
    areas: [],
    objects: [
      // Ways into Plaza's pages (lobby-access.ts).
      ...accessObjects("hallway"),
      liftAt(960, HALL_TOP),
      // The reception phone (lobby-phone.ts), listed before the desk so a tap on it picks the phone.
      ...phoneObjects("hallway"),
      // Sticky notes on the counter's right wing (lobby-stickies.ts), also before the desk.
      ...stickyPadObjects("hallway"),
      // Office kit (lobby-office-kit.ts): the candy jar on the counter, also before the desk.
      ...officeKitObjects("hallway"),
      {
        // The receptionist behind the desk (plaza-ui reception.ts): greetings and the directory.
        id: "reception",
        kind: "prop",
        bind: "reception",
        label: "Reception",
        x: 500,
        y: 150,
        w: 320,
        h: 150,
        stand: { x: 660, y: 340 },
      },
      thing("prop", "directory", "Building directory", [1049, 16, 96, 72], { x: 1097, y: 172 }),
      {
        id: "notices",
        kind: "screen",
        variant: "board",
        label: "Notice board",
        bind: "hall-notices",
        x: 1580,
        y: 24,
        w: 120,
        h: 64,
        stand: { x: 1640, y: 172 },
      },
      // Hung a little low so the AC cassette above it keeps clear (wall-items.test.ts).
      wallClock("clock", 1740, 54, 172),
      wallClock("clock-digital", 1204, 48, 172, "digital"),
      // v2.47: the "What's new" screen (16:9 glass) where the painting hung; the painting moved to the left wall.
      {
        id: "whats-new",
        kind: "screen",
        variant: "wall",
        label: "What's new",
        bind: "whats-new",
        x: 1256,
        y: 12,
        w: 138,
        h: 82,
        stand: { x: 1325, y: 172 },
      },
      tallPlant(70, 180, 1),
      tallPlant(70, 700, 1, "plant-2"),
      tallPlant(1850, 430, -1, "plant-3"),
      thing("prop", "mailbox", "Mailbox", [196, 36, 28, 40], { x: 210, y: 172 }),
      thing("prop", "painting", "Painting", [48, 40, 64, 44], { x: 80, y: 172 }),
      // Left of the mailbox: the old spot behind the reception's left light column overlapped it.
      thing("prop", "wallcalendar", "Wall calendar", [124, 38, 44, 56], { x: 146, y: 172 }),
      {
        id: "drinks",
        kind: "vending",
        bind: "drinks",
        label: "Drinks machine",
        x: 1780,
        y: 30,
        w: 70,
        h: 110,
        stand: { x: 1815, y: 188 },
      },
      thing("camera", "cctv", "Lobby camera", [70, 6, 24, 18], { x: 110, y: 180 }, "camera"),
      // The face reader in front of the right gate post, for the lane beside it (lobby-machines.ts).
      { id: "facescan", kind: "facescan", x: 1065, y: 560, w: 30, h: 64, stand: { x: 1080, y: 662 } },
      // The shoe rack by the entrance and a mirror (lobby-wardrobe.ts).
      ...wardrobeObjects("hallway"),
      HALL_AQUARIUM,
      // Pipo (lobby-mascots.ts).
      ...mascotObjects("hallway"),
      robotVacuum("hallway", HALL_WALK),
    ],
    pomodoro: false,
  },
  {
    id: "lounge",
    name: "Lounge",
    emoji: "🛋️",
    blurb: "Sofas, games, a fireplace and small talk.",
    capacity: 48,
    // 4: v2.47 turned the sofas to the TV and moved the games out of the way between the doors.
    // 5: v2.48 made it Level 2's landing, the lift where the display case stood.
    layout: 5,
    size: { width: 1280, height: 832 },
    walk: { minX: 34, minY: 92, maxX: 1246, maxY: 806 },
    spawn: { x: 560, y: 736, w: 160, h: 40 },
    // Level 2's landing (v2.48): the lift and the fire stairs are in the top wall's left end. Flange and Pipe are
    // side by side in the bottom wall, the pantry is on the left.
    doors: [
      bottomDoor("meeting-pipe", { x: 406, w: 128 }, 806),
      bottomDoor("meeting", { x: 580, w: 128 }, 806),
      sideDoor("pantry", "left", { minX: 34, minY: 92, maxX: 1246, maxY: 806 }, 490),
      fireDoor("stairwell", 17, 48, 92),
    ],
    seats: [
      // v2.47: two sofas face each other over the coffee table, open towards the TV on the wall, so
      // nobody sits with their back to it (or to us). The ids stay from when they stood elsewhere.
      ...LOUNGE_SOFA_YS.map((y, i): Seat => ({ id: `sofa-top-${i + 1}`, x: 176, y, kind: "sofa", facing: "right" })),
      ...LOUNGE_SOFA_YS.map((y, i): Seat => ({ id: `sofa-bottom-${i + 1}`, x: 424, y, kind: "sofa", facing: "left" })),
      // Two and two flank the hearth, facing each other across it.
      { id: "fire-1", x: 590, y: 220, kind: "sofa", facing: "right" },
      { id: "fire-2", x: 590, y: 276, kind: "sofa", facing: "right" },
      { id: "fire-3", x: 770, y: 220, kind: "sofa", facing: "left" },
      { id: "armchair", x: 770, y: 276, kind: "sofa", facing: "left" },
      ...seatRow("arcade-", "stool", "up", 214, [960, 1024, 1088, 1152]),
      { id: "table-w", x: 236, y: 660, kind: "stool", facing: "right" },
      { id: "table-e", x: 364, y: 660, kind: "stool", facing: "left" },
      { id: "table-n", x: 300, y: 604, kind: "stool", facing: "down" },
      ...seatRow("beanbag-", "sofa", "down", 716, [980, 1080, 1180]),
    ],
    areas: [
      {
        id: "arcade",
        emoji: "🕹️",
        x: 920,
        y: 80,
        w: 320,
        h: 190,
        link: { path: "/games", label: "Play a game" },
      },
    ],
    objects: [
      // Ways into Plaza's pages (lobby-access.ts).
      ...accessObjects("lounge"),
      ...paperStackObjects("lounge"),
      ...officeKitObjects("lounge"),
      wallClock("clock", 436, 34, 140),
      // Between it and the TV the wall is free (36 by 58 from x 188) for a screen by the lift.
      liftAt(124, 92),
      lightSwitch(396, { x: 396, y: 140 }),
      thing("prop", "arcade", "Arcade cabinet", [1130, 106, 44, 76], { x: 1180, y: 198 }),
      thing("prop", "jukebox", "Jukebox", [510, 30, 40, 70], { x: 530, y: 140 }),
      thing("prop", "dartboard", "Dartboard", [866, 14, 36, 36], { x: 884, y: 140 }),
      // The photo studio corner (v2.40): a backdrop wall with the booth at its side; up to eight stand in front of it.
      thing("prop", "photobooth", "Photo studio", [1056, 436, 184, 112], { x: 1148, y: 596 }),
      // Used from below the table (v2.43: its old spot east of the table is a sofa now).
      thing("prop", "rubik", "Rubik's cube", [344, 256, 16, 16], { x: 352, y: 336 }),
      thing("prop", "rccar", "RC car", [776, 664, 110, 100], { x: 831, y: 644 }),
      {
        ...thing("play", "pingpong", "Ping-pong table", [700, 416, 140, 80], { x: 770, y: 526 }),
        spots: [
          { x: 680, y: 460 },
          { x: 860, y: 460 },
        ],
      },
      {
        ...thing("play", "foosball", "Foosball table", [910, 428, 100, 56], { x: 960, y: 518 }),
        spots: [
          { x: 960, y: 508 },
          { x: 960, y: 406 },
        ],
      },
      // Watch together (lobby-watch.ts): the TV plays YouTube in step for the room. The remote's
      // pretend channels are each viewer's own and show while nothing is playing.
      thing("tv", "tv", "TV", [233, 4, 134, 80], { x: 300, y: 160 }),
      thing("prop", "remote", "TV remote", [296, 276, 14, 8], { x: 290, y: 330 }),
      thing("prop", "piano", "Keyboard", [50, 680, 120, 40], { x: 110, y: 740 }),
      // Your own things, as furniture (v2.42): each opens the panel it is named for.
      thing("prop", "vitrine", "Display case", [38, 244, 56, 80], { x: 118, y: 290 }),
      thing("prop", "albumshelf", "Collection shelf", [38, 350, 52, 74], { x: 116, y: 420 }),
      thing("prop", "packbox", "Pack box", [1198, 306, 46, 44], { x: 1154, y: 330 }),
      thing("prop", "cabinet", "Inventory cabinet", [1192, 358, 52, 74], { x: 1150, y: 398 }),
    ],
    pomodoro: false,
  },
  {
    id: "library",
    name: "Focus Library",
    emoji: "📚",
    blurb: "Quiet desks, a study table and a shared pomodoro.",
    capacity: 32,
    // 3: v2.47 added the free-standing stacks. 4: v2.48 moved the door into the right wall.
    layout: 4,
    size: { width: 1120, height: 768 },
    walk: { minX: 34, minY: 124, maxX: 1086, maxY: 742 },
    spawn: { x: 910, y: 630, w: 110, h: 40 },
    // Up on Level 1, left of the office.
    doors: [sideDoor("office", "right", { minX: 34, minY: 124, maxX: 1086, maxY: 742 }, 500)],
    seats: [
      // Facing the room, each desk below its chair (v2.43; desk anchor = chair y + 62).
      ...seatRow("desk-a", "desk", "down", 232, [104, 200, 296, 392, 488]),
      ...seatRow("desk-b", "desk", "down", 352, [104, 200, 296, 392, 488]),
      ...seatRow("desk-c", "desk", "down", 472, [104, 200, 296, 392, 488]),
      { id: "study-1", x: 680, y: 250, kind: "stool", facing: "right" },
      { id: "study-2", x: 820, y: 250, kind: "stool", facing: "left" },
      { id: "study-3", x: 680, y: 350, kind: "stool", facing: "right" },
      { id: "study-4", x: 820, y: 350, kind: "stool", facing: "left" },
      { id: "nook-1", x: 1000, y: 210, kind: "sofa", facing: "left" },
      { id: "nook-2", x: 1000, y: 320, kind: "sofa", facing: "left" },
      { id: "nook-3", x: 1000, y: 430, kind: "sofa", facing: "left" },
    ],
    areas: [
      {
        id: "desks",
        emoji: "🍅",
        x: 56,
        y: 140,
        w: 500,
        h: 350,
        link: { path: "/focus", label: "Open the focus timer" },
      },
    ],
    objects: [
      ...paperStackObjects("library"),
      {
        // Four of the wall's shelves, over the study table: the wiki's library (plaza-ui opens it).
        id: "bookshelf",
        kind: "bookshelf",
        label: "Wiki bookshelf",
        bind: "wiki",
        x: 616,
        y: 30,
        w: 248,
        h: 64,
        stand: { x: 740, y: 168 },
      },
      lightSwitch(960, { x: 960, y: 150 }),
      // A pad of sticky notes that opens your stickies (lobby-stickies.ts).
      ...stickyPadObjects("library"),
      ...officeKitObjects("library"),
      thing("prop", "book", "Odd red book", [362, 54, 8, 16], { x: 366, y: 160 }),
      thing("prop", "globe", "Desk globe", [742, 296, 18, 20], { x: 750, y: 410 }),
      // Laptops on three desks (by desk anchor), used from the floor in front of the desk.
      ...(
        [
          [200, 414],
          [392, 414],
          [296, 534],
        ] as const
      ).map(([x, y], i) =>
        thing("prop", "laptop", "Laptop", [x - 34, y - 50, 22, 16], deskStand(x, y), `laptop-${i + 1}`),
      ),
    ],
    pomodoro: true,
  },
  {
    id: "cafe",
    name: "Cafe",
    emoji: "☕",
    blurb: "Coffee breaks, lunch orders, the radio, and a terrace outside.",
    capacity: 52,
    // 3: v2.47 added two tables in the middle and backed the booth with planters.
    // 4: v2.48 opened the right wall onto the terrace (lobby-curve.ts).
    layout: 4,
    size: { width: 1424, height: 720 },
    walk: { minX: 34, minY: 92, maxX: 1356, maxY: 694 },
    spawn: { x: 420, y: 632, w: 180, h: 36 },
    // Level 3 since v2.48: where the lift was is the way to the rest area, and the terrace opens onto the garden.
    doors: [topDoor("rest", 905, 92), sideDoor("garden", "right", { minX: 34, minY: 92, maxX: 1356, maxY: 694 }, 543)],
    seats: [
      ...seatRow("stool-", "stool", "up", 172, [80, 144, 208, 272, 336, 400]),
      ...CAFE_TABLES.flatMap(({ x, y }, i): Seat[] => [
        { id: `table-${i + 1}a`, x: x - 48, y, kind: "stool", facing: "right" },
        { id: `table-${i + 1}b`, x: x + 48, y, kind: "stool", facing: "left" },
      ]),
      // Facing the room, the booth table in front of them (v2.43).
      ...seatRow("booth-", "sofa", "down", 520, [96, 176, 256]),
      ...TERRACE_SEATS,
    ],
    areas: [
      {
        id: "counter",
        emoji: "🍜",
        x: 40,
        y: 70,
        w: 420,
        h: 140,
        link: { path: "/radio", label: "Tune in to the radio" },
      },
    ],
    objects: [
      ...TERRACE_UMBRELLAS,
      ...paperStackObjects("cafe"),
      { id: "coffee", kind: "coffee", x: 66, y: 78, w: 42, h: 32, stand: { x: 87, y: 146 } },
      {
        id: "menu",
        kind: "screen",
        variant: "board",
        label: "Menu board",
        bind: "cafe-menu",
        x: 560,
        y: 20,
        w: 160,
        h: 50,
        stand: { x: 640, y: 128 },
      },
      wallClock("clock", 790, 34, 128),
      lightSwitch(506, { x: 506, y: 128 }),
      thing("prop", "piggy", "Piggy bank", [300, 86, 22, 16], { x: 310, y: 140 }),
      thing("prop", "fishtank", "Fish tank", [902, 500, 82, 84], { x: 943, y: 622 }),
      ...officeKitObjects("cafe"),
    ],
    pomodoro: false,
  },
  ...WORLD_ROOMS,
  ...ANNEX_ROOMS,
  ...MUSHOLLA_ROOMS,
  ...RESTROOM_ROOMS,
  STAIRWELL,
  ...MEETING_ROOMS,
];

/** The rooms with what stands on their floors made solid (lobby-solids.ts): one source for the browser and the server. */
export const LOBBY_ROOMS: readonly LobbyRoomDef[] = ROOMS.map(withSolids);

export const roomChannel = (id: LobbyRoomId) => `${LOBBY_CHANNEL}:${id}`;

/** The room a `lobby:<room>` channel names, or null for the directory or an unknown room. */
export function roomOfChannel(channel: string): LobbyRoomDef | null {
  const [prefix, id] = channel.split(":");
  if (prefix !== LOBBY_CHANNEL || !id) return null;
  return LOBBY_ROOMS.find((room) => room.id === id) ?? null;
}

export const roomById = (id: LobbyRoomId): LobbyRoomDef => LOBBY_ROOMS.find((room) => room.id === id)!;

export function seatOf(room: LobbyRoomDef, id: string | null): Seat | null {
  return id === null ? null : (room.seats.find((seat) => seat.id === id) ?? null);
}

/** The door whose floor area holds `p`, grown by `margin` on every side. */
export function doorAt(room: LobbyRoomDef, p: { x: number; y: number }, margin = 0): RoomDoor | null {
  return (
    room.doors.find(
      (door) =>
        p.x >= door.x - margin &&
        p.x <= door.x + door.w + margin &&
        p.y >= door.y - margin &&
        p.y <= door.y + door.h + margin,
    ) ?? null
  );
}

/** The door of `room` that leads to `from`: where someone coming from `from` steps in. */
export const doorFrom = (room: LobbyRoomDef, from: LobbyRoomId): RoomDoor | null =>
  room.doors.find((door) => door.to === from) ?? null;

export function areaAt(room: LobbyRoomDef, x: number, y: number): RoomArea | null {
  return room.areas.find((area) => x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h) ?? null;
}

/** The shared pomodoro of a room with `pomodoro`: 25 minutes focus, 5 break, on the half hour. */
export const ROOM_POMODORO = { focus_ms: 25 * 60_000, break_ms: 5 * 60_000 } as const;

export function pomodoroAt(now: number): { phase: "focus" | "break"; endsAt: number; plannedMs: number } {
  const cycle = ROOM_POMODORO.focus_ms + ROOM_POMODORO.break_ms;
  const start = now - (((now % cycle) + cycle) % cycle);
  return now < start + ROOM_POMODORO.focus_ms
    ? { phase: "focus", endsAt: start + ROOM_POMODORO.focus_ms, plannedMs: ROOM_POMODORO.focus_ms }
    : { phase: "break", endsAt: start + cycle, plannedMs: ROOM_POMODORO.break_ms };
}

/** A focus status from the focus timer (M5), shown while the person is seated. */
export const LobbyFocus = z.object({ status: z.enum(["fokus", "istirahat"]), ends_at: z.iso.datetime().nullable() });
export type LobbyFocus = z.infer<typeof LobbyFocus>;

const coord = z.number().finite();

/** A division badge: its emoji (may be "") and short code. */
export const LobbyBadge = z.object({ emoji: z.string(), code: z.string() });
export type LobbyBadge = z.infer<typeof LobbyBadge>;

export const LobbyPerson = z.object({
  sub: z.string(),
  name: z.string(),
  initials: z.string(),
  avatar: ShownAvatar,
  /** Always null since photo faces were retired (2.47); older tabs still read it. `picture` is the profile picture. */
  photo: z.string().nullable(),
  /**
   * The person's Space profile picture (checked like `photo`), whatever face they wear, for the
   * lists and chips outside the canvas. Null when they have none. Older servers send none.
   */
  picture: z.string().nullable().optional(),
  x: coord,
  y: coord,
  facing: LobbyFacing,
  /** The person's division from Space, as a badge on their name tag. */
  badge: LobbyBadge.nullable(),
  /** The seat they sit on, an id from the room's `seats`. */
  seat: z.string().nullable(),
  idle: z.boolean(),
  /**
   * Away: every tab of theirs says so (hidden, or no input for `AWAY_AFTER_MS`), or they are idle.
   * Defaults to false for servers that predate it; read it through `isAway`.
   */
  away: z.boolean().default(false),
  /** Only while the person is seated and their timer runs. */
  focus: LobbyFocus.nullable(),
  /** The last chat line while its bubble shows. */
  bubble: z.object({ text: z.string(), at: z.iso.datetime() }).nullable(),
  /** What they hold after using something (a coffee) until `until`. Optional: older servers send none. */
  status: LobbyStatus.nullable().optional(),
  /** What they pinned beside their figure (lobby-gameplay.ts). Optional: older servers send none. */
  showcase: z.array(ShowcaseItem).max(SHOWCASE_MAX).optional(),
  /** A short note they set with `/status` (lobby-commands.ts), until they leave. Optional: older servers send none. */
  note: z
    .string()
    .max(STATUS_NOTE_MAX * 4)
    .nullable()
    .optional(),
  /** The inventory item in their hand, by id (lobby-inventory.ts). Optional: older servers send none. */
  carry: LobbyCarry.optional(),
  /** The Paradise TCG card in their hand, by card id and finish (lobby-held-card.ts). Optional: older servers send none. */
  card: LobbyHeldCard.optional(),
  /** Whose back they ride on (`/carry`): drawn there, and moved with them. Optional: older servers send none. */
  riding: z.string().nullable().optional(),
  /** Whom they walk behind and since when (`t`, server ms), to line followers up as a train. */
  following: z.object({ sub: z.string(), t: z.number() }).nullable().optional(),
  /**
   * When they walked into this room (server ms), for their arrival effect. Left out when they only
   * reconnected. Optional: older servers send none.
   */
  arrived: z.number().optional(),
  /** They came by teleport (a lift, /tp, /bring, the room list), not on foot: the other effect plays (v2.48). */
  arrived_by: z.literal("tp").optional().catch(undefined),
});
export type LobbyPerson = z.infer<typeof LobbyPerson>;

/** What a browser publishes on `lobby`. */
export const LobbyClientEvent = z.discriminatedUnion("kind", [
  /** What the person pressed, oldest first (see `LobbyInput`). Inputs the server already has are skipped. */
  z.object({ kind: z.literal("input"), inputs: z.array(LobbyInput).min(1).max(MAX_INPUTS_PER_MESSAGE) }),
  /** A walk to a point, from browsers before `input`. Walked like an `input` toward it. */
  z.object({ kind: z.literal("move"), x: coord, y: coord }),
  /** Go through a door of this room. The server checks you stand at it and the room behind has space. */
  z.object({ kind: z.literal("door"), door: z.string().min(1).max(40) }),
  z.object({
    kind: z.literal("chat"),
    // Code units are capped too, so a line of stacked combining marks can't pass as short.
    text: z
      .string()
      .trim()
      .min(1)
      .max(CHAT_MAX * 4)
      .refine((text) => graphemeCount(text) <= CHAT_MAX, `at most ${CHAT_MAX} characters`),
    /** Who the "@Name"s in the text mean (lobby-mentions.ts). */
    mentions: ChatMentionSubs.optional(),
    /** Files uploaded for this line (lobby-files.ts). Without words `no_text` is set and `text` is only filler. */
    files: z.array(RoomFileId).max(ROOM_FILES_PER_LINE).optional(),
    no_text: z.literal(true).optional(),
  }),
  z.object({ kind: z.literal("emote"), emote: LobbyEmote }),
  /** Claim a seat. Sitting where you already sit changes nothing. */
  z.object({ kind: z.literal("sit"), seat: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("stand") }),
  z.object({ kind: z.literal("interact"), to: z.string().min(1).max(200), action: LobbyInteraction }),
  /**
   * Whether this tab is away (hidden, or no input for `AWAY_AFTER_MS`). Sent on joining, on every
   * change and as a pulse while active. A person is away once all their tabs say so.
   */
  z.object({ kind: z.literal("presence"), away: z.boolean() }),
  /** Use an object of this room (coffee machine, microwave...). See lobby-objects.ts. */
  LobbyUseRequest,
  /** Ride this room's lift to a floor. Answered like `door`. */
  LobbyLiftRequest,
  /** A secret found, or a feat done (see lobby-play.ts). Recorded once; answered with nothing. */
  LobbySecretRequest,
  LobbyFeatRequest,
  /** An easter egg found or a counted deed done (see lobby-deeds.ts). Recorded with checks; answered with nothing. */
  LobbyDeedRequest,
  /** I am typing, or stopped (see lobby-gameplay.ts). Relayed, never kept. */
  LobbyTypingRequest,
  /** I hopped (Space). Relayed to the room, never kept (see lobby-gameplay.ts). */
  LobbyJumpRequest,
  /** A stroke on the drawing board, or wiping it (see lobby-play.ts). */
  LobbyDoodleRequest,
  LobbyDoodleClearRequest,
  /** Mini golf: where your ball is (relayed to the room), and a finished round (see lobby-golf.ts). */
  LobbyGolfRequest,
  LobbyGolfDoneRequest,
  /** You played with a prop (a paper plane, the RC car): relayed to the room (see lobby-props.ts). */
  LobbyPropRequest,
  /** You played with the item you carry: relayed to the room (see lobby-inventory.ts). */
  LobbyItemRequest,
  /** You held your card up: relayed to the room (see lobby-held-card.ts). */
  LobbyCardShowRequest,
  /** Watch together: queue a video, control it, or join it (see lobby-watch.ts). */
  LobbyWatchAddRequest,
  LobbyWatchControlRequest,
  LobbyWatchJoinRequest,
  /** Meeting room screen share: present, watch, take over, and the WebRTC signalling relay (see lobby-share.ts). */
  LobbyShareStartRequest,
  LobbyShareStopRequest,
  LobbySharePauseRequest,
  LobbyShareWatchRequest,
  LobbyShareTakeoverRequest,
  LobbyShareHandoverRequest,
  LobbyShareSignalRequest,
  /** The photo studio: open, join, pose, configure, countdown (see photos.ts). */
  ...PHOTO_REQUESTS,
  /** A slash command that runs on the server, checked there against `COMMAND_ACCESS` (lobby-commands.ts). */
  LobbyCommandRequest,
  /** Accept or decline someone's `/follow-me` or `/carry`; end a ride; whom you walk behind. */
  LobbyAnswerRequest,
  LobbyRideEndRequest,
  LobbyFollowingRequest,
  /** This browser noticed it is out of step with the room: send it a fresh snapshot. */
  z.object({ kind: z.literal("sync") }),
]);
export type LobbyClientEvent = z.infer<typeof LobbyClientEvent>;

/**
 * One person's position at a tick. `f` is where they face. For the person themself, `s` is the last
 * input the server finished and `r` how many milliseconds of the next one it has walked already:
 * the position is "everything up to `s`, plus `r` ms of `s + 1`".
 */
export const LobbyMove = z.object({
  sub: z.string(),
  x: coord,
  y: coord,
  f: LobbyFacing.optional(),
  s: z.int().nonnegative().optional(),
  r: z.number().nonnegative().optional(),
  /** In a train (lobby-train.ts): how far behind its leader the server walks them, along the leader's path. */
  b: z.number().nonnegative().optional(),
});
export type LobbyMove = z.infer<typeof LobbyMove>;

/** What the server sends on `lobby`. */
export const LobbyServerEvent = z.discriminatedUnion("kind", [
  /** Right after subscribing: everyone in the room, you included. */
  z.object({
    kind: z.literal("snapshot"),
    you: z.string(),
    people: z.array(LobbyPerson),
    muted_until: z.iso.datetime().nullable(),
    /** Server clock, ms since the epoch. */
    t: z.number().optional(),
    /** Your last input this server already walked before you rejoined; resend only later ones. */
    ack: z.int().nonnegative().optional(),
    /** Objects in use right now (steam still rising). Older servers send none. */
    objects: z.array(LobbyObjectState).optional(),
    /** What is drawn on the room's drawing boards. Older servers send none. */
    doodles: z.array(LobbyDoodleState).optional(),
    /** The room's TVs that have something on (see lobby-watch.ts), as of `t`. Older servers send none. */
    watch: z.array(WatchState).optional(),
    /** The room's meeting screens with someone presenting (see lobby-share.ts). Older servers send none. */
    share: z.array(ShareState).optional(),
    /** The room's photo studio sessions (see photos.ts). Older servers send none. */
    photo: z.array(PhotoSessionState).optional(),
    /** The room's aquariums fed lately (see lobby-aquarium.ts). Older servers send none. */
    tanks: z.array(LobbyTankState).optional(),
  }),
  z.object({ kind: z.literal("join"), person: LobbyPerson, t: z.number().optional() }),
  /**
   * `how` they went, for the effect (v2.48): on foot or offline, or by teleport. `wait`: their connection went,
   * so they may only be reloading; a second `leave` with the answer follows in a few seconds unless they
   * join again. Without it (older servers) they are simply gone.
   */
  z.object({
    kind: z.literal("leave"),
    sub: z.string(),
    how: z.enum(["exit", "tp", "wait"]).optional().catch(undefined),
  }),
  /**
   * Sent to you only, just before the server takes this room away from this tab: you joined `room`
   * (another tab, a door, a reconnect). A person is in one room at a time; this tab follows.
   */
  z.object({ kind: z.literal("moved"), room: LobbyRoomId }),
  /** Anything but position changed: avatar, seat, idle, focus. */
  z.object({ kind: z.literal("update"), person: LobbyPerson }),
  /** Positions that changed since the last tick (now and then everyone's, see `n`), as of server time `t` (ms since the epoch). */
  z.object({
    kind: z.literal("tick"),
    moves: z.array(LobbyMove),
    t: z.number().optional(),
    /** About once a second everyone is in `moves`, moved or not, and this is how many people the room holds. */
    n: z.int().nonnegative().optional(),
  }),
  /**
   * Sent to you only: your `door` request, or your `lift` request (then `door` is the lift's id).
   * Open: unsubscribe and join `room`, you come out at its door (or its lift).
   */
  z.object({
    kind: z.literal("door"),
    door: z.string(),
    room: LobbyRoomId,
    open: z.boolean(),
    reason: z.enum(["full", "far", "cooldown", "admins"]).nullable(),
  }),
  z.object({
    kind: z.literal("chat"),
    id: z.string(),
    sub: z.string(),
    name: z.string(),
    text: z.string(),
    at: z.iso.datetime(),
    /** An emote line from `/me`: shown as "* name text". Optional: older servers send none. */
    me: z.boolean().optional(),
    /** The people mentioned in it, for the highlight. Optional: older servers send none. */
    mentions: z.array(ChatMention).optional(),
    /** Pictures and documents of the line (lobby-files.ts). `no_text`: `text` only says so for older browsers. */
    files: z.array(RoomFile).optional(),
    no_text: z.literal(true).optional(),
  }),
  /** Files of a chat line were removed by their sender or an admin. */
  z.object({ kind: z.literal("files_gone"), ids: z.array(z.string()) }),
  z.object({ kind: z.literal("emote"), sub: z.string(), emote: LobbyEmote, at: z.iso.datetime() }),
  /** Sent to the muted person only. `until` null means the mute was lifted. */
  z.object({ kind: z.literal("muted"), until: z.iso.datetime().nullable() }),
  /** Sent to the claimant only: someone else got the seat first. */
  z.object({ kind: z.literal("seat_taken"), seat: z.string() }),
  /** Someone used an object: everyone in the room sees its effect and their status. */
  LobbyUseEvent,
  /** Sent to the person only: their `use` was refused. */
  LobbyUseRefusedEvent,
  z.object({
    kind: z.literal("interact"),
    from: z.string(),
    to: z.string(),
    action: LobbyInteraction,
    at: z.iso.datetime(),
  }),
  /** Someone started or stopped typing (see lobby-gameplay.ts). */
  LobbyTypingEvent,
  /** Someone hopped (see lobby-gameplay.ts). */
  LobbyJumpEvent,
  /** Someone drew on a board, or wiped it. */
  LobbyDoodleEvent,
  LobbyDoodleClearEvent,
  /** Someone's mini golf ball moved, or they swung (see lobby-golf.ts). */
  LobbyGolfEvent,
  /** Someone played with a prop (see lobby-props.ts). */
  LobbyPropEvent,
  LobbyActEvent,
  /** Someone played with the item they carry (see lobby-inventory.ts). */
  LobbyItemEvent,
  /** Someone held their card up (see lobby-held-card.ts). */
  LobbyCardShowEvent,
  /** A TV's watch state changed; a watch request of yours was refused. */
  LobbyWatchEvent,
  LobbyWatchRefusedEvent,
  /** A meeting screen's share changed; a signal part for you; a share request of yours was refused. */
  LobbyShareEvent,
  LobbyShareSignalEvent,
  LobbyShareRefusedEvent,
  /** The photo studio: a session changed; a request of yours was refused (see photos.ts). */
  LobbyPhotoEvent,
  LobbyPhotoRefusedEvent,
  /** Sent to you only: the answer to a slash command of yours (lobby-commands.ts). */
  LobbyCommandResultEvent,
]);
export type LobbyServerEvent = z.infer<typeof LobbyServerEvent>;

/**
 * One person as a security camera shows them (`GET /api/lobby/peek`): where they stand and
 * what they look like, nothing they said. Anyone signed in may walk into any room and see the same,
 * so a camera shows no more than a visit would; chat bubbles, statuses and focus are left out.
 */
export const LobbyPeekPerson = z.object({
  sub: z.string(),
  name: z.string(),
  initials: z.string(),
  avatar: ShownAvatar,
  photo: z.string().nullable(),
  /**
   * The person's Space profile picture (checked like `photo`), whatever face they wear, for the
   * lists and chips outside the canvas. Null when they have none. Older servers send none.
   */
  picture: z.string().nullable().optional(),
  x: z.number(),
  y: z.number(),
  facing: LobbyFacing,
  seat: z.string().nullable(),
  away: z.boolean(),
});
export type LobbyPeekPerson = z.infer<typeof LobbyPeekPerson>;

/** Every room as the cameras see it (`GET /api/lobby/peek`), at server time `t`. */
const PeekRoom = z.object({
  room: LobbyRoomId,
  people: z.array(LobbyPeekPerson),
  /** Someone shares a screen there (a meeting room). Only that it happens, never the picture. */
  presenting: z.boolean().optional(),
});
export const LobbyPeek = z.object({
  t: z.number(),
  rooms: z.array(PeekRoom),
  /** Rooms browsers from before v2.48 do not know, apart, as in `LobbyDirectoryEvent.later`. Read with `readPeek`. */
  later: z.array(PeekRoom.extend({ room: z.string() })).optional(),
});
export type LobbyPeek = z.infer<typeof LobbyPeek>;
/** Every room this build knows, in `rooms`. */
export const readPeek = ({ t, rooms, later }: LobbyPeek): LobbyPeek => ({
  t,
  rooms: [
    ...rooms,
    ...(later ?? []).flatMap((one) => {
      const known = LobbyRoomId.safeParse(one.room);
      return known.success ? [{ ...one, room: known.data }] : [];
    }),
  ],
});

/** How often one person may ask the cameras (the panel polls every few seconds); faster asks get 429. */
export const PEEK_MIN_INTERVAL_MS = 1_500;

/** One person in the directory: where they are and whether they are working. */
export const LobbyOnline = z.object({
  sub: z.string(),
  name: z.string(),
  initials: z.string(),
  avatar: ShownAvatar,
  photo: z.string().nullable(),
  /**
   * The person's Space profile picture (checked like `photo`), whatever face they wear, for the
   * lists and chips outside the canvas. Null when they have none. Older servers send none.
   */
  picture: z.string().nullable().optional(),
  badge: LobbyBadge.nullable(),
  room: LobbyRoomId,
  /** The room itself, when older browsers do not know it (`toldRoom`). */
  later_room: z.string().optional(),
  seated: z.boolean(),
  focus: LobbyFocus.nullable(),
  idle: z.boolean(),
  /** As for `LobbyPerson.away`. */
  away: z.boolean().default(false),
  /** As for `LobbyPerson.note`. */
  note: z.string().nullable().optional(),
  /** In a private room (lobby-restrooms.ts): `room` is then the lobby, and nothing else is told. */
  moment: z.boolean().optional(),
});
export type LobbyOnline = z.infer<typeof LobbyOnline>;

/** Online or away, for a People list: away when the server says so, or (older servers) idle. */
export function isAway(person: { idle: boolean; away?: boolean }): boolean {
  return person.away === true || person.idle;
}

/** What the server sends on the directory channel `lobby`: on subscribe and on every change, at most once a second. */
export const LobbyDirectoryEvent = z.object({
  kind: z.literal("directory"),
  rooms: z.array(z.object({ id: LobbyRoomId, count: z.int().nonnegative() })),
  online: z.array(LobbyOnline),
  /**
   * Rooms added after v2.47, apart: a browser from before drops this unknown field, where an unknown id in
   * `rooms` would cost it the whole directory. Read both with `readDirectory`.
   */
  later: z.array(z.object({ id: z.string(), count: z.int().nonnegative() })).optional(),
});
export type LobbyDirectoryEvent = z.infer<typeof LobbyDirectoryEvent>;

/** The rooms browsers of v2.47 do not know: counted in `later`. */
export const LATER_ROOMS: readonly string[] = [...RESTROOM_IDS, "stairwell", ...NEW_MEETING_ROOMS];

/**
 * A room as a browser from before v2.48 can read it: a room it does not know under one it does (Flange for the
 * other meeting rooms, the lobby for the stairs that lead off it), with the real one in `later_room`. `heardRoom`
 * puts it back.
 */
export const toldRoom = (id: LobbyRoomId): { room: LobbyRoomId; later_room?: LobbyRoomId } =>
  LATER_ROOMS.includes(id) ? { room: isMeetingRoom(id) ? "meeting" : "hallway", later_room: id } : { room: id };
export function heardRoom<T extends { room: LobbyRoomId; later_room?: string }>({ later_room, ...rest }: T) {
  const later = later_room === undefined ? null : LobbyRoomId.safeParse(later_room);
  return later?.success ? { ...rest, room: later.data } : rest;
}

/** A directory message with every room this build knows in `rooms`; null when it is not one. */
export function readDirectory(data: unknown): LobbyDirectoryEvent | null {
  const parsed = LobbyDirectoryEvent.safeParse(data);
  if (!parsed.success) return null;
  const { later, ...event } = parsed.data;
  event.online = event.online.map(heardRoom);
  for (const { id, count } of later ?? []) {
    const known = LobbyRoomId.safeParse(id);
    if (known.success) event.rooms.push({ id: known.data, count });
  }
  return event;
}

export const ModerationAction = z.enum(["mute", "kick"]);
export type ModerationAction = z.infer<typeof ModerationAction>;

/** `POST /api/lobby/moderation`, admins only. */
export const ModerationInput = z.object({
  sub: z.string().min(1),
  action: ModerationAction,
  minutes: z
    .int()
    .min(1)
    .max(7 * 24 * 60),
  reason: z.string().trim().max(200).default(""),
});
export type ModerationInput = z.input<typeof ModerationInput>;

export const ModerationRecord = z.object({
  id: z.int(),
  sub: z.string(),
  name: z.string(),
  action: ModerationAction,
  until: z.iso.datetime(),
  reason: z.string(),
  by_sub: z.string(),
  created_at: z.iso.datetime(),
});
export type ModerationRecord = z.infer<typeof ModerationRecord>;

/** `GET /api/lobby/moderation`: mutes and kicks still running. */
export const ModerationList = z.array(ModerationRecord);
export type ModerationList = z.infer<typeof ModerationList>;

/** Where a person last was. The server restores it on their next join to that room. */
export const LobbyPlace = z.object({
  room: LobbyRoomId,
  later_room: z.string().optional(),
  x: coord,
  y: coord,
  facing: LobbyFacing,
});
export type LobbyPlace = z.infer<typeof LobbyPlace>;

/** `PUT /api/lobby/settings`. */
export const LobbySettings = z.object({
  /** Keep the lobby connection open on every Space page, not only on the lobby page. */
  stay_online: z.boolean(),
});
export type LobbySettings = z.infer<typeof LobbySettings>;

/** Look fields that pick from a list (the gated ones live in `lobby-unlocks.ts`). */
export const UNLOCK_FIELDS = [
  "color",
  "shape",
  "face",
  "outfit",
  "outfit_color",
  "hat",
  "glasses",
  "extra",
  "pet",
  "aura",
  "skin",
  "hair",
  "hair_color",
  "eye_color",
  "ears",
  "eyes",
  "brows",
  "nose",
  "mouth",
  "cheeks",
  "beard",
  "pants",
  "pants_color",
  "shoes",
  "shoes_color",
  "pet_coat",
  "pet_tint",
  "pet_extra",
  "pet_size",
  "chat_bubble",
  "arrival",
  "face_mask",
  "face_mask_color",
] as const satisfies readonly (keyof LobbyAvatar)[];
export type UnlockField = (typeof UNLOCK_FIELDS)[number];

/** One look value still shut for the viewer (see `lobby-unlocks.ts`). */
export const LockedPart = z.object({
  field: z.enum(UNLOCK_FIELDS),
  value: z.string(),
  /** The level that opens it, null when only a season or a badge does. */
  level: z.int().min(1).nullable(),
  /** Seasons that open it to everyone while they are on. */
  seasons: z.array(z.string()).default([]),
  /** An achievement that opens it, with its display name. */
  badge: z.object({ code: z.string(), name: z.string() }).nullable().default(null),
  /** The item pack that holds it (2.44). A pack part never opens by a level alone. */
  pack: z.enum(ITEM_PACK_KINDS).nullable().default(null),
  /** What the shop asks for it, null when it is not sold (2.46). */
  price: z.int().nonnegative().nullable().default(null),
  /** Every way in, in words with the person's progress (2.46). Empty from an older server. */
  requirement: z.string().default(""),
});
export type LockedPart = z.infer<typeof LockedPart>;

/** The viewer's Plaza level and what it leaves shut. */
export const AvatarUnlocks = z.object({
  level: z.int().min(1),
  /** Lifetime XP. */
  xp: z.int(),
  /** Lifetime XP the next level needs, null at the top. */
  next_level_xp: z.int().nullable(),
  locked: z.array(LockedPart),
  /** When the 2.48 rules were switched on, null before: levels they moved are not announced one by one. */
  rules_since: z.iso.datetime().nullish(),
});
export type AvatarUnlocks = z.infer<typeof AvatarUnlocks>;

/** `GET /api/lobby/me` */
export const LobbyMe = z.object({
  avatar: ShownAvatar,
  /** The person's Space profile picture if it can be drawn (checked against Space's own hosts), for the `photo` face. */
  photo_url: z.string().nullable(),
  /** The last saved place, when it is recent enough to restore. */
  last: LobbyPlace.nullable(),
  stay_online: z.boolean(),
  muted_until: z.iso.datetime().nullable(),
  kicked_until: z.iso.datetime().nullable(),
  /** The seasonal theme everyone sees (seasons.ts); null on an ordinary day. Missing from an older server reads as null. */
  season: LobbySeason.nullable().catch(null),
  /** Level and still-locked look parts. Missing from an older server: nothing is locked. */
  unlocks: AvatarUnlocks.optional(),
});
export type LobbyMe = z.infer<typeof LobbyMe>;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Characters as people count them: "👍🏽" and "é" (e plus a combining accent) are one each. */
export function graphemeCount(text: string): number {
  let count = 0;
  for (const _ of segmenter.segment(text)) count += 1;
  return count;
}

/** Up to two initials from a name: "Rina Wulandari" → "RW", "agus" → "A". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words.slice(0, 1);
  return letters.map((word) => String.fromCodePoint(word.codePointAt(0)!).toUpperCase()).join("") || "?";
}

/**
 * `GET /api/lobby/showcase/<sub>` since 2.48: also who it is about, so their things are drawn on them, and how each
 * thing was got. All optional: an older server sends the items alone.
 */
export const PersonShowcase = ShowcaseOf.extend({
  avatar: ShownAvatar.optional().catch(undefined),
  /** Their Space profile picture, or null for none. */
  picture: z.string().nullable().optional(),
  /**
   * By `<kind>:<ref>`: how they got it, in words, and when (ISO) where something stored says. `ways`: nothing says how,
   * so `how` lists the ways there are.
   */
  got: z
    .record(z.string(), z.object({ how: z.string().max(200), at: z.string().nullable(), ways: z.boolean().optional() }))
    .optional()
    .catch(undefined),
});
export type PersonShowcase = z.infer<typeof PersonShowcase>;
