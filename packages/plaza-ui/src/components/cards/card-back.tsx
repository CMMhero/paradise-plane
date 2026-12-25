import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { ParadiseMark } from "./paradise-mark";
import "./card-back.css";

/**
 * The printed back of a card, filling its (positioned) parent. A trading card carries the Paradise Perkasa mark; an item
 * card passes its pack `kind` for the colour and that kind's own sign as children.
 */
export function CardBack({ kind, children, className }: { kind?: string; children?: ReactNode; className?: string }) {
  return (
    <span className={cn("cbk", className)} data-kind={kind} aria-hidden>
      <span className="cbk-ground" />
      <span className="cbk-lines" />
      {children ?? <ParadiseMark fill="currentColor" className="cbk-mark" />}
    </span>
  );
}
