import type { EventStatus } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { STATUS_INFO } from "./format";

export function StatusBadge({ status }: { status: EventStatus }) {
  const info = STATUS_INFO[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-12 font-medium whitespace-nowrap",
        info.className,
      )}
    >
      {info.label}
    </span>
  );
}
