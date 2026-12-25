import {
  AudioLines,
  Building2,
  CloudRain,
  Coffee,
  Flag,
  Globe,
  Headphones,
  MicVocal,
  Moon,
  MoonStar,
  Music4,
  Radio,
  TreePalm,
  type LucideIcon,
} from "lucide-react";

/** The emoji Plaza's own stations and presets came with, each as a line icon. */
const LINE_ICON: Readonly<Record<string, LucideIcon>> = {
  "🌴": TreePalm,
  "☕": Coffee,
  "🌧": CloudRain,
  "🌍": Globe,
  "🎷": AudioLines,
  "🎻": Music4,
  "🎤": MicVocal,
  "🌆": Building2,
  "🌙": Moon,
  "🌃": MoonStar,
  "🇮🇩": Flag,
  "🎧": Headphones,
};

/** A station's or preset's sign: a line icon, or the emoji an admin gave it themselves. */
export function StationSign({ emoji, className }: { emoji: string | null; className?: string }) {
  const Icon = emoji ? LINE_ICON[emoji.replace(/\uFE0F/g, "")] : Radio;
  return Icon ? <Icon className={className} /> : emoji;
}
