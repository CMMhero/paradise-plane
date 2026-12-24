import {
  ITEM_PACK_BONUS,
  ITEM_PACK_SPECS,
  packBonusText,
  packItem,
  type ItemPackKind,
  type OpenedItemPack,
} from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Maximize2, Minimize2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chime, rip, unlockAudio, whoosh } from "../../components/cards/card-sounds";
import { prefersReducedMotion } from "../../components/cards/use-tilt";
import { Button } from "../../components/ui/button";
import { COLLECTION_ME_KEY } from "../../lib/collection-api";
import { ITEM_PACKS_KEY, openItemPack } from "../../lib/packs-api";
import { cn } from "../../lib/utils";
import { hasBonus, PackBonusMoment, PackBonusStrip } from "./pack-bonus";
import { createParticles } from "./pack-fx";
import { SealedPack } from "./pack-opening";
import { ItemPackCrest } from "./pack-face";
import { PACK_RARITY_COLOUR, PackItemArt } from "./pack-item-art";
import { useFullscreen } from "./use-fullscreen";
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
 * pack: a small brand line, one centred emblem, the short name, the item count, the reward note.
 */
export function ItemPackPrint({ kind, note }: { kind: ItemPackKind; note?: string | null }) {
  const spec = ITEM_PACK_SPECS[kind];
  return (
    <>
      <div className="tcg-pk-brand">
        <b>PARADISE PLAZA</b>
        <small>· ITEMS</small>
      </div>
      <div className="ipk-print-crest">
        <ItemPackCrest kind={kind} />
      </div>
      <div className="ipk-print-name">
        <b>{spec.name.replace(/ pack$/i, "").toUpperCase()}</b>
        <small>{spec.size} ITEMS PER PACK</small>
      </div>
      <div className="tcg-pk-foot">
        <span>{note ?? spec.blurb}</span>
      </div>
    </>
  );
}

type Phase = "sealed" | "tearing" | "reveal" | "bonus" | "summary";

/** How long each item stays face down before it turns over, by rarity: longer build-up for rarer ones. */
const ITEM_FLIP_MS: Record<string, number> = { common: 300, uncommon: 400, rare: 850, epic: 1200, legendary: 1800 };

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
  const queries = useQueryClient();
  const [phase, setPhase] = useState<Phase>("sealed");
  const [shown, setShown] = useState(0);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<ReturnType<typeof createParticles> | null>(null);
  const opening = useMutation({
    mutationFn: () => openItemPack(packId),
    onSettled: () => {
      void queries.invalidateQueries({ queryKey: ITEM_PACKS_KEY });
      void queries.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      void queries.invalidateQueries({ queryKey: ["xp", "me"] });
    },
  });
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
  // Each item arrives face down and turns over after its rarity's beat (a tap turns it now).
  const [flipped, setFlipped] = useState(reduced);
  useEffect(() => {
    if (!current || reduced) return;
    setFlipped(false);
    const id = setTimeout(() => setFlipped(true), ITEM_FLIP_MS[current.rarity] ?? 400);
    return () => clearTimeout(id);
  }, [current, reduced]);
  useEffect(() => {
    if (!current || !flipped) return;
    const rank = ["common", "uncommon", "rare", "epic", "legendary"].indexOf(current.rarity);
    if (rank >= 2) {
      const colour = PACK_RARITY_COLOUR[current.rarity];
      particles.current?.burst([colour, "#ffffff", "#fde68a"], 40 + rank * 30, 0.8 + rank * 0.2);
      chime(rank);
    }
  }, [current, flipped]);

  const next = () => {
    if (phase !== "reveal") return;
    if (!flipped) {
      setFlipped(true);
      return;
    }
    if (shown < items.length) setShown(shown + 1);
    else setPhase(hasBonus(bonus) && !reduced ? "bonus" : "summary");
  };
  const bonus = opening.data?.bonus;
  const bonusLanded = useCallback(
    (colours: readonly string[], medal: Element | null) => particles.current?.burst(colours, 46, 0.8, medal),
    [],
  );

  return (
    <div ref={frameRef} className={cn("tcg-frame", full.fake && "tcg-frame-fake")} data-testid="item-pack-stage">
      <div
        className="tcg-stage ipk-stage"
        onClick={phase === "reveal" ? next : undefined}
        style={{
          ["--ipk-a" as string]: ITEM_PACK_COLOURS[kind].a,
          ["--ipk-b" as string]: ITEM_PACK_COLOURS[kind].b,
        }}
      >
        <canvas ref={fxRef} className="tcg-fx" aria-hidden />
        {phase === "sealed" && (
          <p className="tcg-hint">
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
              face={<ItemPackPrint kind={kind} note={note} />}
            />
          </div>
        )}
        {opening.isError && (
          <p className="tcg-hint" role="alert">
            The pack would not open. Try again in a moment.
          </p>
        )}
        {current && (
          <div key={current.slot} className="ipk-reveal" data-rarity={current.rarity} data-testid="item-reveal">
            <div
              className={cn("ipk-flipper", !flipped && "ipk-down")}
              data-flipped={flipped || undefined}
              style={{ ["--ipk-r" as string]: PACK_RARITY_COLOUR[current.rarity] }}
            >
              <div className="ipk-back" aria-hidden>
                <span className="ipk-back-icon" data-kind={kind}>
                  <ItemPackCrest kind={kind} />
                </span>
                <b>PLAZA ITEMS</b>
              </div>
              <div className="ipk-card">
                <span className="ipk-rarity">{current.rarity}</span>
                <PackItemArt itemKey={current.key} name={name} size="large" />
                <span className="ipk-item-name">{packItem(current.key)?.name ?? current.key}</span>
                {current.is_new ? (
                  <span className="ipk-tag ipk-tag-new">New</span>
                ) : (
                  <span className="ipk-tag">Already yours</span>
                )}
                {current.pity && <span className="ipk-pity">Pity guarantee</span>}
              </div>
            </div>
            <p className="ipk-count">
              {shown} / {items.length} · tap{" "}
              {!flipped ? "to turn it over" : shown < items.length ? "for the next item" : "for the summary"}
            </p>
          </div>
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
