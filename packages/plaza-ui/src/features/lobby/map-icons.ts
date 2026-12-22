import {
  ArrowUpDown,
  Camera,
  Coffee,
  ConciergeBell,
  Dumbbell,
  Fish,
  Flag,
  Monitor,
  Music,
  Presentation,
  Tv,
  type LucideIcon,
} from "lucide-react";
import type { PoiKind } from "./map-model";

/** The icon of a kind of place, for the search list (the map itself draws pins, not icons). */
export const POI_ICON: Record<PoiKind, LucideIcon> = {
  computer: Monitor,
  tv: Tv,
  minigolf: Flag,
  reception: ConciergeBell,
  photo: Camera,
  lift: ArrowUpDown,
  meeting: Presentation,
  gym: Dumbbell,
  coffee: Coffee,
  piano: Music,
  aquarium: Fish,
};
