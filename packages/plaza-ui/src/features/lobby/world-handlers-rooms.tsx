import { floorOf, LOBBY_ROOMS, roomsByFloor, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { RoomIcon } from "./line-icon";
import { RECEPTIONIST } from "./reception-draw";
import { nextDeliveries, yardStatus } from "./vehicles";
import type { ObjectHandler, ObjectPanelProps, registerObjectHandler } from "./world-objects";

/**
 * Handlers for the v2.35 rooms: the lobby's receptionist (a Reception panel with the day's
 * greeting, the date and a directory with one-click Go there), the building directory by the lift
 * (the floors written on it live), the garage's delivery board and the gym's board. Nothing here
 * calls the server; Go there switches room like the room picker.
 */

const FUN_LINES = [
  "Visitors sign in here. Colleagues just wave.",
  "The lift is behind you. It has never once been on time, and never once been late.",
  "Lost a parcel? The garage has had three trucks in since breakfast.",
  "The cafe is on Level 3, next to the garden and the gym. The pantry on Level 2 has coffee too.",
  "The gym is up on the roof, next to the nap beds. Choose wisely.",
  "Meeting at ten? Flange and Pipe are on Level 2, off the lounge. Valve is on Level 1, past the office desks.",
  "If the forklift beeps at you, it means it likes you.",
];

/** A greeting for the hour. */
export function greetingAt(at: Date): string {
  const h = at.getHours();
  if (h < 11) return "Good morning";
  if (h < 15) return "Good afternoon";
  if (h < 18) return "Good evening";
  return "Working late";
}

/** The same fun line for everyone all day, a new one tomorrow. */
export const funLineAt = (at: Date): string =>
  FUN_LINES[Math.floor(at.getTime() / 86_400_000) % FUN_LINES.length] ?? FUN_LINES[0]!;

function ReceptionPanel({ room, goToRoom, onClose }: ObjectPanelProps) {
  const [now] = useState(() => new Date());
  const date = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const go = (id: LobbyRoomId) => {
    goToRoom?.(id);
    onClose();
  };
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="rounded-lg bg-layer-1 p-3">
        <p className="text-14 font-medium">
          {greetingAt(now)}! I'm the {RECEPTIONIST.name.toLowerCase()}.
        </p>
        <p className="text-12 text-secondary">{date}</p>
        <p className="mt-2 text-13 text-secondary">{funLineAt(now)}</p>
      </div>
      <section aria-labelledby="reception-directory" className="flex flex-col gap-3">
        <h3 id="reception-directory" className="text-13 font-medium">
          Where do I go?
        </h3>
        {[...roomsByFloor()].reverse().map(({ floor, rooms }) => (
          <div key={floor.id} className="flex flex-col gap-1">
            <p className="text-12 font-medium text-secondary">
              {floor.short} · {floor.name}
            </p>
            <ul className="flex flex-col gap-1">
              {rooms.map((target) => (
                <li key={target.id} className="flex items-center gap-2 rounded-md bg-layer-1 px-2 py-1.5">
                  <RoomIcon room={target} className="mx-1 size-4 text-secondary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-13">{target.name}</span>
                    <span className="block truncate text-12 text-secondary">{target.blurb}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={target.id === room.id || !goToRoom}
                    onClick={() => go(target.id)}
                    aria-label={`Go to the ${target.name}`}
                  >
                    {target.id === room.id ? "Here" : "Go there"}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

/** The floors written on the building directory by the lift, top floor first. */
export function directoryLines(): string[] {
  return [...roomsByFloor()]
    .reverse()
    .map(({ floor, rooms }) => `${floor.short}  ${rooms.map((r) => r.name).join(" · ")}`);
}

function drawDirectory(ctx: CanvasRenderingContext2D, object: RoomObject) {
  const lines = directoryLines();
  const row = (object.h - 22) / lines.length;
  ctx.font = "700 5px sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#1b1f27";
  ctx.textAlign = "center";
  ctx.fillText("DIRECTORY", object.x + object.w / 2, object.y + 9.5);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f4efe2";
  ctx.font = "600 4px sans-serif";
  lines.forEach((line, i) => {
    // On the sign a room goes by its short name, and a long row is set smaller, never squeezed.
    const sign = line.replace(/ (Room|Area)\b/g, "").replace(/\b(Focus|Monitor|Meeting:) /g, "");
    ctx.font = "600 4.4px sans-serif";
    const over = ctx.measureText(sign).width / (object.w - 23);
    if (over > 1) ctx.font = `600 ${(4.4 / over).toFixed(2)}px sans-serif`;
    ctx.fillText(sign, object.x + 18, object.y + 18 + i * row + (row - 3) / 2);
  });
}

function DeliveryPanel() {
  const [now] = useState(() => Date.now());
  const time = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-14 font-medium">{yardStatus(now)}</p>
      <ul className="flex flex-col gap-1">
        {nextDeliveries(now, 6).map(({ at, colour, index }) => (
          <li key={index} className="flex items-center gap-2 rounded-md bg-layer-1 px-2 py-1.5 text-13">
            <span aria-hidden className="size-3 rounded-full" style={{ background: colour }} />
            <span className="flex-1">Box truck, {colour === "#2f6fb5" ? "blue" : "red"}</span>
            <span className="tabular-nums text-secondary">{time(at)}</span>
          </li>
        ))}
      </ul>
      <p className="text-12 text-secondary">
        Trucks reverse in through the roller door. Keep the hatched dock lane clear.
      </p>
    </div>
  );
}

function GymBoardPanel() {
  const machines = new Map<string, string>();
  for (const room of LOBBY_ROOMS)
    if (floorOf(room.id) === "l3")
      for (const object of room.objects)
        if (object.kind === "exercise" && object.bind) machines.set(object.bind, object.label ?? object.bind);
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-14 font-medium">Today's circuit</p>
      <p className="text-12 text-secondary">
        One go on each kind of machine counts for the Gym Lengkap badge; any workout counts for the day.
      </p>
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-13">
        {[...machines.values()].map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ol>
    </div>
  );
}

export function roomHandlers() {
  return {
    "prop:reception": { verb: () => `Talk to the ${RECEPTIONIST.name.toLowerCase()}`, Panel: ReceptionPanel },
    // The rooms and every page, in one list (go-to-panel.tsx).
    "prop:directory": {
      verb: () => "Find a page or room",
      run: ({ openTool }) => openTool("goto"),
      draw: drawDirectory,
    },
    "screen:garage-board": { verb: () => "Check the deliveries", Panel: DeliveryPanel },
    "screen:gym-board": { verb: () => "Read the gym board", Panel: GymBoardPanel },
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs the handlers in through `register` (no import of the registry at run time, so no cycle). */
export function registerRoomHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(roomHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
