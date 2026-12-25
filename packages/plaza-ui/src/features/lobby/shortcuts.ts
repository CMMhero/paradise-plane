/**
 * Every keyboard shortcut of the lobby, in one table. The key handler, the hint badges on the
 * HUD buttons, their tooltips and the cheat sheet (opened with `?`; it has no button) all read it,
 * so a key is defined once. / opens the chat with a command started. T, G and P open the one chat panel on its Chat, Messages or People
 * tab; M and R open the rooms and the map.
 *
 * Walking uses W A S D and the arrow keys, and the number keys play your favourite emotes, so no
 * shortcut takes those (Apps is Shift+A because A walks left). Shortcuts never fire while you
 * type in a field, or with Ctrl, Alt or Meta held.
 */

export type ShortcutId =
  | "chat"
  | "command"
  | "interact"
  | "cycle"
  | "rest"
  | "people"
  | "messages"
  | "map"
  | "apps"
  | "look"
  | "showcase"
  | "you"
  | "collection"
  | "packs"
  | "inventory"
  | "emotes"
  | "fullscreen"
  | "hallway"
  | "help"
  | "zoomIn"
  | "zoomOut"
  | "zoomReset"
  | "recenter"
  | "cinema"
  | "picture"
  | "clip"
  | "watchPrev"
  | "watchNext"
  | "close";

export type Shortcut = {
  id: ShortcutId;
  /** `KeyboardEvent.key`, lower case for letters. */
  key: string;
  shift: boolean;
  /** Matched by the character alone, whatever Shift does on the layout (`?`, `+`). */
  anyShift?: boolean;
  /** Other `KeyboardEvent.key` values for the same shortcut, such as `=` (the unshifted `+` key). */
  also?: readonly string[];
  /** How the key is shown: on badges, in tooltips and in the cheat sheet. */
  label: string;
  /** What it does, for the cheat sheet. */
  action: string;
};

export const SHORTCUTS: readonly Shortcut[] = [
  { id: "chat", key: "t", shift: false, label: "T", action: "Chat (in the chat panel)" },
  // "/" is no other shortcut's key: "?" (Shift+/ on most layouts) is the cheat sheet and keeps it.
  // anyShift: on layouts where "/" needs Shift (Shift+7 on German) it still types a command.
  {
    id: "command",
    key: "/",
    shift: false,
    anyShift: true,
    label: "/",
    action: "Type a command (opens the chat with / in it)",
  },
  {
    id: "interact",
    key: "e",
    shift: false,
    label: "E",
    action:
      "Use what the mouse points at, else the item in your hand, else the nearest thing. Hold it to keep going (toys, gym machines)",
  },
  {
    id: "cycle",
    key: "tab",
    shift: false,
    anyShift: true,
    label: "Tab",
    action: "Pick another thing in reach for E (Shift+Tab goes back)",
  },
  { id: "rest", key: "z", shift: false, label: "Z", action: "Lie down on the nearest bed or hammock, or wake up" },
  { id: "people", key: "p", shift: false, label: "P", action: "People online (in the chat panel)" },
  { id: "messages", key: "g", shift: false, label: "G", action: "Messages (in the chat panel)" },
  {
    id: "map",
    key: "m",
    shift: false,
    also: ["r"],
    label: "M",
    action: "Rooms and map: go to a room, or walk there",
  },
  { id: "apps", key: "a", shift: true, label: "⇧A", action: "Apps" },
  { id: "you", key: "y", shift: false, label: "Y", action: "Your card: inventory, look, showcase and profile" },
  { id: "look", key: "l", shift: false, label: "L", action: "Your look" },
  { id: "showcase", key: "v", shift: false, label: "V", action: "Showcase: see your rarest finds beside your figure" },
  // Not B: the Konami code ends in B A, and B would open the panel halfway through it.
  { id: "collection", key: "k", shift: false, label: "K", action: "Collection: your cards, items and achievements" },
  { id: "packs", key: "o", shift: false, label: "O", action: "Open your waiting packs" },
  { id: "inventory", key: "i", shift: false, label: "I", action: "Inventory: carry, use and show off your items" },
  {
    id: "emotes",
    key: "x",
    shift: false,
    label: "X",
    action: "Emotes. Hold it for the wheel: move the mouse, let go to play",
  },
  { id: "fullscreen", key: "f", shift: false, label: "F", action: "Full screen" },
  { id: "hallway", key: "h", shift: false, label: "H", action: "Back to the Lobby" },
  { id: "help", key: "?", shift: true, anyShift: true, label: "?", action: "Show these shortcuts" },
  { id: "zoomIn", key: "+", shift: false, anyShift: true, also: ["="], label: "+", action: "Zoom in" },
  { id: "zoomOut", key: "-", shift: false, anyShift: true, also: ["_"], label: "−", action: "Zoom out" },
  { id: "zoomReset", key: "0", shift: false, label: "0", action: "Reset the zoom" },
  { id: "recenter", key: "c", shift: false, label: "C", action: "Bring the view back to you after dragging the room" },
  { id: "cinema", key: "c", shift: true, label: "⇧C", action: "Cinematic mode: hide everything over the room" },
  { id: "picture", key: "p", shift: true, label: "⇧P", action: "Take a picture (in cinematic mode)" },
  { id: "clip", key: "r", shift: true, label: "⇧R", action: "Record a clip, or stop (in cinematic mode)" },
  { id: "watchPrev", key: "[", shift: false, anyShift: true, label: "[", action: "Camera on the previous person here" },
  { id: "watchNext", key: "]", shift: false, anyShift: true, label: "]", action: "Camera on the next person here" },
  {
    id: "close",
    key: "escape",
    shift: false,
    label: "Esc",
    action: "Close the open panel, then leave cinematic mode, bring the camera back, leave full screen",
  },
];

/** Walking keys, as `KeyboardEvent.key` (letters lower case), and the direction each walks. */
export const WALK_KEYS: Readonly<Record<string, { x: number; y: number }>> = {
  arrowleft: { x: -1, y: 0 },
  a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  d: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
  s: { x: 0, y: 1 },
};

/** Number keys 1 to 9 play favourite emote 1 to 9. */
export const EMOTE_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export const shortcut = (id: ShortcutId): Shortcut => SHORTCUTS.find((entry) => entry.id === id)!;

/** "Chat (T)", for a tooltip. */
export const withKey = (text: string, id: ShortcutId) => `${text} (${shortcut(id).label})`;

type KeyLike = Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey"> & {
  target: EventTarget | null;
};

/** Typing somewhere: an input, a text area, a select or editable content. */
export function isTyping(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== "function") return false;
  const element = target as HTMLElement;
  if (element.isContentEditable) return true;
  return element.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']") !== null;
}

/** What a key press means in the lobby: a shortcut, a walking key, an emote slot, or nothing. */
export type KeyMeaning =
  | { kind: "shortcut"; id: ShortcutId }
  | { kind: "walk"; key: string }
  | { kind: "emote"; slot: number }
  | null;

export function meaningOf(event: KeyLike): KeyMeaning {
  if (event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key.toLowerCase();
  // "?" is Shift+/ and "+" is Shift+= on most layouts: those match by the character alone.
  const hit = SHORTCUTS.find(
    (entry) =>
      (entry.key === key || entry.also?.includes(key) === true) && (entry.anyShift || entry.shift === event.shiftKey),
  );
  if (hit) return { kind: "shortcut", id: hit.id };
  if (WALK_KEYS[key]) return { kind: "walk", key };
  const slot = (EMOTE_KEYS as readonly string[]).indexOf(event.key);
  if (slot >= 0 && !event.shiftKey) return { kind: "emote", slot };
  return null;
}

const bound = new Map<ShortcutId, () => void>();

/**
 * Lets a feature outside the lobby page take a shortcut the page leaves free, such as Messages
 * (M). Returns the function that gives it back. The page's own actions win over bound ones.
 */
export function bindShortcut(id: ShortcutId, action: () => void): () => void {
  bound.set(id, action);
  return () => {
    if (bound.get(id) === action) bound.delete(id);
  };
}

export const boundShortcut = (id: ShortcutId) => bound.get(id) ?? null;
