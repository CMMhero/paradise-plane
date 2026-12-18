import type { UnconfirmedBlock } from "@plaza/contracts";
import { Button } from "../../components/ui/button";
import { ApiError } from "../common/http";
import { clockText, fullDate } from "../common/time";
import { focusErrorText } from "./focus-api";
import { useAnswerBlock } from "./use-focus";

/**
 * Blocks that ran while nobody had the timer open. Nothing was written to Space for them; the
 * person says whether they really worked, and only then is the time logged.
 */
export function UnconfirmedPrompt({ blocks }: { blocks: UnconfirmedBlock[] }) {
  const answer = useAnswerBlock();
  if (blocks.length === 0) return null;
  return (
    <section
      className="flex flex-col gap-3 rounded-xl border border-accent-strong/40 bg-accent-primary/5 p-5"
      aria-labelledby="unconfirmed-heading"
    >
      <h2 id="unconfirmed-heading" className="text-14 font-semibold">
        Did you do this work?
      </h2>
      <p className="text-14 text-secondary">
        The timer ran while Plaza was not open, so nothing was logged in Space yet.
      </p>
      <ul className="flex flex-col divide-y">
        {blocks.map((block) => (
          <li key={block.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
            <p className="min-w-0 flex-1 text-14">
              Did you work on{" "}
              <span className="font-medium">
                {block.item.ref} {block.item.name}
              </span>{" "}
              for <span className="font-medium tabular-nums">{block.minutes} minutes</span>?
              <span className="block text-12 text-secondary">
                {fullDate(new Date(block.started_at))}, started {clockText(new Date(block.started_at))}
              </span>
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={answer.isPending}
                onClick={() => answer.mutate({ id: block.id, answer: "confirm" })}
              >
                Log it
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={answer.isPending}
                onClick={() => answer.mutate({ id: block.id, answer: "discard" })}
              >
                Discard
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="min-h-5 text-14 text-danger-primary" role="alert">
        {answer.isError ? focusErrorText(answer.error instanceof ApiError ? answer.error.code : null) : ""}
      </p>
    </section>
  );
}
