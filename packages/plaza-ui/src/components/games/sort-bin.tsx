import { cn } from "../../lib/utils";

export type BinState = "idle" | "ready" | "open" | "blocked";

/** One bin of a sorting game: a crate with a lid that swings back over a part. A tap drops the selected part. */
export function SortBin({
  binRef,
  label,
  count,
  capacity,
  state,
  mark,
  onPick,
  children,
}: {
  binRef: (node: HTMLElement | null) => void;
  label: string;
  count: number;
  capacity: number;
  state: BinState;
  /** What just happened here: a right part landed, or a wrong one bounced. */
  mark: "ok" | "wrong" | null;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- game board: a drawn crate that takes dropped parts, not a UI button
    <button
      ref={binRef}
      type="button"
      className="pz-bin"
      data-state={state}
      data-mark={mark ?? undefined}
      aria-disabled={state === "idle" || state === "blocked" || undefined}
      aria-label={`${label}, ${count} in it${state === "blocked" ? ", already tried for this one" : ""}`}
      onClick={onPick}
    >
      <span className="pz-bin-lid" aria-hidden />
      <span className="pz-bin-well" data-many={capacity > 3 || undefined}>
        {children}
      </span>
      <span className={cn("pz-bin-plate", label.length > 20 && "text-11!")}>
        <span className="min-w-0">{label}</span>
        {state === "blocked" && <span aria-hidden>✕</span>}
      </span>
    </button>
  );
}
