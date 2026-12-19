import {
  checkHome,
  compact,
  DEFAULT_HOME,
  describeLayoutProblem,
  HOME_MAX_TILES,
  HOME_PHONE_COLS,
  packDense,
  reflow,
  usedRows,
  WIDGETS,
  widgetOn,
  type LayoutTile,
} from "@plaza/contracts";
import { Pencil, Plus, Settings2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../../components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { useFeatures } from "../../hooks/use-features";
import { useMe } from "../../hooks/use-me";
import { cn } from "../../lib/utils";
import { TileBody } from "../../standby/board";
import { CatalogSheet } from "../../standby/catalog-sheet";
import { resetHome, saveHome, useHome, useHomeWrite } from "../../standby/home-api";
import { useNow } from "../../standby/hooks";
import { addWidget, applyOp, applyPhoneOp, heightsFor, HOME_BOUNDS, type BoardOp } from "../../standby/layout";
import { hasSettings, TileSettings } from "../../standby/tile-settings";
import { WidgetBoard } from "../../standby/widget-board";
import "../../standby/standby.css";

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

function greeting(now: Date, name: string | undefined): string {
  const hour = now.getHours();
  const part = hour < 11 ? "Good morning" : hour < 15 ? "Good afternoon" : hour < 19 ? "Good evening" : "Good night";
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}

const PRESET = ["S", "M", "L", "XL"] as const;
const sameLayout = (a: readonly LayoutTile[], b: readonly LayoutTile[]) =>
  JSON.stringify(compact(a).map(({ widget, x, y, w, h, options }) => [widget, x, y, w, h, options])) ===
  JSON.stringify(compact(b).map(({ widget, x, y, w, h, options }) => [widget, x, y, w, h, options]));

/** Plaza's own Home page: a greeting above your board. */
export function HomePage() {
  return <HomeBoardView />;
}

/**
 * Your widget board. "Edit layout" lets you drag, resize, remove and add widgets; Done saves it to
 * your account, so it follows you to any device. On a phone the board folds into two columns in the
 * same order. `embedded` is the board as Space's own home shows it: no greeting, just the edit
 * controls above the tiles.
 */
export function HomeBoardView({ embedded = false }: { embedded?: boolean }) {
  const me = useMe();
  const features = useFeatures();
  const home = useHome();
  const phone = usePhone();
  const now = useNow(1000);
  const save = useHomeWrite(saveHome);
  const reset = useHomeWrite(resetHome);
  const [draft, setDraft] = useState<LayoutTile[] | null>(null);
  const [catalog, setCatalog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOf, setSettingsOf] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const shows = (tile: LayoutTile) => widgetOn(WIDGETS[tile.widget], features.isOn);
  /** Your layout as you left it; when a switched-off feature hides tiles, the rest pack densely into their holes. */
  const arrange = (all: readonly LayoutTile[]) => {
    const kept = all.filter(shows);
    return kept.length < all.length ? packDense(kept, HOME_BOUNDS.cols) : compact(kept);
  };
  const stored = home.data?.board.tiles ?? null;
  const visible = stored ? arrange(stored) : null;
  const tiles = draft ?? visible;
  const cols = phone ? HOME_PHONE_COLS : HOME_BOUNDS.cols;

  const edit = () => {
    setDraft(visible ?? arrange(DEFAULT_HOME.tiles));
    setNotice(null);
  };
  const done = async () => {
    if (!draft) return;
    const hidden = (stored ?? []).filter((t) => !shows(t));
    const below = usedRows(draft);
    const kept = hidden
      .map((t) => ({ ...t, y: t.y + below }))
      .filter((t) => t.y + t.h <= HOME_BOUNDS.rows)
      .slice(0, HOME_MAX_TILES - draft.length);
    const next = [...draft, ...kept];
    const checked = checkHome({ tiles: next });
    if (!checked.ok) {
      setNotice(describeLayoutProblem(checked.problems[0]!, next));
      return;
    }
    try {
      if (sameLayout(next, DEFAULT_HOME.tiles)) await reset.mutateAsync(undefined);
      else await save.mutateAsync({ tiles: next });
      setDraft(null);
    } catch {
      setNotice("Couldn't save your layout. Check the connection and try again.");
    }
  };
  const add = (widget: (typeof DEFAULT_HOME.tiles)[number]["widget"]) => {
    if (!draft) return;
    const next = draft.length < HOME_MAX_TILES ? addWidget(draft, widget, HOME_BOUNDS) : null;
    if (next) setDraft(next);
    else setNotice(`Home is full. Remove a widget to add ${WIDGETS[widget].name}.`);
  };
  const propose = (op: BoardOp) =>
    draft ? (phone ? applyPhoneOp(draft, op, HOME_BOUNDS, HOME_PHONE_COLS) : applyOp(draft, op, HOME_BOUNDS)) : null;
  const saving = save.isPending || reset.isPending;
  const settingsTile = draft?.find((t) => t.id === settingsOf) ?? null;

  return (
    <section
      className={cn("flex flex-col", embedded ? "gap-3" : "gap-4")}
      {...(embedded ? { "aria-label": "Plaza widgets" } : { "aria-labelledby": "home-heading" })}
    >
      <header className={cn("flex flex-wrap items-center gap-3", embedded ? "justify-end" : "justify-between")}>
        {!embedded && (
          <h1 id="home-heading" className="text-24 font-semibold tracking-tight">
            {greeting(now, me.data?.name)}
          </h1>
        )}
        {draft ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setCatalog(true)}>
              <Plus /> Add widget
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft(arrange(DEFAULT_HOME.tiles))}>
              Reset
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button size="sm" disabled={saving} onClick={() => void done()}>
              {saving ? "Saving…" : "Done"}
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={edit} disabled={!tiles}>
            <Pencil /> Edit layout
          </Button>
        )}
      </header>
      {draft && (
        <p className="text-14 text-secondary">
          {phone
            ? "Drag a widget by its handle to reorder it, or pick a height. Done saves."
            : "Drag a widget by its handle, resize it from the corner, or use the arrow keys (Shift to resize). Done saves."}
        </p>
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
          <p className="sb-muted">
            Nothing on Home yet.{" "}
            <button type="button" className="underline" onClick={edit}>
              Add a widget
            </button>
          </p>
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
                      const heights = phone ? heightsFor(tile.widget, HOME_BOUNDS.cols) : [];
                      return (
                        <>
                          {hasSettings(tile) && (
                            <button
                              type="button"
                              className="sb-gear"
                              aria-label={`${WIDGETS[tile.widget].name} settings`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setSettingsOf(tile.id);
                              }}
                            >
                              <Settings2 aria-hidden />
                            </button>
                          )}
                          {heights.length > 1 && (
                            <span
                              className="sb-presets"
                              role="group"
                              aria-label={`${WIDGETS[tile.widget].name} height`}
                            >
                              {heights.map((h, index) => (
                                <button
                                  key={h}
                                  type="button"
                                  aria-pressed={tile.h === h}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    const next = propose({ kind: "resize", id: tile.id, w: tile.w, h });
                                    if (next) setDraft(next);
                                  }}
                                >
                                  {PRESET[index] ?? h}
                                </button>
                              ))}
                            </span>
                          )}
                        </>
                      );
                    },
                  }
                : null
            }
            render={(tile) => (
              <TileBody
                key={JSON.stringify(tile.options)}
                tile={tile}
                feed={home.data?.tiles ?? null}
                now={now}
                surface="home"
              />
            )}
          />
        )}
      </div>

      <Sheet open={settingsTile !== null} onOpenChange={(open) => !open && setSettingsOf(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-sm">
          <SheetHeader>
            <SheetTitle>{settingsTile ? WIDGETS[settingsTile.widget].name : "Settings"}</SheetTitle>
            <SheetDescription>Saved with your layout when you press Done.</SheetDescription>
          </SheetHeader>
          {settingsTile && (
            <div className="px-4 pb-4">
              <TileSettings
                tile={settingsTile}
                onChange={(options) =>
                  setDraft((tiles) => tiles && tiles.map((t) => (t.id === settingsTile.id ? { ...t, options } : t)))
                }
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      <CatalogSheet
        open={catalog}
        onOpenChange={setCatalog}
        surface="home"
        present={new Set(draft?.map((t) => t.widget))}
        onPick={add}
      />
    </section>
  );
}
