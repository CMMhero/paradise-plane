import { useCurrentSeason } from "./use-season";

/**
 * A thin seasonal accent for pages outside the lobby (Home, Display): the season's emoji and name
 * on a strip in its colour. Renders nothing on an ordinary day or while loading.
 */
export function SeasonRibbon() {
  const season = useCurrentSeason().data;
  if (!season) return null;
  return (
    <p
      className="flex items-center gap-2 rounded-lg border-l-4 bg-layer-1 px-3 py-1.5 text-13"
      style={{ borderLeftColor: season.accent }}
    >
      <span aria-hidden>{season.emoji}</span>
      <span className="font-medium">{season.name}</span>
      <span className="truncate text-secondary">{season.greeting}</span>
    </p>
  );
}
