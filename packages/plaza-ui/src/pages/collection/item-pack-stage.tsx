import {
  ITEM_PACK_BONUS,
  ITEM_PACK_SPECS,
  packBonusText,
  packItem,
  PACK_RARITIES,
  type ItemPackKind,
  type OpenedItem,
  type OpenedItemPack,
  type PackRarity,
} from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Maximize2, Minimize2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chime, rip, unlockAudio, whoosh } from "../../components/cards/card-sounds";
import { CardBack } from "../../components/cards/card-back";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { prefersReducedMotion } from "../../components/cards/use-tilt";
import { Button } from "../../components/ui/button";
import { COLLECTION_ME_KEY } from "../../lib/collection-api";
import { ITEM_PACKS_KEY, openItemPack } from "../../lib/packs-api";
import { cn } from "../../lib/utils";
import { hasBonus, PackBonusMoment, PackBonusStrip } from "./pack-bonus";
import { createParticles } from "./pack-fx";
import { SealedPack } from "./pack-opening";
import { ItemCover } from "./pack-cover";
import { afterShown } from "./pack-flow";
import { ItemPackCrest } from "./pack-face";
import { PACK_RARITY_COLOUR, PackItemArt } from "./pack-item-art";
import { useFullscreen } from "./use-fullscreen";
import { useNoSelect } from "./use-no-select";
import "./pack-stage.css";
import "./item-packs.css";

/** The two colours of each item pack, for the tear burst and the card backs. */
export const ITEM_PACK_COLOURS: Record<ItemPackKind, { a: string; b: string }> = {
  wardrobe: { a: "#f08cb8", b: "#7a1f55" },
  gadget: { a: "#7fe0e0", b: "#0b4a50" },
  style: { a: "#ffd27a", b: "#a8520f" },
};

/**
 * The printed front of an item pack on the booster wrapper, in the same quiet layout as the mini
 * pack: a small brand line, things from the pack, the short name and the item count.
 */
export function ItemPackPrint({ kind }: { kind: ItemPackKind }) {
  const spec = ITEM_PACK_SPECS[kind];
  return (
    <>
      <div className="tcg-pk-brand">
        <span className="tcg-pk-mark">
          <ParadiseMark fill="#fff" />
        </span>
        <b>PARADISE PLAZA</b>
      </div>
      <ItemCover kind={kind} />
      <div className="tcg-pk-words">
        <b style={{ fontSize: "19cqw" }}>{spec.name.replace(/ pack$/i, "").toUpperCase()}</b>
        <small>{spec.size} items</small>
      </div>
    </>
  );
}

type Phase = "sealed" | "tearing" | "reveal" | "bonus" | "summary";

/** How long each item stays face down before it turns over, by rarity: longer build-up for rarer ones. */
const ITEM_FLIP_MS: Record<PackRarity, number> = { common: 300, uncommon: 400, rare: 850, epic: 1200, legendary: 1800 };

/** A tap this soon after the turn began does nothing, so a quick double tap never sends an item away unseen. */
const TURN_MS = 420;

/**
 * One item of the pack: it lies on its back from its first frame, turns over after its rarity's beat (a tap or a key
 * turns it now), and the next tap moves on. Until it turns, only the back and the rarity's glow show. Under reduced
 * motion the face replaces the back without the turn.
 */
function ItemReveal({
  item,
  kind,
  name,
  position,
  total,
  onFaceUp,
  onNext,
}: {
  item: OpenedItem;
  kind: ItemPackKind;
  name: string;
  position: number;
  total: number;
  onFaceUp: (rarity: PackRarity) => void;
  onNext: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(false);
  const turnedAt = useRef<number | null>(null);
  const { rarity } = item;
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  // The one place an item turns, by its timer or by hand: its burst and chime belong to that moment, and it has one.
  const turn = useCallback(() => {
    if (turnedAt.current !== null) return;
    turnedAt.current = performance.now();
    setFlipped(true);
    onFaceUp(rarity);
  }, [onFaceUp, rarity]);
  useEffect(() => afterShown(turn, ITEM_FLIP_MS[rarity]), [turn, rarity]);
  const act = () => {
    if (turnedAt.current === null) turn();
    else if (performance.now() - turnedAt.current >= TURN_MS) onNext();
  };
  const title = packItem(item.key)?.name ?? item.key;
  const hint = !flipped ? "to turn it over" : position < total ? "for the next item" : "for the summary";
  return (
    <div
      ref={ref}
      className="ipk-reveal"
      data-rarity={rarity}
      data-testid="item-reveal"
      role="button"
      tabIndex={0}
      aria-label={`Item ${position} of ${total}, ${flipped ? `${title}, ${rarity}` : "face down"}. Tap ${hint}`}
      onClick={act}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " " && event.key !== "ArrowRight") return;
        event.preventDefault();
        if (!event.repeat) act();
      }}
    >
      <div className="ipk-arrive">
        <div
          className={cn("ipk-flipper", !flipped && "ipk-down")}
          data-flipped={flipped || undefined}
          style={{ ["--ipk-r" as string]: PACK_RARITY_COLOUR[rarity] }}
        >
          <div className="ipk-back" aria-hidden>
            <CardBack kind={kind}>
              <ItemPackCrest kind={kind} className="cbk-mark" />
            </CardBack>
          </div>
          <div className="ipk-card">
            <span className="ipk-rarity">{rarity}</span>
            <PackItemArt itemKey={item.key} name={name} size="large" />
            <span className="ipk-item-name">{title}</span>
            {item.is_new ? (
              <span className="ipk-tag ipk-tag-new">New</span>
            ) : (
              <span className="ipk-tag">Already yours</span>
            )}
            {item.pity && <span className="ipk-pity">Pity guarantee</span>}
          </div>
        </div>
      </div>
      <p className="ipk-count">
        {position} / {total} · tap {hint}
      </p>
    </div>
  );
}

/**
 * Opening one item pack, in the card packs' full-screen frame: tap the pouch to tear it, then tap
 * through the items lowest rarity first. Rare and better arrive with a burst, a duplicate says so,
 * and the last tap lands on the summary.
 */
export function ItemPackStage({
  packId,
  kind,
  note = null,
  name,
  nextPack = null,
  onDone,
}: {
  packId: string;
  kind: ItemPackKind;
  note?: string | null;
  /** The viewer's name, written into style previews. */
  name: string;
  nextPack?: { left: number; open: () => void } | null;
  onDone?: () => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const full = useFullscreen(frameRef);
  useNoSelect(frameRef, full.active);
  const queries = useQueryClient();
  const [phase, setPhase] = useState<Phase>("sealed");
  const [shown, setShown] = useState(0);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<ReturnType<typeof createParticles> | null>(null);
  const opening = useMutation({
    mutationFn: () => openItemPack(packId),
    onSettled: () => {
      stale.current = true;
    },
  });
  // Coins, XP and the collection around the stage catch up once everything has been shown (or the stage is left), so
  // nothing outside it tells what is in the pack, or tells it twice.
  const stale = useRef(false);
  const refresh = useCallback(() => {
    if (!stale.current) return;
    stale.current = false;
    for (const queryKey of [ITEM_PACKS_KEY, COLLECTION_ME_KEY, ["xp", "me"]])
      void queries.invalidateQueries({ queryKey });
  }, [queries]);
  useEffect(() => {
    if (phase === "summary" || opening.isError) refresh();
  }, [phase, opening.isError, refresh]);
  useEffect(() => refresh, [refresh]);
  useEffect(() => {
    if (fxRef.current) particles.current = createParticles(fxRef.current, reduced);
    return () => particles.current?.stop();
  }, [reduced]);

  const items: OpenedItemPack["items"] = useMemo(
    () => [...(opening.data?.items ?? [])].sort((a, b) => a.slot - b.slot),
    [opening.data],
  );

  const tear = useCallback(() => {
    if (phase !== "sealed") return;
    unlockAudio();
    rip(1, 0.45);
    setPhase("tearing");
    opening.mutate();
    const face = ITEM_PACK_COLOURS[kind];
    particles.current?.burst([face.a, face.b, "#ffffff"], 70, 1);
    setTimeout(() => whoosh(true), reduced ? 0 : 300);
  }, [phase, opening, kind, reduced]);

  // Deal the first item once the wrapper has gone and the answer is in.
  useEffect(() => {
    if (phase !== "tearing" || !opening.data) return;
    const id = setTimeout(
      () => {
        setPhase("reveal");
        setShown(1);
      },
      reduced ? 0 : 1250,
    );
    return () => clearTimeout(id);
  }, [phase, opening.data, reduced]);

  const current = phase === "reveal" ? items[shown - 1] : undefined;
  const bonus = opening.data?.bonus;
  const next = () => {
    if (shown < items.length) setShown(shown + 1);
    else setPhase(hasBonus(bonus) && !reduced ? "bonus" : "summary");
  };
  // Rare and better land with a burst and a chime as the face turns up.
  const faceUp = useCallback((rarity: PackRarity) => {
    const rank = PACK_RARITIES.indexOf(rarity);
    if (rank < 2) return;
    particles.current?.burst([PACK_RARITY_COLOUR[rarity], "#ffffff", "#fde68a"], 40 + rank * 30, 0.8 + rank * 0.2);
    chime(rank);
  }, []);
  const bonusLanded = useCallback(
    (colours: readonly string[], medal: Element | null) => particles.current?.burst(colours, 46, 0.8, medal),
    [],
  );

  return (
    <div
      ref={frameRef}
      className={cn("tcg-screen tcg-nosel", full.fake && "tcg-screen-fake")}
      data-testid="item-pack-stage"
    >
      <div
        className="tcg-stage ipk-stage"
        style={{
          ["--ipk-a" as string]: ITEM_PACK_COLOURS[kind].a,
          ["--ipk-b" as string]: ITEM_PACK_COLOURS[kind].b,
        }}
      >
        <canvas ref={fxRef} className="tcg-fx" aria-hidden />
        {phase === "sealed" && (
          <p className="tcg-hint">
            {note && <span className="tcg-note">{note}</span>}
            Tap the pack or <b>drag along the dashed line</b> to tear it open
            <span className="pkb-odds" data-testid="pack-bonus-odds">
              May also hold: {packBonusText(ITEM_PACK_BONUS)}
            </span>
          </p>
        )}
        {(phase === "sealed" || phase === "tearing") && (
          <div data-testid="item-pack-tear">
            <SealedPack
              kind={kind}
              ripped={phase === "tearing"}
              onTear={tear}
              label={`Open ${ITEM_PACK_SPECS[kind].name}`}
              face={<ItemPackPrint kind={kind} />}
            />
          </div>
        )}
        {opening.isError && (
          <p className="tcg-hint" role="alert">
            The pack would not open. Try again in a moment.
          </p>
        )}
        {current && (
          <ItemReveal
            // Its own component per slot: every item is born face down, whatever the one before it showed.
            key={current.slot}
            item={current}
            kind={kind}
            name={name}
            position={shown}
            total={items.length}
            onFaceUp={faceUp}
            onNext={next}
          />
        )}
        {phase === "bonus" && hasBonus(bonus) && (
          <PackBonusMoment bonus={bonus} onLand={bonusLanded} onDone={() => setPhase("summary")} />
        )}
        {phase === "summary" && (
          <div className="ipk-summary" data-testid="item-pack-summary">
            <h2 className="ipk-summary-title">{ITEM_PACK_SPECS[kind].name}</h2>
            <div className="ipk-summary-grid">
              {items.map((item) => (
                <div
                  key={item.slot}
                  className="ipk-mini"
                  style={{ ["--ipk-r" as string]: PACK_RARITY_COLOUR[item.rarity] }}
                >
                  <PackItemArt itemKey={item.key} name={name} size="tile" />
                  <span className="ipk-mini-name">{packItem(item.key)?.name ?? item.key}</span>
                  <span className="ipk-mini-tag">{item.is_new ? "New" : "Already yours"}</span>
                </div>
              ))}
            </div>
            {hasBonus(bonus) && <PackBonusStrip bonus={bonus} />}
          </div>
        )}
        <div className="tcg-stage-ui">
          {phase === "sealed" && (
            <Button variant="outline" className="ipk-ghost" onClick={tear}>
              Open
            </Button>
          )}
          {phase === "summary" && nextPack && (
            <Button onClick={nextPack.open} data-testid="item-pack-next">
              Open another pack ({nextPack.left})
            </Button>
          )}
          {phase === "summary" && onDone && (
            <Button variant="outline" className="ipk-ghost" onClick={onDone}>
              Done
            </Button>
          )}
          <Button
            variant="outline"
            className="ipk-ghost"
            size="icon"
            onClick={(event) => {
              event.stopPropagation();
              full.toggle();
            }}
            aria-label={full.active ? "Leave full screen" : "Full screen"}
          >
            {full.active ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
