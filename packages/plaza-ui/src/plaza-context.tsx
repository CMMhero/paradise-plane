import { trimTrailingSlashes } from "@plaza/contracts";
import { createContext, useContext } from "react";

/**
 * Where Plaza is mounted. `basePath` is the URL path of the `PlazaApp` mount, such as
 * `/paradise/plaza` in Space; page links are built from it. `serverBase` is where the Plaza
 * server lives (`/plaza`): the paired-screen page and its manifest are there. `mode` is `device`
 * only on that standalone paired-screen page.
 */
export type PlazaLocation = { basePath: string; serverBase: string; workspaceSlug: string; mode: "app" | "device" };

const PlazaLocationContext = createContext<PlazaLocation>({
  basePath: "",
  serverBase: "/plaza",
  workspaceSlug: "",
  mode: "app",
});
export const PlazaLocationProvider = PlazaLocationContext.Provider;

/**
 * The `features` prop the host gave PlazaApp: the enabled keys, or `null` when it gave none (all on).
 * The server's own answer (`/me`) narrows it further; see `useFeatures`.
 */
export const PlazaFeaturesContext = createContext<readonly string[] | null>(null);

export function usePlazaLocation() {
  const location = useContext(PlazaLocationContext);
  return {
    ...location,
    /** The host's home page, where Plaza's widgets live: Space's workspace home. */
    home: `/${location.workspaceSlug}/`,
    /** A Plaza page path (`/games`) as a full path under the mount. */
    href: (path: string) => `${location.basePath}${path === "/" ? "/" : path}`,
    /** The standalone paired-screen page, for screens that pair as shared boards. */
    devicePage: `${location.serverBase}/standby/device`,
  };
}

/** `/plaza/api` → `/plaza`: the server base the API sits under. */
export const serverBaseOf = (apiBase: string) => trimTrailingSlashes(apiBase).replace(/\/api$/, "");
