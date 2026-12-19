import type { ReactNode } from "react";
import { useIdle, useViewportCover } from "./hooks";
import "./standby.css";

const HIDE_CHROME_AFTER_MS = 3000;

/**
 * Standby owns the whole viewport. It is fixed to it, so no host layout (Space's header, sidebar
 * and padding) can sit around it, and it keeps the notch and home bar clear. After a few quiet
 * seconds the cursor and every control fade out; any input brings them back.
 */
export function StandbyShell({ children }: { children: ReactNode }) {
  const idle = useIdle(HIDE_CHROME_AFTER_MS);
  useViewportCover();
  return (
    <div className="sb-shell bg-canvas" data-idle={idle}>
      {children}
    </div>
  );
}
