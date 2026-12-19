import type { HostWidgetKey } from "@plaza/contracts";
import { createContext, useContext, type ReactNode } from "react";

/** A tile's size in grid cells, for a host body that draws a compact variant in small tiles. */
export type HostTileSize = { w: number; h: number };

/**
 * One of the host's widgets: the tile draws `label` (in the host's language) and `actions` in the
 * header every tile has, and `body` below it, scrolling. `icon` marks it in the widget catalog.
 */
export type HostWidget = {
  label: string;
  icon?: ReactNode;
  actions?: ReactNode;
  body: ReactNode | ((size: HostTileSize) => ReactNode);
};

/** The host's own features, rendered by the host. A host widget with no entry is not offered. */
export type HostWidgets = Partial<Record<HostWidgetKey, HostWidget>>;

const HostWidgetsContext = createContext<HostWidgets>({});
export const HostWidgetsProvider = HostWidgetsContext.Provider;

export const useHostWidgets = () => useContext(HostWidgetsContext);

export const hostBody = (widget: HostWidget, size: HostTileSize): ReactNode =>
  typeof widget.body === "function" ? widget.body(size) : widget.body;
