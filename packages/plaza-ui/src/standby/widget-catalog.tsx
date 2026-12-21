import { catalogFor, isHostWidget, WIDGETS, type Surface, type WidgetDef, type WidgetKey } from "@plaza/contracts";
import {
  Award,
  Building2,
  CalendarDays,
  CircleAlert,
  CloudSun,
  Columns3,
  Database,
  Flame,
  Gamepad2,
  Gift,
  Gauge,
  History,
  Hourglass,
  Inbox,
  Link2,
  ListChecks,
  ListTodo,
  Medal,
  Megaphone,
  Radio,
  RefreshCcw,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Target,
  Timer,
  TimerReset,
  Trophy,
  UsersRound,
  Clock,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { useFeatures } from "../hooks/use-features";
import { useHostWidgets } from "../host-widgets";

/** One icon per widget, for the catalog. A host widget may bring its own instead. */
export const WIDGET_ICONS: Record<WidgetKey, LucideIcon> = {
  clock: Clock,
  logo: Building2,
  tasks: ListChecks,
  calendar: CalendarDays,
  weather: CloudSun,
  timer: TimerReset,
  countdown: Hourglass,
  announcements: Megaphone,
  radio: Radio,
  stats: Gauge,
  kpi: Target,
  kanban: Columns3,
  focus: Timer,
  streak: Flame,
  xp: Trophy,
  leaderboard: Medal,
  badges: Award,
  games: Gamepad2,
  daily_pack: Gift,
  sap: Database,
  lobby: UsersRound,
  "host:needs_attention": CircleAlert,
  "host:quick_links": Link2,
  "host:recents": History,
  "host:my_stickies": StickyNote,
  "host:announcements": Megaphone,
  "host:changelog": Sparkles,
  "host:my_work": ListTodo,
  "host:inbox": Inbox,
  "host:favorites": Star,
  "host:cycles": RefreshCcw,
};

export type CatalogItem = { key: WidgetKey; label: string; description: string; icon: ReactNode };
export type CatalogGroup = { title: "Space" | "Plaza"; items: CatalogItem[] };

/**
 * The widgets a surface offers this person, as two groups: Space's own features (only those the
 * host draws, so none on a paired screen) and Plaza's (minus switched-off features). `allow`
 * narrows further, such as room-safe widgets for a room board.
 */
export function useWidgetCatalog(
  surface: Surface,
  allow: (def: WidgetDef, key: WidgetKey) => boolean = () => true,
): { groups: CatalogGroup[]; labelOf: (key: WidgetKey) => string } {
  const features = useFeatures();
  const hosted = useHostWidgets();
  const labelOf = (key: WidgetKey) => (isHostWidget(key) ? hosted[key]?.label : undefined) ?? WIDGETS[key].name;
  const item = (key: WidgetKey): CatalogItem => {
    const Icon = WIDGET_ICONS[key];
    const own = isHostWidget(key) ? hosted[key]?.icon : undefined;
    return {
      key,
      label: labelOf(key),
      description: WIDGETS[key].description,
      icon: own ?? <Icon className="size-4" aria-hidden />,
    };
  };
  const keys = catalogFor(surface, features.isOn).filter(
    (key) => (!isHostWidget(key) || hosted[key] !== undefined) && allow(WIDGETS[key], key),
  );
  const groups: CatalogGroup[] = [
    { title: "Space", items: keys.filter(isHostWidget).map(item) },
    { title: "Plaza", items: keys.filter((key) => !isHostWidget(key)).map(item) },
  ];
  return { groups: groups.filter((group) => group.items.length > 0), labelOf };
}

/** A search box over grouped widgets; `row` draws each one. Searches the name and the description. */
export function CatalogList({
  groups,
  row,
  order,
}: {
  groups: readonly CatalogGroup[];
  row: (item: CatalogItem) => ReactNode;
  /** Sorts each group, such as widgets on the board first. */
  order?: (a: CatalogItem, b: CatalogItem) => number;
}) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (item: CatalogItem) =>
    words.every((word) => `${item.label} ${item.description}`.toLowerCase().includes(word));
  const shown = groups
    .map((group) => {
      const items = group.items.filter(matches);
      return { ...group, items: order ? [...items].sort(order) : items };
    })
    .filter((group) => group.items.length > 0);
  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <Label className="gap-2 rounded-md bg-layer-2 px-2">
        <Search className="size-4 shrink-0 text-tertiary" aria-hidden />
        <Input
          type="search"
          className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
          placeholder="Search widgets"
          aria-label="Search widgets"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </Label>
      {shown.length === 0 && <p className="text-14 text-secondary">No widget matches.</p>}
      {shown.map((group) => (
        <section key={group.title} aria-label={group.title} className="flex flex-col gap-2">
          <h3 className="text-12 font-semibold tracking-wide text-tertiary uppercase">{group.title}</h3>
          <ul className="flex flex-col gap-2" aria-label="Widgets">
            {group.items.map((item) => (
              <li key={item.key}>{row(item)}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
