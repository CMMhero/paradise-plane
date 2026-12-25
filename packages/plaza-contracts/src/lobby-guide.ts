import { z } from "zod";
import type { LobbyRoomId } from "./lobby.ts";

/**
 * Pipo's tour (2.48): what the lobby offers, a line for each place. The guide (plaza-ui `guide-panel.tsx`)
 * groups them by floor, takes a name from the object itself unless one is given here, and walks you to the
 * object's stand spot. A place you have used gets a tick; the server decides that (`modules/quests`).
 *
 * **To add a place** (a new room, a new thing): one line in `GUIDE_PLACES` with the room and object ids. Tests
 * check that both exist and that the way there is open.
 */
export type GuidePlace = {
  /** Never rename one: the server lists more proofs of use by it. */
  id: string;
  room: LobbyRoomId;
  /** The object to walk to, and to use for the tick. */
  object: string;
  /** Others of the room that count as the same place. */
  also?: readonly string[];
  /** When the object's own label does not say it. */
  name?: string;
  emoji: string;
  /** What you can do there: one plain sentence. */
  does: string;
};

/** Things with no place of their own: they open where you stand. */
export type GuideThing = {
  id: string;
  name: string;
  emoji: string;
  does: string;
  open: "chat" | "look" | "shop" | "map";
};

const place = (
  room: LobbyRoomId,
  id: string,
  emoji: string,
  object: string,
  does: string,
  rest: Pick<GuidePlace, "name" | "also"> = {},
): GuidePlace => ({ id, room, object, emoji, does, ...rest });

export const GUIDE_PLACES: readonly GuidePlace[] = [
  place("hallway", "reception", "🛎️", "reception", "Ask where a room is, and go straight there.", {
    also: ["directory"],
  }),
  place("hallway", "shop-counter", "🛍️", "cashier", "Buy looks, gadgets and packs from the cashier.", { name: "Shop" }),
  place("hallway", "phone", "☎️", "phone", "Ring a colleague at another desk phone."),
  place("hallway", "news", "📌", "notices", "Read the announcements, and what is new in Space.", {
    also: ["whats-new"],
  }),
  place("hallway", "drinks", "🥤", "drinks", "Get a drink from the machine and carry it around."),
  place("hallway", "wardrobe", "🪞", "mirror", "Change your clothes and shoes on the spot.", { also: ["shoerack"] }),
  place("warehouse", "stock", "🖥️", "terminal", "Search the real stock by size, material or code.", {
    name: "Live Stock terminal",
  }),
  place("warehouse", "racks", "🏗️", "rack-pipes", "Step up to a rack to see what is on it.", {
    name: "Stock racks",
    also: ["rack-flanges", "rack-elbows", "rack-fittings", "rack-valves", "rack-gaskets"],
  }),
  place("garage", "garage", "🚗", "carwash", "Wash a car, raise it on the lift or plug it in.", {
    name: "Car wash and lift",
    also: ["carlift", "charger"],
  }),
  place("archive", "archive", "🗄️", "index", "Search the archive, and crank the shelves apart.", {
    also: ["compactor"],
  }),
  place("restroom-men", "restroom-men", "🚹", "sink-2", "Wash your hands. Nobody outside sees you in there.", {
    name: "Men's restroom",
  }),
  place("restroom-women", "restroom-women", "🚺", "sink-2", "Wash your hands. Nobody outside sees you in there.", {
    name: "Women's restroom",
  }),
  place("office", "work", "💻", "console", "See your work items and make a new one.", {
    name: "Computers with your work",
  }),
  place("office", "goto", "🧭", "gokiosk", "Open any page you have in Plaza and Space. There is one by most lifts.", {
    name: "Go to screens",
  }),
  place("office", "radio", "📻", "radio", "Pick a station and listen while you work."),
  place("meeting", "share", "📽️", "screen", "Show your screen in a meeting. Valve and Pipe are next door.", {
    name: "Screen share",
    also: ["podium", "share-1", "share-2"],
  }),
  place("training", "stickies", "🗒️", "whiteboard", "Write yourself a note. It is one of your Space stickies.", {
    name: "Stickies",
    also: ["projector"],
  }),
  place("training", "drawing", "🖍️", "doodle", "Draw on the board together with everyone in the room."),
  place("library", "focus", "📚", "laptop-1", "Sit down and start a focus timer, or use a laptop.", {
    name: "Focus desks",
    also: ["laptop-2", "laptop-3"],
  }),
  place("cafe", "cafe", "☕", "coffee", "Pick a coffee, wait for the cup and take it with you."),
  place("pantry", "pantry", "🍎", "espresso", "Espresso, water, snacks and a microwave for lunch.", {
    name: "Pantry",
    also: ["coffee", "filter", "vending", "microwave", "fridge"],
  }),
  place("lounge", "photos", "📸", "photobooth", "Take a picture, alone or with others."),
  place("lounge", "arcade", "🕹️", "arcade", "Play the cabinet, or today's games. There are new ones every day.", {
    name: "Arcade and daily games",
  }),
  place("lounge", "tv", "📺", "tv", "Put a video on and watch it in step with the room.", {
    name: "Watch-together TV",
  }),
  place("lounge", "jukebox", "🎶", "jukebox", "Choose what plays on the radio."),
  place("lounge", "collection", "🃏", "albumshelf", "Look through your cards, looks and badges."),
  place("lounge", "packs", "🎁", "packbox", "Open your packs."),
  place("lounge", "inventory", "🎒", "cabinet", "Take out a gadget and carry it with you."),
  place("lounge", "showcase", "✨", "vitrine", "See the rarest things you own, all in one case."),
  place("gym", "gym", "🏋️", "treadmill", "Run, lift, row or stretch. Every machine works.", {
    name: "Gym machines",
    also: [
      "bike-1",
      "crosstrainer",
      "rower",
      "benchpress",
      "squat",
      "pullup",
      "punchbag",
      "kettlebell",
      "dumbbells",
      "yoga",
    ],
  }),
  place("musholla", "musholla", "🕌", "prayertimes", "Read the prayer times, take wudhu, and sit quietly."),
  place("garden", "garden", "🌿", "pondfeed", "Feed the fish, water the herbs, drink at the fountain.", {
    name: "Garden and pond",
    also: ["fountain", "feeder", "planter"],
  }),
  place("garden", "golf", "⛳", "minigolf", "Play a round of mini golf on the roof.", { also: ["golf-card"] }),
];

export const GUIDE_THINGS: readonly GuideThing[] = [
  {
    id: "chat",
    name: "Chat and mentions",
    emoji: "💬",
    does: "Talk to the room. Write @ and a name to call someone.",
    open: "chat",
  },
  { id: "look", name: "Your look", emoji: "🧢", does: "Change your face, clothes, pet and chat bubble.", open: "look" },
  { id: "shop", name: "Shop", emoji: "🛍️", does: "Spend the coins you earn on looks and gadgets.", open: "shop" },
  { id: "map", name: "Map", emoji: "🗺️", does: "See every room and who is in it.", open: "map" },
];

/** How the server writes down that something was used: the room and the object. */
export const usedKey = (room: string, object: string): string => `${room}/${object}`;
/** The keys of a place: any of them used ticks it. */
export const placeKeys = (p: Pick<GuidePlace, "room" | "object" | "also">): string[] =>
  [p.object, ...(p.also ?? [])].map((object) => usedKey(p.room, object));

/** Your answer to "Shall I show you around?", asked once. */
export const GuideAnswer = z.object({ answer: z.enum(["yes", "no"]) });
export type GuideAnswer = z.infer<typeof GuideAnswer>;
