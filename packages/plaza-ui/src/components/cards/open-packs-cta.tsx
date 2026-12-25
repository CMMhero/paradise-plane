import { Gift } from "lucide-react";
import { Link } from "react-router";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

/** How the CTA reads for `count` waiting packs. */
export const packsLabel = (count: number) => `Open packs (${count})`;

/** Where the level card lives: a call to action while unopened packs wait. Renders nothing otherwise. */
export function OpenPacksCta() {
  const { href } = usePlazaLocation();
  const me = useCardsMe({ poll: false });
  const count = me.data?.packs.length ?? 0;
  if (count === 0) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3" aria-label="Packs waiting">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-accent-primary/10 text-accent-primary">
          <Gift className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col">
          <span className="text-14 font-semibold">
            {count === 1 ? "1 pack is waiting" : `${count} packs are waiting`}
          </span>
          <span className="text-13 text-secondary">
            Each level-up brings a card pack, a better one at every 5th and 10th level.
          </span>
        </div>
      </div>
      <Button asChild>
        <Link to={href("/collection/open")}>{packsLabel(count)}</Link>
      </Button>
    </Card>
  );
}
