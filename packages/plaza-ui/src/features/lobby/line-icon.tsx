import type { LobbyRoomDef } from "@plaza/contracts";
import {
  AlarmClock, Apple, Archive, ArrowUpDown, Backpack, BicepsFlexed, BookOpen, BookText, Box, Boxes, Bubbles, Building2,
  Camera, Car, Cat, Cctv, CircleDot, Clapperboard, Clock, Coffee, Compass, ConciergeBell, Cookie, CupSoda, Dices, Dog,
  DoorOpen, Droplets, Dumbbell, Eye, Fingerprint, Fish, Flag, Flower2, Footprints, Forklift, Gamepad2, Gift, Globe,
  GlassWater, GraduationCap, Hand, HandHeart, Handshake, Heater, House, Image, Keyboard, Laptop, Leaf, Library, Lightbulb,
  Map as MapIcon, Megaphone, MessageCircle, Mic, Milk, Monitor, MoonStar, Music, Package, PackageOpen, PaintbrushVertical,
  Paperclip, PawPrint, PenLine, Phone, Piano, Pin, Plane, PlugZap, Presentation, Radio, Recycle, Rocket, ScrollText,
  Server, Shirt, ShoppingBag, Smile, Snowflake, Sofa, Soup, Sparkles, StickyNote, Target, Timer, Toilet, TrainFront,
  Trees, Trophy, Truck, Tv, Umbrella, Users, Utensils, WalletCards, Warehouse, Wind, Wrench,
  type LucideIcon,
} from "lucide-react"; // prettier-ignore
import { cn } from "../../lib/utils";

/**
 * The lobby's line icons for places and things. The contracts still name each of them with an emoji, which older
 * browsers show; here that emoji only says which icon to draw. Emoji themselves stay where people send them (emotes,
 * chat, reactions) and in what comes from Space.
 */
const ICONS: Readonly<Record<string, LucideIcon>> = {
  // Rooms.
  "🛎": ConciergeBell, "🛋": Sofa, "📚": Library, "☕": Coffee, "🫖": Utensils, "😴": MoonStar, "🌳": Trees, "🖥": Monitor,
  "🎓": GraduationCap, "🏭": Warehouse, "🚚": Truck, "🏋": Dumbbell, "🤝": Handshake, "🗄": Archive, "🗃": Archive, "🕌": MoonStar,
  "🚹": Toilet, "🚺": Toilet, "🚻": Toilet, "🧊": Box, "🚪": DoorOpen, "🏃": Footprints,
  // Seats and people.
  "🪑": Sofa, "🛏": MoonStar, "🧍": Footprints, "🐾": PawPrint, "👋": Hand, "🎒": Backpack, "🚂": TrainFront, "👣": Footprints,
  "💬": MessageCircle, "👀": Eye, "🫆": Fingerprint, "🤚": Hand, "🙂": Smile, "👥": Users,
  // Work.
  "💻": Laptop, "⌨": Keyboard, "📌": Pin, "📝": PenLine, "🗒": StickyNote, "📇": BookText, "📜": ScrollText, "🖇": Paperclip,
  "📣": Megaphone, "📽": Presentation, "🎙": Mic, "🖍": PaintbrushVertical, "📡": Radio, "🌐": Globe, "🗺": MapIcon, "🌍": Globe,
  "☎": Phone, "📞": Phone, "📮": PackageOpen, "💡": Lightbulb, "🏗": Boxes, "📦": Package, "🧱": Boxes, "🔧": Wrench, "🧰": Wrench,
  "🔌": PlugZap, "⚡": PlugZap, "🚗": Car, "🚙": Car, "🧽": Bubbles, "🤖": Recycle, "🧹": Recycle, "🏠": House, "🏢": Building2, "🛗": ArrowUpDown,
  "📹": Cctv, "🕒": Clock, "🕔": AlarmClock, "🕰": Clock, "🍅": Timer, "🎯": Target, "🗳": Archive,
  // Food and drink.
  "🥤": CupSoda, "🧋": CupSoda, "🥛": Milk, "💧": GlassWater, "🚰": GlassWater, "♨": Heater, "❄": Snowflake, "🍜": Soup, "🍱": Utensils,
  "🍫": Cookie, "🍎": Apple, "🍿": Clapperboard, "🍵": Coffee, "🫗": GlassWater,
  // Play.
  "🕹": Gamepad2, "🎮": Gamepad2, "👾": Gamepad2, "🏓": CircleDot, "⛳": Flag, "🎳": CircleDot, "🎲": Dices, "💪": BicepsFlexed, "🎹": Piano,
  "🎶": Music, "🎵": Music, "📻": Radio, "📺": Tv, "📸": Camera, "🖼": Image, "🐟": Fish, "🐠": Fish, "🐡": Fish, "🦐": Fish, "🐌": Fish,
  "🐈": Cat, "🐱": Cat, "😺": Cat, "🐕": Dog, "🐶": Dog, "🐦": Leaf, "🌼": Flower2, "🪴": Flower2, "🌿": Leaf, "🌱": Leaf,
  "✈": Plane, "🛫": Plane, "🌬": Wind, "🧭": Compass, "🚀": Rocket, "✨": Sparkles, "🏆": Trophy, "🃏": WalletCards, "🎁": Gift,
  "🧢": Shirt, "🪞": Shirt, "👟": Footprints, "🛍": ShoppingBag, "📕": BookOpen, "📖": BookOpen, "🚜": Forklift, "🫶": HandHeart, "🌊": Droplets,
  "🖨": Server, "⛱": Umbrella,
}; // prettier-ignore

/** The icon a contracts emoji stands for; a hand for one with none of its own. */
export const lineIcon = (emoji: string): LucideIcon => ICONS[emoji.replace(/️/g, "")] ?? Hand;
/** Whether an emoji has its own icon (tests). */
export const hasLineIcon = (emoji: string): boolean => ICONS[emoji.replace(/️/g, "")] !== undefined;

/** A thing or a place as a line icon, `size` CSS pixels, or by class. */
export function LineIcon({ emoji, size, className }: { emoji: string; size?: number; className?: string }) {
  const Icon = lineIcon(emoji);
  return (
    <Icon aria-hidden className={cn("shrink-0", className)} style={size ? { width: size, height: size } : undefined} />
  );
}

/** A room as a line icon. */
export const RoomIcon = ({ room, className }: { room: Pick<LobbyRoomDef, "emoji">; className?: string }) => (
  <LineIcon emoji={room.emoji} className={className} />
);
