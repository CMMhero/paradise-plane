import { trimTrailingSlashes } from "@plaza/contracts";
import { FocusNavMenu } from "./features/focus/focus-nav-menu";
import type { GetToken } from "./lib/api-client";
import { PlazaRoot } from "./plaza-app";

export type FocusNavButtonProps = {
  /** Where the host mounts `PlazaApp`, as for `PlazaAppProps.basePath`; "Open Focus" links into it. */
  basePath: string;
  workspaceSlug: string;
  /** The same token getter the host gives `PlazaApp`. */
  getToken: GetToken;
  apiBase?: string;
};

/**
 * The focus timer as an icon button for the host's app header, next to the radio. While a timer
 * runs it shows the countdown as a small chip; its popover starts, pauses, finishes or resets the
 * timer and switches presets. It brings its own `PlazaRoot`, so the host mounts it on its own,
 * but the timer cache and the heartbeat are shared with the Focus page inside `PlazaApp`, so the
 * two always agree and never send double heartbeats.
 */
export function FocusNavButton({ basePath, workspaceSlug, getToken, apiBase }: FocusNavButtonProps) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: trimTrailingSlashes(basePath), workspaceSlug, mode: "app" }}
    >
      <FocusNavMenu />
    </PlazaRoot>
  );
}
