import {
  FEEDS,
  WIDGETS,
  type HostWidgetKey,
  type LayoutTile,
  type StandbyLayout,
  type Surface,
  type TileFeed,
  type WidgetDef,
} from "@plaza/contracts";
import type { ReactNode } from "react";
import { hostBody, useHostWidgets } from "../host-widgets";
import { usePlazaLocation } from "../plaza-context";
import { asOfText } from "./lib";
import { SESSION_RENDERERS, type SessionWidgetKey } from "./plaza-widgets";
import { WidgetBoard, type BoardEditing } from "./widget-board";
import { RENDERERS, TileMessage, type LiveWidgetKey, type RendererProps } from "./widgets";
import "./standby.css";

type TileProps = {
  tile: LayoutTile;
  /** Feed entries by tile id. Null in a layout preview with no data. */
  feed: Record<string, TileFeed> | null;
  now: Date;
  surface: Surface;
};

/** One tile's content, from its widget's source: the screen, a server feed or the person's session. */
export function TileBody({ tile, feed, now, surface }: TileProps) {
  const { mode } = usePlazaLocation();
  const def: WidgetDef = WIDGETS[tile.widget];
  const hosted = useHostWidgets();
  if (def.source.kind === "host") {
    const host = hosted[tile.widget as HostWidgetKey];
    // A paired screen has no Space session to draw Space's features with.
    if (!host) return <TileMessage widget={tile.widget}>Shows when this display is open in Space.</TileMessage>;
    const compactTile = tile.w * tile.h === 1;
    return (
      <div className="sb-tile sb-plaza">
        {!compactTile && (
          <div className="sb-lbl sb-head">
            <span className="min-w-0 truncate">{host.label}</span>
            {host.actions && (
              <span className="flex shrink-0 items-center gap-2 normal-case" style={{ letterSpacing: "normal" }}>
                {host.actions}
              </span>
            )}
          </div>
        )}
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
          {hostBody(host, { w: tile.w, h: tile.h })}
        </div>
      </div>
    );
  }
  if (def.source.kind === "session") {
    if (mode === "device")
      return <TileMessage widget={tile.widget}>Open Standby signed in to Plaza to show this.</TileMessage>;
    const Session = SESSION_RENDERERS[tile.widget as SessionWidgetKey];
    return <Session w={tile.w} h={tile.h} surface={surface} />;
  }

  const options = def.options.safeParse(tile.options);
  if (!options.success) return <TileMessage widget={tile.widget}>Check this tile's settings.</TileMessage>;

  let data: unknown;
  let asOf: string | null = null;
  if (def.source.kind === "server") {
    const entry = feed?.[tile.id];
    if (!feed) return <TileMessage widget={tile.widget}>{def.description}</TileMessage>;
    if (!entry) return <TileMessage widget={tile.widget}>Loading…</TileMessage>;
    if (entry.status === "unavailable") return <TileMessage widget={tile.widget}>{entry.reason}</TileMessage>;
    const parsed = FEEDS[def.source.feed].safeParse(entry.data);
    if (!parsed.success) return <TileMessage widget={tile.widget}>Couldn't read this right now.</TileMessage>;
    data = parsed.data;
    if (entry.stale) asOf = entry.as_of;
  }

  const Renderer = RENDERERS[tile.widget as LiveWidgetKey] as (props: RendererProps<LiveWidgetKey>) => ReactNode;
  return (
    <>
      <Renderer
        options={options.data as never}
        data={data as never}
        now={now}
        w={tile.w}
        h={tile.h}
        surface={surface}
      />
      {asOf && <span className="sb-asof">as of {asOfText(asOf, now)}</span>}
    </>
  );
}

type BoardProps = {
  layout: StandbyLayout;
  feed: Record<string, TileFeed> | null;
  now: Date;
  night?: boolean;
  offset?: readonly [number, number];
  editing?: BoardEditing | null;
  chrome?: ReactNode;
};

/** The display: a fixed grid filling the screen. The same component draws the tablet, the editor's preview and the phone preview. */
export function Board({ layout, feed, now, night = false, offset = [0, 0], editing = null, chrome }: BoardProps) {
  const { cols, rows } = layout.grid;
  return (
    <div className={`sb-root sb-board${night ? " sb-night" : ""}${chrome ? " sb-has-chrome" : ""}`}>
      <div style={{ display: "contents", ["--u" as string]: "max(1cqw, 1.4cqh)" }}>{chrome}</div>
      <WidgetBoard
        tiles={layout.tiles}
        cols={cols}
        rows={rows}
        editing={editing}
        style={{ ["--u" as string]: `calc(4cqw / ${cols})`, transform: `translate(${offset[0]}px, ${offset[1]}px)` }}
        render={(tile) => (
          <TileBody key={JSON.stringify(tile.options)} tile={tile} feed={feed} now={now} surface="display" />
        )}
      />
    </div>
  );
}
