import { StickyNote } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { useHostLobbyTools, type HostLobbyTools, type HostSticky } from "../../host-lobby-tools";
import { safeHref } from "../../lib/safe-href";
import { celShade } from "./cel";
import { rgba, shade } from "./room-art-kit";
import { facesAway } from "./desk-side";
import { PAD } from "./room-art-stickies";
import { padKey, padLook, stickyMotion } from "./stickies";
import { onCanvas } from "./wardrobe";
import type { ObjectHandler, ObjectPanelProps } from "./world-objects";
import { playFrame } from "./world-play";

/**
 * The sticky note pads (v2.35): their panel and the live top sheet. Placements are in contracts
 * `lobby-stickies.ts`, the still art in room-art-stickies.ts, the pure logic in stickies.ts.
 *
 * The notes are the host's own (`HostLobbyTools.StickyNotes`, in Space its stickies widget on the
 * person's real workspace stickies): the panel only mounts it. The lobby mirrors the open panel on
 * the pad, for this person only: its top sheet lifts and flutters, then stays curled up until the
 * panel closes. Nobody else sees it.
 */

// ---------------------------------------------------------------------------------------------
// State: which pad is open
// ---------------------------------------------------------------------------------------------

/** The pad whose panel is open (`room:id`). */
let openAt: string | null = null;
/** Per pad: whether it was open on the last frame and since when, for the flutter and the settle. */
const lastOpen = new Map<string, { open: boolean; since: number }>();

export const stickyPadKey = (room: string, id: string) => `${room}:${id}`;

/** Marks the pad `key` open while its panel is. Returns the release. */
function openPad(key: string): () => void {
  openAt = key;
  return () => {
    if (openAt === key) openAt = null;
  };
}

/** Which pad is open now (tests). */
export const openStickyPad = () => openAt;

/** Resets everything (tests). */
export function resetStickyPads() {
  openAt = null;
  lastOpen.clear();
}

// ---------------------------------------------------------------------------------------------
// Drawing: the top sheet, curling and fluttering
// ---------------------------------------------------------------------------------------------

/** Counts pads drawn, for the cost guard's tests. */
export const stickyStats = { drawn: 0 };

/**
 * The live top sheet of a pad: flat, or with its lower right corner curled up (a little at rest on
 * some pads, more while its panel is open), the paler underside of the curl showing and a soft
 * shadow in the corner it uncovers. Two faint lines of writing on it.
 */
export const drawStickyPad: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  if (typeof ctx.getTransform === "function" && !onCanvas(ctx.getTransform(), o, ctx.canvas)) return;
  stickyStats.drawn++;
  const frame = playFrame();
  const key = stickyPadKey(frame?.room.id ?? "", o.id);
  const open = openAt === key;
  const last = lastOpen.get(key);
  // A pad seen for the first time starts settled, so nothing flutters when a room loads.
  if (!last || last.open !== open) lastOpen.set(key, { open, since: last ? now : now - 10_000 });
  const look = padLook(padKey(o));
  const motion = stickyMotion(open, lastOpen.get(key)!.since, now, look.curl, frame?.reducedMotion ?? false);

  const sx = o.x + PAD.x;
  const sy = o.y + PAD.y;
  const { w, h } = PAD;
  // The fold's size along each edge, and how far its tip lifts off the pad.
  const fold = motion.curl * Math.min(w, h) * 0.78;
  // Upside down for us on a desk whose sitter faces us; what lifts still lifts up the screen.
  const back = facesAway(o);
  const up = back ? -1 : 1;
  const lift = (motion.curl * 1.4 + motion.wave) * up;
  // The corner where the fold starts on the right edge and on the bottom edge.
  const rx = sx + w;
  const ry = sy + h - fold;
  const bx = sx + w - fold;
  const by = sy + h - motion.wave * 0.3 * up;

  ctx.save();
  if (back) {
    ctx.translate(sx * 2 + w, sy * 2 + h);
    ctx.rotate(Math.PI);
  }
  if (fold > 0.3) {
    // The shadow the curl casts into the corner it uncovers.
    ctx.fillStyle = `rgba(0,0,0,${0.12 + motion.curl * 0.1})`;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, sy + h);
    ctx.lineTo(bx, sy + h);
    ctx.closePath();
    ctx.fill();
  }

  // The sheet, its corner cut where it folds back.
  ctx.fillStyle = look.paper;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + w, sy);
  ctx.lineTo(rx, fold > 0.3 ? ry : sy + h);
  if (fold > 0.3) ctx.lineTo(bx, by);
  ctx.lineTo(sx, sy + h - motion.wave * 0.3 * up);
  ctx.closePath();
  ctx.fill();

  // The glue strip, and two faint lines of handwriting.
  ctx.fillStyle = rgba(shade(look.paper, -0.25), 0.35);
  ctx.fillRect(sx + 0.4, sy + 0.3, w - 0.8, 1.4);
  ctx.strokeStyle = "rgba(60,60,90,0.38)";
  ctx.lineWidth = 0.45;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(sx + 1.6, sy + 3.6);
  ctx.quadraticCurveTo(sx + 4.5, sy + 3, sx + w - 2.2, sy + 3.7);
  ctx.moveTo(sx + 1.6, sy + 5.8);
  ctx.quadraticCurveTo(sx + 4, sy + 5.3, sx + w * 0.62, sy + 5.9);
  ctx.stroke();

  if (fold <= 0.3) return ctx.restore();
  // The curl: the sheet's underside folded back over it, its tip lifted towards the middle.
  const tipX = rx - fold * 1.05;
  const tipY = sy + h - fold * 1.05 - lift;
  // The underside in the flat shade tone (the cel look: one hard step, no blend).
  ctx.fillStyle = celShade(look.paper, 0.14);
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.quadraticCurveTo(rx - fold * 0.35, ry - lift * 0.4, tipX, tipY);
  ctx.quadraticCurveTo(bx - lift * 0.4, by - fold * 0.35, bx, by);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(shade(look.paper, -0.3), 0.45);
  ctx.lineWidth = 0.3;
  ctx.stroke();
  ctx.restore();
};

// ---------------------------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------------------------

/** Without the host's stickies (Plaza on its own): says where they work. */
function NoStickies() {
  return (
    <div data-lobby-app className="flex flex-col items-center gap-2 p-6 text-center">
      <StickyNote aria-hidden className="size-8 text-secondary" />
      <p className="text-14 font-medium">Stickies are available inside Space</p>
      <p className="text-12 text-secondary">
        Open the lobby from Space to read and write your stickies on this pad. They are the same notes as on your Space
        home.
      </p>
    </div>
  );
}

/**
 * The host offers its stickies only to read (`stickies`, no `StickyNotes`): the notes as paper
 * cards, and a link to edit them in the host.
 */
function ReadOnlyStickies({ tools, read }: { tools: HostLobbyTools; read: () => Promise<readonly HostSticky[]> }) {
  const [notes, setNotes] = useState<readonly HostSticky[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    read()
      .then((list) => live && setNotes(list))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [read]);
  const href = safeHref(tools.links?.stickies);
  return (
    <div data-lobby-app className="flex flex-col gap-3 p-3">
      {failed ? (
        <p className="text-14 text-secondary" role="alert">
          Your stickies did not load. Try again in a moment.
        </p>
      ) : notes === null ? (
        <p className="text-14 text-secondary" role="status">
          Loading your stickies…
        </p>
      ) : notes.length === 0 ? (
        <p className="text-14 text-secondary">No stickies yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className="min-h-20 rounded-md p-2 text-12 break-words whitespace-pre-line text-[#1f2328] shadow-raised-100"
              style={{ background: note.color ?? "#fde68a" }}
            >
              {note.title && <span className="mb-1 block font-semibold">{note.title}</span>}
              <span className="line-clamp-6">{note.text}</span>
            </li>
          ))}
        </ul>
      )}
      {href && (
        <Button asChild variant="outline" size="sm" className="self-start">
          <a href={href} target="_blank" rel="noopener noreferrer">
            {tools.hostName ? `Edit in ${tools.hostName}` : "Edit in a new tab"}
          </a>
        </Button>
      )}
    </div>
  );
}

/** A pad's panel: the host's own stickies, a read-only list, or where stickies work. */
export function StickiesPanel({ object, room, onClose }: ObjectPanelProps) {
  const tools = useHostLobbyTools();
  const at = stickyPadKey(room.id, object.id);
  useEffect(() => openPad(at), [at]);
  const StickyNotes = tools?.StickyNotes;
  if (StickyNotes)
    return (
      <div data-lobby-app className="p-3">
        <StickyNotes onClose={onClose} />
      </div>
    );
  if (tools?.stickies) return <ReadOnlyStickies tools={tools} read={tools.stickies} />;
  return <NoStickies />;
}

// ---------------------------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------------------------

export function stickyHandlers() {
  return {
    "prop:stickypad": { verb: () => "Open your stickies", Panel: StickiesPanel, draw: drawStickyPad },
  } satisfies Record<string, ObjectHandler>;
}
