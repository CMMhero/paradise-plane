import {
  checkHome,
  compact,
  DEFAULT_HOME,
  describeLayoutProblem,
  HOME_MAX_TILES,
  HOME_PHONE_COLS,
  isHostWidget,
  packDense,
  reflow,
  seenAfterSave,
  usedRows,
  WIDGETS,
  widgetOn,
  withHostTiles,
  type HomeBoard,
  type HostWidgetKey,
  type LayoutTile,
  type WidgetKey,
} from "@plaza/contracts";
import { Eye, EyeOff, LayoutGrid, Settings2, SlidersHorizontal, Sparkles } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { PacksNote } from "../../components/cards/packs-note";
import { Button } from "../../components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { Hint } from "../../components/ui/tooltip";
import { useFeatures } from "../../hooks/use-features";
import { useHostWidgets } from "../../host-widgets";
import { cn } from "../../lib/utils";
import { TileBody } from "../../standby/board";
import { resetHome, saveHome, useHome, useHomeWrite } from "../../standby/home-api";
import { useNow } from "../../standby/hooks";
import {
  addWidget,
  applyOp,
  applyPhoneOp,
  heightsFor,
  HOME_BOUNDS,
  tidyBoard,
  type BoardOp,
} from "../../standby/layout";
import { SizePicker } from "../../standby/size-picker";
import { hasSettings, TileSettings } from "../../standby/tile-settings";
import { WidgetBoard } from "../../standby/widget-board";
import "../../standby/standby.css";
import "./home-board.css";
import { WidgetsSheet } from "./widgets-sheet";
import { WrappedHome } from "../wrapped/wrapped-home";

const PHONE_QUERY = "(max-width: 639px)";

function usePhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.(PHONE_QUERY);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.(PHONE_QUERY).matches ?? false,
    () => false,
  );
}

const shape = (tiles: readonly LayoutTile[]) =>
  JSON.stringify(
    compact(tiles).map(({ widget, x, y, w, h, options, hidden }) => [widget, x, y, w, h, options, !!hidden]),
  );
const sameLayout = (a: readonly LayoutTile[], b: readonly LayoutTile[]) => shape(a) === shape(b);

export type HomeBoardViewProps = {
  /** The host's switched-on widgets in its own order: they make up the top of the default Home. */
  hostEnabled?: readonly HostWidgetKey[];
  /** Shown instead of the board while Home can't load, so the host's page still works. */
  fallback?: ReactNode;
  /**
   * Whether the board is being customized, when the host puts the Customize button in its own
   * header. Left out, the board shows its own Customize button.
   */
  customizing?: boolean;
  /** Customizing ended (Done saved, or Cancel). */
  onCustomizingChange?: (customizing: boolean) => void;
  /** The host shows its own Wrapped entry card: leave Plaza's welcome and replay banner out. */
  hideWrapped?: boolean;
};

/**
 * Your Home, as the host's (Space's) home page shows it: the host's own widgets and Plaza's in one
 * bento grid. Customize makes the grid editable: drag, resize, hide or show, remove, and the
 * Widgets sheet with a switch for every widget. Done saves it to your account, so it follows you
 * to any device. A hidden tile keeps its place; outside Customize the rest close up over it. On a
 * phone the grid folds into two columns in the same order.
 */
export function HomeBoardView({
  hostEnabled = [],
  fallback,
  customizing,
  onCustomizingChange,
  hideWrapped = false,
}: HomeBoardViewProps) {
  const features = useFeatures();
  const hosted = useHostWidgets();
  const home = useHome();
  const phone = usePhone();
  const now = useNow(1000);
  const save = useHomeWrite(saveHome);
  const reset = useHomeWrite(resetHome);
  const [draft, setDraft] = useState<LayoutTile[] | null>(null);
  const [sheet, setSheet] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOf, setSettingsOf] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const offered = (Object.keys(hosted) as HostWidgetKey[]).filter((key) => hosted[key] !== undefined);
  /** On for this person: its admin switch is on, and for a host widget, the host draws it. */
  const available = (widget: WidgetKey) =>
    widgetOn(WIDGETS[widget], features.isOn) && (!isHostWidget(widget) || offered.includes(widget));
  const labelOf = (widget: WidgetKey) =>
    (isHostWidget(widget) ? hosted[widget]?.label : undefined) ?? WIDGETS[widget].name;
  /** The tiles that are left after `keep`; when that drops any, the rest pack densely into the holes. */
  const arrange = (all: readonly LayoutTile[], keep: (tile: LayoutTile) => boolean) => {
    const kept = all.filter(keep);
    return kept.length < all.length ? packDense(kept, HOME_BOUNDS.cols) : compact(kept);
  };
  const defaultHome = withHostTiles(DEFAULT_HOME, hostEnabled);
  /** Your saved board, or the default, with any switched-on host widget it hasn't seen yet on top. */
  const board: HomeBoard | null = home.data
    ? home.data.version === 0
      ? defaultHome
      : withHostTiles(home.data.board, hostEnabled)
    : null;
  const stored = board?.tiles ?? null;
  const editable = (all: readonly LayoutTile[]) => arrange(all, (t) => available(t.widget));
  const visible = stored ? arrange(stored, (t) => available(t.widget) && !t.hidden) : null;
  const tiles = draft ?? visible;
  const cols = phone ? HOME_PHONE_COLS : HOME_BOUNDS.cols;

  const start = () => {
    if (!stored) return;
    setDraft(editable(stored));
    setNotice(null);
  };
  const finish = () => {
    setDraft(null);
    setSheet(false);
    onCustomizingChange?.(false);
  };
  // The host's Customize button drives this board when it passes `customizing`: each time it turns
  // on, editing starts once (after the board has loaded); turning it off drops the draft. It is
  // handled while rendering, on a change of the switch or of the board having loaded, not on every
  // board refresh.
  const loaded = stored !== null;
  const [host, setHost] = useState<{ customizing: boolean | undefined; loaded: boolean; started: boolean } | null>(
    null,
  );
  if (host === null || host.customizing !== customizing || host.loaded !== loaded) {
    let started = host?.started ?? false;
    if (customizing === false) {
      started = false;
      setDraft(null);
      setSheet(false);
    } else if (customizing && !started && stored) {
      started = true;
      start();
    }
    setHost({ customizing, loaded, started });
  }

  const done = async () => {
    if (!draft) return;
    const unavailable = (stored ?? []).filter((t) => !available(t.widget));
    const below = usedRows(draft);
    const kept = unavailable
      .map((t) => ({ ...t, y: t.y + below }))
      .filter((t) => t.y + t.h <= HOME_BOUNDS.rows)
      .slice(0, HOME_MAX_TILES - draft.length);
    const next = [...draft, ...kept];
    const checked = checkHome({ tiles: next, seen_hosts: seenAfterSave(board ?? {}, offered) });
    if (!checked.ok) {
      setNotice(describeLayoutProblem(checked.problems[0]!, next));
      return;
    }
    try {
      if (sameLayout(next, defaultHome.tiles)) await reset.mutateAsync(undefined);
      else await save.mutateAsync(checked.board);
      finish();
    } catch {
      setNotice("Couldn't save your layout. Check the connection and try again.");
    }
  };
  const setHidden = (ids: ReadonlySet<string>, hidden: boolean) =>
    setDraft(
      (all) =>
        all &&
        all.map((t) => {
          if (!ids.has(t.id)) return t;
          const { hidden: _, ...rest } = t;
          return hidden ? { ...rest, hidden: true } : rest;
        }),
    );
  const toggle = (widget: WidgetKey, on: boolean) => {
    if (!draft) return;
    const own = draft.filter((t) => t.widget === widget);
    if (own.length > 0) return setHidden(new Set(own.map((t) => t.id)), !on);
    if (!on) return;
    const next = draft.length < HOME_MAX_TILES ? addWidget(draft, widget, HOME_BOUNDS) : null;
    if (next) setDraft(next);
    else setNotice(`Home is full. Remove a widget to add ${labelOf(widget)}.`);
  };
  const propose = (op: BoardOp) =>
    draft ? (phone ? applyPhoneOp(draft, op, HOME_BOUNDS, HOME_PHONE_COLS) : applyOp(draft, op, HOME_BOUNDS)) : null;
  const resize = (id: string, size: { w: number; h: number }) => {
    const next = propose({ kind: "resize", id, ...size });
    if (next) setDraft(next);
    else setNotice("That size doesn't fit. Make room first.");
  };
  const fits = (id: string, size: { w: number; h: number }) => propose({ kind: "resize", id, ...size }) !== null;
  const tidyUp = () => {
    if (!draft) return;
    const next = tidyBoard(draft, HOME_BOUNDS);
    if (next) setDraft(next);
    else setNotice("Already tidy: no gaps to close.");
  };
  const saving = save.isPending || reset.isPending;
  const settingsTile = draft?.find((t) => t.id === settingsOf) ?? null;
  const ownButton = customizing === undefined;

  // The first failed fetch is enough: the host's page works without Plaza while it retries.
  if (!home.data && (home.isError || home.failureCount > 0) && fallback !== undefined) return fallback;

  return (
    <section className="flex flex-col gap-3" aria-label="Home widgets">
      {!draft && !hideWrapped && <WrappedHome />}
      {!draft && <PacksNote />}
      {(draft || ownButton) && (
        <header className="flex flex-wrap items-center justify-end gap-2">
          {draft ? (
            <>
              <p className="mr-auto text-13 text-secondary">
                {phone
                  ? "Drag a widget by its handle to reorder it, or set its height."
                  : "Drag a widget by its handle, resize it from a corner or edge to any size, or use the arrow keys (Shift to resize)."}
              </p>
              <Button variant="outline" size="sm" onClick={() => setSheet(true)}>
                <SlidersHorizontal /> Widgets
              </Button>
              <Hint label="Pack every widget up and to the left, closing the gaps">
                <Button variant="ghost" size="sm" onClick={tidyUp}>
                  <Sparkles /> Tidy
                </Button>
              </Hint>
              <Button variant="ghost" size="sm" onClick={() => setDraft(editable(defaultHome.tiles))}>
                Reset
              </Button>
              <Button variant="ghost" size="sm" onClick={finish}>
                Cancel
              </Button>
              <Button size="sm" disabled={saving} onClick={() => void done()}>
                {saving ? "Saving…" : "Done"}
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={start} disabled={!stored}>
              <LayoutGrid /> Customize
            </Button>
          )}
        </header>
      )}
      {notice && (
        <p role="status" className="text-14 text-danger-primary">
          {notice}
        </p>
      )}

      <div className="sb-root sb-home" data-phone={phone}>
        {!tiles && home.isError && <p className="sb-muted">Couldn't load Home. It'll try again in a minute.</p>}
        {!tiles && !home.isError && <div className="sb-skeleton" aria-label="Loading" />}
        {tiles && tiles.length === 0 && !draft && (
          <p className="sb-muted">Nothing on Home yet. Customize to add widgets.</p>
        )}
        {tiles && (
          <WidgetBoard
            tiles={tiles}
            cols={cols}
            rows={null}
            view={phone ? (t) => reflow(t, HOME_PHONE_COLS) : undefined}
            className={cn(draft && "sb-home-editing")}
            editing={
              draft
                ? {
                    mode: phone ? "order" : "free",
                    propose,
                    onChange: setDraft,
                    tools: (tile) => {
                      const heights = phone ? heightsFor(tile.widget, HOME_BOUNDS) : [];
                      const label = labelOf(tile.widget);
                      return (
                        <>
                          {/* oxlint-disable-next-line react/forbid-elements -- tile tool in the Standby board's own .sb-gear chrome (shared with the Display) */}
                          <button
                            type="button"
                            className="sb-gear"
                            aria-pressed={!tile.hidden}
                            aria-label={tile.hidden ? `Show ${label}` : `Hide ${label}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setHidden(new Set([tile.id]), !tile.hidden);
                            }}
                          >
                            {tile.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                          </button>
                          {hasSettings(tile) && (
                            // oxlint-disable-next-line react/forbid-elements -- tile tool in the Standby board's own .sb-gear chrome (shared with the Display)
                            <button
                              type="button"
                              className="sb-gear"
                              aria-label={`${label} settings`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setSettingsOf(tile.id);
                              }}
                            >
                              <Settings2 aria-hidden />
                            </button>
                          )}
                          {heights.length > 1 && (
                            <SizePicker
                              widget={tile.widget}
                              value={tile}
                              grid={HOME_BOUNDS}
                              axes={["h"]}
                              variant="tile"
                              label={label}
                              onChange={(size) => resize(tile.id, size)}
                              fits={(size) => fits(tile.id, size)}
                            />
                          )}
                        </>
                      );
                    },
                  }
                : null
            }
            render={(tile) =>
              tile.hidden ? (
                <div className="sb-tile" style={{ opacity: 0.45 }}>
                  <span className="sb-lbl">{labelOf(tile.widget)}</span>
                  <p className="sb-muted">Hidden. It keeps this place.</p>
                </div>
              ) : (
                <TileBody
                  key={JSON.stringify(tile.options)}
                  tile={tile}
                  feed={home.data?.tiles ?? null}
                  now={now}
                  surface="home"
                />
              )
            }
          />
        )}
      </div>

      <Sheet open={settingsTile !== null} onOpenChange={(open) => !open && setSettingsOf(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-sm">
          <SheetHeader>
            <SheetTitle>{settingsTile ? labelOf(settingsTile.widget) : "Settings"}</SheetTitle>
            <SheetDescription>Saved with your layout when you press Done.</SheetDescription>
          </SheetHeader>
          {settingsTile && (
            <div className="px-4 pb-4">
              <TileSettings
                tile={settingsTile}
                onChange={(options) =>
                  setDraft((all) => all && all.map((t) => (t.id === settingsTile.id ? { ...t, options } : t)))
                }
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      {draft && (
        <WidgetsSheet
          open={sheet}
          onOpenChange={setSheet}
          allow={(_, key) => available(key)}
          tiles={draft}
          onToggle={toggle}
          onResize={phone ? undefined : resize}
          fits={fits}
        />
      )}
    </section>
  );
}
