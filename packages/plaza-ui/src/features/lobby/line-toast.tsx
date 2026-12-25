import type { SwipeWay } from "../../lib/swipe-away";
import { useSwipeAway } from "../../lib/use-swipe-away";
import { cn } from "../../lib/utils";
import { DismissButton } from "../../components/ui/dismiss-button";

const FROM_TOP: readonly SwipeWay[] = ["up", "left", "right"];
const FROM_BOTTOM: readonly SwipeWay[] = ["down", "left", "right"];

/**
 * One line about what just happened ("Someone just took that seat."). It goes by itself after a moment, by a
 * swipe or by its cross. Without `onDismiss` it says how things are now ("Reconnecting…") and stays. Give it
 * the text as its `key`, so a new line never leaves with the old one.
 */
export function LineToast({
  text,
  onDismiss,
  onTop,
  className,
}: {
  text: string;
  onDismiss?: (() => void) | undefined;
  onTop: boolean;
  className?: string;
}) {
  if (!onDismiss)
    return (
      <p role="status" className={cn(className, "max-w-full text-center text-balance")}>
        {text}
      </p>
    );
  return <Leaving text={text} onDismiss={onDismiss} onTop={onTop} className={className} />;
}

function Leaving({
  text,
  onDismiss,
  onTop,
  className,
}: {
  text: string;
  onDismiss: () => void;
  onTop: boolean;
  className?: string | undefined;
}) {
  const { ref, away } = useSwipeAway<HTMLDivElement>({ ways: onTop ? FROM_TOP : FROM_BOTTOM, onAway: onDismiss });
  return (
    <div
      ref={ref}
      data-line-toast
      className={cn(
        className,
        "pointer-events-auto flex max-w-full cursor-default items-center gap-1 pr-1.5 select-none",
      )}
    >
      <p role="status" className="min-w-0 text-center text-balance">
        {text}
      </p>
      <DismissButton
        onClick={away}
        className="relative size-6 min-w-0 after:absolute after:-inset-2.5 max-sm:size-6 max-sm:min-w-0"
      />
    </div>
  );
}
