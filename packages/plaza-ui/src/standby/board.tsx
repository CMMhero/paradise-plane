import { FEEDS, WIDGETS, type LayoutTile, type StandbyLayout, type TileFeed, type WidgetDef } from "@plaza/contracts";
import type { ReactNode } from "react";
import { asOfText } from "./lib";
import { ComingSoon, RENDERERS, TileMessage, type LiveWidgetKey, type RendererProps } from "./widgets";
import "./standby.css";

type BoardProps = {
  layout: StandbyLayout;
  /** Feed entries by tile id. Absent in a layout preview. */
  feed: Record<string, TileFeed> | null;
  now: Date;
  night?: boolean;
  offset?: readonly [number, number];
  editing?: { selected: string | null; onTile: (id: string) => void; onEmpty: (x: number, y: number) => void };
  chrome?: ReactNode;
};

function TileBody({ tile, feed, now }: { tile: LayoutTile; feed: BoardProps["feed"]; now: Date }) {
  const def: WidgetDef = WIDGETS[tile.widget];
  if (def.source.kind === "coming_soon") return <ComingSoon widget={tile.widget} />;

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
      <Renderer options={options.data as never} data={data as never} now={now} w={tile.w} h={tile.h} />
      {asOf && <span className="sb-asof">as of {asOfText(asOf, now)}</span>}
    </>
  );
}

/** The display grid. The same component draws the tablet, the on-device editor and the phone preview. */
export function Board({ layout, feed, now, night = false, offset = [0, 0], editing, chrome }: BoardProps) {
  const { cols, rows } = layout.grid;
  const covered = new Set(
    layout.tiles.flatMap((t) =>
      Array.from({ length: t.w * t.h }, (_, i) => `${t.x + (i % t.w)},${t.y + Math.floor(i / t.w)}`),
    ),
  );
  const empty = editing
    ? Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) })).filter(
        ({ x, y }) => !covered.has(`${x},${y}`),
      )
    : [];

  return (
    <div
      className={`sb-root sb-board${night ? " sb-night" : ""}${editing ? " sb-editing" : ""}${chrome ? " sb-has-chrome" : ""}`}
    >
      <div style={{ display: "contents", ["--u" as string]: "max(1cqw, 1.4cqh)" }}>{chrome}</div>
      <div
        className="sb-grid"
        style={{
          ["--u" as string]: `calc(4cqw / ${cols})`,
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          transform: `translate(${offset[0]}px, ${offset[1]}px)`,
        }}
      >
        {layout.tiles.map((tile) => (
          <div
            key={`${tile.id}:${JSON.stringify(tile.options)}`}
            className="sb-cell"
            data-selected={editing?.selected === tile.id}
            style={{ gridColumn: `${tile.x + 1} / span ${tile.w}`, gridRow: `${tile.y + 1} / span ${tile.h}` }}
            {...(editing && {
              role: "button",
              tabIndex: 0,
              "aria-label": `Edit ${WIDGETS[tile.widget].name}`,
              onClick: () => editing.onTile(tile.id),
              onKeyDown: (event: React.KeyboardEvent) => {
                if (event.key === "Enter" || event.key === " ") editing.onTile(tile.id);
              },
            })}
          >
            <TileBody tile={tile} feed={feed} now={now} />
          </div>
        ))}
        {empty.map(({ x, y }) => (
          <button
            key={`${x},${y}`}
            type="button"
            className="sb-empty"
            style={{ gridColumn: x + 1, gridRow: y + 1 }}
            aria-label={`Add a widget at column ${x + 1}, row ${y + 1}`}
            onClick={() => editing?.onEmpty(x, y)}
          >
            +
          </button>
        ))}
      </div>
    </div>
  );
}
