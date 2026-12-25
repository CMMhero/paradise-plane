import { isDeskPhone, type RoomObject } from "@plaza/contracts";
import { Phone, PhoneIncoming, PhoneOff, Search, Video } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { PeopleStyles } from "../../components/cosmetics";
import { PersonAvatar, StatusDot } from "../../components/person-avatar";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import {
  useHostLobbyTools,
  type HostCallKind,
  type HostCallState,
  type HostPhone,
  type HostPhoneContact,
} from "../../host-lobby-tools";
import {
  addRecent,
  ago,
  IDLE_CALL,
  LIFT_MS,
  phoneContacts,
  phoneMotion,
  readRecent,
  type PhoneContact,
  type RecentCall,
} from "./phone";
import { CALL_LIGHT, callLightX, cradleX, CRADLE } from "./room-art-phone";
import { facesAway } from "./desk-side";
import { useLobbyView } from "./use-lobby-session";
import { onCanvas } from "./wardrobe";
import type { ObjectHandler, ObjectPanelProps } from "./world-objects";
import { over, playFrame, readPlay, say, writePlay } from "./world-play";
import { OpenProfile, PersonLink } from "../profiles/profile-popup";

/**
 * The desk phones (v2.35): their panel, the live handset and the ring. Placements are in contracts
 * `lobby-phone.ts`, the still art in room-art-phone.ts, the pure logic in phone.ts.
 *
 * A call is the host's own (`HostLobbyTools.phone`, in Space its chat calls): the phone only dials,
 * and the host rings the other person and shows its call screen over the lobby. The lobby mirrors
 * the call on the phones, for this person only: the handset of the phone in use lifts, and while
 * someone calls them every phone in their room rings and blinks. Nobody else sees it.
 */

const RECENT_KEY = "phone.recent";

// ---------------------------------------------------------------------------------------------
// State: the host's call, and which phone is in use
// ---------------------------------------------------------------------------------------------

let call: HostCallState = IDLE_CALL;
/** The phone whose panel is open (`room:id`), and the one the current call was placed or picked up at. */
let openAt: string | null = null;
let callAt: string | null = null;
/** Per phone: whether it was held on the last frame and since when, for the handset's easing. */
const lastHeld = new Map<string, { held: boolean; since: number }>();

export const phoneKey = (room: string, id: string) => `${room}:${id}`;

const isHeld = (key: string) => openAt === key || (callAt === key && call.status !== "idle");

/** Takes the host's call state (the bridge calls it on every change). */
export function setCall(next: HostCallState, now = Date.now()) {
  const before = call.status;
  call = next;
  if (next.status === "idle") callAt = null;
  // Someone rings you: the phones in your room ring, and one says so.
  if (next.status === "ringing" && before !== "ringing") {
    const frame = playFrame();
    const phone = frame?.room.objects.find(isDeskPhone);
    if (phone) say(next.name ? `${next.name} is calling` : "Ring ring", over(phone), 3_000, now);
  }
}

export const currentCall = (): HostCallState => call;

/** Marks the phone `key` in use while its panel is open. Returns the release. */
function holdPhone(key: string): () => void {
  openAt = key;
  return () => {
    if (openAt === key) openAt = null;
  };
}

/** Resets everything (tests). */
export function resetPhones() {
  call = IDLE_CALL;
  openAt = null;
  callAt = null;
  lastHeld.clear();
}

/**
 * Feeds the host's call state into the phones. Mounted once by the lobby page; renders nothing.
 * Without the host's phone it keeps the phones idle.
 */
export function PhoneBridge() {
  const phone = useHostLobbyTools()?.phone;
  useEffect(() => {
    if (!phone) {
      setCall(IDLE_CALL);
      return;
    }
    setCall(phone.state());
    const off = phone.subscribe(() => setCall(phone.state()));
    return () => {
      off();
      setCall(IDLE_CALL);
    };
  }, [phone]);
  return null;
}

// ---------------------------------------------------------------------------------------------
// Drawing: the handset, its cord, the light and the ring
// ---------------------------------------------------------------------------------------------

const HANDSET = { v: ["#565c66", "#3a3f46", "#272a30"] } as const;

/** The coiled cord from the handset's end (`ax`, `ay`) to the phone's side (`bx`, `by`). */
function cord(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, slack: number) {
  const loops = 9;
  const cx = Math.min(ax, bx) - 3 - slack * 2;
  const cy = (ay + by) / 2 + slack;
  ctx.beginPath();
  for (let i = 0; i <= loops * 6; i++) {
    const t = i / (loops * 6);
    // A quadratic curve with a small sine on it, so it reads as a coil.
    const x = (1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t ** 2 * bx;
    const y = (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t ** 2 * by;
    const wiggle = Math.sin(t * loops * Math.PI * 2) * 0.7;
    if (i === 0) ctx.moveTo(x + wiggle, y);
    else ctx.lineTo(x + wiggle, y + wiggle * 0.4);
  }
  ctx.strokeStyle = "#2a2e34";
  ctx.lineWidth = 0.7;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function fill(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, colours: readonly string[]) {
  // The cel look: the first colour flat, a hard step to the last one over the bottom 30%.
  const gradient = ctx.createLinearGradient(x, y, x, y + h);
  const lit = colours[0] ?? "#000000";
  const dark = colours[colours.length - 1] ?? lit;
  gradient.addColorStop(0, lit);
  gradient.addColorStop(0.7, lit);
  gradient.addColorStop(0.7, dark);
  gradient.addColorStop(1, dark);
  return gradient;
}

/** The handset: a long bar with an earpiece and a mouthpiece, at `x`, `y` (top left), turned by `tilt`. */
function handset(ctx: CanvasRenderingContext2D, x: number, y: number, tilt: number) {
  const { w, h } = CRADLE;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = fill(ctx, 0, 0, h, HANDSET.v);
  // The two ends are fatter than the grip.
  ctx.beginPath();
  ctx.roundRect(0, 0, 3.6, h, 1.6);
  ctx.roundRect(w - 3.6, 0, 3.6, h, 1.6);
  ctx.roundRect(2, 1, w - 4, h - 2.2, 1);
  ctx.fill();
  // A highlight along the top, and the earpiece's holes.
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(1, 0.6, w - 2, 0.8);
  ctx.fillStyle = "#1b1e22";
  for (const dx of [1.1, 2.3]) {
    ctx.beginPath();
    ctx.arc(dx, h / 2, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Short arcs either side of a ringing phone. */
function ringLines(ctx: CanvasRenderingContext2D, o: RoomObject, now: number) {
  const cx = o.x + o.w / 2;
  const cy = o.y + 4;
  const pulse = (now % 500) / 500;
  ctx.strokeStyle = `rgba(255, 214, 102, ${0.85 - pulse * 0.6})`;
  ctx.lineWidth = 0.8;
  ctx.lineCap = "round";
  for (const side of [-1, 1])
    for (const r of [o.w / 2 + 2 + pulse * 2, o.w / 2 + 5 + pulse * 2]) {
      ctx.beginPath();
      const start = side < 0 ? Math.PI * 0.8 : -Math.PI * 0.2;
      ctx.arc(cx, cy, r, start, start + Math.PI * 0.4);
      ctx.stroke();
    }
}

/** Counts phones drawn, for the cost guard's tests. */
export const phoneStats = { drawn: 0 };

/** The live part of a desk phone: the handset in its cradle or lifted, the cord, the light, the ring. */
export const drawDeskPhone: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  if (typeof ctx.getTransform === "function" && !onCanvas(ctx.getTransform(), o, ctx.canvas)) return;
  phoneStats.drawn++;
  const frame = playFrame();
  const key = phoneKey(frame?.room.id ?? "", o.id);
  const held = isHeld(key);
  const last = lastHeld.get(key);
  if (!last || last.held !== held) lastHeld.set(key, { held, since: last ? now : now - LIFT_MS });
  const motion = phoneMotion(call, held, lastHeld.get(key)!.since, now, frame?.reducedMotion ?? false);

  const back = facesAway(o);
  const restX = o.x + cradleX(o) + motion.shake;
  const restY = o.y + CRADLE.y;
  // Lifted: up and to the left, turned a little, with a soft shadow left in the cradle.
  const hx = restX - motion.lift * (back ? -4 : 4);
  const hy = restY - motion.lift * 9;
  if (motion.lift > 0.05) {
    ctx.fillStyle = `rgba(0,0,0,${0.18 * motion.lift})`;
    ctx.beginPath();
    ctx.ellipse(restX + CRADLE.w / 2, restY + CRADLE.h - 0.5, CRADLE.w / 2, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (back) cord(ctx, hx + CRADLE.w - 0.6, hy + CRADLE.h - 0.6, o.x + o.w - 1, o.y + 9, motion.lift * 3);
  else cord(ctx, hx + 0.6, hy + CRADLE.h - 0.6, o.x + 1, o.y + 11, motion.lift * 3);
  handset(ctx, hx, hy, (back ? 0.32 : -0.32) * motion.lift);

  // The call light: red blinking while it rings, amber while you call, green once connected.
  const lightColour =
    call.status === "ringing"
      ? "#ff4d4d"
      : call.status === "connected"
        ? "#4ade80"
        : call.status === "idle"
          ? null
          : "#fbbf24";
  if (motion.light && lightColour) {
    const lx = o.x + callLightX(o);
    const ly = o.y + CALL_LIGHT.y;
    ctx.fillStyle = `${lightColour}55`;
    ctx.beginPath();
    ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lightColour;
    ctx.beginPath();
    ctx.arc(lx, ly, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  if (call.status === "ringing" && !held && !frame?.reducedMotion && motion.shake !== 0) ringLines(ctx, o, now);
};

// ---------------------------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------------------------

/** Without the host's calls (Plaza on its own): says where calls work. */
function NoCalls() {
  return (
    <div data-lobby-app className="flex flex-col items-center gap-2 p-6 text-center">
      <Phone aria-hidden className="size-8 text-secondary" />
      <p className="text-14 font-medium">Calls are available inside Space</p>
      <p className="text-12 text-secondary">
        Open the lobby from Space to call a coworker on this phone. Their phone rings wherever they are in Space.
      </p>
    </div>
  );
}

const STATUS_WORDS: Record<Exclude<HostCallState["status"], "idle">, (name: string) => string> = {
  calling: (name) => `Calling ${name}…`,
  ringing: (name) => `${name} is calling you`,
  connecting: (name) => `Connecting to ${name}…`,
  connected: (name) => `On a call with ${name}`,
};

/** The call in progress, with answer and hang up where the host offers them. */
function CallCard({ phone, state }: { phone: HostPhone; state: HostCallState }) {
  if (state.status === "idle") return null;
  const name = state.name ?? "a coworker";
  const ringing = state.status === "ringing";
  return (
    <section
      aria-label="Current call"
      className={cn(
        "flex flex-col gap-2 rounded-lg p-3",
        ringing ? "bg-warning-subtle ring-2 ring-warning-strong" : "bg-layer-1",
      )}
    >
      <p className="flex items-center gap-2 text-14 font-medium" role="status">
        {ringing ? <PhoneIncoming aria-hidden className="size-4" /> : <Phone aria-hidden className="size-4" />}
        {STATUS_WORDS[state.status](name)}
        {state.video && <span className="text-12 font-regular text-secondary">(video)</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {ringing && phone.answer && (
          <>
            <Button size="sm" onClick={() => phone.answer?.(false)}>
              <Phone aria-hidden />
              Answer
            </Button>
            <Button size="sm" variant="outline" onClick={() => phone.answer?.(true)}>
              <Video aria-hidden />
              Answer with video
            </Button>
          </>
        )}
        {phone.hangUp && (
          <Button size="sm" variant="destructive" onClick={() => phone.hangUp?.()}>
            <PhoneOff aria-hidden />
            {ringing ? "Decline" : "Hang up"}
          </Button>
        )}
      </div>
    </section>
  );
}

function ContactFace({ contact }: { contact: Pick<PhoneContact, "id" | "name" | "avatar" | "photo" | "presence"> }) {
  return (
    <PersonAvatar
      name={contact.name}
      url={contact.photo}
      look={contact.avatar}
      sub={contact.id}
      size={28}
      dot={contact.presence === "offline" ? undefined : <StatusDot status={contact.presence} />}
    />
  );
}

const PRESENCE_WORDS = { online: "In the lobby", away: "Away", offline: "Not in the lobby" } as const;

/** The voice and video buttons of one row. */
function DialButtons({
  name,
  disabled,
  onDial,
}: {
  name: string;
  disabled: boolean;
  onDial: (kind: HostCallKind) => void;
}) {
  return (
    <span className="flex shrink-0 gap-1">
      <Hint label="Voice call">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Voice call ${name}`}
          disabled={disabled}
          onClick={() => onDial("voice")}
        >
          <Phone aria-hidden />
        </Button>
      </Hint>
      <Hint label="Video call">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`Video call ${name}`}
          disabled={disabled}
          onClick={() => onDial("video")}
        >
          <Video aria-hidden />
        </Button>
      </Hint>
    </span>
  );
}

function Dialer({ phone, at }: { phone: HostPhone; at: string }) {
  const state = useSyncExternalStore(phone.subscribe, phone.state, phone.state);
  const view = useLobbyView();
  const [hostContacts, setHostContacts] = useState<readonly HostPhoneContact[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [dialing, setDialing] = useState<string | null>(null);
  const [recent, setRecent] = useState<RecentCall[]>(() => readRecent(readPlay(RECENT_KEY, [])));
  // The clock for "5 min ago", read when the panel opens and after each call.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!phone.contacts) return;
    let live = true;
    phone
      .contacts()
      .then((list) => live && setHostContacts(list))
      .catch(() => live && setLoadFailed(true));
    return () => {
      live = false;
    };
  }, [phone]);

  const online = view.directory?.online;
  const contacts = useMemo(
    () => phoneContacts(online ?? [], hostContacts, view.you, query),
    [online, hostContacts, view.you, query],
  );
  const busy = state.status !== "idle" || dialing !== null;

  const dial = async (person: { id: string; name: string }, kind: HostCallKind) => {
    setDialing(person.id);
    setStatus(null);
    try {
      await phone.call(person.id, kind);
      callAt = at;
      const next = addRecent(recent, { id: person.id, name: person.name, kind, at: Date.now() });
      setRecent(next);
      setNow(Date.now());
      writePlay(RECENT_KEY, next);
    } catch (error) {
      setStatus(error instanceof Error && error.message ? error.message : "That call did not go through. Try again.");
    } finally {
      setDialing(null);
    }
  };

  return (
    <div data-lobby-app className="flex flex-col gap-3 p-3">
      <CallCard phone={phone} state={state} />
      {status && (
        <p className="text-12 text-danger-primary" role="alert">
          {status}
        </p>
      )}
      {recent.length > 0 && !query && (
        <section aria-labelledby="phone-recent" className="flex flex-col gap-1">
          <h3 id="phone-recent" className="text-12 font-medium text-secondary">
            Recent calls
          </h3>
          <ul className="flex flex-col gap-1">
            {recent.map((entry) => (
              <li key={entry.id} className="flex min-h-10 items-center gap-2">
                {entry.kind === "video" ? (
                  <Video aria-hidden className="size-4 text-secondary" />
                ) : (
                  <Phone aria-hidden className="size-4 text-secondary" />
                )}
                <span className="min-w-0 flex-1 text-14">
                  <PersonLink sub={entry.id} name={entry.name} className="block" />
                  <span className="block text-12 text-secondary">{ago(entry.at, now)}</span>
                </span>
                <DialButtons name={entry.name} disabled={busy} onDial={(kind) => void dial(entry, kind)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="relative flex items-center">
        <Search aria-hidden className="pointer-events-none absolute left-2.5 size-4 text-secondary" />
        <Input
          type="search"
          value={query}
          aria-label="Search coworkers"
          placeholder="Search coworkers"
          className="pl-8"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <section aria-labelledby="phone-contacts" className="flex flex-col gap-1">
        <h3 id="phone-contacts" className="text-12 font-medium text-secondary">
          {query ? `${contacts.length} found` : "Coworkers"}
        </h3>
        {contacts.length === 0 ? (
          <p className="text-14 text-secondary">
            {query
              ? "Nobody by that name."
              : loadFailed
                ? "The contact list did not load. Coworkers online in the lobby show here."
                : "Nobody to call yet."}
          </p>
        ) : (
          <PeopleStyles subs={contacts.map((contact) => contact.id)}>
            <ul className="flex flex-col gap-1">
              {contacts.map((contact) => (
                <li key={contact.id} className="flex min-h-10 items-center gap-2">
                  <OpenProfile sub={contact.id} name={contact.name} className="flex-1 gap-2 self-stretch px-1">
                    <ContactFace contact={contact} />
                    <span className="min-w-0 flex-1 text-14">
                      <span className="block truncate font-medium">{contact.name}</span>
                      <span className="block truncate text-12 text-secondary">
                        {dialing === contact.id ? "Dialling…" : (contact.detail ?? PRESENCE_WORDS[contact.presence])}
                      </span>
                    </span>
                  </OpenProfile>
                  <DialButtons name={contact.name} disabled={busy} onDial={(kind) => void dial(contact, kind)} />
                </li>
              ))}
            </ul>
          </PeopleStyles>
        )}
      </section>
    </div>
  );
}

/** A desk phone's panel: the contact list and the call in progress, or where calls work. */
export function PhonePanel({ object, room }: ObjectPanelProps) {
  const phone = useHostLobbyTools()?.phone;
  const at = phoneKey(room.id, object.id);
  useEffect(() => holdPhone(at), [at]);
  return phone ? <Dialer phone={phone} at={at} /> : <NoCalls />;
}

// ---------------------------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------------------------

export function phoneHandlers() {
  return {
    "prop:deskphone": { verb: () => "Use the phone", Panel: PhonePanel, draw: drawDeskPhone },
  } satisfies Record<string, ObjectHandler>;
}
