import type { Finish } from "@plaza/contracts";
import { Hand, Undo2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useHoldCard, useInventory } from "./inventory-api";

/**
 * "Hold in lobby" on a card's detail in the Collection: takes this print in your hand in the lobby
 * (the server only accepts one you own), or puts it away when it is the one you hold now.
 */
export function HoldCardButton({ id, finish }: { id: string; finish: Finish }) {
  const inventory = useInventory();
  const hold = useHoldCard();
  const held = inventory.data?.held_card;
  const on = held?.id === id && held.finish === finish;
  return (
    <Button
      variant={on ? "secondary" : "default"}
      className="min-h-11"
      disabled={inventory.isPending || hold.isPending}
      aria-pressed={on}
      onClick={() => hold.mutate(on ? null : { id, finish })}
    >
      {on ? <Undo2 aria-hidden /> : <Hand aria-hidden />}
      {on ? "Put away" : hold.isError ? "Try again" : "Hold in lobby"}
    </Button>
  );
}
