import {
  type Finish,
  INVENTORY_ITEMS,
  inventoryItem,
  itemSource,
  type ItemSource,
  PAPER_BIND,
  type InventoryItemDef,
  type InventoryItemId,
  type LobbyRoomDef,
  type OwnedItem,
  type RoomObject,
} from "@plaza/contracts";
import { Backpack, Hand, Lock, Megaphone, Undo2, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { HELD_CARD_ID } from "./held-card-toy";
import { useCarry, useHoldCard, useInventory } from "./inventory-api";
import { CardsSection, HeldCardSummary } from "./panel-cards";
import { PanelHeader } from "./panel-header";
import { PanelPaper } from "./panel-paper";
import { toneColour } from "./showcase-draw";
import { ItemArt } from "./item-art-view";
import { popItColour, WRAP_CELLS, wrapRow } from "./item-art-toys";
import { itemsMuted, setItemsMuted } from "./item-sound";
import { popCell } from "./item-toys";
import { cubeSolves, itemVerb, onOwnPlay, playCarried, yourCube, yourWrap } from "./world-items";
import { playFrame } from "./world-play";

/**
 * The Inventory panel (Apps > You > Inventory, or I): every item you own with its picture, name and
 * rarity, a Carry or Put away button each, and for the item in your hand Use and Show. The sketch
 * pad's Use opens a drawing pad here (the paper stacks' panel: the drawing stays in this browser,
 * only you see it); Show holds the pad up for the room. Items still shut are listed with what opens
 * them. Every button is 44px on touch screens; the header's X and Esc close it.
 */

const SOURCE_LABEL: Record<ItemSource, string> = {
  starter: "Starter",
  level: "Level reward",
  achievement: "Achievement",
  season: "Season reward",
  pack: "Gadget pack",
};
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The sketch pad's sheet: a pretend paper stack in no room, so paper-store keeps one sheet for it. */
export const PAD_OBJECT: RoomObject = {
  id: "inventory-sketch-pad",
  kind: "prop",
  bind: PAPER_BIND,
  label: "Sketch pad",
  x: 0,
  y: 0,
  w: 16,
  h: 12,
  stand: { x: 0, y: 0 },
};

/**
 * Your own cube, large, in the state your twists left it (rubik-cube.ts). It paints once, and only
 * runs frames while a layer turns after a twist (none under reduced motion: the turn is instant).
 */
function CubePreview({ item, size = 72 }: { item: InventoryItemDef; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext?.("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const reduced = () =>
      playFrame()?.reducedMotion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let frame = 0;
    const draw = () => {
      const now = Date.now();
      const cube = yourCube();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      cube.paint(ctx, size / 2, size / 2, size * 0.78, now, reduced());
      frame = cube.turning(now, reduced()) ? requestAnimationFrame(draw) : 0;
    };
    draw();
    setPainted(true);
    const stop = onOwnPlay(() => {
      if (!frame) draw();
    });
    return () => {
      stop();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [size]);
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-lg bg-layer-2"
      style={{ width: size, height: size, boxShadow: `inset 0 0 0 2px ${toneColour(item.rarity)}` }}
      aria-hidden
    >
      <canvas ref={ref} style={{ width: size, height: size }} className={cn(!painted && "hidden")} />
      {!painted && <ItemArt id={item.id} size={Math.round(size * 0.82)} />}
    </span>
  );
}

/** The item in its small tile, ringed in its rarity. */
export function ItemPreview({ item, size = 48 }: { item: InventoryItemDef; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg bg-layer-2"
      style={{ width: size, height: size, boxShadow: `inset 0 0 0 2px ${toneColour(item.rarity)}` }}
    >
      <ItemArt id={item.id} size={Math.round(size * 0.82)} />
    </span>
  );
}

/** The sheet in your hand, large enough to pop with a finger: each bubble is a button, and the room sees it go. */
function WrapSheet({ item }: { item: InventoryItemDef }) {
  const [mask, setMask] = useState(yourWrap);
  useEffect(() => onOwnPlay(() => setMask(yourWrap())), []);
  const silicone = item.id === "pop-it";
  return (
    <div
      role="group"
      aria-label="Bubbles to pop"
      data-testid="inventory-wrap"
      className="grid w-fit grid-cols-4 gap-1 rounded-xl bg-layer-2 p-2"
    >
      {Array.from({ length: WRAP_CELLS }, (_, at) => {
        // The bits run along the thumb's snake: back again on every other row.
        const row = at >> 2;
        const cell = row % 2 ? row * 4 + 3 - (at & 3) : at;
        const popped = (mask & (1 << cell)) !== 0;
        return (
          <Button
            key={at}
            variant="ghost"
            aria-pressed={popped}
            aria-label={`Bubble ${at + 1}`}
            className={cn(
              "size-12 min-h-12 min-w-12 p-0 touch-manipulation rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
              "transition-transform duration-150 ease-out motion-reduce:transition-none",
              popped ? "scale-90 opacity-60" : "active:scale-110",
            )}
            style={{
              backgroundColor: silicone ? popItColour(wrapRow(cell)) : popped ? "#8cb9d4" : "#d8f0fc",
              boxShadow: popped
                ? "inset 0 3px 0 rgba(44,30,82,0.28)"
                : "inset -4px -5px 0 rgba(44,30,82,0.18), inset 5px 5px 0 rgba(255,255,255,0.75)",
            }}
            onClick={() => {
              const next = popCell(mask, cell);
              if (next !== null) playCarried(item.id, "use", Date.now(), next);
            }}
          />
        );
      })}
    </div>
  );
}

/** Item sounds on or off, in this browser. */
function SoundToggle() {
  const [muted, setMuted] = useState(itemsMuted);
  return (
    <Button
      variant="ghost"
      className="min-h-11"
      aria-pressed={!muted}
      onClick={() => {
        setItemsMuted(!muted);
        setMuted(!muted);
      }}
    >
      {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
      {muted ? "Sound off" : "Sound on"}
    </Button>
  );
}

function RarityTag({ item }: { item: InventoryItemDef }) {
  return (
    <span className="inline-flex items-center gap-1 text-12 text-secondary">
      <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: toneColour(item.rarity) }} />
      {capital(item.rarity)}
    </span>
  );
}

const grantedWords = (owned: OwnedItem) =>
  owned.source === "starter"
    ? "Starter item"
    : `Unlocked ${new Date(owned.granted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;

export function InventoryPanel({
  room,
  onClose,
  closeTitle,
  compact,
  pad,
  onPad,
}: {
  room: LobbyRoomDef;
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
  /** The sketch pad's drawing area is open. */
  pad: boolean;
  onPad: (open: boolean) => void;
}) {
  const inventory = useInventory();
  const carry = useCarry();
  const hold = useHoldCard();
  const [note, setNote] = useState<string | null>(null);
  const data = inventory.data;
  const carried = inventoryItem(data?.carried);
  const owned = new Map((data?.items ?? []).map((item) => [item.id, item]));

  const setCarry = (id: InventoryItemId | null) => {
    setNote(null);
    if (id === null || inventoryItem(id)?.play !== "paper") onPad(false);
    carry.mutate(id, {
      onError: () => setNote("That did not work. Try again in a moment."),
    });
  };
  const holdCard = (card: { id: string; finish: Finish } | null) => {
    setNote(null);
    onPad(false);
    hold.mutate(card, { onError: () => setNote("That did not work. Try again in a moment.") });
  };
  const showCard = () => {
    setNote(playCarried(HELD_CARD_ID, "use") === null ? "Step into the room first, or wait a moment." : null);
  };
  const play = (act: "use" | "show") => {
    if (!carried) return;
    const result = playCarried(carried.id, act);
    if (result === null) setNote("Step into the room first, or wait a moment.");
    else setNote(null);
    if (result === "pad") onPad(true);
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="inventory-panel">
      <PanelHeader
        icon={<Backpack />}
        heading="Inventory"
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className={cn("min-h-0 flex-1 overflow-y-auto", compact ? "p-2" : "p-4")}>
        {inventory.isPending ? (
          <p className="text-13 text-secondary">Opening your bag…</p>
        ) : inventory.isError || !data ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-13 text-secondary">Your inventory did not load.</p>
            <Button variant="outline" className="min-h-11" onClick={() => void inventory.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <section
              aria-labelledby="inventory-hand"
              className="rounded-lg bg-layer-transparent-hover p-3"
              data-testid="inventory-hand"
            >
              <h3 id="inventory-hand" className="mb-2 text-13 font-semibold">
                In your hand
              </h3>
              {carried ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    {carried.play === "cube" ? <CubePreview item={carried} /> : <ItemPreview item={carried} />}
                    <div className="min-w-0">
                      <p className="truncate font-medium">{carried.name}</p>
                      <p className="text-12 text-secondary">
                        {carried.play === "cube" && cubeSolves() > 0
                          ? `Solved ${cubeSolves()} time${cubeSolves() === 1 ? "" : "s"}`
                          : carried.blurb}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button className="min-h-11" onClick={() => play("use")} aria-keyshortcuts="E">
                      <Hand aria-hidden />
                      {itemVerb(carried)}
                    </Button>
                    <Button variant="outline" className="min-h-11" onClick={() => play("show")}>
                      <Megaphone aria-hidden />
                      Show
                    </Button>
                    <Button variant="ghost" className="min-h-11" onClick={() => setCarry(null)}>
                      <Undo2 aria-hidden />
                      Put away
                    </Button>
                    <SoundToggle />
                  </div>
                  {carried.play === "wrap" && <WrapSheet item={carried} />}
                  {pad && carried.play === "paper" && (
                    <div className="rounded-md bg-layer-transparent-hover" data-testid="inventory-pad">
                      <PanelPaper object={PAD_OBJECT} room={room} onClose={() => onPad(false)} />
                      <div className="flex justify-end gap-2 p-2">
                        <Button variant="ghost" className="min-h-11" onClick={() => onPad(false)}>
                          Close the pad
                        </Button>
                        <Button className="min-h-11" onClick={() => play("show")}>
                          Hold it up
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : data.held_card ? (
                <HeldCardSummary
                  held={data.held_card}
                  onShow={showCard}
                  onPutAway={() => holdCard(null)}
                  busy={hold.isPending}
                />
              ) : (
                <p className="text-13 text-secondary">
                  Nothing. Pick something below to carry it; others in the room will see it.
                </p>
              )}
              {note && (
                <p role="status" className="mt-2 text-12 text-secondary">
                  {note}
                </p>
              )}
            </section>

            <section aria-labelledby="inventory-owned">
              <h3 id="inventory-owned" className="mb-2 text-13 font-semibold">
                Yours ({owned.size})
              </h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2">
                {INVENTORY_ITEMS.filter((item) => owned.has(item.id)).map((item) => {
                  const holding = carried?.id === item.id;
                  return (
                    <li
                      key={item.id}
                      data-item={item.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-lg bg-layer-transparent-hover p-2",
                        holding && "bg-accent-subtle ring-2 ring-accent-strong",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <ItemPreview item={item} size={40} />
                        <div className="min-w-0">
                          <p className="truncate text-13 font-medium">{item.name}</p>
                          <RarityTag item={item} />
                        </div>
                      </div>
                      <p className="text-12 text-tertiary">{grantedWords(owned.get(item.id)!)}</p>
                      <Button
                        variant={holding ? "secondary" : "outline"}
                        className="min-h-11 w-full"
                        aria-pressed={holding}
                        aria-label={holding ? `Put away the ${item.name}` : `Carry the ${item.name}`}
                        disabled={carry.isPending}
                        onClick={() => setCarry(holding ? null : (item.id as InventoryItemId))}
                      >
                        {holding ? "Put away" : "Carry"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <CardsSection held={data.held_card ?? undefined} onHold={holdCard} busy={hold.isPending} />

            {data.locked.length > 0 && (
              <section aria-labelledby="inventory-locked">
                <h3 id="inventory-locked" className="mb-2 text-13 font-semibold">
                  Still to find ({data.locked.length})
                </h3>
                <ul className="flex flex-col gap-2">
                  {data.locked.map(({ id, requirement }) => {
                    const item = inventoryItem(id);
                    if (!item) return null;
                    return (
                      <li
                        key={id}
                        data-locked={id}
                        className="flex items-center gap-3 rounded-lg bg-layer-transparent-hover p-2 opacity-80"
                      >
                        <span className="grayscale">
                          <ItemPreview item={item} size={36} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-13 font-medium">{item.name}</p>
                          <p className="text-12 text-secondary">
                            <Lock className="mr-1 inline size-3" aria-hidden />
                            {requirement} · {SOURCE_LABEL[itemSource(item)]}
                          </p>
                        </div>
                        <RarityTag item={item} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            <p className="text-12 text-tertiary">
              Items come free, from levels, achievements and seasons; there is nothing to buy. Your rarest ones show
              beside your figure in your Showcase.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
