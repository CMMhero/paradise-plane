import { trimTrailingSlashes } from "@plaza/contracts";
import { PlazaRoot, type PlazaAppProps } from "../plaza-app";
import { StandbyScreen } from "./standby-screen";

/**
 * Standby alone, for a host route outside its own layout: Space mounts it at
 * `/:workspaceSlug/plaza/standby` next to, not inside, the splat route that holds PlazaApp, so
 * the screen fills the viewport with none of Space's chrome around it.
 */
export function PlazaStandby({ basePath, getToken, workspaceSlug, apiBase }: Omit<PlazaAppProps, "theme">) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: trimTrailingSlashes(basePath), workspaceSlug, mode: "app" }}
    >
      <div className="plaza-app text-primary">
        <StandbyScreen />
      </div>
    </PlazaRoot>
  );
}
