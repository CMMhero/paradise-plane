import { LOBBY_THEME_IDS, LOBBY_THEMES, PROFILE_BACKGROUNDS, type LobbyThemeId } from "@plaza/contracts";
import { Button } from "../../components/ui/button";
import { setLobbyTheme, useLobbyTheme } from "./lobby-theme";

const legendClass = "mb-1 text-12 font-medium text-secondary";
const tile =
  "relative flex h-auto min-w-0 flex-col items-stretch gap-1.5 p-1.5 text-left text-12 leading-tight aria-pressed:bg-accent-subtle aria-pressed:ring-2 aria-pressed:ring-accent-strong";

/** Whether the background that goes with a theme is open, and what opens it ("Level 4"). */
export type BackgroundStatus = (id: string) => { open: boolean; requirement: string } | undefined;

/**
 * The Plaza theme picker: how this browser shows the lobby. Saves at once (localStorage), changes
 * nothing anyone else sees, and names the profile background that matches each theme.
 */
export function ThemePicks({ background }: { background?: BackgroundStatus }) {
  const theme = useLobbyTheme();
  const info = LOBBY_THEMES[theme];
  const match = info.background ? PROFILE_BACKGROUNDS.find((def) => def.id === info.background) : undefined;
  const status = match ? background?.(match.id) : undefined;
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>Plaza theme</legend>
      <p className="text-12 text-secondary">Only you see it. Names, seats and things to use stay easy to read.</p>
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2"
        role="group"
        aria-label="Plaza theme"
      >
        {LOBBY_THEME_IDS.map((id: LobbyThemeId) => {
          const t = LOBBY_THEMES[id];
          return (
            <Button
              key={id}
              variant="outline"
              aria-pressed={theme === id}
              data-theme-id={id}
              className={tile}
              onClick={() => setLobbyTheme(id)}
            >
              <span
                aria-hidden
                className="block h-9 w-full rounded-md border border-subtle"
                style={{
                  background: `linear-gradient(180deg, ${t.swatch[0]} 0 45%, ${t.swatch[1]} 45% 80%, ${t.swatch[2]} 80%)`,
                }}
              />
              <span className="truncate font-medium">{t.name}</span>
            </Button>
          );
        })}
      </div>
      <p className="text-12 text-secondary" role="status">
        {info.blurb}
        {match &&
          (status
            ? status.open
              ? ` Matching profile background: ${match.name} (unlocked).`
              : ` Matching profile background: ${match.name} (${status.requirement}).`
            : ` Matching profile background: ${match.name}.`)}
      </p>
    </fieldset>
  );
}
