import { PACK_SPECS, type DailyPackClaim, type DailyPackStatus } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { CARDS_ME_KEY, claimDailyPack, DAILY_PACK_KEY, DailyPackError, useDailyPack } from "../../lib/cards-api";
import { COLLECTION_ME_KEY } from "../../lib/collection-api";
import { usePlazaLocation } from "../../plaza-context";
import { useNow } from "../../standby/hooks";
import { markPackShown } from "../../components/cards/pack-toaster";
import { packTitle, PackMini } from "./pack-face";
import "./daily-pack.css";

/** "5h 12m" above an hour, "12m 09s" below it, "0s" once the reset has passed. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  return `${seconds}s`;
}

/** Time left until the next pack, ticking every second; asks `refetch` once the reset passes. */
export function useResetCountdown(status: DailyPackStatus | undefined, refetch: () => void): string {
  const now = useNow(1000);
  const resetAt = status ? Date.parse(status.next_reset_at) : null;
  const latest = useRef(refetch);
  useEffect(() => {
    latest.current = refetch;
  });
  useEffect(() => {
    if (resetAt === null) return;
    // A second of grace, so the server's clock has certainly crossed midnight.
    const id = setTimeout(() => latest.current(), Math.max(0, resetAt - Date.now()) + 1000);
    return () => clearTimeout(id);
  }, [resetAt]);
  return resetAt === null ? "" : formatCountdown(resetAt - now.getTime());
}

/** The streak line: "Day 4 in a row" once claimed, the day a claim would make it before that. */
export function streakLine(status: DailyPackStatus): string {
  if (status.claimed) return `Day ${status.streak} in a row`;
  return status.streak > 0 ? `Claim today for day ${status.streak + 1} in a row` : "Claim every day to build a streak";
}

/** "Streak bonus in 3 days: Deluxe pack", or null while the bonus is off. */
export function bonusLine(status: DailyPackStatus): string | null {
  if (!status.next_bonus) return null;
  const { in_days, tier } = status.next_bonus;
  return `Streak bonus in ${in_days} ${in_days === 1 ? "day" : "days"}: ${PACK_SPECS[tier].label}`;
}

/** A friendly line for a refused claim. */
export function claimMessage(error: unknown): string {
  if (error instanceof DailyPackError) {
    if (error.status === 403) return "Your account is not active, so daily packs are off for you.";
    if (error.status === 409) return "Daily packs are switched off right now.";
  }
  return "Could not claim the pack. Try again in a moment.";
}

/**
 * Claims today's pack. One request at a time: a ref guards the gap before React has re-rendered
 * with `isPending`, so a double click sends a single POST (the server is idempotent anyway).
 */
export function useClaimDailyPack(onClaimed?: (claim: DailyPackClaim) => void) {
  const queries = useQueryClient();
  const busy = useRef(false);
  const mutation = useMutation({
    mutationFn: claimDailyPack,
    onSuccess: (claim) => {
      markPackShown(claim.pack_id);
      void queries.invalidateQueries({ queryKey: DAILY_PACK_KEY });
      void queries.invalidateQueries({ queryKey: CARDS_ME_KEY });
      void queries.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      onClaimed?.(claim);
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  const claim = () => {
    if (busy.current) return;
    busy.current = true;
    mutation.mutate();
  };
  return {
    claim,
    pending: mutation.isPending,
    message: mutation.isError ? claimMessage(mutation.error) : null,
  };
}

/** Shown right after a claim: the pack, its tier and what it promises, and a way to open it. */
function ClaimedDialog({ claim, onClose }: { claim: DailyPackClaim | null; onClose: () => void }) {
  const { href } = usePlazaLocation();
  return (
    <Dialog open={claim !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="daily-pack-dialog" className="tcg-nosel">
        {claim && (
          <>
            <DialogHeader>
              <DialogTitle>{packTitle(claim.tier, claim.category)} added</DialogTitle>
              <DialogDescription>
                {claim.created ? "Your free daily pack is waiting." : "You had already claimed today's pack."}{" "}
                {PACK_SPECS[claim.tier].hint}. Day {claim.streak} in a row.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-center py-2">
              <PackMini kind={claim.tier} category={claim.category} className="w-36!" large />
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" className="max-sm:h-11">
                  Later
                </Button>
              </DialogClose>
              <Button asChild className="max-sm:h-11">
                <Link to={href("/collection/open")} onClick={onClose}>
                  Open it now
                </Link>
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * The Collection hub's daily pack card, one half of the packs row: the pack, two quiet lines and one button. Hidden
 * while the pack is switched off; while it loads, a placeholder of the same height holds its place.
 */
export function DailyPackCard() {
  const { href } = usePlazaLocation();
  const daily = useDailyPack();
  const [claimed, setClaimed] = useState<DailyPackClaim | null>(null);
  const claim = useClaimDailyPack(setClaimed);
  const left = useResetCountdown(daily.data, () => void daily.refetch());

  if (daily.isPending) return <Skeleton className="h-full min-h-28 rounded-xl bg-layer-1" aria-label="Loading" />;
  const status = daily.data;
  if (!status || !status.enabled) return null;

  const tier = status.tier_today;
  const spec = PACK_SPECS[tier];
  const bonus = bonusLine(status);
  const state = status.claimed ? "claimed" : "claimable";
  const streak = `${streakLine(status)}${bonus ? ` · ${bonus}` : ""}`;
  return (
    <>
      <Card
        className="daily-pack flex h-full min-h-28 flex-wrap items-center gap-x-4 gap-y-3"
        data-testid="daily-pack"
        data-state={state}
        data-kind={tier}
      >
        <PackMini kind={tier} category={status.category} className="shrink-0" />
        <div className="flex min-w-40 flex-1 flex-col gap-0.5">
          {status.claimed ? (
            <>
              <div className="flex items-center gap-2">
                <h2 className="truncate text-14 font-semibold">Daily pack</h2>
                <Badge variant="secondary">Claimed</Badge>
              </div>
              <p className="truncate text-13" data-testid="daily-pack-countdown">
                Next pack in {left}
              </p>
            </>
          ) : (
            <>
              <h2 className="truncate text-14 font-semibold">Claim your free daily pack</h2>
              <p className="truncate text-13">
                Today: <b>{packTitle(tier, status.category)}</b> · {spec.hint}
              </p>
            </>
          )}
          <p className="truncate text-12 text-secondary">{streak}</p>
          <p className="truncate text-12 text-secondary" data-testid="streak-freeze">
            Weekends and holidays freeze your streak: skip them and it keeps going.
          </p>
          {claim.message && (
            <p role="alert" className="text-13 text-danger-primary">
              {claim.message}
            </p>
          )}
        </div>
        {!status.claimed && (
          <Button className="shrink-0 max-sm:h-11 @max-xl/page:w-full" disabled={claim.pending} onClick={claim.claim}>
            {claim.pending ? "Claiming…" : "Claim pack"}
          </Button>
        )}
        {status.claimed && !status.claimed.opened && (
          <Button asChild className="shrink-0 max-sm:h-11 @max-xl/page:w-full">
            <Link to={href("/collection/open")}>Open it</Link>
          </Button>
        )}
      </Card>
      <ClaimedDialog claim={claimed} onClose={() => setClaimed(null)} />
    </>
  );
}
