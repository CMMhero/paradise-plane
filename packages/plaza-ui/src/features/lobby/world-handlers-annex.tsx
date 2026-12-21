import { objectById, roomById, type ServerMetric } from "@plaza/contracts";
import {
  beaconOf,
  crankTo,
  drawConsole,
  drawServerRack,
  drawShelving,
  drawStatusWall,
  nextAisle,
  openAisle,
} from "./annex-draw";
import { onServerAlarm } from "./annex-stats";
import { ArchivePanel } from "./panel-archive";
import { ServerStatsPanel } from "./panel-server";
import { registerPropReplay, type PropPlay } from "./prop-relay";
import type { ObjectHandler, ObjectRunContext, registerObjectHandler } from "./world-objects";
import { chance, foundFeat, over, playFrame, say, sendPlay } from "./world-play";

/**
 * The server room's and the archive's handlers (v2.35). world-objects.ts calls
 * `registerAnnexHandlers(registerObjectHandler)` once its registry exists; taking `register` as an
 * argument keeps this file from importing it at run time (no import cycle).
 *
 * - Racks, the console and the status wall all open the Server status panel; each draws its live
 *   part (LEDs, the console graph, the gauges and the alarm beacon).
 * - The index terminal opens the Archive panel.
 * - The shelving crank opens a new aisle here at once and relays it to the room as a `prop` play
 *   (`n` is the aisle), so everyone in the archive sees the units slide the same way.
 */

const ALARM_TEXT: Record<ServerMetric, string> = {
  cpu: "CPU over 90%",
  mem: "Memory almost full",
  disk: "Disk almost full",
  loopLag: "Server lagging",
  dbPing: "Database slow or down",
};

/** Turns the crank: the next aisle opens for everyone in the room. */
function runCrank({ object }: ObjectRunContext) {
  const now = Date.now();
  const seed = String(now);
  const to = nextAisle(openAisle(), chance(`${playFrame()?.you ?? "anon"}:${seed}`));
  crankTo(to, now);
  say("🗄️ Clunk, clunk…", over(object), 1_800, now);
  foundFeat("crank-archive");
  sendPlay({ kind: "prop", object: object.id, seed, n: to });
}

/** Someone else turned it: the same aisle opens here. */
const replayCrank = ({ n, now }: PropPlay) => {
  if (n !== undefined) crankTo(n, now);
};

export function annexHandlers() {
  return {
    "prop:server-rack": { verb: () => "Check the rack", Panel: ServerStatsPanel, draw: drawServerRack },
    "terminal:server-console": { verb: () => "Open server status", Panel: ServerStatsPanel, draw: drawConsole },
    "screen:server-wall": { verb: () => "Read the status wall", Panel: ServerStatsPanel, draw: drawStatusWall },
    "terminal:archive-index": { verb: () => "Search the archive", Panel: ArchivePanel },
    "prop:compactor": { verb: () => "Crank the shelving", run: runCrank, draw: drawShelving },
  } satisfies Record<string, ObjectHandler>;
}

/** A metric newly crossed its alarm line: a label by the beacon for whoever is in the server room. */
function announceAlarm(alarms: readonly ServerMetric[]) {
  const frame = playFrame();
  if (frame?.room.id !== "server") return;
  const wall = objectById(roomById("server"), "status-wall");
  const at = wall ? beaconOf(wall) : { x: 260, y: 40 };
  say(`🚨 ${alarms.map((metric) => ALARM_TEXT[metric]).join(" · ")}`, { x: at.x + 40, y: at.y + 60 }, 6_000);
}

/** Plugs every handler in through `register`, the crank's replay and the alarm label. Returns the unplug. */
export function registerAnnexHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(annexHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  offs.push(registerPropReplay("prop:compactor", replayCrank), onServerAlarm(announceAlarm));
  return () => offs.forEach((off) => off());
}
