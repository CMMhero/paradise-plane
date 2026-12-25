import { Lock, Shirt, SquarePen, Undo2, XIcon } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useInRouterContext } from "react-router";
import { Button } from "../../../components/ui/button";
import { Label } from "../../../components/ui/label";
import { Skeleton } from "../../../components/ui/skeleton";
import { Switch } from "../../../components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import { useFeatures } from "../../../hooks/use-features";
import { cn } from "../../../lib/utils";
import { BuyInShop } from "../../../pages/collection/collection-items";
import { rarityColor, rarityLabel, type ViewItem } from "../../../pages/collection/collection-model";
import { ItemPreview } from "../../../pages/collection/item-preview";
import { usePlazaLocation } from "../../../plaza-context";
import { PlazaLink } from "../plaza-link";
import { PART_LABEL, partSubject, STYLE_PARTS, type StylePart } from "./style-items";
import { useStyleOptions, type StyleEditor } from "./use-style-editor";

/** Short, so all five tabs show side by side in the panel. The list under them carries the full name. */
const TAB_LABEL: Record<StylePart, string> = { ...PART_LABEL, name_style: "Name", card_style: "Frame" };

const ARROWS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

/** Where an arrow key goes from `at` in a wrapping grid; up and down find the tile in the same column. */
function nextTile(tiles: readonly HTMLElement[], at: number, key: string): number {
  if (key === "Home") return 0;
  if (key === "End") return tiles.length - 1;
  if (key === "ArrowLeft") return Math.max(0, at - 1);
  if (key === "ArrowRight") return Math.min(tiles.length - 1, at + 1);
  const here = tiles[at]!;
  const columns = Math.max(1, tiles.filter((tile) => tile.offsetTop === here.offsetTop).length);
  const next = key === "ArrowUp" ? at - columns : at + columns;
  return next >= 0 && next < tiles.length ? next : at;
}

/**
 * One option: the Collection's own picture of it, its name and its state. Pointing at it or focusing it tries it on
 * the profile; a click or Enter wears it.
 */
function StyleOption({
  part,
  item,
  name,
  active,
  onPreview,
  onChoose,
}: {
  part: StylePart;
  item: ViewItem;
  name: string;
  /** The one tab stop of the grid. */
  active: boolean;
  onPreview: (id: string | null) => void;
  onChoose: () => void;
}) {
  const state = item.equipped ? "worn" : item.owned ? "owned" : "locked";
  return (
    // oxlint-disable-next-line react/forbid-elements -- a whole tile is the tap target; Button's chrome does not fit
    <button
      type="button"
      role="radio"
      aria-checked={item.equipped}
      aria-label={`${item.name}, ${rarityLabel(item.rarity)}${item.owned ? "" : `, locked. ${item.requirement}`}`}
      tabIndex={active ? 0 : -1}
      data-style-option={item.id}
      data-state={state}
      onPointerEnter={(event) => event.pointerType === "mouse" && onPreview(item.id)}
      onFocus={(event) => event.currentTarget.matches(":focus-visible") && onPreview(item.id)}
      onBlur={() => onPreview(null)}
      onClick={onChoose}
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-xl p-1.5 text-left outline-none transition-colors [contain-intrinsic-size:auto_9rem] [content-visibility:auto] hover:bg-layer-transparent-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-strong",
        item.equipped && "bg-accent-subtle ring-2 ring-inset ring-accent-strong",
      )}
    >
      <ItemPreview subject={partSubject(part, item.id)} name={name} locked={!item.owned} />
      <span className="flex min-w-0 flex-col px-0.5">
        <span className="truncate text-13 font-medium">{item.name}</span>
        <span className="flex min-w-0 items-center gap-1 text-11 text-secondary">
          <span className="truncate" style={{ color: rarityColor(item.rarity) }}>
            {rarityLabel(item.rarity)}
          </span>
          {item.equipped && <span className="shrink-0 font-semibold text-accent-primary">· Worn</span>}
        </span>
      </span>
    </button>
  );
}

/** What the last move means: the option being tried, how to unlock it, or what was just put on, with Undo. */
function StyleStatus({ editor, items }: { editor: StyleEditor; items: readonly ViewItem[] }) {
  const routed = useInRouterContext();
  const { asking, done, error, previewed, worn, part } = editor;
  const tried = previewed && items.find((item) => item.id === previewed.id);
  if (error)
    return (
      <p role="alert" className="text-13 text-danger-primary">
        {error}
      </p>
    );
  if (asking && tried && tried.id === asking.id) {
    const current = items.find((item) => item.id === worn[asking.part]);
    return (
      <div role="alert" className="flex flex-col gap-2">
        <p className="text-13">You kept {current?.name ?? "this one"} from before. Take it off and it locks again.</p>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => editor.choose(tried, items)}>
            Change anyway
          </Button>
          <Button size="sm" variant="outline" onClick={editor.keep}>
            Keep it
          </Button>
        </div>
      </div>
    );
  }
  if (tried && !tried.owned)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="style-locked">
        <p className="flex min-w-0 flex-1 items-start gap-1.5 text-13">
          <Lock className="mt-0.5 size-3.5 shrink-0 text-secondary" aria-hidden />
          <span className="min-w-0">
            <b className="font-semibold">{tried.name}</b> is locked. {tried.requirement}
          </span>
        </p>
        {routed && part && <BuyInShop item={tried} shopKey={`${part}:${tried.id}`} />}
      </div>
    );
  if (tried && !tried.equipped)
    return (
      <p className="text-13 text-secondary">
        Trying on <b className="font-semibold text-primary">{tried.name}</b>. Click to wear it.
      </p>
    );
  if (done)
    return (
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-13" role="status">
          Now wearing <b className="font-semibold">{done.name}</b>.
        </p>
        {done.undo && (
          <Button size="sm" variant="outline" className="pointer-coarse:h-11" onClick={editor.undo}>
            <Undo2 aria-hidden /> Undo
          </Button>
        )}
      </div>
    );
  return <p className="text-13 text-secondary">Pick one to wear it. Changes save right away.</p>;
}

/**
 * "Customize": the profile's own styles beside the profile, which is the preview. The options, pictures, unlock texts
 * and saving are the Collection's; this only lays them out next to the page they change.
 */
export function StylePanel({
  editor,
  part,
  name,
  onNavigate,
  className,
}: {
  editor: StyleEditor;
  part: StylePart;
  name: string;
  /** A link was followed: the popup closes itself. */
  onNavigate?: () => void;
  className?: string;
}) {
  const { href } = usePlazaLocation();
  const { isOn } = useFeatures();
  const { items, failed, retry } = useStyleOptions(part);
  const grid = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const start = Math.max(0, items?.findIndex((item) => item.equipped) ?? 0);

  // The panel opens under the pointer or the thumb: focus goes to its open tab, and the tab scrolls into view.
  useEffect(() => {
    const tab = tabs.current?.querySelector<HTMLElement>('[data-state="active"]');
    tab?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    tabs.current?.querySelector('[data-state="active"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    grid.current?.scrollTo?.({ top: 0 });
  }, [part]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!ARROWS.has(event.key)) return;
    const tiles = [...(grid.current?.querySelectorAll<HTMLElement>("[data-style-option]") ?? [])];
    const at = tiles.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    tiles[nextTile(tiles, at, event.key)]?.focus();
  };

  return (
    <section
      aria-label="Customize your profile"
      data-testid="style-panel"
      className={cn("flex min-h-0 min-w-0 flex-col", className)}
      onPointerLeave={(event) => event.pointerType === "mouse" && editor.release()}
    >
      <header className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
        <h2 className="text-16 font-semibold">Customize</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="pointer-coarse:size-11"
          aria-label="Close customize"
          onClick={editor.close}
        >
          <XIcon aria-hidden />
        </Button>
      </header>
      {/* The ref sits on a plain box: Space runs React 18, where a function component gets none. */}
      <div ref={tabs} className="px-4 pb-2">
        <Tabs value={part} onValueChange={(next) => editor.open(next as StylePart)}>
          <TabsList aria-label="What to change" className="[scrollbar-width:none] sm:w-full">
            {STYLE_PARTS.map((key) => (
              <TabsTrigger key={key} value={key} aria-controls={undefined} className="px-2 text-12">
                {TAB_LABEL[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div
        ref={grid}
        role="radiogroup"
        aria-label={PART_LABEL[part]}
        aria-busy={!items && !failed}
        onKeyDown={onKeyDown}
        onPointerLeave={(event) => event.pointerType === "mouse" && editor.preview(null)}
        className="relative grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-1 overflow-y-auto overscroll-contain px-3 pb-2 [scrollbar-width:thin]"
      >
        {items?.map((item, index) => (
          <StyleOption
            key={item.id}
            part={part}
            item={item}
            name={name}
            active={index === start}
            onPreview={editor.preview}
            onChoose={() => editor.choose(item, items)}
          />
        ))}
        {!items &&
          !failed &&
          Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-34 rounded-xl bg-layer-1" />)}
        {failed && (
          <div className="col-span-full flex flex-col items-start gap-2 p-2">
            <p className="text-13 text-danger-primary">Could not load your collection.</p>
            <Button size="sm" variant="outline" onClick={retry}>
              Try again
            </Button>
          </div>
        )}
      </div>
      <div
        className="flex min-h-14 flex-col justify-center border-t border-subtle px-4 py-2.5"
        data-testid="style-status"
      >
        <StyleStatus editor={editor} items={items ?? []} />
      </div>
      {part === "background" && (
        <Label className="mx-4 mb-2 min-h-8 justify-between gap-3 text-13 font-regular pointer-coarse:min-h-11">
          <span className="flex min-w-0 flex-col">
            Also show it behind the app
            <span className="text-12 text-secondary">Only you see this.</span>
          </span>
          <Switch checked={editor.behindApp} onCheckedChange={editor.setBehindApp} />
        </Label>
      )}
      <nav
        aria-label="More to change"
        className="flex flex-wrap gap-x-4 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-13 font-medium text-accent-primary"
      >
        {isOn("lobby") && (
          <PlazaLink
            to={href("/lobby")}
            onClick={onNavigate}
            className="inline-flex min-h-8 items-center gap-1.5 hover:underline pointer-coarse:min-h-11"
          >
            <Shirt className="size-4" aria-hidden /> Lobby look
          </PlazaLink>
        )}
        <PlazaLink
          to={href("/profile/edit")}
          onClick={onNavigate}
          className="inline-flex min-h-8 items-center gap-1.5 hover:underline pointer-coarse:min-h-11"
        >
          <SquarePen className="size-4" aria-hidden /> Text, photo and blocks
        </PlazaLink>
      </nav>
    </section>
  );
}
