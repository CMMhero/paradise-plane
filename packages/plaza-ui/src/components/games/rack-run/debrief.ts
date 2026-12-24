import { findBin, RACK_RUN_LESSONS, type RackRunLoad, type RackRunToday, type Warehouse } from "@plaza/contracts";
import { goodsLine, inSentence } from "./session";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Where a load belonged, in the words of the rule behind it. */
export function placeOf(load: RackRunLoad, today: RackRunToday, warehouse: Warehouse): string {
  if (load.dir === "out") return `The oldest lot, in ${load.answer}, goes to an OUT lane. ${RACK_RUN_LESSONS.fifo.why}`;
  if (load.hold) return `Quality area: ${load.hold.toLowerCase()}. ${RACK_RUN_LESSONS.hold.why}`;
  const { bay, level } = findBin(warehouse.bays, load.answer ?? "")!;
  const { heavy, light } = today.limits;
  const weight = `${load.weight} kg is ${level === 1 ? `over ${heavy}, so level 1` : level === 3 ? `under ${light}, so level 3` : `between ${light} and ${heavy}, so level 2`}`;
  const rack =
    bay.zone === "cantilever"
      ? "Pipe goes on the cantilever"
      : `Rack ${bay.rack} is ${inSentence(today.signs.racks["ABCD".indexOf(bay.rack)]!)}`;
  const why =
    load.lesson === "zone" && load.material !== "stainless"
      ? "Steels that look alike get their own racks, so the wrong grade never ships."
      : RACK_RUN_LESSONS[load.lesson ?? "level"].why;
  return `${load.answer}: ${rack}, ${load.size} is bay ${bay.code.slice(-2)}, ${weight}. ${why}`;
}

/** The end screen's line or two: what was right, what was wrong and why, and what planning would have saved. */
export function debrief(today: RackRunToday): string {
  const missed = new Set(today.mistakes.map((entry) => entry.load));
  const clean = today.loads.filter((load) => load.placed && !missed.has(load.id)).length;
  const lines = [`${clean} of ${plural(today.loads.length, "load")} right first time.`];
  const worst = today.mistakes[0];
  if (worst) {
    const load = today.loads.find((entry) => entry.id === worst.load)!;
    lines.push(
      `${capital(goodsLine(load))} did not belong ${worst.why === "fifo" ? `on the truck from ${worst.bin}` : `in ${worst.bin}`}. ${RACK_RUN_LESSONS[worst.why].why}`,
    );
  } else if (today.plan && today.plan.extra_s >= 5)
    lines.push(`A better order saves about ${today.plan.extra_s} seconds: ${today.plan.best.join(", ")}.`);
  else if (today.plan) lines.push("You also picked the shortest order: a delivery in, an order out on the way back.");
  return lines.join(" ");
}
