import { editionOf } from "@plaza/contracts";
import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { Button } from "../ui/button";
import { finishLabel, RARITY_INFO, serialText, type CardDef, type Finish, type Rarity } from "./card-model";
import { fitCard, layoutOf } from "./card-fit";
import { CARD_TOTAL } from "./catalog";
import { TcgCard } from "./tcg-card";

export type Inspected = {
  card: CardDef;
  rarity?: Rarity;
  finish?: Finish;
  serial?: number | null;
  total?: number;
  /** Edition ids of the print or of the copies held. */
  editions?: readonly string[];
  /** Every run number held of this card and finish. */
  serials?: readonly number[];
};

/** A card up close on a dimmed backdrop, with stronger tilt. Opened from the book and from a pack summary. */
export function CardInspector({
  inspected,
  onClose,
  container,
  actions,
}: {
  inspected: Inspected | null;
  onClose: () => void;
  /** Where the dialog mounts. A full-screen element shows only its own children, so the pack stage passes itself. */
  container?: HTMLElement | null;
  /** Buttons for what to do with the card (the book's "Hold in lobby"), under it. */
  actions?: ReactNode;
}) {
  return (
    <Dialog.Root open={inspected !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal container={container ?? undefined}>
        <Dialog.Overlay className="tcg-root fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
        <Dialog.Content
          className="tcg-root tcg-nosel fixed inset-0 z-50 grid place-items-center p-4 outline-none"
          onClick={(event) => event.target === event.currentTarget && onClose()}
        >
          {inspected && (
            <>
              <Dialog.Title className="sr-only">
                {inspected.card.name}, {RARITY_INFO[inspected.rarity ?? inspected.card.rarity].label}
                {inspected.finish && inspected.finish !== "standard"
                  ? `, ${finishLabel(inspected.finish, inspected.serial)}`
                  : ""}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Move your cursor or finger across the card to tilt it.
              </Dialog.Description>
              <TcgCard
                card={inspected.card}
                rarity={inspected.rarity}
                finish={inspected.finish}
                serial={inspected.serial}
                editions={inspected.editions}
                total={inspected.total ?? CARD_TOTAL}
                tilt={1.2}
                className="tcg-inspect"
              />
              <FullText inspected={inspected} />
              <Prints inspected={inspected} />
              {actions && (
                <div className="absolute inset-x-4 bottom-14 flex justify-center" data-testid="card-actions">
                  {actions}
                </div>
              )}
              <p className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-13 text-white/60">
                Move your cursor or finger across the card
              </p>
            </>
          )}
          <Dialog.Close asChild>
            <Button
              variant="outline"
              className="absolute top-4 right-4 border-white/20 bg-transparent text-white hover:bg-white/10"
            >
              Close
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The editions and run numbers behind the card, spelled out. */
function Prints({ inspected }: { inspected: NonNullable<Inspected> }) {
  const { finish, serials, editions } = inspected;
  const parts = (editions ?? []).flatMap((id) => editionOf(id)?.name ?? []);
  if (finish && serials?.length) parts.push(`No. ${serials.map((n) => serialText(finish, n)).join(", ")}`);
  if (parts.length === 0) return null;
  return (
    <p
      data-testid="card-prints"
      className="pointer-events-none absolute inset-x-4 top-16 text-center text-13 text-white/80"
    >
      {parts.join(" · ")}
    </p>
  );
}

/** The card's whole text, shown only when the face had to cut something with an ellipsis (a last resort, see card-fit.ts). */
function FullText({ inspected }: { inspected: NonNullable<Inspected> }) {
  const { card, finish } = inspected;
  if (!fitCard(card, layoutOf(finish)).clamped) return null;
  return (
    <div
      data-testid="card-full-text"
      className="absolute inset-x-4 bottom-12 mx-auto max-w-sm rounded-lg bg-black/70 p-3 text-13 text-white/90"
    >
      <p className="font-semibold">{card.typeLine}</p>
      {card.moves.map((move) => (
        <p key={move.name}>
          <b>{move.name}</b>: {move.text}
        </p>
      ))}
      <p className="italic text-white/70">{card.flavor}</p>
    </div>
  );
}
