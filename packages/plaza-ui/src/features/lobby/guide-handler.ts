import { MASCOTS } from "@plaza/contracts";
import { drawMascotAlone } from "./mascots";
import type { registerObjectHandler } from "./world-objects";

/** E on Pipo opens his guide (guide-panel.tsx). */
export function registerGuideHandlers(register: typeof registerObjectHandler): void {
  register("prop:mascot-pipo", {
    verb: () => `Talk to ${MASCOTS.pipo.name}`,
    run: ({ openPanel }) => openPanel?.("guide"),
    draw: drawMascotAlone,
  });
}
