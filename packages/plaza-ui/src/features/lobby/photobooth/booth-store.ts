import {
  betterOffset,
  clockOffset,
  countdownAt,
  DEFAULT_AVATAR,
  PHOTO_BOOTH_OBJECT,
  PHOTO_INVITE_RANGE,
  photoShotTimes,
  photoShots,
  retakeCell,
  type CountdownView,
  type PhotoConfig,
  type PhotoExpression,
  type PhotoPose,
  type PhotoRefusal,
  type PhotoRequest,
  type PhotoSessionState,
  type RoomObject,
} from "@plaza/contracts";
import { type PhotoWire } from "./photo-events";
import { encodePhoto, type Scene, type ScenePerson } from "./scene";
import { cellOfShot, fillShots } from "./sequence";
import { spotPoint } from "./spots";
import { PoseTimeline, shotPeople } from "./timeline";

export type BoothResult = {
  blob: Blob;
  url: string;
  scene: Scene;
  /** Everyone in the photo: who may save a copy. */
  participants: { sub: string; name: string }[];
  poses: PhotoPose[];
};

export type BoothView = {
  session: PhotoSessionState | null;
  /** You are one of the people in the session. */
  joined: boolean;
  host: boolean;
  /** Somebody else's session is running within reach and you have not answered it. */
  invited: boolean;
  /** `idle` (no session) / `posing` / `countdown` / `composing` / `review` / `error`. */
  phase: "idle" | "posing" | "countdown" | "composing" | "review" | "error";
  countdown: CountdownView | null;
  /** Local time (ms) of the last shutter, for the flash. */
  flashAt: number | null;
  /** Which cell of the picture the last shutter filled (0-based). */
  shot: number;
  /**
   * The still held for each cell this round, in cell order (null: not taken yet). A retake starts
   * from the last picture's stills and replaces one. Empty while posing.
   */
  stills: (ScenePerson[] | null)[];
  /** Server time of each still's shutter (its animation clock), in cell order. */
  stillTimes: (number | null)[];
  /** The cell this round retakes, or null for a full round. */
  retake: number | null;
  refusal: PhotoRefusal | null;
  result: BoothResult | null;
  muted: boolean;
};

export type BoothDeps = {
  send: (request: PhotoRequest) => boolean;
  now: () => number;
  /** You: sub, position and the room's booth object. Null before the first snapshot. */
  self: () => { sub: string; x: number; y: number } | null;
  booth: () => RoomObject | null;
  /** Looks and name of a person in the room (or null: they left). */
  person: (sub: string) => { avatar: ScenePerson["avatar"]; initials: string; name: string } | null;
  roomName: () => string;
  /** Walk toward a point (the lobby session's `walk`), called every frame while moving. */
  walk: (point: { x: number; y: number }, dtMs: number) => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  /** Sound: a countdown tick (`tick`), the shutter (`shutter`). Called unless muted. */
  sound: (kind: "tick" | "shutter" | "ready") => void;
  loadMuted: () => boolean;
  saveMuted: (muted: boolean) => void;
  compose?: (scene: Scene, now: number) => Promise<Blob | null>;
  makeUrl?: (blob: Blob) => string;
  freeUrl?: (url: string) => void;
};

const INITIAL: BoothView = {
  session: null,
  joined: false,
  host: false,
  invited: false,
  phase: "idle",
  countdown: null,
  flashAt: null,
  shot: 0,
  stills: [],
  stillTimes: [],
  retake: null,
  refusal: null,
  result: null,
  muted: false,
};

/**
 * The photo studio's client state: the session the server last sent, the clock offset, the poses
 * as they changed (for each shot), the countdown and capture, the composed result, and walking to
 * your spot. One per tab; `booth-hooks.ts` holds the real one.
 */
export function createBoothStore(deps: BoothDeps) {
  let view: BoothView = { ...INITIAL, muted: deps.loadMuted() };
  const listeners = new Set<() => void>();
  const timeline = new PoseTimeline();
  const declined = new Set<string>();
  let offset: number | null = null;
  let timers: unknown[] = [];
  let capturedFor: string | null = null;
  /** The last composed picture's scene, kept for a retake of one cell until the session ends. */
  let lastScene: Scene | null = null;
  let walkFrame: unknown = null;
  let lastSpot = "";
  let composeToken = 0;
  let lastCapturedAt = 0;

  const emit = () => {
    for (const listener of listeners) listener();
  };
  const set = (patch: Partial<BoothView>) => {
    view = { ...view, ...patch };
    emit();
  };
  const serverNow = () => deps.now() + (offset ?? 0);
  const compose = deps.compose ?? ((scene, at) => encodePhoto(scene, at));
  const makeUrl = deps.makeUrl ?? ((blob) => URL.createObjectURL(blob));
  const freeUrl = deps.freeUrl ?? ((url) => URL.revokeObjectURL(url));

  const clearTimers = () => {
    for (const handle of timers) deps.clearTimer(handle);
    timers = [];
  };
  const later = (ms: number, fn: () => void) => timers.push(deps.setTimer(fn, Math.max(0, ms)));
  const dropResult = () => {
    if (view.result) freeUrl(view.result.url);
  };

  const invitedTo = (session: PhotoSessionState | null): boolean => {
    const self = deps.self();
    const booth = deps.booth();
    if (!session || !self || !booth || session.state === "done") return false;
    if (session.people.some((p) => p.sub === self.sub) || session.people.length >= 8 || declined.has(session.id))
      return false;
    return Math.hypot(booth.stand.x - self.x, booth.stand.y - self.y) <= PHOTO_INVITE_RANGE;
  };

  const phaseOf = (session: PhotoSessionState | null, joined: boolean): BoothView["phase"] => {
    if (!session || !joined) return view.result && !session ? "review" : "idle";
    if (session.state === "countdown")
      return view.phase === "composing" || view.phase === "review" ? view.phase : "countdown";
    if (session.state === "done") return view.result ? "review" : view.phase === "error" ? "error" : "composing";
    return "posing";
  };

  function scene(session: PhotoSessionState, perShot: ScenePerson[][], times: (number | null)[]): Scene {
    return {
      config: session.config,
      shots: perShot,
      shotTimes: times,
      takenAt: new Date(),
      roomName: deps.roomName(),
    };
  }

  const scenePeople = (session: PhotoSessionState): ScenePerson[] =>
    session.people.map((p) => {
      const look = deps.person(p.sub);
      return {
        sub: p.sub,
        name: look?.name || p.name,
        avatar: look?.avatar ?? DEFAULT_AVATAR,
        initials: look?.initials ?? p.name.slice(0, 2).toUpperCase(),
        pose: p.pose,
        expression: p.expression,
      };
    });

  /** Plans the countdown, ticks, shutters and the compose for a session that just started counting. */
  function startCapture(session: PhotoSessionState) {
    if (session.startsAt === null || capturedFor === `${session.id}:${session.startsAt}`) return;
    capturedFor = `${session.id}:${session.startsAt}`;
    clearTimers();
    dropResult();
    composeToken += 1;
    const token = composeToken;
    const startsAt = session.startsAt;
    const layout = session.config.layout;
    const total = photoShots(layout);
    const retake = retakeCell(layout, session.retake);
    const times = photoShotTimes(startsAt, layout, retake);
    const toLocal = (serverAt: number) => serverAt - (offset ?? 0) - deps.now();
    // A retake starts from the last picture's stills (same layout only); a full round from nothing.
    const keep = retake !== null && lastScene?.config.layout === layout && lastScene.shots.length === total;
    const stills: (ScenePerson[] | null)[] = Array.from({ length: total }, (_, i) =>
      keep && i !== retake ? lastScene!.shots[i]! : null,
    );
    const stillTimes: (number | null)[] = Array.from({ length: total }, (_, i) =>
      keep && i !== retake ? (lastScene!.shotTimes?.[i] ?? null) : null,
    );
    set({
      result: null,
      phase: "countdown",
      shot: retake ?? 0,
      retake,
      stills: [...stills],
      stillTimes: [...stillTimes],
    });
    // Ticks on 3, 2, 1.
    for (let i = 0; i < 3; i++) later(toLocal(startsAt + i * 1000), () => deps.sound("tick"));
    times.forEach((at, i) => {
      later(toLocal(at), () => {
        const live = view.session;
        if (!live || live.id !== session.id) return;
        // The people as the timeline had them at the shutter.
        const cell = cellOfShot(i, retake);
        stills[cell] = shotPeople(timeline, scenePeople(live), [at])[0]!;
        stillTimes[cell] = at;
        lastCapturedAt = at;
        if (!view.muted) deps.sound("shutter");
        set({ flashAt: deps.now(), shot: cell, stills: [...stills], stillTimes: [...stillTimes] });
      });
    });
    const last = times[times.length - 1]!;
    later(toLocal(last) + 450, () => {
      if (token !== composeToken) return;
      const live = view.session;
      if (!live || live.id !== session.id) return;
      set({ phase: "composing" });
      // A strip that missed a shot (the tab slept) repeats the nearest good one.
      const full = fillShots(stills, total) ?? Array.from({ length: total }, () => scenePeople(live));
      const fullTimes = Array.from({ length: total }, (_, i) => stillTimes[i] ?? (lastCapturedAt || last));
      const final = scene(live, full, fullTimes);
      void compose(final, lastCapturedAt || last).then((blob) => {
        if (token !== composeToken) return;
        if (!blob) return set({ phase: "error" });
        lastScene = final;
        const everyone = new Map<string, string>();
        for (const shot of full) for (const p of shot) everyone.set(p.sub, p.name);
        deps.sound("ready");
        set({
          phase: "review",
          result: {
            blob,
            url: makeUrl(blob),
            scene: final,
            participants: [...everyone].map(([sub, name]) => ({ sub, name })),
            poses: [...new Set(full.flat().map((p) => p.pose))],
          },
        });
      });
    });
  }

  function onSession(session: PhotoSessionState | null, t: number | undefined) {
    if (t !== undefined) offset = betterOffset(offset, clockOffset(t, deps.now()));
    const self = deps.self();
    const joined = !!session && !!self && session.people.some((p) => p.sub === self.sub);
    if (session && t !== undefined) timeline.record(session.people, t);
    if (!session) {
      clearTimers();
      capturedFor = null;
      lastScene = null;
      stopWalking();
      lastSpot = "";
      const keep = view.result;
      set({
        session: null,
        joined: false,
        host: false,
        invited: false,
        countdown: null,
        phase: keep ? "review" : "idle",
      });
      return;
    }
    if (session.state === "lobby" && capturedFor) {
      // A cancel or a retake: back to posing.
      clearTimers();
      capturedFor = null;
      composeToken += 1;
    }
    if (joined && session.state === "countdown") startCapture(session);
    const next: Partial<BoothView> = {
      session,
      joined,
      host: joined && session.host === self?.sub,
      invited: !joined && invitedTo(session),
      refusal: null,
    };
    view = { ...view, ...next, phase: phaseOf(session, joined) };
    if (view.phase === "posing" && view.stills.length > 0) view = { ...view, stills: [], stillTimes: [], retake: null };
    if (session.state === "lobby" && joined && view.result && view.phase === "posing") {
      // Posing again after a result: the old picture goes.
      dropResult();
      view = { ...view, result: null };
    }
    emit();
    if (joined && session.state !== "done") walkToSpot(session);
  }

  function stopWalking() {
    if (walkFrame !== null) deps.clearTimer(walkFrame);
    walkFrame = null;
  }

  /** Walks you to your numbered spot, straight across the floor, and stops when you arrive. */
  function walkToSpot(session: PhotoSessionState) {
    const self = deps.self();
    const booth = deps.booth();
    if (!self || !booth) return;
    const index = session.people.findIndex((p) => p.sub === self.sub);
    const target = spotPoint(booth, index, session.people.length);
    if (!target) return;
    const key = `${session.id}:${index}:${session.people.length}`;
    if (key === lastSpot) return;
    lastSpot = key;
    stopWalking();
    const started = deps.now();
    let last = started;
    const step = () => {
      const me = deps.self();
      const t = deps.now();
      if (!me || t - started > 6_000 || Math.hypot(target.x - me.x, target.y - me.y) < 3) return stopWalking();
      deps.walk(target, t - last);
      last = t;
      walkFrame = deps.setTimer(step, 33);
    };
    step();
  }

  const request = (r: PhotoRequest) => deps.send(r);
  const booth = () => PHOTO_BOOTH_OBJECT;
  const sid = () => view.session?.id ?? "";

  return {
    getView: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Feeds a server event (the lobby session calls this through `photo-events.ts`). */
    handle(event: PhotoWire) {
      if (event.kind === "photo_session") {
        if (event.object === PHOTO_BOOTH_OBJECT) onSession(event.session, event.t);
      } else if (event.kind === "photo_refused") {
        set({ refusal: event.reason });
      } else if (event.kind === "snapshot") {
        const mine = event.photo?.find((s) => s.object === PHOTO_BOOTH_OBJECT) ?? null;
        onSession(mine, event.t);
      }
    },
    /** Step up to the booth: start a session, or join the one running. Solo is one click, then "Take photo". */
    open: () => request({ kind: "photo_open", object: booth() }),
    join: () => view.session && request({ kind: "photo_join", object: booth(), sid: sid() }),
    decline() {
      if (view.session) declined.add(view.session.id);
      set({ invited: false });
    },
    leave() {
      if (view.session) request({ kind: "photo_leave", object: booth(), sid: sid() });
      dropResult();
      set({ result: null });
    },
    pose: (pose: PhotoPose) => view.session && request({ kind: "photo_set", object: booth(), sid: sid(), pose }),
    expression: (expression: PhotoExpression) =>
      view.session && request({ kind: "photo_set", object: booth(), sid: sid(), expression }),
    config: (config: Partial<PhotoConfig>) =>
      view.session && request({ kind: "photo_config", object: booth(), sid: sid(), config }),
    start: () => view.session && request({ kind: "photo_start", object: booth(), sid: sid() }),
    /**
     * Retake: the host starts another round (the old picture is dropped when the countdown begins).
     * With `cell`, only that cell of a four-shot strip is taken again; the other three stay.
     */
    retake: (cell?: number) =>
      view.session &&
      request(
        cell === undefined
          ? { kind: "photo_start", object: booth(), sid: sid() }
          : { kind: "photo_start", object: booth(), sid: sid(), cell },
      ),
    cancel: () => view.session && request({ kind: "photo_cancel", object: booth(), sid: sid() }),
    end: () => view.session && request({ kind: "photo_end", object: booth(), sid: sid() }),
    setMuted(muted: boolean) {
      deps.saveMuted(muted);
      set({ muted });
    },
    /** What the countdown shows now (the panel calls it on every animation frame while counting). */
    countdownNow(): CountdownView | null {
      const s = view.session;
      if (!s || s.state !== "countdown" || s.startsAt === null) return null;
      return countdownAt(s.startsAt, s.config.layout, serverNow(), s.retake);
    },
    serverNow,
    dispose() {
      clearTimers();
      stopWalking();
      dropResult();
    },
  };
}

export type BoothStore = ReturnType<typeof createBoothStore>;
