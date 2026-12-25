import {
  heldCardOf,
  inventoryItem,
  type LobbyHeldCard,
  AVATAR_RADIUS,
  areaAt,
  clampToWalk,
  followRoute,
  freeSpot,
  INTERACT_RANGE,
  inUseRange,
  objectAt,
  objectById,
  seatOf,
  SIT_RANGE,
  TRAIN_GAP,
  type LobbyFloorId,
  type LobbyInteraction,
  type LobbyRoomDef,
  type LobbyRoomId,
  type NavRoute,
  type RoomDoor,
  type RoomObject,
  type Seat,
} from "@plaza/contracts";
import { knockedOn } from "./world-restroom";
import { HELD_CARD_ID } from "./held-card-toy";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  cameraCentre,
  clampLook,
  createFollow,
  decayGlide,
  dragLook,
  easeZoom,
  follow,
  leadLimit,
  GLIDE_HOLD_MS,
  pastPanThreshold,
  pinchZoom,
  wheelZoom,
  type PanStore,
  type ZoomStore,
} from "./camera";
import type { CardAnchor } from "./dm/person-card";
import { createDirector, createRoam, roam } from "./camera-director";
import { stopWatch, watchedAt, watchNow } from "./camera-watch";
import { cinemaNow, cinemaState, panPush } from "./cinema";
import { takeFrame } from "./cinema-capture";
import { frameRect } from "./cinema-frame";
import { poseAt, renderTime } from "./interp";
import { ARRIVAL_MS, arrivalHolds, arrivalLag, comingEffect, setOff } from "./arrival-fx";
import { storeWidth } from "./canvas-store";
import { lerp } from "./procedural";
import { drawScene, type DoorSign, type DrawPerson, placeRiders } from "./lobby-draw";
import { figureInView, viewBox } from "./cull";
import { FramePacer, type Want } from "./frame-pace";
import { FALLBACK_FONT, watchFont } from "./lobby-font";
import {
  cameraFor,
  emoteAt,
  pruneLeavers,
  roomToScreen,
  screenToRoom,
  guessSeat,
  settleSeat,
  takenSeats,
  type Camera,
  type LobbyState,
  type Point,
} from "./lobby-state";
import { shownAt, type Intent } from "./motion";
import { approachPoint, isTap, tapTarget, type Placed, type TapTarget } from "./person-pick";
import { photoCache } from "./photo-cache";
import { prepareAround } from "./room-around";
import { edgesOf } from "./room-edges";
import { COVER_WAIT_MS, coverStep, roomTransition, type RoomCover } from "./room-cover";
import { doorwayAt, drawLeaving, SLIDE_MS, slideCamera, slideEase, takeLeaving, type Leaving } from "./room-slide";
import { RoomLayer } from "./room-layer";
import { disposeLight } from "./light-frame";
import { watchCanvas } from "./canvas-reset";
import { clearFigureCache } from "./figure-draw";
import { guarded, reportOnce } from "./draw-guard";
import { cloudCover, currentWeather, rainAmount } from "./weather";
import { drawSeasonOverlay } from "./season-decor";
import { SeasonGreeting } from "./season-greeting";
import { useLobbySeason } from "./use-season";
import { currentLobbyTheme, showLobbyTheme } from "./lobby-theme";
import { WALK_KEYS } from "./shortcuts";
import { objectVerb } from "./world-objects";
import { createDoorGate, doorToEnter, resetDoorGate } from "./door-gate";
import { PetLayer, setActivePetLayer } from "./pets-layer";
import { stepCritters } from "./critters";
import { pickUpPlane, stepPlay } from "./world-fx";
import { needsSpot, placeOnStations, stationNow, stepAside, useSpot, veiled } from "./stations";
import { touchUses } from "./touch";
import { say, setPlayFrame } from "./world-play";
import { eggTap, stepEggs } from "./easter-eggs";
import { golfActive, golfFocus, tickGolf } from "./minigolf-game";
import { FOLLOW_LOST_MS, followAction, followNow, leadsThem, stopFollow, type FollowTarget } from "./follow";
import { trainOf, TrainView } from "./train";
import { cancelJourney, journeyAction, journeyNow, startJourney } from "./map-journey";
import type { Foot, InteractStore } from "./interact-store";
import { chooseTarget, collectTargets, targetAtTap, type InteractTarget } from "./interact-targets";
import { hoverHits, HoverTracker, pickHover, type HoverHit } from "./interact-hover";
import { gapToItem, seatBottom } from "./thing-outline";
import { footOf } from "./interact-prompt";
import { restSpotOf } from "./world-draw";
import { busyActing } from "./act";
import { stepVacuum } from "./vacuum";
import { midRise } from "./figure-anim";
import { itemRunOn, itemVerb } from "./world-items";
import { DOUBLE_TAP_MS, isDoubleTap, jumpAge } from "./jump";
import { trainOffer } from "./train-offer";
import { placeTogether, TOGETHER } from "./together";

const MAX_FRAME_MS = 100;
/** After a keyboard Tab into the room its focus ring shows this long, then goes away. */
const RING_MS = 2_500;
/** Seats this close to you get a hint ring. */
/** A target pinned with Tab is let go once you walk this far from where you pinned it. */
const PIN_RELEASE = 40;
/** E goes through a door this close to you. */
export const DOOR_RANGE = 70;
/** CSS pixels at the bottom of the stage under the floating action bar: the camera keeps the room above it. */
export const BAR_INSET = 68;

/** Input shared by the canvas, the joystick, the keyboard and the buttons over the room. Mutated outside React. */
export type Controls = {
  /** Walking keys held, as `WALK_KEYS` keys. */
  keys: Set<string>;
  /** The joystick, each axis -1 to 1. */
  joy: Point;
  /**
   * Where a tapped or picked walk goes. Set it with `walkTo` (anything that assigns it directly,
   * like the pets and mini golf, still works: the route is planned from its value each frame).
   */
  target: Point | null;
  /** The route round blocks to `target` (lobby-nav.ts), planned on the first frame after it changes. */
  route: NavRoute | null;
  /** Where this frame's walk aims: the next waypoint of `route`, eased round corners. */
  aim: Point | null;
  /** A seat we are walking to; claimed once we are close. */
  pendingSeat: string | null;
  /** A wave, high five or pat picked from someone's card while out of reach: we walk up, then send it. */
  pendingInteract: { sub: string; action: LobbyInteraction; walking: boolean; blocked?: boolean } | null;
  /** A room object we tapped and are walking to (its `stand` spot); used once we get there. */
  pendingUse: string | null;
};

export const createControls = (): Controls => ({
  keys: new Set(),
  joy: { x: 0, y: 0 },
  target: null,
  route: null,
  aim: null,
  pendingSeat: null,
  pendingInteract: null,
  pendingUse: null,
});

/**
 * The room's `Controls`, made once and held in a ref: every reader and writer (the frame loop, key
 * and pointer handlers, the joystick) works on `.current` outside render, never on a prop or state.
 */
export function useControls(): MutableRefObject<Controls> {
  const ref = useRef<Controls | null>(null);
  if (ref.current === null) ref.current = createControls();
  return ref as MutableRefObject<Controls>;
}

/**
 * Sends a wave, high five or pat to `sub` from the next frame, walking up first when they are out
 * of reach (the server drops interactions from afar). Any key or the stick cancels the walk.
 */
export function queueInteraction(controls: Controls, sub: string, action: LobbyInteraction): void {
  controls.pendingSeat = null;
  controls.pendingInteract = { sub, action, walking: false };
}

/** Walk to `seat` and sit (or lie down) on arrival, dropping any other walk-up. For E and Z. */
export function walkToSeat(controls: Controls, seat: Seat): void {
  controls.pendingInteract = null;
  controls.pendingUse = null;
  controls.pendingSeat = seat.id;
  walkTo(controls, { x: seat.x, y: seat.y });
}

/**
 * Walk to `point` (or stop, with null) round whatever stands in the way. The route is planned
 * once, on the next frame, against the room you are in then (`steerWalk`); a new call drops the
 * old route. The pending seat, object or person is left to the caller.
 */
export function walkTo(controls: Controls, point: Point | null): void {
  controls.target = point;
  controls.route = null;
  controls.aim = null;
}

/** Near enough to sit down, by the server's own measure (`SIT_RANGE`), less a step it may not have heard of yet. */
const nearSeat = (seat: Seat, pos: Point) => Math.hypot(seat.x - pos.x, seat.y - pos.y) <= SIT_RANGE - 2;

/**
 * One frame of a tapped walk: follows (and plans, and re-plans) the route to `controls.target`
 * and sets `controls.aim`. At the end of the route the walk is over: a goal that could not be
 * reached also drops the seat or person it was for, so it is not planned again every frame.
 */
export function steerWalk(controls: Controls, room: LobbyRoomDef, pos: Point, now: number): void {
  if (!controls.target) {
    controls.route = null;
    controls.aim = null;
    return;
  }
  const step = followRoute(controls.route, room, pos, controls.target, now);
  if (step.kind === "walk") {
    controls.route = step.route;
    controls.aim = step.aim;
    return;
  }
  walkTo(controls, null);
  if (!step.reached) {
    // A seat is solid (lobby-solids.ts): the walk ends at its edge, from where you sit down.
    const seat = seatOf(room, controls.pendingSeat);
    if (!seat || !nearSeat(seat, pos)) controls.pendingSeat = null;
    // As near as it goes: the canvas sends it from here when they are still in reach, else drops it.
    if (controls.pendingInteract) controls.pendingInteract.blocked = true;
  }
}

/** What the person is pressing, as one intent: keys and the joystick beat a tapped spot. */
export function intentOf(controls: Controls): Intent {
  let dx = controls.joy.x;
  let dy = controls.joy.y;
  for (const key of controls.keys) {
    const direction = WALK_KEYS[key];
    if (direction) {
      dx += direction.x;
      dy += direction.y;
    }
  }
  if (dx !== 0 || dy !== 0) return { dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)) };
  const aim = controls.target ? (controls.aim ?? controls.target) : null;
  return aim ? { tx: aim.x, ty: aim.y } : null;
}

/** The prompt's offer for the item in your hand (lobby-inventory.ts), or null. */
function carryOffer(carry: string | null | undefined, card?: LobbyHeldCard) {
  // A card in the hand is held up, not played (held-card-toy.ts).
  const print = carry ? null : heldCardOf(card);
  if (print) return { id: HELD_CARD_ID, name: print.card.name, verb: "Show card", emoji: "🃏" };
  const item = inventoryItem(carry);
  return item ? { id: item.id, name: item.name, verb: itemVerb(item), emoji: item.emoji } : null;
}

/** What the page offers a seated person besides getting up (see `collectTargets`): the desk's computer, a focus block. */
export type SeatOffers = { computer: string | null; focus: boolean };

/**
 * A finger (or the mouse) down on the canvas. `drag`: it moved past `PAN_THRESHOLD` (or is a
 * middle or right button) and pans the map; it never taps. `pinched`: it took part in a pinch and
 * neither pans nor taps. `v` is its recent speed in CSS px per ms, `t` the time of its last move.
 */
type Finger = { start: Point; at: Point; drag: boolean; pinched: boolean; v: Point; t: number };

/** A frame as the lobby's trace hook records it (`window.__lobbyTrace`, set by measurement scripts). */
type TraceFrame = { t: number; p: [string, number, number][] };

type Props = {
  room: LobbyRoomDef;
  /** Everything the server told us, and you predicted. Mutated outside React; this component only reads it. */
  stateRef: { readonly current: LobbyState };
  controls: MutableRefObject<Controls>;
  /** People per room, for the signs over the Hallway's doors. */
  counts: Partial<Record<LobbyRoomId, number>>;
  /** One frame of your walking (see `LobbySession.walk`). */
  onWalk: (intent: Intent, dtMs: number) => void;
  onSit: (seat: string) => void;
  /** You walked into a door. */
  onDoor: (door: RoomDoor) => void;
  /** Someone else was tapped: where they stand on screen, in stage CSS pixels. Never walks you anywhere. */
  onPersonTap: (sub: string, at: CardAnchor) => void;
  /** You reached someone after picking a wave, high five or pat out of reach (`queueInteraction`). */
  onInteract: (sub: string, action: LobbyInteraction) => void;
  /** You reached an object you tapped (a coffee machine, a rack): use it. */
  onUseObject: (object: RoomObject) => void;
  /** The zoom the person asked for; the canvas eases towards it and writes wheel and pinch into it. */
  zoom: ZoomStore;
  /** Drag to look around (camera.ts): the canvas writes drags into it and follows you again once it clears. */
  pan: PanStore;
  /** Seated: what else the prompt offers beside getting up. Read each frame, never through a render. */
  offers?: SeatOffers;
  /** A request for a door or the lift is out, or the fade is up (a journey from the map waits). */
  isTravelling?: () => boolean;
  /** The fade between two rooms: the next one is painted under it (room-cover.ts). */
  cover?: Pick<RoomCover, "coveredFor" | "onShown" | "way">;
  /** A journey from the map reached the lift: ride it to `floor`. */
  onLift?: (object: string, floor: LobbyFloorId) => void;
  /** What you can act on from here (interact-targets.ts): the frame loop writes it, the prompt and E read it. */
  interact?: InteractStore;
  /** An app or panel is open over the room: the target ring is not drawn, as the prompt is not shown. */
  ringHidden?: boolean;
  /** Where the card's width is going (a panel opening or closing beside it), CSS pixels: see canvas-store.ts. */
  targetWidth?: number;
  /** Kept clear of the room at the bottom, CSS pixels. 0: the room fills the card and the bar floats over it. */
  insetBottom?: number;
  /** A sheet hides all but the rim of the room: it is drawn just often enough to stay in step. */
  covered?: boolean;
  /** Two quick taps on your own figure: jump (jump.ts). */
  onSelfDoubleTap?: () => void;
  /** `/follow`: where someone is (their room), from the directory; null when not online. */
  locate?: (sub: string) => { room: LobbyRoomId } | null;
  /** Your own desk was clicked: open its computer, as E does while the pointer is on it. */
  onTarget?: (target: InteractTarget) => void;
  /** An admin may follow into admin-only rooms. */
  isAdmin?: boolean;
};

/**
 * The room, drawn on a canvas that fills its container. Drawing runs on its own clock
 * (requestAnimationFrame with the real frame time), apart from the network: you walk by
 * prediction, others are drawn from their tracks at the timeline's render time. Per-frame data
 * lives in refs; React never re-renders for a frame. How often it draws is up to `FramePacer`
 * (frame-pace.ts): about 60 a second, on a phone 30 while nobody moves; stops while the tab is hidden.
 */
export function LobbyCanvas({
  room,
  stateRef,
  controls: controlsRef,
  counts,
  onWalk,
  onSit,
  onDoor,
  onPersonTap,
  onInteract,
  onUseObject,
  offers,
  zoom,
  pan,
  interact,
  ringHidden = false,
  covered = false,
  targetWidth = 0,
  insetBottom = BAR_INSET,
  isTravelling,
  cover,
  onLift,
  onSelfDoubleTap,
  onTarget,
  locate,
  isAdmin = false,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringTimer = useRef(0);
  const probeRef = useRef<HTMLSpanElement>(null);
  const camera = useRef<Camera>({ scale: 1, x: 0, y: 0 });
  const drawn = useRef<Placed[]>([]);
  /** The room just left, until the camera has slid off it (room-slide.ts). */
  const leavingRef = useRef<Leaving | null>(null);
  /** The room's cats and dogs (pets-layer.ts), for taps. */
  const petsRef = useRef<PetLayer | null>(null);
  /** Fingers (and the mouse) down on the canvas, by pointer id: where each started and is now. */
  const pointers = useRef(new Map<number, Finger>());
  /** A two-finger pinch in progress; its fingers never count as a tap. */
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  /** A flick's leftover speed after a drag, CSS px per ms; the frame loop glides the look with it. */
  const glide = useRef<Point>({ x: 0, y: 0 });
  /** The card's width: the canvas can be wider for a moment (canvas-store.ts). */
  const cardWidth = useRef(0);
  /** What the mouse is on at a point of the canvas, by the last frame (interact-hover.ts). */
  const pointedAt = useRef<(at: Point) => HoverHit[]>(() => []);
  /** The last tap on your own figure, for a double tap (a jump). */
  const selfTap = useRef(-Infinity);
  const ownCard = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(ownCard.current), []);
  const live = useRef({
    counts,
    onWalk,
    onSit,
    onDoor,
    offers,
    onInteract,
    onUseObject,
    isTravelling,
    cover,
    onLift,
    locate,
    isAdmin,
    ringHidden,
    covered,
    targetWidth,
    insetBottom,
  });
  useLayoutEffect(() => {
    live.current = {
      counts,
      onWalk,
      onSit,
      onDoor,
      offers,
      onInteract,
      onUseObject,
      isTravelling,
      cover,
      onLift,
      locate,
      isAdmin,
      ringHidden,
      covered,
      targetWidth,
      insetBottom,
    };
  });
  const season = useLobbySeason()?.id ?? null;

  useEffect(() => {
    const controls = controlsRef.current;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    // Opaque: the room fills it, and the browser need not blend it with the page behind.
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!wrap || !canvas || !ctx) return;

    // The viewer's Plaza theme pins the sky and weather while the room is up (lobby-theme.ts).
    showLobbyTheme(true);
    const layer = {
      season,
      weather: () => ({ cloud: cloudCover(currentWeather()), rain: rainAmount(currentWeather()) }),
      theme: currentLobbyTheme,
    };
    const art = new RoomLayer(room, layer);
    /** Cinematic mode and the camera on someone else (camera-director.ts). */
    const director = createDirector();
    const roaming = createRoam();
    // A GPU reset wipes every cached canvas: this one losing its context repaints them all.
    watchCanvas(canvas);
    const pets = new PetLayer(room, season);
    petsRef.current = pets;
    setActivePetLayer(pets);
    let accent = "#3c64b1";
    const readAccent = () => {
      const value = probeRef.current ? getComputedStyle(probeRef.current).backgroundColor : "";
      if (value) accent = value;
    };
    readAccent();
    const themeWatcher = new MutationObserver(readAccent);
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const pacer = new FramePacer(() => coarse.matches);
    /** What the last frame showed: someone walking or the camera on the move, or a room at rest. */
    let lively = true;
    const want = (): Want => (live.current.covered ? "covered" : lively ? "fast" : "calm");

    let font = FALLBACK_FONT;
    const stopFont = watchFont(
      () => wrap,
      (family) => {
        // Called again with the same family once the face has loaded: figure sprites keyed by the
        // family name were painted in the fallback, so they repaint now.
        if (family === font) clearFigureCache();
        font = family;
      },
    );

    /** The canvas, and the card that shows it: the camera, taps and bounds go by the card. */
    let view = { width: 0, height: 0 };
    const box = { width: 0, height: 0 };
    let boxSince = 0;
    const measure = () => {
      const width = Math.floor(wrap.clientWidth);
      if (width !== box.width) boxSince = performance.now();
      box.width = cardWidth.current = width;
      box.height = Math.floor(wrap.clientHeight);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(wrap);
    window.addEventListener("resize", measure);
    measure();

    /** Wheel and trackpad pinch zoom the room whenever the pointer is over it, no click first.
     * Only here: the listener is on the canvas, so the panels, the HUD and the page around the
     * stage (Space's content area) scroll as usual. Non-passive, so preventDefault keeps the page
     * still while the room zooms. */
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      zoom.set(wheelZoom(zoom.get(), event.deltaY, event.deltaMode, event.ctrlKey), { instant: event.ctrlKey });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    let shownZoom = zoom.get();
    /** The camera glides after you with a little look-ahead (camera.ts); a fresh room starts centred on you. */
    const followCam = createFollow();
    /** The look of the last panned frame: when the pan clears, the camera glides back from there. */
    let lastLook: Point | null = null;
    // A new room (or a remount) always starts on you.
    pan.clear();
    glide.current = { x: 0, y: 0 };
    let lastFrame = 0;
    /** The camera of the last frame, to see whether it moves. */
    let wasAt: Camera = camera.current;
    /** Your feet and the pets as the last frame drew them, for the interaction prompt's anchors and pats. */
    let shownSelf: Point | null = null;
    let shownCarrying = false;
    /** Under you as you are drawn, or under your bed: where hints about you hang. */
    let shownFoot: Foot | null = null;
    const hover = new HoverTracker();
    const stopHover = hover.listen(canvas, (over) => over.closest("[data-interact-prompt]") !== null);
    const gapTo = gapToItem(room);
    /** What the nearest-thing rule showed last: what the pointer is on does not count for its hysteresis. */
    let settled: string | null = null;
    /** Whose back you were on last frame. */
    let wasRiding: string | null = null;
    let lastPets: ReturnType<PetLayer["frame"]> | undefined;
    interact?.setView(() =>
      box.width === 0
        ? null
        : {
            project: (p) => roomToScreen(camera.current, p.x, p.y),
            scale: camera.current.scale,
            self: shownSelf,
            foot: shownFoot,
            people: drawn.current,
            you: stateRef.current.you,
            carrying: shownCarrying,
            seats: room.seats,
            stage: box,
          },
    );
    interact?.setPatter((petId) => {
      const d = lastPets?.items.find((item) => item.pet.id === petId);
      const me = stateRef.current.self;
      if (!d || !me) return;
      controls.pendingInteract = null;
      controls.pendingSeat = null;
      controls.pendingUse = null;
      pets.tap({ x: d.x, y: d.y }, me.pos, controls, Date.now());
    });
    /**
     * When walking into a door counts (door-gate.ts): shut on every arrival (a new room state or a
     * new you in it) until you step out of every door area, and for a moment whatever you do.
     */
    const gate = createDoorGate(Date.now());
    let arrival: { state: LobbyState; self: object } | null = null;
    /** The leg of a journey from the map last walked towards, and when (re-asked if the walk ended short). */
    const legWalk = { key: "", at: 0 };
    /** The last goal a `/follow` walked to in this room. */
    let followGoal: (Point & { at: number }) | null = null;
    /** When the one you follow was last in the directory: between two rooms they are in neither for a moment. */
    let followSeen = { sub: "", at: 0 };
    /** The server walks you along in a train; `released` once you steer or tap away, before it has heard. */
    let towed = false;
    let released = false;
    const train = new TrainView();
    let raf = 0;
    /** This room has not been drawn yet, or not said so. */
    let entering: "covered" | "drawing" | null = "covered";
    const enteredAt = performance.now();
    /** Through a door into the room beside the last one: that one's picture, and when the slide began. */
    let leaving = leavingRef.current;
    leavingRef.current = null;
    const way = live.current.cover?.way ?? "pick";
    if (
      leaving &&
      (leaving.room.id === room.id ||
        roomTransition({ way, from: leaving.room.id, to: room.id, reducedMotion: motion.matches }) !== "slide")
    )
      leaving = null;
    let slidAt: number | null = null;
    let ready = false;

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      try {
        step(ts);
      } catch (error) {
        // Never out of the loop: the next frame runs, and draws, whatever this one hit.
        reportOnce("lobby frame", error);
      }
    };

    const step = (ts: number) => {
      if (!pacer.due(ts, want())) return;
      const began = performance.now();
      const dt = Math.min(MAX_FRAME_MS, lastFrame ? ts - lastFrame : 16);
      lastFrame = ts;
      if (box.width === 0 || box.height === 0) return;
      // The last room stays as it was while this one is painted and until you are in it: then the camera sets off.
      if (leaving && slidAt === null) {
        if (!ready) {
          const { scale } = cameraFor(room, box, null, live.current.insetBottom, zoom.get());
          art.frame(scale * pacer.dpr(window.devicePixelRatio), Date.now());
          ready = true;
          return;
        }
        const here = stateRef.current;
        if ((!here.self || here.room.id !== room.id) && began - enteredAt < COVER_WAIT_MS) return;
        slidAt = began;
        entering = "drawing";
      }
      if (entering === "covered") {
        const step = coverStep(live.current.cover?.coveredFor() ?? null, !motion.matches);
        if (step === "wait") return;
        if (step === "prepare") {
          const { scale } = cameraFor(room, box, null, live.current.insetBottom, zoom.get());
          art.frame(scale * pacer.dpr(window.devicePixelRatio), Date.now());
          return;
        }
        entering = "drawing";
      }
      const store = storeWidth(view.width, box.width, live.current.targetWidth, began - boxSince);
      if (store !== view.width || box.height !== view.height) view = { width: store, height: box.height };
      const now = Date.now();
      const state = stateRef.current;
      const dpr = pacer.dpr(window.devicePixelRatio);
      const pxW = Math.round(view.width * dpr);
      const pxH = Math.round(view.height * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
        canvas.style.width = `${view.width}px`;
        canvas.style.height = `${view.height}px`;
      }

      const you = state.you ? state.people.get(state.you) : undefined;
      const self = state.self;
      const renderT = renderTime(state.timeline, now);
      // Whoever just came in is drawn standing in their arrival effect, and sets off after it.
      for (const { arrival, person, track } of state.people.values())
        track.lag = arrival && arrivalLag(arrival, comingEffect(person.avatar, arrival.how), now, motion.matches);
      let local: Point | null = null;
      /** Walked along by the server this frame. */
      let walked = false;
      // The room in `state` can run a frame ahead of this effect's `room` while React catches up
      // with a room change: nothing is walked, used or entered against the wrong room's map.
      if (you && self && state.room.id === room.id) {
        try {
          if (arrival?.state !== state || arrival.self !== self) {
            arrival = { state, self };
            resetDoorGate(gate, now);
            legWalk.key = "";
            followGoal = null;
            // A walk tapped, a seat or object picked in the last room means nothing here: left over,
            // it walked people straight into this room's doors.
            walkTo(controls, null);
            controls.pendingSeat = null;
            controls.pendingInteract = null;
            controls.pendingUse = null;
            pan.clear();
          }
          // A journey started from the map: walk to the next door or the lift, and ask for it there. The
          // session's room-change cooldown decides when a request goes out, so asking every frame is safe.
          const trip = journeyNow();
          if (trip) {
            const action = journeyAction(trip, {
              room: room.id,
              pos: self.pos,
              now,
              travelling: live.current.isTravelling?.() ?? false,
            });
            if (action.kind === "walk") {
              if (legWalk.key !== action.key || (!controls.target && now - legWalk.at > 1_500)) {
                legWalk.key = action.key;
                legWalk.at = now;
                controls.pendingSeat = null;
                controls.pendingInteract = null;
                controls.pendingUse = null;
                walkTo(controls, action.to);
              }
            } else if (action.kind === "door") live.current.onDoor(action.door);
            else if (action.kind === "lift") live.current.onLift?.(action.object, action.floor);
            else if (action.kind === "done" || action.kind === "cancel") cancelJourney();
          }
          // `/follow`: walk behind them, through doors when they change rooms (follow.ts).
          const following = followNow();
          const wasTowed = towed;
          if (you.back === null || (following && !("dx" in (intentOf(controls) ?? {})))) released = false;
          towed = you.back !== null && !released;
          if (towed && !wasTowed) {
            // In line now: the walk up to it is over.
            walkTo(controls, null);
            followGoal = null;
          } else if (towed && (controls.target || controls.pendingSeat || controls.pendingUse)) {
            // Tapped or asked to go somewhere else: out of the line.
            released = true;
            towed = false;
            stopFollow("moved");
          }
          const where = following ? (live.current.locate?.(following.sub) ?? null) : null;
          if (following && (where || followSeen.sub !== following.sub)) followSeen = { sub: following.sub, at: now };
          if (following && (where || now - followSeen.at > FOLLOW_LOST_MS)) {
            // Several behind one person walk as a train: you walk up to whoever is just ahead of you in it.
            const line = trainOf(
              [...state.people.values()].map((entry) => entry.person),
              you.person.sub,
            );
            if (leadsThem(line, you.person.sub, following.sub)) stopFollow("leads");
            const ahead = line ? line[line.indexOf(you.person.sub) - 1] : following.sub;
            const pos = drawn.current.find((person) => person.sub === ahead)?.pos ?? null;
            const target: FollowTarget = where ? { ...where, pos: where.room === room.id ? pos : null } : null;
            const trip = journeyNow();
            const step = followAction({
              room: room.id,
              pos: self.pos,
              now,
              target,
              isAdmin: live.current.isAdmin,
              lastGoal: followGoal,
              journeyRoom: trip?.target.room ?? null,
            });
            if (!followNow()) {
              // You lead: nothing to walk up to, and no trip back to them.
              if (trip?.target.label === following.name) cancelJourney();
            } else if (step.kind === "stop") {
              stopFollow(step.reason);
              if (trip) cancelJourney();
            } else if (towed) {
              // The server walks you, through doors too.
              if (trip) cancelJourney();
            } else if (step.kind === "journey") {
              if (!startJourney({ room: step.room, at: null, label: following.name }, room.id, now))
                stopFollow("no_way");
            } else {
              // Arrived in their room: the journey's walk to the entrance gives way to them.
              if (trip && trip.target.room === room.id && target?.pos) cancelJourney();
              if (step.kind === "walk") {
                followGoal = { ...step.to, at: now };
                controls.pendingSeat = null;
                controls.pendingInteract = null;
                controls.pendingUse = null;
                // Not `walkTo`: keeps the route and re-plans only once they moved off it.
                controls.target = step.to;
              }
            }
          }
          const reach = controls.pendingInteract;
          if (reach) {
            // Follow them as they move (their last drawn spot); send once in reach.
            const them = drawn.current.find((person) => person.sub === reach.sub)?.pos ?? null;
            const stop = them && !reach.blocked ? approachPoint(self.pos, them, TOGETHER[reach.action].gap) : null;
            if (!them || !stop) {
              controls.pendingInteract = null;
              if (reach.walking) walkTo(controls, null);
              if (them && Math.hypot(them.x - self.pos.x, them.y - self.pos.y) <= INTERACT_RANGE)
                live.current.onInteract(reach.sub, reach.action);
            } else {
              reach.walking = true;
              // Not `walkTo`: a goal that follows someone keeps its route and only re-plans once
              // they have moved off it (`followRoute`).
              controls.target = stop;
            }
          }
          // Round desks, ponds and racks, not into them: aims this frame's walk at the route's next waypoint.
          steerWalk(controls, room, self.pos, now);
          const steering = intentOf(controls);
          // Coming in with an effect you stay in it: what you press or tap meanwhile waits in `controls`.
          const came = you.arrival;
          const coming = comingEffect(you.person.avatar, came?.how ?? "in");
          const held = !towed && !you.person.riding && arrivalHolds(came, coming, now, motion.matches);
          const intent = held ? null : steering;
          settleSeat(state, now);
          const goal = held ? null : seatOf(room, controls.pendingSeat);
          // Turning round and going down over the last step, not after it.
          if (goal && you.person.seat === null && !takenSeats(state).has(goal.id)) {
            const near = goal.kind === "bed" || goal.kind === "hammock" ? 26 : 14;
            const end = controls.route?.path.at(-1) ?? self.pos;
            const left = Math.min(
              Math.hypot(goal.x - self.pos.x, goal.y - self.pos.y),
              controls.route?.path.length === 1 && nearSeat(goal, end)
                ? Math.hypot(end.x - self.pos.x, end.y - self.pos.y)
                : Infinity,
            );
            if (left < near) guessSeat(state, goal.id, now);
          }
          // Walking off starts getting up in this very frame; the server hears of it with the steps.
          if (intent && you.person.seat !== null && you.person.seat !== goal?.id) guessSeat(state, null, now);
          const seated = seatOf(room, you.person.seat) !== null;
          // Seated and not steering: stay put. Any key, stick or tap walks off the seat.
          live.current.onWalk(seated && !intent ? null : intent, dt * setOff(came, coming, now, motion.matches));
          if ("dx" in (steering ?? {})) {
            // Steering by hand ends a tapped walk (and a journey from the map, and a /follow): letting go must not resume it.
            walkTo(controls, null);
            cancelJourney();
            stopFollow("moved");
            released = true;
            towed = false;
            controls.pendingSeat = null;
            controls.pendingInteract = null;
            controls.pendingUse = null;
            // Walking by hand brings the camera back to you after a look around; a free camera in
            // cinematic mode stays put, so you can walk through the shot.
            stopWatch("moved");
            if (!cinemaNow()) pan.clear();
            interact?.pin(null);
            hover.steered();
          }
          pets.steer(self.pos, controls, intent !== null && "dx" in intent, now);
          if (controls.target) {
            const goal = clampToWalk(room, controls.target);
            if (Math.hypot(goal.x - self.pos.x, goal.y - self.pos.y) < 0.01) walkTo(controls, null);
          }
          const pending = held ? null : seatOf(room, controls.pendingSeat);
          // Claim on arrival, not before: a step sent after the claim would walk off the seat again.
          if (pending && !controls.target && nearSeat(pending, self.pos)) {
            controls.pendingSeat = null;
            walkTo(controls, null);
            live.current.onSit(pending.id);
          }
          const using = held ? null : objectById(room, controls.pendingUse);
          // Used on arrival at its spot, or once standing still within reach (a block cut the walk short).
          if (using && (!controls.target || (!self.moving && !needsSpot(using) && inUseRange(using, self.pos)))) {
            controls.pendingUse = null;
            walkTo(controls, null);
            if (inUseRange(using, self.pos)) live.current.onUseObject(using);
          }
          const carrier = you.person.riding ?? null;
          // On someone's back or in a train their doors are yours: yours do not open by themselves.
          const door = carrier || towed ? null : doorToEnter(gate, room, self.pos, self.moving, now);
          if (door) live.current.onDoor(door);
          const back = carrier ? state.people.get(carrier) : undefined;
          if (back || towed) {
            // Carried or walked along: drawn like the others, from what the server says.
            const pose = back ? poseAt(back.track, renderT, 0) : poseAt(you.track, renderT, dt);
            self.offset = { x: 0, y: 0 };
            self.facing = pose.moving ? pose.facing : (back ?? you).person.facing;
            walked = !back && pose.moving;
            local = train.settle(you.person.sub, back ? "carried" : "towed", pose, dt);
          } else local = train.settle(you.person.sub, "self", shownAt(self, dt), dt);
          local = { x: local.x, y: local.y };
          train.lead(local);
          train.keep(state.people);
        } catch (error) {
          // Walking broke this frame: still draw the room, with you where you were.
          reportOnce("lobby walk", error);
          local = self.pos;
        }
      }

      const standing = self !== null && !you?.person.seat && !you?.person.riding;

      shownZoom = zoom.takeInstant() ? zoom.get() : easeZoom(shownZoom, zoom.get(), dt, motion.matches);
      const bottom = live.current.insetBottom;
      let look = pan.get();
      if (!look && lastLook && !motion.matches) {
        // Recentred: glide back from where the person was looking instead of cutting.
        followCam.x = lastLook.x;
        followCam.y = lastLook.y;
      }
      const followed = follow(
        followCam,
        golfFocus(
          local,
          { width: box.width / camera.current.scale, height: (box.height - bottom) / camera.current.scale },
          now,
        ) ?? local,
        dt,
        motion.matches,
        leadLimit(box, bottom, camera.current.scale),
      );
      camera.current = cameraFor(room, box, followed, bottom, shownZoom);
      if (look) {
        const v = glide.current;
        if (v.x !== 0 || v.y !== 0) {
          look = dragLook(look, v.x * dt, v.y * dt, camera.current.scale);
          glide.current = motion.matches ? { x: 0, y: 0 } : decayGlide(v, dt);
        }
        // Kept where the camera can centre at this zoom, so a drag back from a wall answers at once.
        look = clampLook({ size: room.size, edges: edgesOf(room) }, box, camera.current.scale, bottom, look);
        pan.set(look);
        camera.current = cameraFor(room, box, look, bottom, shownZoom);
      } else glide.current = { x: 0, y: 0 };
      lastLook = look;
      // Cinematic mode, or the camera on someone else: it takes over from here (null while neither is on).
      const playing = golfActive();
      if (playing) stopWatch("golf");
      else if (look) stopWatch("looked");
      const cinema = playing ? null : cinemaNow();
      if (cinema && look) {
        const scale = camera.current.scale;
        const size = { width: box.width, height: box.height };
        const next = roam(
          roaming,
          look,
          panPush(),
          cinemaState().drift && pointers.current.size === 0,
          dt,
          scale,
          (p) => clampLook({ size: room.size, edges: edgesOf(room) }, size, scale, bottom, p),
        );
        if (next) pan.set((look = next));
      }
      const watching = watchNow();
      const watchedPos = watching
        ? watchedAt(drawn.current.find((person) => person.sub === watching.sub)?.pos ?? null, now)
        : null;
      const directed = director.frame({
        room,
        view: box,
        dt,
        reducedMotion: motion.matches,
        base: camera.current,
        inset: bottom,
        zoom: zoom.get(),
        pinching: pinch.current !== null,
        cinema,
        watched: watching && watchedPos ? { sub: watching.sub, pos: watchedPos } : null,
        me: local,
        look,
      });
      if (directed) camera.current = directed;
      const slid = leaving && slidAt !== null ? (began - slidAt) / SLIDE_MS : 1;
      if (leaving && slid < 1) {
        camera.current = slideCamera(leaving, room, camera.current, view, slideEase(slid));
        const door = local && doorwayAt(room, leaving.room.id, local);
        if (local && door) local = { x: lerp(door.x, local.x, slid), y: lerp(door.y, local.y, slid) };
      } else leaving = null;
      const entries = [...state.people.values()];
      // Leading a train: your followers go right at your heels, on the path you were drawn along (train.ts).
      const mine =
        !towed && state.you && entries.some((entry) => entry.back !== null)
          ? trainOf(
              entries.map((entry) => entry.person),
              state.you,
            )
          : null;
      const line = mine?.[0] === state.you ? mine : null;
      const people: DrawPerson[] = entries.map((entry) => {
        const { sub } = entry.person;
        if (sub === state.you && self && local)
          return { entry, pos: local, isYou: true, walking: self.moving || walked, facing: self.facing };
        const pose = poseAt(entry.track, renderT, dt);
        // Once in their place: until you have walked room for them they stand where they are.
        const place = entry.back === null || !line ? 0 : line.indexOf(sub);
        const led =
          place > 0 && !entry.track.lag && entry.back! > place * TRAIN_GAP - 4
            ? train.behind(sub, entry.back!, pose, dt)
            : null;
        if (led) return { entry, pos: led, isYou: false, walking: led.moving, facing: led.facing };
        const { x, y } = train.settle(sub, "track", pose, dt);
        return {
          entry,
          pos: { x, y },
          isYou: false,
          walking: pose.moving,
          facing: pose.moving ? pose.facing : entry.person.facing,
        };
      });
      // Whoever just went, while their effect runs: a picture only, never part of `people`.
      pruneLeavers(state, now);
      const leavers =
        state.leavers.size === 0 || motion.matches
          ? undefined
          : [...state.leavers.values()].map((leaver) => {
              if (!leaver.spot) {
                const { x, y } = poseAt(leaver.entry.track, renderT, 0);
                leaver.spot = { x, y };
              }
              const { facing } = leaver.entry.person;
              return { entry: leaver.entry, pos: { ...leaver.spot }, isYou: false, walking: false, facing, leaver };
            });
      placeRiders(people, dt, now, motion.matches);
      // On a machine, at a table, reaching for something: `pos` is where they are drawn (stations.ts).
      if (state.room.id === room.id) {
        touchUses(state.objects, room.objects, now);
        placeOnStations(people, {
          room,
          objects: state.objects,
          now,
          clock: renderT || now,
          dtMs: dt,
          reducedMotion: motion.matches,
        });
        // Idle on a machine someone else just started: out of their way.
        const aside =
          self && !self.moving && !controls.target ? stepAside(room, self.pos, state.you, state.objects, now) : null;
        if (aside) walkTo(controls, freeSpot(room, aside));
        // Put down, or hopped off: a step away, not inside whoever carried you.
        const riding = state.you ? (state.people.get(state.you)?.person.riding ?? null) : null;
        const carrier = wasRiding && !riding ? people.find(({ entry }) => entry.person.sub === wasRiding) : undefined;
        if (carrier && self && !self.moving && !controls.target)
          walkTo(controls, freeSpot(room, { x: self.pos.x + (carrier.facing === "right" ? -46 : 46), y: self.pos.y }));
        wasRiding = riding;
      }
      placeTogether(people, now, motion.matches);
      // A rider is tapped where they are seen: up on the back.
      drawn.current = people.map((one) => {
        const { entry, pos, ride } = one;
        return {
          sub: entry.person.sub,
          pos: ride ? { x: pos.x + ride.dx, y: pos.y - ride.lift } : pos,
          veiled: veiled(one),
        };
      });
      const trace = (window as { __lobbyTrace?: TraceFrame[] }).__lobbyTrace;
      if (trace)
        trace.push({ t: performance.now(), p: people.map(({ entry, pos }) => [entry.person.sub, pos.x, pos.y]) });

      const taken = takenSeats(state);
      const cam = camera.current;
      const doors: DoorSign[] = room.doors.map((door) => ({ door, count: live.current.counts[door.to] ?? null }));
      let petFrame: ReturnType<PetLayer["frame"]> | undefined;
      try {
        petFrame =
          pets.size > 0
            ? pets.frame({
                // The shared clock others are drawn at, so every screen shows the pets in the same place.
                t: renderT || now,
                now,
                dtMs: dt,
                people,
                self: standing && self ? self.pos : null,
                reducedMotion: motion.matches,
                taken,
                view: { x0: cam.x, y0: cam.y, x1: cam.x + view.width / cam.scale, y1: cam.y + view.height / cam.scale },
              })
            : undefined;
        // The playful world (world-play.ts, world-fx.ts, critters.ts) reads this frame.
        const spots = people.map((person) => person.pos);
        setPlayFrame({
          room,
          you: state.you,
          self: self ? self.pos : null,
          moving: self?.moving ?? false,
          facing: self?.facing ?? "down",
          people: spots,
          drawn: people,
          objects: state.objects,
          now,
          reducedMotion: motion.matches,
          font,
          scale: cam.scale,
        });
        // Before targets are collected: its object goes where it drives.
        stepVacuum({
          room,
          objects: state.objects,
          clock: renderT || now,
          now,
          dtMs: dt,
          people,
          paws: petFrame?.items,
          self: self ? self.pos : null,
          sought: controls.pendingUse === "vacuum",
          still: motion.matches,
        });
        stepCritters({ room, now, dtMs: dt, people: spots, reducedMotion: motion.matches });
        // A mini golf round (minigolf-game.ts): the walk to the ball, the swing and the rolling ball.
        tickGolf(now);
        stepPlay({
          room,
          self: standing && self ? self.pos : null,
          moving: self?.moving ?? false,
          status: you?.person.status ?? null,
          pets: petFrame?.items,
          now,
        });
        stepEggs({
          room,
          self: standing && self ? self.pos : null,
          moving: self?.moving ?? false,
          pets: petFrame?.items,
          now,
          reducedMotion: motion.matches,
        });
        if (self && pickUpPlane(room, self.pos, now)) say("Picked up a paper plane", self.pos, 1_600, now);
      } catch (error) {
        // Pets, critters or the playful world broke this frame: the room is still drawn.
        reportOnce("lobby world step", error);
      }
      shownSelf = standing ? local : null;
      // On someone's back it is their tag that hangs there.
      shownCarrying = people.some(
        (person) => person.isYou && (person.carrying !== undefined || person.ride !== undefined),
      );
      const drawnSelf = people.find((person) => person.isYou);
      const rest = you && drawnSelf ? restSpotOf(room, you.person) : null;
      shownFoot = drawnSelf
        ? footOf(drawnSelf.pos, rest && { ...rest, bottom: seatBottom(room, room.seats[rest.index]!) })
        : null;
      lastPets = petFrame;
      let ringed: InteractTarget | null = null;
      let trainPlace: Point | null = null;
      if (interact) {
        try {
          let targets: InteractTarget[] = [];
          if (self && you && local && state.room.id === room.id) {
            const sitting = seatOf(room, you.person.seat);
            const offers = sitting ? live.current.offers : undefined;
            targets = collectTargets({
              room,
              pos: self.pos,
              seat: sitting,
              area: areaAt(room, self.pos.x, self.pos.y),
              computer: offers?.computer,
              focus: offers?.focus,
              taken,
              // Whoever you carry, or who carries you, is no one to walk up to.
              // Nor is whoever is behind a closed door.
              people: people
                .filter((one) => !veiled(one))
                .map(({ entry, pos, isYou, ride, carrying }) => ({
                  sub: entry.person.sub,
                  name: entry.person.name,
                  pos,
                  isYou: isYou || (ride !== undefined && you.person.sub === entry.person.riding) || carrying?.isYou,
                  showcase: entry.person.showcase?.length,
                })),
              pets: petFrame?.items.map((d) => ({ id: d.pet.id, name: d.pet.name, x: d.x, y: d.y })) ?? [],
              doorRange: DOOR_RANGE,
              verbOf: objectVerb,
              carry: carryOffer(you.person.carry, you.person.card),
              train: you.person.riding ? null : trainOffer(people, you.person.sub, self.pos),
              riding: you.person.riding != null,
              knocked: sitting ? knockedOn(room, sitting, now) : null,
            });
            const riding = you.person.riding != null;
            pointedAt.current = (at) =>
              riding
                ? []
                : hoverHits(
                    {
                      room,
                      self: self.pos,
                      people: people
                        .filter((one) => !veiled(one))
                        .map(({ entry, isYou, ride }) => ({
                          sub: entry.person.sub,
                          name: entry.person.name,
                          pos: drawn.current.find((one) => one.sub === entry.person.sub)?.pos ?? self.pos,
                          // Whoever is on your back is part of you.
                          isYou: isYou || (ride !== undefined && you.person.sub === entry.person.riding),
                          lying: restSpotOf(room, entry.person)?.kind,
                        })),
                      pets: petFrame?.items.map((d) => ({ id: d.pet.id, name: d.pet.name, x: d.x, y: d.y })) ?? [],
                      taken,
                      seat: sitting,
                      computer: offers?.computer,
                      verbOf: objectVerb,
                    },
                    screenToRoom(camera.current, at.x, at.y),
                    camera.current.scale,
                    gapTo,
                  );
          }
          // A pin (Tab, a tap) holds against hysteresis until its target goes, you walk off, or a tapped walk ends.
          const pin = interact.pinned();
          const walking = controls.target !== null || controls.pendingUse !== null || controls.pendingSeat !== null;
          if (
            pin &&
            (!targets.some((target) => target.id === pin.id) ||
              (pin.at && self && Math.hypot(self.pos.x - pin.at.x, self.pos.y - pin.at.y) > PIN_RELEASE) ||
              (!pin.at && !walking))
          )
            interact.pin(null);
          // Not while something is open over the room, or a drag looks around.
          const dragging = [...pointers.current.values()].some((finger) => finger.drag);
          const pointed =
            live.current.ringHidden || dragging || !you
              ? null
              : hover.frame({
                  seat: you.person.seat,
                  hits: pointedAt.current,
                  near: (id) => targets.some((target) => target.id === id),
                });
          if (pointed?.far) targets.push(pointed);
          interact.setHovered(pointed?.id ?? null);
          const cursor = pointed ? "pointer" : "";
          if (!dragging && canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
          const choice = {
            targets,
            held: interact.held(),
            pinned: interact.pinned()?.id ?? null,
            hovered: pointed?.id ?? null,
            running: you !== undefined && itemRunOn(you.person.sub, now),
            itemFirst: !coarse.matches,
            prev: settled,
            pos: self?.pos ?? { x: 0, y: 0 },
            facing: self?.facing ?? null,
          };
          const id = self ? chooseTarget(choice) : null;
          if (id === null || id !== pointed?.id) settled = id;
          interact.publish(targets, id);
          ringed = targets.find((target) => target.id === id) ?? null;
          trainPlace = targets.find((target) => target.kind === "train")?.pos ?? null;
        } catch (error) {
          reportOnce("interact targets", error);
        }
      }
      // A picture or a clip: this frame is drawn on its canvas and copied to the screen.
      const take = cinema
        ? takeFrame({
            rect: frameRect(view, cinema.frame),
            camera: camera.current,
            dpr,
            screenDpr: window.devicePixelRatio,
            art,
            sharpArt: () =>
              new RoomLayer(room, { ...layer, caps: { maxSide: 8192, maxPixels: 16_000_000 }, eager: true }),
          })
        : null;
      const to = take ?? { ctx, camera: camera.current, dpr, view, art };
      drawScene(to.ctx, {
        cinema,
        // The ring goes over people: not while you are on the thing it is round.
        interact: {
          target:
            live.current.ringHidden ||
            interact?.dormant() ||
            (ringed?.kind === "object" && state.you && stationNow(state.you)?.object === ringed.object)
              ? null
              : ringed,
          pointed: ringed !== null && interact?.hovered() === ringed.id,
          trainPlace: golfActive() ? null : trainPlace,
        },
        room,
        art: to.art,
        camera: to.camera,
        dpr: to.dpr,
        // A picture gets everything, however hard this device finds it.
        lite: pacer.strained && !take?.still,
        view: to.view,
        people,
        leavers,
        doors,
        target: controls.pendingSeat ? null : controls.target,
        accent,
        now,
        reducedMotion: motion.matches,
        font,
        photos: photoCache,
        objects: state.objects,
        pets: petFrame,
        dtMs: dt,
        season,
        theme: currentLobbyTheme(),
      });
      if (season)
        guarded(to.ctx, "season overlay", () =>
          drawSeasonOverlay(to.ctx, {
            room,
            season,
            width: to.view.width * to.dpr,
            height: to.view.height * to.dpr,
            now,
            reducedMotion: motion.matches,
            dpr: to.dpr,
          }),
        );
      if (leaving) drawLeaving(ctx, leaving, room, camera.current, dpr);
      take?.finish(ctx, dpr);
      if (entering && ((you && state.room.id === room.id) || began - enteredAt > COVER_WAIT_MS)) {
        entering = null;
        live.current.cover?.onShown(room.id);
      }
      const bars = director.bars();
      if (bars) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, view.width, bars.y);
        ctx.fillRect(0, bars.y + bars.h, view.width, view.height);
        ctx.fillRect(0, 0, bars.x, view.height);
        ctx.fillRect(bars.x + bars.w, 0, view.width, view.height);
      }
      const seen = viewBox(cam, view);
      lively =
        leaving !== null ||
        golfActive() ||
        leavers !== undefined ||
        people.some(
          ({ entry, pos, walking, pair }) =>
            (walking ||
              (entry.arrival !== null && now - entry.arrival.at < ARRIVAL_MS) ||
              pair !== undefined ||
              jumpAge(entry.person.sub, now) !== null ||
              emoteAt(entry, now) !== null ||
              midRise(entry.person.sub) ||
              busyActing(entry.person.sub, now)) &&
            figureInView(seen, pos),
        ) ||
        Math.hypot(cam.x - wasAt.x, cam.y - wasAt.y) * cam.scale > 0.25 ||
        cam.scale !== wasAt.scale;
      wasAt = cam;
      pacer.drew(performance.now() - began);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      lastFrame = 0;
      pacer.restart();
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) start();
    // Once this room has settled in: the ones next door, for the strips at the edges.
    let stopAround = () => {};
    const aroundTimer = setTimeout(() => (stopAround = prepareAround(room, Date.now())), 1_500);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(aroundTimer);
      stopAround();
      canvas.removeEventListener("wheel", onWheel);
      stopHover();
      interact?.setHovered(null);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", measure);
      themeWatcher.disconnect();
      resize.disconnect();
      stopFont();
      interact?.setView(null);
      interact?.setPatter(null);
      setActivePetLayer(null, pets);
      leavingRef.current = motion.matches
        ? null
        : takeLeaving(
            canvas,
            room,
            camera.current,
            view,
            shownSelf,
            art.frame(camera.current.scale * pacer.dpr(window.devicePixelRatio), Date.now()),
          );
      art.dispose();
      disposeLight();
      showLobbyTheme(false);
    };
  }, [room, stateRef, controlsRef, zoom, pan, season, interact]);

  /** A tap (not a drag, not part of a pinch) at a point in the canvas, CSS pixels; `mouse` for a click. */
  const tap = (px: number, py: number, mouse = false) => {
    const controls = controlsRef.current;
    const cam = camera.current;
    const point = screenToRoom(cam, px, py);
    const state = stateRef.current;
    // A click takes what the mouse shows it is on, or the floor; a fingertip gets its wider reach.
    const pointed = mouse
      ? (pickHover(pointedAt.current({ x: px, y: py }), interact?.hovered() ?? null)?.target ?? null)
      : null;
    if (pointed?.kind === "computer") return onTarget?.(pointed);
    const you = state.self?.pos;
    const onYou = you !== undefined && onOwnFigure(you, point);
    const hit: TapTarget =
      pointed?.kind === "person"
        ? { kind: "person", sub: pointed.sub }
        : // With nothing in front of you, a click on yourself is about you, like a tap.
          mouse && !pointed && onYou && state.you
          ? { kind: "person", sub: state.you }
          : mouse || (pointed && pointed.kind !== "pet")
            ? { kind: "walk", at: point }
            : tapTarget(
                room,
                drawn.current.filter((one) => !one.veiled),
                point,
                null,
                cam.scale,
                takenSeats(state),
              );
    // Walking somewhere by hand ends a journey from the map, and a /follow. Opening a card walks nowhere.
    if (hit.kind !== "person") {
      cancelJourney();
      stopFollow("moved");
    }
    // Easter egg props (a crack, a note, a sleeping cat) take the tap only when you are close enough for it to count.
    if (eggTap(room, point, state.self?.pos ?? null, Date.now())) return;
    // Two quick taps on yourself: a jump. The first tap carries on as usual (a step on the spot).
    if (onSelfDoubleTap && onYou) {
      const at = Date.now();
      if (isDoubleTap(selfTap.current, at)) {
        selfTap.current = -Infinity;
        clearTimeout(ownCard.current);
        onSelfDoubleTap();
        return;
      }
      selfTap.current = at;
    }
    const spotOf = (object: RoomObject) =>
      useSpot(
        object,
        state.self?.pos ?? object.stand,
        drawn.current.filter((one) => one.sub !== state.you).map((one) => one.pos),
        room,
      );
    // A person (body or name tag) beats every move-to: the tap only opens their card, and you stay
    // where you are. Walking up happens only if you then pick a wave, high five or pat.
    if (hit.kind === "person") {
      const them = drawn.current.find((person) => person.sub === hit.sub)!.pos;
      // The card goes over their name tag (drawn at screen size, about 18px tall) or under their feet.
      const tag = roomToScreen(cam, them.x, them.y - AVATAR_RADIUS * 2.05);
      const feet = roomToScreen(cam, them.x, them.y + AVATAR_RADIUS * 0.8);
      const open = () => onPersonTap(hit.sub, { x: tag.x, y: tag.y - 20, feet: feet.y });
      if (hit.sub !== state.you || !onSelfDoubleTap) return open();
      // Your own card waits a moment: a second tap is a jump, and a card would only flash.
      clearTimeout(ownCard.current);
      ownCard.current = setTimeout(open, DOUBLE_TAP_MS);
      return;
    }
    // On someone's back the floor and the furniture do nothing: a stray tap must not drop you.
    if (state.you && state.people.get(state.you)?.person.riding) return;
    // A pet: pat it, walking over first when it is out of reach.
    const petAt = pointed?.kind === "pet" ? pointed.pos : point;
    if (
      (!pointed || pointed.kind === "pet") &&
      petsRef.current?.tap(petAt, state.self?.pos ?? null, controls, Date.now())
    ) {
      controls.pendingInteract = null;
      controls.pendingSeat = null;
      controls.pendingUse = null;
      return;
    }
    // A door, machine or seat in reach gets a fingertip-sized target: select it and walk up (E-like).
    const near = pointed ?? (interact && !mouse ? targetAtTap(interact.latest().targets, point, cam.scale) : null);
    if (near) {
      interact!.pin(near.id);
      controls.pendingInteract = null;
      if (near.kind === "seat") return walkToSeat(controls, near.seat);
      controls.pendingSeat = null;
      if (near.kind === "object") {
        controls.pendingUse = near.object.id;
        return walkTo(controls, spotOf(near.object));
      }
      controls.pendingUse = null;
      return walkTo(
        controls,
        near.kind === "door"
          ? freeSpot(room, { x: near.door.x + near.door.w / 2, y: near.door.y + near.door.h / 2 })
          : near.pos,
      );
    }
    // Walking somewhere else drops a walk up to someone.
    controls.pendingInteract = null;
    controls.pendingSeat = hit.kind === "seat" ? hit.seat : null;
    // A tap on a machine, screen, rack or the lift walks to its spot and uses it there.
    const object = mouse || hit.kind === "seat" ? null : objectAt(room, point);
    controls.pendingUse = object?.id ?? null;
    // A tap on a pond or a rack walks to its nearest edge, so the walk ends; the route goes round
    // anything in between.
    walkTo(controls, object ? spotOf(object) : freeSpot(room, hit.at));
  };

  const local = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) : 0;
  };

  return (
    <div ref={wrapRef} data-cinema-keep="room" className="absolute inset-0 overflow-hidden">
      <span ref={probeRef} aria-hidden className="pointer-events-none absolute size-0 bg-accent-primary" />
      <SeasonGreeting />
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-roledescription="lobby room"
        data-lobby-room
        aria-label={`${room.name}. Walk with the arrow keys or W A S D, or tap a spot. E uses what the pointer is on, else the item in your hand, else the nearest thing; hold it to keep going. Tab picks another. Tap a seat to sit. Tap someone or their name to view their profile, message them or say hi. Tap a cat or dog to pat it. Plus and minus zoom, 0 resets. Drag the room to look around; C brings the view back to you. Press ? for every shortcut.`}
        // No resting focus ring: the room takes focus by itself, and a ring around it is noise. After a keyboard Tab
        // into it the ring shows for a moment (so keyboard users still see where focus went), then goes away when idle.
        className="block touch-none outline-none data-[ring=on]:ring-2 data-[ring=on]:ring-accent-strong data-[ring=on]:ring-inset"
        data-ring="off"
        onFocus={(event) => {
          const canvas = event.currentTarget;
          window.clearTimeout(ringTimer.current);
          if (canvas.matches(":focus-visible")) {
            canvas.dataset.ring = "on";
            ringTimer.current = window.setTimeout(() => {
              canvas.dataset.ring = "off";
            }, RING_MS);
          }
        }}
        onBlur={(event) => {
          window.clearTimeout(ringTimer.current);
          event.currentTarget.dataset.ring = "off";
          controlsRef.current.keys.clear();
        }}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          // Left taps and drags; the middle and right buttons pan at once and never tap.
          const panButton = event.pointerType === "mouse" && (event.button === 1 || event.button === 2);
          if (event.pointerType === "mouse" && event.button !== 0 && !panButton) return;
          if (event.currentTarget.getBoundingClientRect().width === 0) return;
          if (panButton) event.preventDefault();
          const at = local(event);
          // Touching the map catches a flick still gliding.
          glide.current = { x: 0, y: 0 };
          pointers.current.set(event.pointerId, {
            start: at,
            at,
            drag: panButton,
            pinched: false,
            v: { x: 0, y: 0 },
            t: event.timeStamp,
          });
          try {
            // Moves keep coming when a finger slides off the canvas onto the HUD.
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // A pointer the browser no longer knows: the moves over the canvas still arrive.
          }
          if (pointers.current.size === 2) {
            pinch.current = { distance: spread(), zoom: zoom.get() };
            // A pinch owns both fingers: the one that was panning stops, and neither taps.
            for (const finger of pointers.current.values()) finger.pinched = true;
          }
        }}
        onPointerMove={(event) => {
          const finger = pointers.current.get(event.pointerId);
          if (!finger) return;
          const before = finger.at;
          finger.at = local(event);
          if (pinch.current && pointers.current.size >= 2) {
            zoom.set(pinchZoom(pinch.current.zoom, pinch.current.distance, spread()), { instant: true });
            return;
          }
          if (finger.pinched || pointers.current.size !== 1) return;
          if (!finger.drag && !pastPanThreshold(finger.start, finger.at)) return;
          // From the press, so the room catches up with the finger the moment the drag starts.
          const from = finger.drag ? before : finger.start;
          if (!finger.drag) {
            finger.drag = true;
            event.currentTarget.style.cursor = "grabbing";
          }
          const canvas = event.currentTarget;
          const cam = camera.current;
          const lookNow =
            pan.get() ?? cameraCentre(cam, { width: cardWidth.current, height: canvas.clientHeight }, insetBottom);
          const dx = finger.at.x - from.x;
          const dy = finger.at.y - from.y;
          pan.set(dragLook(lookNow, dx, dy, cam.scale));
          const elapsed = Math.max(1, event.timeStamp - finger.t);
          finger.v = { x: finger.v.x * 0.6 + (dx / elapsed) * 0.4, y: finger.v.y * 0.6 + (dy / elapsed) * 0.4 };
          finger.t = event.timeStamp;
        }}
        onPointerUp={(event) => {
          const finger = pointers.current.get(event.pointerId);
          pointers.current.delete(event.pointerId);
          const pinching = pinch.current !== null;
          if (pointers.current.size === 0) pinch.current = null;
          if (finger?.drag) {
            event.currentTarget.style.cursor = "";
            // A flick glides on (unless motion is reduced); a drag held still before release stops dead.
            const still = event.timeStamp - finger.t > GLIDE_HOLD_MS;
            const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            if (!finger.pinched && !still && !reduced) glide.current = finger.v;
            return;
          }
          // Taps act on release: a finger that moved, or was part of a pinch, picks nothing.
          if (finger && !pinching && !finger.pinched && isTap(finger.start, local(event)))
            tap(finger.start.x, finger.start.y, event.pointerType === "mouse");
        }}
        onPointerCancel={(event) => {
          event.currentTarget.style.cursor = "";
          pointers.current.delete(event.pointerId);
          if (pointers.current.size === 0) pinch.current = null;
        }}
      />
    </div>
  );
}

/** A room point on a figure standing at `pos`: its body and head, a little generous for a finger. */
function onOwnFigure(pos: Point, point: Point): boolean {
  return (
    Math.abs(point.x - pos.x) <= AVATAR_RADIUS * 1.2 &&
    point.y >= pos.y - AVATAR_RADIUS * 2.4 &&
    point.y <= pos.y + AVATAR_RADIUS
  );
}
