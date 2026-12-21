import { LOBBY_ROOMS, roomById, type LobbyPeekPerson, type LobbyRoomId } from "@plaza/contracts";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { drawCamera, stampOf, usePeek } from "./cctv-feed";
import { lobbySession } from "./use-lobby-session";
import type { ObjectPanelProps } from "./world-objects";
import { playFrame } from "./world-play";

/**
 * The security monitors. Polls `GET /api/lobby/peek` while open and shows every other room as a
 * small live camera: the room's still art, people as coloured dots with their initials (away
 * people dimmed) and the room's pets, under scanlines, a vignette and a timestamp.
 *
 * Privacy: the server sends names, looks and positions only. Nothing anyone said, no statuses.
 */

const reducedMotion = (): boolean => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

type CameraProps = {
  room: LobbyRoomId;
  people: readonly LobbyPeekPerson[];
  /** Someone shares a screen there: the camera says so, it never shows the picture. */
  presenting?: boolean;
  big?: boolean;
  still: boolean;
  now: number;
};

function Camera({ room, people, presenting, big, still, now }: CameraProps) {
  const def = roomById(room);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const width = big ? 720 : 360;
  const height = Math.round((width * def.size.height) / def.size.width);
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const paint = () => drawCamera(ctx, room, people, width, height, Date.now());
    paint();
    // Pets keep moving between polls; reduced motion paints only when the people change.
    if (still) return;
    const timer = window.setInterval(paint, 250);
    return () => window.clearInterval(timer);
  }, [room, people, width, height, still]);
  const live = people.filter((person) => !person.away).length;
  return (
    <div className="relative overflow-hidden rounded-lg border border-strong bg-black text-white">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="block w-full"
        style={{ filter: "grayscale(0.55) sepia(0.25) hue-rotate(60deg) contrast(1.1) brightness(0.9)" }}
        role="img"
        aria-label={`${def.name} camera`}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 mix-blend-multiply"
        style={{
          background:
            "repeating-linear-gradient(to bottom, rgba(0,0,0,0.28) 0, rgba(0,0,0,0.28) 1px, transparent 1px, transparent 3px)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)" }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-2 py-1 font-mono text-12">
        <span className="truncate">
          <span aria-hidden>{def.emoji}</span> {def.name}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span
            aria-hidden
            className={cn("size-2 rounded-full bg-danger-primary", !still && "motion-safe:animate-pulse")}
            data-testid="rec-dot"
          />
          REC
        </span>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-2 py-1 font-mono text-12">
        <span>{stampOf(now)}</span>
        {presenting && <span className="rounded bg-black/60 px-1">🖥️ Presenting</span>}
        <span>
          {live} {live === 1 ? "person" : "people"}
          {people.length > live ? ` (+${people.length - live} away)` : ""}
        </span>
      </div>
    </div>
  );
}

export function CctvPanel({ onClose }: ObjectPanelProps) {
  const { peek, failed } = usePeek();
  const now = useClock();
  const [open, setOpen] = useState<LobbyRoomId | null>(null);
  const still = reducedMotion();
  const here = playFrame()?.room.id;
  const known = new Set<string>(LOBBY_ROOMS.map((room) => room.id));
  const rooms = (peek?.rooms ?? []).filter((entry) => entry.room !== here && known.has(entry.room));
  const selected = rooms.find((entry) => entry.room === open) ?? null;

  const goThere = (room: LobbyRoomId) => {
    lobbySession().pickRoom(room);
    onClose();
  };

  return (
    <div data-lobby-app className="@container flex flex-col gap-3 p-4">
      {selected ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={() => setOpen(null)}>
              <ArrowLeft aria-hidden /> Back
            </Button>
            <Button size="sm" onClick={() => goThere(selected.room)}>
              Go there
            </Button>
          </div>
          <Camera
            room={selected.room}
            people={selected.people}
            presenting={selected.presenting}
            big
            still={still}
            now={now}
          />
        </>
      ) : (
        <>
          {peek === null && !failed ? <p className="text-14 text-secondary">Connecting to the cameras...</p> : null}
          {peek === null && failed ? (
            <p className="text-14 text-secondary">The cameras are out of reach. Trying again.</p>
          ) : null}
          {peek !== null && failed ? (
            <p className="text-12 text-secondary">Reconnecting. Showing the last picture.</p>
          ) : null}
          <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
            {rooms.map((entry) => (
              <Button
                variant="ghost"
                key={entry.room}
                type="button"
                className="block h-auto w-full rounded-lg p-0 text-left whitespace-normal"
                aria-label={`Enlarge ${roomById(entry.room).name}`}
                onClick={() => setOpen(entry.room)}
              >
                <Camera room={entry.room} people={entry.people} presenting={entry.presenting} still={still} now={now} />
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
