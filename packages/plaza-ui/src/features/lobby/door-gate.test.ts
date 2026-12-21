import { doorAt, doorFrom, LOBBY_ROOMS, roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { createDoorGate, DOOR_COOLDOWN_MS, DOOR_REARM_MARGIN, doorToEnter, resetDoorGate } from "./door-gate";

const hallway = roomById("hallway");
const door = hallway.doors[0]!;
const inDoor = { x: door.x + door.w / 2, y: door.y + door.h / 2 };
/** A spot well away from every door of the hallway. */
const away = { x: (hallway.walk.minX + hallway.walk.maxX) / 2, y: (hallway.walk.minY + hallway.walk.maxY) / 2 };

describe("walking into a door", () => {
  test("arriving inside a door (or walking on in it) does nothing until you step out and back in", () => {
    const gate = createDoorGate(0);
    // Arrived in the doorway, still walking (a key held through the fade): never bounced on.
    for (let t = 0; t <= 5_000; t += 16) expect(doorToEnter(gate, hallway, inDoor, true, t)).toBeNull();
    // Out, then back in, after the cooldown: through.
    expect(doorToEnter(gate, hallway, away, true, 5_100)).toBeNull();
    expect(doorToEnter(gate, hallway, inDoor, true, 5_200)?.id).toBe(door.id);
  });

  test("no door fires within the cooldown after arriving, even one walked straight into", () => {
    const gate = createDoorGate(1_000);
    expect(doorToEnter(gate, hallway, away, true, 1_000)).toBeNull();
    expect(doorToEnter(gate, hallway, inDoor, true, 1_000 + DOOR_COOLDOWN_MS - 1)).toBeNull();
    expect(doorToEnter(gate, hallway, inDoor, true, 1_000 + DOOR_COOLDOWN_MS)?.id).toBe(door.id);
  });

  test("standing in a door never takes you through; a door that fired waits for you to leave it again", () => {
    const gate = createDoorGate(0);
    doorToEnter(gate, hallway, away, false, 0);
    expect(doorToEnter(gate, hallway, inDoor, false, 2_000)).toBeNull();
    expect(doorToEnter(gate, hallway, inDoor, true, 2_016)?.id).toBe(door.id);
    // Refused (full): walking on inside the door asks nothing more, however long.
    for (let t = 2_032; t < 6_000; t += 16) expect(doorToEnter(gate, hallway, inDoor, true, t)).toBeNull();
  });

  test("the door's edge is not out of it: leaving means a few units clear", () => {
    const gate = createDoorGate(0);
    const edge = { x: door.x - DOOR_REARM_MARGIN / 2, y: inDoor.y };
    expect(doorToEnter(gate, hallway, edge, true, 1_000)).toBeNull();
    expect(gate.cleared).toBe(false);
    resetDoorGate(gate, 0);
    expect(doorToEnter(gate, hallway, away, true, 1_000)).toBeNull();
    expect(gate.cleared).toBe(true);
  });

  test("every arrival spot of every room is outside every door, so walking on from it never bounces", () => {
    for (const room of LOBBY_ROOMS)
      for (const out of room.doors) {
        const arrival = doorFrom(room, out.to)!;
        expect(doorAt(room, arrival.arrive), `${room.id} from ${out.to}`).toBeNull();
      }
  });
});
