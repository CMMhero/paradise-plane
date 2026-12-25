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
  Store,
  Toilet,
  Tv,
  type LucideIcon,
} from "lucide-react";
import type { PoiKind } from "./map-model";

/** The icon of a kind of place, in the search list. */
export const POI_ICON: Record<PoiKind, LucideIcon> = {
  computer: Monitor,
  tv: Tv,
  minigolf: Flag,
  reception: ConciergeBell,
  shop: Store,
  photo: Camera,
  lift: ArrowUpDown,
  meeting: Presentation,
  gym: Dumbbell,
  coffee: Coffee,
  piano: Music,
  aquarium: Fish,
  restroom: Toilet,
};
