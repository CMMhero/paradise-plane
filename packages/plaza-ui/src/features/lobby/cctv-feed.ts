import { roomById, type LobbyPeek, type LobbyPeekPerson, type LobbyRoomId } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { ApiError } from "../common/http";
import { fetchLobbyPeek } from "./lobby-api";
import { petsInRoom, petStateAt } from "./pets";
import { paintRoom } from "./room-art";
import { onCanvasReset } from "./canvas-reset";

/** The security monitors' polling and drawing (see panel-cctv.tsx). Privacy: names and positions only, nothing said. */

export const POLL_MS = 3_000;
export const MAX_BACKOFF_MS = 30_000;

/** The wait before the next ask: the poll rhythm, doubling with each failure in a row (a 429 included). */
export const pollDelay = (failures: number): number =>
  failures <= 0 ? POLL_MS : Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** failures);

export const art = new Map<LobbyRoomId, HTMLCanvasElement>();
// A GPU reset wipes the rooms' pictures blank (canvas-reset.ts).
onCanvasReset(() => art.clear());
export const artOf = (room: LobbyRoomId): HTMLCanvasElement => {
  let canvas = art.get(room);
  if (!canvas) {
    canvas = paintRoom(roomById(room));
    art.set(room, canvas);
  }
  return canvas;
};

/** Polls the cameras while mounted: one request at a time, paused with the tab, slower after errors. */
export function usePeek(): { peek: LobbyPeek | null; failed: boolean } {
  const [peek, setPeek] = useState<LobbyPeek | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let failures = 0;
    let timer: number | undefined;
    let inFlight = false;
    const schedule = (ms: number) => {
      window.clearTimeout(timer);
      if (alive) timer = window.setTimeout(tick, ms);
    };
    const tick = async () => {
      if (!alive || inFlight) return;
      if (document.hidden) return; // resumes on visibilitychange
      inFlight = true;
      try {
        const next = await fetchLobbyPeek();
        if (!alive) return;
        failures = 0;
        setFailed(false);
        setPeek(next);
      } catch (error) {
        if (!alive) return;
        failures += 1;
        // A 429 means we were too quick: wait at least a full backoff step.
        if (error instanceof ApiError && error.status === 429) failures = Math.max(failures, 1);
        setFailed(true);
      } finally {
        inFlight = false;
        schedule(pollDelay(failures));
      }
    };
    const onVisible = () => {
      if (!document.hidden && !inFlight) {
        window.clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    void tick();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return { peek, failed };
}

export const pad = (n: number) => String(n).padStart(2, "0");
/** The device's local date and time: 2026-12-20 14:03:09. */
export const stampOf = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Draws one camera frame: art, pets, people. */
export function drawCamera(
  ctx: CanvasRenderingContext2D,
  roomId: LobbyRoomId,
  people: readonly LobbyPeekPerson[],
  width: number,
  height: number,
  now: number,
): void {
  const room = roomById(roomId);
  const s = width / room.size.width;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(artOf(roomId), 0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.max(9, width / 28)}px sans-serif`;
  for (const pet of petsInRoom(roomId)) {
    const at = petStateAt(pet, now);
    // A head with two ears: pointed for a cat, hanging for a dog.
    const [x, y, p] = [at.x * s, at.y * s, Math.max(3, width / 90)];
    ctx.fillStyle = pet.species === "cat" ? "#d9a066" : "#a8743f";
    ctx.beginPath();
    ctx.arc(x, y, p, 0, Math.PI * 2);
    for (const e of [-1, 1]) {
      const up = pet.species === "cat" ? -1.5 : 0.7;
      ctx.moveTo(x + e * p * 0.2, y - p * 0.8);
      ctx.lineTo(x + e * p * 1.15, y + up * p);
      ctx.lineTo(x + e * p, y - p * 0.1);
    }
    ctx.fill();
  }
  const r = Math.max(5, width / 44);
  ctx.font = `700 ${Math.round(r * 1.1)}px sans-serif`;
  for (const person of people) {
    ctx.globalAlpha = person.away ? 0.4 : 1;
    ctx.fillStyle = person.avatar.color;
    ctx.beginPath();
    ctx.arc(person.x * s, person.y * s, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fillText(person.initials.slice(0, 2), person.x * s, person.y * s + 0.5);
  }
  ctx.globalAlpha = 1;
}
