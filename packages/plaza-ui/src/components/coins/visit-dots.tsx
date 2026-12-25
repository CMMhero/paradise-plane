import { LOGIN_COINS, nextLoginCoins, type VisitState } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import "./coins.css";

const coinsText = (n: number) => `${n} ${n === 1 ? "coin" : "coins"}`;

/** "2 coins in 3 more visit days". */
export function nextVisitText({ stamp, rules }: Pick<VisitState, "stamp" | "rules">): string {
  const { visits, coins } = nextLoginCoins(stamp, rules?.card);
  return visits === 1 ? `Next visit day: ${coinsText(coins)}` : `${coinsText(coins)} in ${visits} more visit days`;
}

/** The seven stamps of a visit card. Paying days show their coins; filled ones are done, today's pops in when `fresh`. */
export function VisitDots({
  visit: { stamp, rules },
  fresh = false,
}: {
  visit: Pick<VisitState, "stamp" | "rules">;
  fresh?: boolean;
}) {
  const card = rules?.card ?? LOGIN_COINS;
  return (
    <ol className="flex items-center gap-1.5" aria-label={`Visit ${stamp} of ${card.length}`}>
      {card.map((coins, i) => {
        const done = i < stamp;
        return (
          <li
            // oxlint-disable-next-line react/no-array-index-key -- seven fixed places
            key={i}
            aria-hidden
            data-done={done || undefined}
            className={cn(
              "grid shrink-0 place-items-center rounded-full font-semibold tabular-nums",
              coins > 0 ? "size-6 text-12" : "size-3",
              done
                ? "bg-[#e0a526] text-[#3d2a00]"
                : coins > 0
                  ? "border border-dashed border-[#e0a526] text-secondary"
                  : "bg-layer-3",
              fresh && i === stamp - 1 && "plaza-stamp-in",
            )}
          >
            {coins > 0 ? coins : ""}
          </li>
        );
      })}
    </ol>
  );
}
