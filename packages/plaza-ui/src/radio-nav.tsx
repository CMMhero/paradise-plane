import { trimTrailingSlashes } from "@plaza/contracts";
import { RadioNavMenu } from "./features/radio/radio-nav-menu";
import type { GetToken } from "./lib/api-client";
import { PlazaRoot } from "./plaza-app";

export type RadioNavButtonProps = {
  /** Where the host mounts `PlazaApp`, as for `PlazaAppProps.basePath`; the popover links into it. */
  basePath: string;
  workspaceSlug: string;
  /** The same token getter the host gives `PlazaApp`. */
  getToken: GetToken;
  apiBase?: string;
};

/**
 * The radio as an icon button for the host's app header, next to its inbox and search buttons.
 * It brings its own `PlazaRoot`, so the host mounts it on its own. It plays through the same
 * player as the Radio page inside `PlazaApp`, so there is only ever one stream, and the music
 * keeps playing across routes as long as the header stays mounted.
 */
export function RadioNavButton({ basePath, workspaceSlug, getToken, apiBase }: RadioNavButtonProps) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: trimTrailingSlashes(basePath), workspaceSlug, mode: "app" }}
    >
      <RadioNavMenu />
    </PlazaRoot>
  );
}
