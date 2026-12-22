import { trimTrailingSlashes, type HostWidgetKey } from "@plaza/contracts";
import { HostWidgetsProvider, type HostWidgets } from "./host-widgets";
import type { GetToken } from "./lib/api-client";
import { HomeBoardView, type HomeBoardViewProps } from "./pages/home/home-board";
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
  /**
   * The host's own home widgets, keyed `host:<key>`, each with its translated label, header
   * actions and body. A host widget left out is not drawn and not offered.
   */
  hostWidgets?: HostWidgets;
  /** The host widgets the person has switched on, top to bottom: the top of the default Home. */
  hostEnabled?: readonly HostWidgetKey[];
} & Pick<HomeBoardViewProps, "fallback" | "customizing" | "onCustomizingChange" | "hideWrapped">;

/**
 * The home page's one widget grid for the host (Space): the host's own widgets and Plaza's in one
 * editable bento board, the same layout the "Pin to Home" buttons write. It brings its own
 * `PlazaRoot`. Mount it inside the host's router: widget links are router links under `basePath`.
 */
export function PlazaHomeBoard({
  basePath,
  getToken,
  workspaceSlug,
  apiBase,
  features,
  hostWidgets = {},
  hostEnabled,
  fallback,
  customizing,
  onCustomizingChange,
  hideWrapped,
}: PlazaHomeBoardProps) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: trimTrailingSlashes(basePath), workspaceSlug, mode: "app" }}
      features={features}
    >
      <HostWidgetsProvider value={hostWidgets}>
        <div className="plaza-app text-primary">
          <HomeBoardView
            hostEnabled={hostEnabled}
            fallback={fallback}
            customizing={customizing}
            onCustomizingChange={onCustomizingChange}
            hideWrapped={hideWrapped}
          />
        </div>
      </HostWidgetsProvider>
    </PlazaRoot>
  );
}
