import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Card } from "./card";

/** A titled card that starts closed. Its content is only made while it is open, so nothing loads before that. */
export function FoldSection({ heading, children }: { heading: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <Card className="flex flex-col gap-4" role="region" aria-labelledby={`${bodyId}-heading`}>
      <h2 id={`${bodyId}-heading`} className="text-14 font-semibold">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
          className="h-auto gap-1.5 rounded-md p-0 text-14 font-semibold hover:bg-transparent"
        >
          <Chevron className="size-4" aria-hidden />
          {heading}
        </Button>
      </h2>
      <div id={bodyId} hidden={!open} className="flex flex-col gap-4">
        {open && children()}
      </div>
    </Card>
  );
}
