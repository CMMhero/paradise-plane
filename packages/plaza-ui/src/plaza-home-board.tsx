import { trimTrailingSlashes } from "@plaza/contracts";
import type { GetToken } from "./lib/api-client";
import { HomeBoardView } from "./pages/home/home-page";
import { PlazaRoot } from "./plaza-app";

export type PlazaHomeBoardProps = {
  /** Where the host mounts `PlazaApp`, as for `PlazaAppProps.basePath`; every Plaza link on the board goes there. */
  basePath: string;
  /** The same token getter the host gives `PlazaApp`. */
  getToken: GetToken;
  workspaceSlug: string;
  apiBase?: string;
  /** The enabled feature keys, as for `PlazaAppProps.features`. */
  features?: readonly string[];
};

/**
 * Your Plaza Home board for the host's own home page: the same widgets, layout and "Edit layout"
 * controls as Plaza's Home, without the greeting. It brings its own `PlazaRoot`, so it shares the
 * layout the "Pin to Home" buttons write. Mount it inside the host's router: widget links are
 * router links under `basePath`.
 */
export function PlazaHomeBoard({ basePath, getToken, workspaceSlug, apiBase, features }: PlazaHomeBoardProps) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: trimTrailingSlashes(basePath), workspaceSlug, mode: "app" }}
      features={features}
    >
      <div className="plaza-app text-primary">
        <HomeBoardView embedded />
      </div>
    </PlazaRoot>
  );
}
