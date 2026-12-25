import {
  MASCOTS,
  type GuideThing,
  ASK_MS,
  AVATAR_RADIUS,
  freeSpot,
  inUseRange,
  isRestSeat,
  LOBBY_ROOMS,
  objectById,
  objectKind,
  objectLabel,
  roomById,
  roomFromQuery,
  seatOf,
  type LobbyAskKind,
  inventoryItem,
  type LobbyEmote,
  type LobbyInteraction,
  type LobbyRoomId,
  type RoomObject,
  type UseRefusal,
  isPrivateSeat,
  privateRoom,
} from "@plaza/contracts";
import { umbrellaOpen } from "./umbrella";
import { Backpack, MessagesSquare, Shirt, Smile, UsersRound } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";
import { PeopleStyles } from "../../components/cosmetics/people-styles";
import { Button } from "../../components/ui/button";
import { useMe } from "../../hooks/use-me";
import { unreadOf, useHostChat } from "../../host-chat";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import { useFocus, useStartFocus } from "../focus/use-focus";
import { ActionBar, BarButton, BarGroup } from "./action-bar";
import { AppsMenu } from "./apps-menu";
import { HostPagePanel } from "./boards/host-page-panel";
import { appForPath, LobbyAppPanel, lobbyApp, useLobbyApps, type LobbyAppId } from "./apps";
import {
  AvatarCustomiser,
  GuidePanel,
  InventoryPanel,
  loadYouPanels,
  PanelShell,
  ShowcasePanel,
  useYouPanelsAhead,
} from "./lobby-panels";
import { discardLook, leaveStudio, lookHasUnsavedChanges, saveLook } from "./look-guard";
import { LookLeaveDialog } from "./look-leave-dialog";
import { OPEN_LOOK_EVENT } from "./world-wardrobe";
import { BoardFeedBridge } from "./boards/board-bridge";
import { PhoneBridge } from "./world-phone";
import { useChangelogUnseen } from "./boards/changelog-panel";
import { useInboxUnread } from "./boards/inbox-panel";
import { lobbyTool, useLobbyTools, WorkPanel, type ToolSection } from "./boards/work-panel";
import { computerAt } from "./boards/screen-tabs";
import { createPanStore, createZoomStore, readZoom, stepZoom } from "./camera";
import { CanvasCard } from "./canvas-card";
import { ChatBox } from "./chat-box";
import { chatEvent } from "./chat-files";
import { DockPanel } from "./dock-panel";
import { MessageToast, useMessageToast } from "./dm/dm-toast";
import { messagesFromUrl } from "./dm/inbox";
import { MessagesPanel } from "./dm/messages-panel";
import { PersonCard, type CardAnchor } from "./dm/person-card";
import { EmotePicker } from "./emote-picker";
import { readFavourites, saveFavourites } from "./emotes";
import { Joystick } from "./joystick";
import { DrinkPicker } from "./drink-picker";
import { useDeskWheel } from "./emote-wheel-desk";
import { useHostLobbyTools } from "../../host-lobby-tools";
import { LobbyOpenersContext, type LobbyOpeners } from "./lobby-openers";
import { useBackCloses } from "./use-back-closes";
import { useHoldInteract } from "./use-hold-interact";
import { InteractPrompt } from "./interact-prompt";
import { createInteractStore } from "./interact-store";
import { cycle, type InteractTarget } from "./interact-targets";
import {
  BAR_INSET,
  DOOR_RANGE,
  LobbyCanvas,
  queueInteraction,
  useControls,
  walkTo,
  walkToSeat,
  type SeatOffers,
} from "./lobby-canvas";
import { besideSeat } from "./seat-way";
import { runCommandLine } from "./chat-command-run";
import {
  dismissGone,
  nextWatched,
  startWatch,
  stopWatch,
  subscribeWatch,
  watchGone,
  watchNow,
  type Watched,
} from "./camera-watch";
import {
  cinemaState,
  closeCamera,
  enterCinema,
  leaveCinema,
  loadCinema,
  pressPanKey,
  releasePanKey,
  releasePanKeys,
  setDrift,
  subscribeCinema,
  toggleCinema,
} from "./cinema";
import { allowCapture, captureState, startClip, stopClip, takePicture } from "./cinema-capture";
import { CinemaControl } from "./cinema-control";
import { lobbyOpenFromSearch, type LobbyOpen } from "./lobby-open-param";
import { useLobbyOpen } from "./use-lobby-open";
import { GuideOffer } from "./guide-offer";
import type { GuidePage } from "./guide-panel";
import { PetWelcome } from "./quest-pet";
import { onOpenQuests } from "./quests-api";
import type { CommandContext } from "./chat-commands";
import { recentNotes, recentPeople, rememberNote, rememberPerson } from "./command-memory";
import { AskChip, FollowChip, InviteChip, RideChip, WatchChip, WatchGoneChip } from "./command-chips";
import { useRoomCover } from "./room-cover";
import { useLiveProgress } from "./use-live-progress";
import { followNow, followStopped, followStopText, startFollow, stopFollow, subscribeFollow } from "./follow";
import { HeldCardInspector, heldCardInfo } from "./held-card-inspect";
import { openShowcaseInspect } from "./showcase-inspect";
import { SettingsPanel } from "./settings-panel";
import { ShowcaseInspector } from "./showcase-popover";
import { playCarried } from "./world-items";
import { asHeldRepeat } from "./world-play";
import { needsSpot, takenByOther, useSpot } from "./stations";
import { touchOwn } from "./touch";
import { eggKey, eggObjectUsed } from "./easter-eggs";
import { LineToast } from "./line-toast";
import { OverSheet } from "./over-sheet";
import { PhotoInvitePrompt } from "./photobooth/invite-prompt";
import { Minimap } from "./minimap";
import { MapPanel } from "./lobby-map";
import { cancelJourney, startJourney, type JourneyTarget } from "./map-journey";
import { createPreviousPlace, type Place } from "./previous-place";
import { loadVisited, markVisited, useVisitedRooms } from "./map-visited";
import { useBoothListener } from "./photobooth/booth-hooks";
import { useLobbyNameStyles } from "../../components/cosmetics";
import { LobbyHud } from "./lobby-hud";
import { LiftPicker } from "./lift-picker";
import { LobbyMessagingProvider } from "./lobby-messaging";
import type { SessionEvent, SessionView } from "./lobby-session";
import { nearestFreeSeat, takenSeats } from "./lobby-state";
import { createAppFocus, escapeAction, mayFocusRoom, topLayer, useOutsideClose } from "./lobby-layers";
import { ObjectPanel } from "./object-panel";
import { WatchDock } from "./watch-dock";
import { ShareDock } from "./share-dock";
import { MinigolfOverlay } from "./panel-minigolf";
import { golfActive, quitRound, subscribeGolf } from "./minigolf-game";
import { trainOf } from "./train";
import { ModerationPanel } from "./moderation";
import { SeasonAdminPanel } from "./season-admin";
import { PresenceList } from "./presence-list";
import { dedupeOnline } from "./presence-order";
import { bindShortcut, boundShortcut, isTyping, meaningOf, shortcut, withKey, type ShortcutId } from "./shortcuts";
import { jumpBlocked, keyOnRoom } from "./jump";
import { trainJump } from "./train";
import { LobbySheet } from "./lobby-sheet";
import type { Snap } from "./sheet-snap";
import { ShortcutCard } from "./shortcut-card";
import { SocialPanel, type SocialTab } from "./social-panel";
import { lobbySession, useHoldLobby, useLobbyEvents, useLobbyView, useReadingChat } from "./use-lobby-session";
import { useFullscreen } from "./use-fullscreen";
import { TouchActions } from "./touch-actions";
import { actionsLayout, joystickLayout } from "./touch-layout";
import { overBar, readWidths, saveWidths, stageRegions, type PanelGroup } from "./stage-regions";
import { useStageLayout } from "./use-stage-layout";
import { aquariumRefusal } from "./aquarium-feeds";
import { nearestRestSeat, objectAction, objectHandler, pickInteraction } from "./world-objects";
import { patPetNear } from "./pets-layer";
import { useOfficeWeather } from "./use-office-weather";

const TOAST_MS = 3_500;
/** An invitation chip stays this long. */
const INVITE_SHOW_MS = 60_000;
/** /sit takes a seat at most this far from the person (room units; a tile is 32). */
const SIT_NEAR_MAX = 160;
/** Room units per tile, for the palette's distances. */
const TILE = 32;
/** The camera on someone else moves in at least this close, and back out after. */
const WATCH_ZOOM = 1.35;
/** The action bar's height plus its gap: panels, chips and the joystick stay above it. */
const BAR_SPACE = "calc(4.25rem + env(safe-area-inset-bottom))";
/** `BAR_SPACE` without the safe area, in CSS pixels, for layout maths. */
const BAR_PX = 68;
/** Round the cards in full screen. */
const FULL_MARGIN = 8;
/** An element's width as it changes, for laying the joystick out beside the action bar. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(Math.round(element.getBoundingClientRect().width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

const INTERACTION_TEXT = {
  wave: "waved at you",
  "high-five": "high-fived you",
  pat: "gave you a pat",
  hug: "gave you a hug",
  "fist-bump": "fist-bumped you",
  dance: "is dancing with you",
  poke: "poked you",
  cheer: "is cheering you on",
  show: "is showing you something",
} as const satisfies Record<LobbyInteraction, string>;

const STATUS_TEXT = {
  idle: "Connecting…",
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  refused: "You can't join the lobby.",
  open: "",
} as const;

const USE_REFUSED: Record<UseRefusal, (thing: string) => string> = {
  far: (thing) => `Step up to the ${thing.toLowerCase()} first.`,
  busy: (thing) => `Someone is using the ${thing.toLowerCase()}. Wait a moment.`,
  cooldown: () => "You just had one. Give it a minute.",
  full: (thing) => `The ${thing.toLowerCase()} has had enough for now. Try again later.`,
};

const DOOR_REFUSED = {
  full: (room: string) => `${room} is full right now.`,
  far: () => "Step right up to the door first.",
  cooldown: () => "One door at a time. Give it a moment.",
  admins: (room: string) => `${room} is for admins only.`,
  timeout: () => "The door didn't open. Try again.",
} as const;

/**
 * What the side panel (wide) or sheet (phone) shows. One at a time. Chat, Messages and People share
 * one panel (`social`), a tab each; `with` is the person whose messages are open.
 */
export type Panel =
  | { kind: "social"; tab: SocialTab; with: string | null }
  | { kind: "look" }
  /** The lobby's own settings (settings-panel.tsx), from the Apps menu or /settings. */
  | { kind: "settings" }
  /** Pipo: his greeting, the tour, your quests and secrets (guide-panel.tsx). */
  | { kind: "guide"; page: GuidePage }
  /** The Showcase view: your rarest finds beside your figure, read only (showcase-panel.tsx). */
  | { kind: "showcase" }
  /** The Inventory: carry, use and show off your items (panel-inventory.tsx); `pad` opens the sketch pad. */
  | { kind: "inventory"; pad?: boolean }
  /** Rooms and map (lobby-map.tsx): in the same place as every other panel, never beside one. */
  | { kind: "map" }
  | { kind: "app"; app: LobbyAppId; path?: string }
  /** A screen, board, rack or terminal you used (see world-objects.ts). */
  | { kind: "object"; object: string }
  /** A work panel: new work item, wiki library, quick links, department work (boards/work-panel.tsx). */
  | { kind: "tools"; tool: ToolSection }
  /** A page of the host, whole (boards/host-page-panel.tsx). */
  | { kind: "page"; href: string };

const social = (tab: SocialTab, withSub: string | null = null): Panel => ({ kind: "social", tab, with: withSub });

/** What a panel is for: how wide it starts, and which dragged width it remembers. */
const groupOf = (panel: Panel): PanelGroup =>
  panel.kind === "page"
    ? "page"
    : panel.kind === "tools"
      ? "work"
      : ["social", "object", "guide"].includes(panel.kind)
        ? "talk"
        : "app";

const samePanel = (a: Panel | null, b: Panel) =>
  a !== null &&
  a.kind === b.kind &&
  (a.kind !== "app" || (b.kind === "app" && a.app === b.app)) &&
  (a.kind !== "social" || (b.kind === "social" && a.tab === b.tab)) &&
  (a.kind !== "object" || (b.kind === "object" && a.object === b.object)) &&
  (a.kind !== "tools" || (b.kind === "tools" && a.tool === b.tool));

type RoomViewProps = {
  view: SessionView;
  name: string;
  isAdmin: boolean;
  initialApp: LobbyAppId | null;
};

/**
 * The live room: one stage that holds everything. The canvas fills it; the chips, the action bar,
 * the joystick and the panels float over it, so full screen takes all of them along.
 */
function LobbyRoom({ view, name, isAdmin, initialApp }: RoomViewProps) {
  // The weather outside the office, for the canvas (rain, storm, fog; see weather.ts).
  useOfficeWeather();
  const session = lobbySession();
  const room = roomById(view.room);
  /** The whole row (canvas, map, panel), and the canvas card in it with everything over the room. */
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const layout = useStageLayout(stageRef);
  // Set below, once the layers it closes exist.
  const closeTopRef = useRef<() => boolean>(() => false);
  const fullscreen = useFullscreen(view.you, () => closeTopRef.current());
  const controlsRef = useControls();
  // `?open=` (links from the host): the look and the release notes open their panel; status fills the chat box below.
  const [openParam] = useState<LobbyOpen | null>(() =>
    typeof window === "undefined" ? null : lobbyOpenFromSearch(window.location.search),
  );
  const [panel, putPanel] = useState<Panel | null>(() =>
    initialApp
      ? { kind: "app", app: initialApp }
      : messagesFromUrl()
        ? social("messages")
        : openParam === "look"
          ? { kind: "look" }
          : openParam === "changelog"
            ? { kind: "tools", tool: "changelog" }
            : openParam === "quests"
              ? { kind: "guide", page: "quests" }
              : null,
  );
  /** Where the person was going when the look editor's unsaved changes stopped them (null: nowhere). */
  const [leaving, setLeaving] = useState<{ to: SetStateAction<Panel | null> } | null>(null);
  /** Opens, switches or closes the panel; with unsaved look changes it asks first. */
  const setPanel = useCallback((to: SetStateAction<Panel | null>) => {
    if (lookHasUnsavedChanges()) setLeaving({ to });
    else putPanel(to);
  }, []);
  const leaveLook = () => {
    if (leaving) putPanel(leaving.to);
    setLeaving(null);
  };
  /** The social tab last open, for the bar button to reopen. */
  const [lastTab, setLastTab] = useState<SocialTab>("chat");
  const [docked, setDocked] = useState(false);
  /**
   * The chat docked by itself on a wide screen: its box must not take the keys from the room. Any
   * time the person opens the chat (T, the bar button, its tab) the box focuses as usual.
   */
  const [quietChat, setQuietChat] = useState(false);
  /** Where the phone sheet rests (lobby-sheet.tsx). */
  const [sheetSnap, setSheetSnap] = useState<Snap>("half");
  const [picker, setPicker] = useState(false);
  const mapOpen = panel?.kind === "map";
  /** The widths this person dragged the docked panels to (stage-regions.ts), and the one made as wide as it goes. */
  const [widths, setWidths] = useState(() => readWidths(view.you));
  useEffect(() => setWidths(readWidths(view.you)), [view.you]);
  const [expanded, setExpanded] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [favourites, setFavourites] = useState<LobbyEmote[]>(readFavourites);
  const [toast, setToast] = useState<string | null>(null);
  /** It says what went wrong or needs you, so cinematic mode shows it too; a wave or a mention waits. */
  const [toastMatters, setToastMatters] = useState(true);
  /** The lift whose floor picker is open. */
  const [liftOpen, setLiftOpen] = useState<string | null>(null);
  /** The machine whose drinks are on offer (drink-picker.tsx), and one already picked from the held button. */
  const [drinkAt, setDrinkAt] = useState<string | null>(null);
  const pickedDrink = useRef<{ object: string; choice: string } | null>(null);
  const [interactWith, setInteractWith] = useState<{ sub: string; name: string; at: CardAnchor } | null>(null);
  const [zoom] = useState(() => createZoomStore(readZoom()));
  /** What you can act on from where you stand and which one E would take (interact-targets.ts); the canvas writes it. */
  const [interactStore] = useState(createInteractStore);
  /** E held down, for the session's events, which are heard before it is made. */
  const holdRef = useRef<ReturnType<typeof useHoldInteract> | null>(null);
  /** Where the person dragged the room to look (camera.ts); null while the camera follows them. */
  const [pan] = useState(createPanStore);
  const barRef = useRef<HTMLElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  // A tap on the room (or anywhere off the picker) puts the emote picker away; its bar button toggles it.
  useOutsideClose(pickerRef, () => setPicker(false), { active: picker, ignore: "[data-emote-toggle]" });
  const barWidth = useWidth(barRef);
  const group = panel ? groupOf(panel) : null;
  const cinema = useSyncExternalStore(subscribeCinema, cinemaState, cinemaState);
  /** Who gets which part of the row (stage-regions.ts): panels stand beside the canvas, never over it. */
  const regions = stageRegions({
    width: layout.width,
    height: layout.height,
    // Full screen has no page round the cards; cinematic mode is all room.
    margin: fullscreen.on && layout.side && !(cinema.on && !panel) ? FULL_MARGIN : 0,
    side: layout.side,
    panel: group && { group, width: widths[group] ?? null, expanded },
  });
  const canvas = regions.canvas;
  const joystick = joystickLayout(canvas, barWidth, fullscreen.on);
  const touchActions = actionsLayout(joystick, fullscreen.on);
  /** A panel's edge is under the pointer: the cards follow it instead of gliding. */
  const [dragging, setDragging] = useState(false);
  const resize = (part: PanelGroup) => (width: number | null, done: boolean) => {
    setExpanded(false);
    setDragging(!done);
    const next = { ...widths, [part]: width ?? undefined };
    setWidths(next);
    if (done) saveWidths(view.you, next);
  };
  const toastTimer = useRef<number | undefined>(undefined);
  const focus = useFocus();
  const startFocus = useStartFocus();
  const apps = useLobbyApps();
  const workTools = useLobbyTools();
  const inboxUnread = useInboxUnread();
  const changelogNew = useChangelogUnseen();
  const hints = !layout.coarse;
  // Direct messages are the host's (Space's Chat); without a host chat none of this shows.
  const chat = useHostChat();
  const socialTab = panel?.kind === "social" ? panel.tab : null;
  const openWith = panel?.kind === "social" && panel.tab === "messages" ? panel.with : null;
  const messageToast = useMessageToast(chat, openWith);
  const messagePerson = chat
    ? (sub: string) => {
        setInteractWith(null);
        messageToast.dismiss();
        setPanel(social("messages", sub));
      }
    : null;
  const hasChat = chat !== null;
  useEffect(() => {
    if (!hasChat) return;
    return bindShortcut("messages", () =>
      setPanel((current) => (current?.kind === "social" && current.tab === "messages" ? null : social("messages"))),
    );
  }, [hasChat]);
  // Remembered while rendering (React's "adjust state on a prop change"), not after in an effect.
  if (socialTab && socialTab !== lastTab) setLastTab(socialTab);

  // Wide screens open with the chat docked beside the room; not a phone on its side, where it would lie
  // over the action buttons.
  if (layout.side && !docked && !layout.coarse) {
    setDocked(true);
    if (!panel) {
      setQuietChat(true);
      setPanel(social("chat"));
    }
  }
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  useReadingChat(socialTab === "chat");

  const showToast = (text: string, matters = true) => {
    setToast(text);
    setToastMatters(matters);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };
  useLobbyEvents((event: SessionEvent) => {
    if (event.kind === "seat_taken") showToast("Someone just took that seat.");
    else if (event.kind === "door_refused") showToast(DOOR_REFUSED[event.reason](roomById(event.room).name));
    else if (event.kind === "use_refused") {
      if (holdRef.current?.refused(event.object, event.reason)) return;
      const object = objectById(session.state.current.room, event.object);
      const again = object && event.reason === "cooldown" ? objectKind(object.kind).again : undefined;
      showToast(
        again ??
          aquariumRefusal(session.state.current.room, event.object, event.reason) ??
          USE_REFUSED[event.reason](object ? objectLabel(object) : "machine"),
      );
    } else if (event.kind === "interaction" && event.interaction.to === session.state.current.you)
      showToast(`${event.interaction.fromName} ${INTERACTION_TEXT[event.interaction.action]}`, false);
  });

  const now = useNow(5_000);
  const online = view.status === "open";
  const joined = online && view.phase === "in";
  const muted = view.mutedUntil !== null && Date.parse(view.mutedUntil) > now.getTime();
  const disabled = !joined || muted;
  const statusText =
    view.phase === "full" ? "" : online ? (joined ? "" : "Joining the room…") : STATUS_TEXT[view.status];
  const me = view.people.find((person) => person.sub === view.you);
  const seat = me ? seatOf(room, me.seat) : null;
  const timerRunning = focus.data?.timer?.status === "running";
  const counts: Partial<Record<LobbyRoomId, number>> = Object.fromEntries(
    (view.directory?.rooms ?? []).map((entry) => [entry.id, entry.count]),
  );
  // One entry per person: a ghost session left in another room must not list you (or anyone) twice.
  const onlineList = dedupeOnline(view.directory?.online ?? [], view.you, view.room);
  /** For the canvas's per-frame `/follow` lookups, never a stale render's list. */
  const onlineRef = useRef(onlineList);
  useLayoutEffect(() => {
    onlineRef.current = onlineList;
  });
  // Equipped name styles for the tags drawn over the room, and the photo studio's invitations.
  useLobbyNameStyles(onlineList.map((person) => person.sub));
  useBoothListener();
  const division = onlineList.find((person) => person.sub === view.you)?.badge?.code ?? null;
  const publish = (data: unknown) => session.publish(data);
  /** Get up and step onto the floor beside the seat. */
  const getUp = () => {
    const state = session.state.current;
    const seat = seatOf(room, state.you ? (state.people.get(state.you)?.person.seat ?? null) : null);
    if (!seat) return true;
    session.seat(null);
    // Out of a stall, the door and the few steps are its own (world-restroom.ts).
    if (!isPrivateSeat(seat)) walkTo(controlsRef.current, besideSeat(room, seat));
    return true;
  };
  const otherRoom: LobbyRoomId = view.room === "hallway" ? "lounge" : "hallway";
  // What the prompt offers beside getting up while you sit: the desk's computer, a focus block.
  const offers: SeatOffers = {
    computer: computerAt(seat),
    focus: seat?.kind === "desk" && !!focus.data && !timerRunning,
  };

  const focusRoom = useCallback(() => {
    stageRef.current?.querySelector("canvas")?.focus({ preventScroll: true });
  }, []);
  /**
   * Focuses the room when `mayFocusRoom` allows it: never out of a text field or a modal dialog.
   * Without the focus ring where the browser supports that (`focusVisible`): nobody tabbed here.
   */
  const claimFocus = useCallback((reason: "mount" | "lost" | "room") => {
    if (!mayFocusRoom(document, stageRef.current, reason)) return;
    const options: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: false };
    stageRef.current?.querySelector("canvas")?.focus(options);
  }, []);
  /** Closes the person card and puts focus back on the room, where it was before the tap. */
  const closeCard = () => {
    setInteractWith(null);
    focusRoom();
  };
  const close = useCallback(() => {
    setPanel(null);
    if (!lookHasUnsavedChanges()) focusRoom();
  }, [focusRoom, setPanel]);
  // Closed, it is no longer the widest.
  useEffect(() => {
    if (!panel) setExpanded(false);
  }, [panel]);
  /** M or R: the map opens in the side panel on your own room's button, so Tab goes on from there and the walking keys keep working. */
  const openMap = () => {
    setPanel({ kind: "map" });
    requestAnimationFrame(() =>
      stageRef.current
        ?.querySelector<HTMLElement>("[data-lobby-side] [data-lobby-map] [aria-current=location]")
        ?.focus({ preventScroll: true }),
    );
  };
  const toggleMap = () => (mapOpen ? close() : openMap());
  const visited = useVisitedRooms();
  // The rooms this browser has been in, for the map's "new" dots.
  useEffect(() => {
    loadVisited(view.you);
    if (view.phase === "in" && view.you) markVisited(view.you, view.room);
  }, [view.you, view.room, view.phase]);
  /** Walks to a spot of this room from the minimap: drops whatever else was pending, like a tap on the floor. */
  const walkToPoint = (point: { x: number; y: number }) => {
    const controls = controlsRef.current;
    cancelJourney();
    stopFollow("moved");
    controls.pendingSeat = null;
    controls.pendingInteract = null;
    controls.pendingUse = null;
    walkTo(controls, freeSpot(room, point));
  };
  // An admin's /tp or /bring in this room: walk there like a tap on the floor (normal, checked walking).
  // Someone's /invite: a chip with a Go button, for a minute.
  const [invite, setInvite] = useState<{ byName: string; room: LobbyRoomId; at: number } | null>(null);
  // Someone's /follow-me or /carry: a chip with Accept and Decline, as long as the server takes an answer.
  const [ask, setAsk] = useState<{ what: LobbyAskKind; by: string; byName: string; at: number } | null>(null);
  const askShown = ask && now.getTime() - ask.at < ASK_MS ? ask : null;
  /** Answers it; yes to a follow starts walking like /follow does. An admin's is answered yes on arrival. */
  const answerAsk = (asked: { what: LobbyAskKind; by: string; byName: string }, accept: boolean) => {
    setAsk(null);
    if (accept && asked.what === "follow") {
      cancelJourney();
      startFollow(asked.by, asked.byName);
    }
    publish({ kind: "answer", what: asked.what, to: asked.by, accept });
  };
  useLobbyEvents((event: SessionEvent) => {
    if (event.kind === "walk_to") walkToPoint(event);
    if (event.kind === "invited") setInvite({ byName: event.byName, room: event.room, at: Date.now() });
    if (event.kind === "asked") {
      if (event.forced) answerAsk(event, true);
      else setAsk({ what: event.what, by: event.by, byName: event.byName, at: Date.now() });
    }
    // With the chat open the highlighted line says it already.
    if (event.kind === "mentioned" && !(panel?.kind === "social" && panel.tab === "chat"))
      showToast(event.room ? event.text : `${event.byName} mentioned you: ${event.text}`, false);
  });
  const inviteShown = invite && invite.room !== view.room && now.getTime() - invite.at < INVITE_SHOW_MS ? invite : null;
  /** `/follow`: who you walk behind (follow.ts); the canvas does the walking. */
  const following = useSyncExternalStore(subscribeFollow, followNow, followNow);
  useEffect(
    () =>
      subscribeFollow(() => {
        const stop = followStopped();
        const text = stop && !followNow() ? followStopText(stop.reason, stop.name) : null;
        if (text) showToast(text);
      }),
    // showToast only sets state and a timer: the first one is as good as any.
    [],
  );
  // The room knows whom you follow, so everyone behind the same person lines up; said again in each new room.
  const followingSub = following?.sub ?? null;
  const toldFollowing = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (view.phase !== "in") {
      // Told again on every arrival, nobody included: the server may have brought you along in a train.
      toldFollowing.current = undefined;
      return;
    }
    if (toldFollowing.current === followingSub) return;
    if (session.publish({ kind: "following", to: followingSub })) toldFollowing.current = followingSub;
  }, [session, followingSub, view.phase, view.room]);
  /** A round of mini golf is on: no hints, no thumb stick and no action buttons over the course. */
  const golfing = useSyncExternalStore(subscribeGolf, golfActive, () => false);
  // The chat docked by the room covers half the course: folded away for the round, back after it.
  const foldedPanel = useRef<Panel | null>(null);
  useEffect(() => {
    if (!golfing) return;
    putPanel((current) => (current?.kind === "map" ? null : current));
    if (layout.side)
      putPanel((current) => {
        if (current?.kind !== "social") return current;
        foldedPanel.current = current;
        return null;
      });
    return () => {
      const folded = foldedPanel.current;
      foldedPanel.current = null;
      if (folded) putPanel((current) => current ?? folded);
    };
    // Only when a round starts or ends.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [golfing]);
  // Cinematic mode (cinema.ts) and the camera on someone else (camera-watch.ts).
  const watched = useSyncExternalStore(subscribeWatch, watchNow, () => null);
  const gone = useSyncExternalStore(subscribeWatch, watchGone, () => null);
  useEffect(() => loadCinema(view.you), [view.you]);
  /** Anything open over the room brings the rest back until it is closed: nothing unseen has the keys. */
  const bare =
    cinema.on &&
    !golfing &&
    !(panel || help || liftOpen || drinkAt || appsOpen || picker || interactWith) &&
    view.phase !== "full";
  /** The camera on someone in this room, or (null) back on you; false when it was already. */
  const watchPerson = (one: Watched | null): boolean => {
    setDrift(false);
    pan.clear();
    if (!one) return stopWatch("asked");
    if (privateRoom(room.id)) {
      showToast("Not in here.");
      return true;
    }
    startWatch(one.sub, one.name);
    // A phone's sheet would lie over the one you want to see.
    if (!layout.side) setPanel(null);
    return true;
  };
  const cameraPeople: Watched[] = view.people
    .filter((person) => person.sub !== view.you)
    .map(({ sub, name: theirs }) => ({ sub, name: theirs }));
  const cinemaOn = cinema.on;
  useEffect(() => {
    if (!cinemaOn) return;
    // What is open goes away; the chat and the map docked beside the room come back after.
    const folded = layout.side && (panel?.kind === "social" || panel?.kind === "map") ? panel : null;
    if (panel) close();
    setPicker(false);
    setAppsOpen(false);
    setHelp(false);
    setLiftOpen(null);
    setInteractWith(null);
    focusRoom();
    return () => {
      stopClip();
      pan.clear();
      if (!folded) return;
      setQuietChat(true);
      setPanel((current) => current ?? folded);
    };
    // Only as the mode goes on or off.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [cinemaOn]);
  // Nobody is filmed, photographed or followed by the camera in a restroom.
  const shut = privateRoom(room.id);
  useEffect(() => {
    allowCapture(!shut);
    if (!shut) return;
    leaveCinema();
    stopWatch("asked");
    return () => allowCapture(true);
  }, [shut]);
  const isWatching = watched !== null;
  useEffect(() => {
    // In cinematic mode the zoom is yours to set.
    if (!isWatching || cinemaState().on) return;
    return zoom.borrow(Math.max(zoom.get(), WATCH_ZOOM));
  }, [isWatching, zoom]);
  // Muted just now: said in cinematic mode too, where the chat that shows it is away.
  useEffect(() => {
    if (cinemaState().on && view.mutedUntil && Date.parse(view.mutedUntil) > Date.now())
      showToast(`You're muted in the lobby until ${clockText(new Date(view.mutedUntil))}.`);
  }, [view.mutedUntil]);
  useEffect(
    () => () => {
      leaveCinema();
      stopWatch("asked");
    },
    [],
  );
  // Standing behind the bar at the foot of the room: it lets you through.
  useEffect(() => {
    if (layout.coarse) return;
    const timer = window.setInterval(() => {
      const bar = barRef.current;
      const seen = interactStore.view();
      if (!bar || !seen) return;
      const at = seen.self && seen.project(seen.self);
      const behind =
        at !== null &&
        at.y > seen.stage.height - BAR_PX + 8 &&
        Math.abs(at.x - seen.stage.width / 2) < bar.offsetWidth / 2 + 16;
      bar.toggleAttribute("data-behind", behind);
    }, 200);
    return () => window.clearInterval(timer);
  }, [layout.coarse, interactStore]);
  /** Someone on your back, or whose back you are on. */
  const riderOnYou = view.people.find((person) => person.riding === view.you) ?? null;
  const carrier = me?.riding ? (view.people.find((person) => person.sub === me.riding) ?? null) : null;
  const ride = carrier
    ? { name: carrier.name, riding: true }
    : riderOnYou
      ? { name: riderOnYou.name, riding: false }
      : null;
  const endRide = () => publish({ kind: "ride_end" });
  const isRiding = carrier !== null;
  // Carried: nothing of your own walking is left to carry on with when you get down.
  useEffect(() => {
    if (!isRiding) return;
    cancelJourney();
    stopFollow("asked");
    const controls = controlsRef.current;
    controls.pendingSeat = null;
    controls.pendingInteract = null;
    controls.pendingUse = null;
    walkTo(controls, null);
  }, [isRiding]);
  const cover = useRoomCover(room.id, view.travelling, view.way);
  useLiveProgress();
  useYouPanelsAhead();
  const ahead = () => void loadYouPanels().catch(() => {});
  // Leaving the lobby page ends a follow: nobody to walk behind.
  useEffect(() => () => void stopFollow("asked"), []);
  /** Where /back goes: the spot before your last jump (another room, a walk from the map, /tp, /room). */
  const [previousPlace] = useState(createPreviousPlace);
  /** A /back into another room: walk to this spot once you are in it. */
  const pendingBack = useRef<Place | null>(null);
  const herePlace = (): Place | null => {
    const self = session.state.current.self;
    return self ? { room: view.room, pos: self.pos } : null;
  };
  const rememberHere = () => previousPlace.remember(herePlace());
  const goBack = (): boolean => {
    const target = previousPlace.back(herePlace());
    if (!target) return false;
    cancelJourney();
    stopFollow("asked");
    if (target.room === view.room) walkTo(controlsRef.current, target.pos);
    else {
      pendingBack.current = target;
      session.pickRoom(target.room);
    }
    return true;
  };
  useEffect(() => {
    if (!pendingBack.current) return;
    const timer = window.setInterval(() => {
      const target = pendingBack.current;
      if (!target) return window.clearInterval(timer);
      if (target.room === view.room && view.phase === "in" && session.state.current.self) {
        pendingBack.current = null;
        walkTo(controlsRef.current, target.pos);
        window.clearInterval(timer);
      }
    }, 250);
    const give = window.setTimeout(() => {
      pendingBack.current = null;
    }, 10_000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(give);
    };
  }, [view.room, view.phase, session]);
  /** A walk across the building from the map; false (with a toast) when there is no way. */
  const startWalk = (target: JourneyTarget): boolean => {
    const from = herePlace();
    stopFollow("moved");
    if (!startJourney(target, view.room, Date.now())) {
      showToast(`No way to ${target.label} from here.`);
      return false;
    }
    previousPlace.remember(from);
    showToast(`Walking to ${target.label}…`);
    return true;
  };
  const toggle = (next: Panel) => setPanel((current) => (samePanel(current, next) ? null : next));
  // "Open full customiser" from the shoe rack and mirror panels (world-wardrobe.tsx).
  useEffect(() => {
    const open = () => setPanel({ kind: "look" });
    window.addEventListener(OPEN_LOOK_EVENT, open);
    return () => window.removeEventListener(OPEN_LOOK_EVENT, open);
  }, [setPanel]);
  // "Open the quest" on a locked pet.
  useEffect(() => onOpenQuests(() => setPanel({ kind: "guide", page: "quests" })), [setPanel]);
  const openPath = useCallback(
    (path: string) => {
      const app = appForPath(path);
      if (app) setPanel({ kind: "app", app, path });
    },
    [setPanel],
  );
  const hasCollection = apps.some((app) => app.id === "collection");
  /** The Collection (or, with `packs`, its pack opening) in the side panel; false when the host has it off. */
  const openCollection = (packs = false, toggling = false): boolean => {
    if (!hasCollection) return false;
    const next: Panel = packs
      ? { kind: "app", app: "collection", path: "/collection/open" }
      : { kind: "app", app: "collection" };
    if (toggling) toggle(next);
    else setPanel(next);
    return true;
  };
  /**
   * A work panel from a room object; a host that does not serve it gets a toast instead. `toggle`:
   * using the same object again closes it.
   */
  const openTool = (tool: ToolSection, toggling = false) => {
    if (!workTools.some((entry) => entry.id === tool))
      return showToast(`${lobbyTool(tool).label} is not available here.`);
    if (toggling) toggle({ kind: "tools", tool });
    else setPanel({ kind: "tools", tool });
  };
  const pickRoom = (next: LobbyRoomId) => {
    if (next !== view.room) rememberHere();
    // Going somewhere yourself ends a follow, or it would walk you back to them.
    stopFollow("moved");
    cancelJourney();
    session.pickRoom(next);
    if (!layout.side) setPanel(null);
  };
  const playEmote = (emote: LobbyEmote) => {
    if (disabled) return;
    publish({ kind: "emote", emote });
  };
  /** The room's / key: the chat opens (as with T) with "/" in the box, so the palette is up at once. */
  const [chatPrefill, setChatPrefill] = useState<{ text: string; nonce: number } | null>(null);
  /** The chat was opened by /, so Esc on the lone "/" closes it again (a chat already open stays). */
  const openedBySlash = useRef(false);
  const openCommand = () => {
    openedBySlash.current = !(panel?.kind === "social" && panel.tab === "chat");
    openChat();
    setChatPrefill((current) => ({ text: "/", nonce: (current?.nonce ?? 0) + 1 }));
  };
  const leaveCommand = () => {
    if (openedBySlash.current) {
      openedBySlash.current = false;
      return close();
    }
    focusRoom();
  };
  const openChat = () => {
    controlsRef.current.keys.clear();
    setQuietChat(false);
    setPanel(social("chat"));
    // After the panel renders: the chat box is in the stage.
    requestAnimationFrame(() =>
      stageRef.current?.querySelector<HTMLElement>("#lobby-chat")?.focus({ preventScroll: true }),
    );
  };
  // `?open=status`: the chat opens with "/status " in the box, ready for the note.
  const openStatus = () => {
    openedBySlash.current = false;
    openChat();
    setChatPrefill((now) => ({ text: "/status ", nonce: (now?.nonce ?? 0) + 1 }));
  };
  useEffect(() => {
    if (openParam === "status") openStatus();
    // Once, on arrival.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The same links while the lobby is already up: the address changes, but nothing here is made anew.
  useLobbyOpen((open) => {
    if (open === "status") openStatus();
    else if (open === "quests") setPanel({ kind: "guide", page: "quests" });
    else setPanel(open === "look" ? { kind: "look" } : { kind: "tools", tool: "changelog" });
  });
  /**
   * Uses a room object: the server's machines, the lift's floor picker, or a screen's panel. Using
   * the object whose panel is open (E or a tap again) closes it.
   */
  const useObject = (object: RoomObject, heldOn = false) => {
    // Picked from the held button, maybe before the walk up to it; else a machine with drinks asks which.
    const picked = pickedDrink.current?.object === object.id ? pickedDrink.current.choice : undefined;
    pickedDrink.current = null;
    if (!picked && objectKind(object.kind).choices) {
      // Holding E on goes round again, not to the menu a second time.
      if (heldOn) return;
      const use = session.state.current.objects.get(object.id);
      if (takenByOther(object, use, session.state.current.you, Date.now()))
        return showToast(USE_REFUSED.busy(objectLabel(object)));
      controlsRef.current.keys.clear();
      return setDrinkAt((open) => (open === object.id ? null : object.id));
    }
    hold.used(object.id);
    if (!heldOn) eggObjectUsed(object, room.id);
    touchOwn(object, session.state.current.you, Date.now());
    switch (objectAction(object)) {
      case "use":
        // An umbrella: the use says which way, so two who press together agree.
        session.useObject(object.id, object.kind === "umbrella" ? (umbrellaOpen(object) ? "closed" : "open") : picked);
        return;
      case "lift":
        controlsRef.current.keys.clear();
        setLiftOpen(object.id);
        return;
      case "run":
        objectHandler(object)?.run?.({
          object,
          room,
          openPath: (path) => {
            const app = appForPath(path);
            if (!app) return;
            if (!apps.some((entry) => entry.id === app))
              return showToast(`${lobbyApp(app).label} is not available here.`);
            toggle({ kind: "app", app, path });
          },
          openTool: (tool) => openTool(tool, true),
          toast: showToast,
          openPanel: (which) => {
            if (which === "showcase") toggle({ kind: "showcase" });
            else if (which === "inventory") toggle({ kind: "inventory" });
            else if (which === "guide") toggle({ kind: "guide", page: "hello" });
            else if (!openCollection(which === "packs", true)) showToast("The Collection is not available here.");
          },
        });
        return;
      case "panel":
        toggle({ kind: "object", object: object.id });
    }
  };
  /** Acts on one target of the prompt: a door, a machine or seat (walking up first), a pet, someone, a showcase, getting up, a desk's computer or focus block, an area's link. */
  const activate = (target: InteractTarget, choice?: string) => {
    pickedDrink.current = choice && target.kind === "object" ? { object: target.object.id, choice } : null;
    const controls = controlsRef.current;
    const self = session.state.current.self;
    if (target.far) {
      // Pointed at from afar: a click on it, which ends a journey from the map and a /follow.
      if (target.kind === "person") return openCard(target.sub, target.name);
      cancelJourney();
      stopFollow("moved");
    }
    switch (target.kind) {
      case "door":
        if (target.far) {
          const { x, y, w, h } = target.door;
          controls.pendingInteract = controls.pendingSeat = controls.pendingUse = null;
          return walkTo(controls, freeSpot(room, { x: x + w / 2, y: y + h / 2 }));
        }
        return session.enterDoor(target.door.id);
      case "object":
        // Machines and tables start on their own spot: walk there first, unless someone else is on it.
        const others = [...session.state.current.people.values()]
          .map((entry) => entry.person)
          .filter((person) => person.sub !== session.state.current.you);
        const spot = useSpot(target.object, self?.pos ?? target.object.stand, others, room);
        const use = session.state.current.objects.get(target.object.id);
        const walk =
          self &&
          needsSpot(target.object) &&
          Math.hypot(spot.x - self.pos.x, spot.y - self.pos.y) > 4 &&
          !takenByOther(target.object, use, session.state.current.you, Date.now());
        if (!self || (!target.far && inUseRange(target.object, self.pos) && !walk)) return useObject(target.object);
        // Out of reach: walk to its spot; the canvas uses it on arrival.
        controls.pendingInteract = null;
        controls.pendingSeat = null;
        controls.pendingUse = target.object.id;
        return walkTo(controls, spot);
      case "seat":
        return walkToSeat(controls, target.seat);
      case "pet":
        return interactStore.patPet(target.petId);
      case "person":
        // Walks up first when they are out of reach, then waves.
        if (!disabled) queueInteraction(controls, target.sub, "wave");
        return;
      case "train":
        return joinTrain(target.leader, target.name);
      case "showcase":
        return openShowcaseInspect(target.sub);
      case "stand":
        return getUp();
      case "hop-off":
        return endRide();
      case "computer":
        return openTool("goto");
      case "focus":
        return startFocus.isPending ? undefined : startFocus.mutate(null);
      case "link":
        return openPath(target.path);
      case "item":
        // The item in your hand plays for the room; a sketch pad opens its drawing pad.
        if (playCarried(target.item, "use") === "pad") setPanel({ kind: "inventory", pad: true });
        return;
    }
  };
  const drinkObject = objectById(room, drinkAt);
  /** Someone's card from the action button's bubble, placed at them like a tap on them. */
  const openCard = (sub: string, theirs: string) => {
    const at = session.state.current.people.get(sub)?.person;
    const view = interactStore.view();
    if (!at || !view) return;
    const tag = view.project({ x: at.x, y: at.y - AVATAR_RADIUS * 2.05 });
    const feet = view.project({ x: at.x, y: at.y + AVATAR_RADIUS * 0.8 });
    setInteractWith({ sub, name: theirs, at: { x: tag.x, y: tag.y - 20, feet: feet.y } });
  };
  /** Walk at the end of a train: the usual follow, behind whoever leads it. */
  const joinTrain = (leader: string, theirs: string) => {
    cancelJourney();
    startFollow(leader, theirs);
  };
  /** Tab and Shift+Tab: pick the next target in reach. False when there is nothing to choose between. */
  const cycleTarget = (dir: 1 | -1): boolean => {
    const { targets, selectedId } = interactStore.latest();
    if (targets.length < 2) return false;
    const id = cycle(targets, selectedId, dir);
    if (id) interactStore.pin(id, session.state.current.self?.pos ?? null);
    return id !== null;
  };
  /** E held down: the same thing again and again, where that makes sense (interact-hold.ts). */
  const hold = useHoldInteract(interactStore, {
    there: (target) => {
      const state = session.state.current;
      const you = state.you ? state.people.get(state.you)?.person : undefined;
      if (!state.self || !you || you.riding || golfActive() || session.getView().travelling) return false;
      if (target.kind === "item") return !you.seat && you.carry === target.item;
      return (
        target.kind === "object" &&
        state.room.objects.includes(target.object) &&
        inUseRange(target.object, state.self.pos) &&
        !takenByOther(target.object, state.objects.get(target.object.id), state.you, Date.now())
      );
    },
    until: (target) => {
      const { objects, you } = session.state.current;
      const use = target.kind === "object" ? objects.get(target.object.id) : undefined;
      return use && use.by === you ? use.until : null;
    },
    coming: (target) => target.kind === "object" && controlsRef.current.pendingUse === target.object.id,
    again: (target) =>
      asHeldRepeat(() => {
        if (target.kind === "item") playCarried(target.item, "use");
        else if (target.kind === "object") useObject(target.object, true);
      }),
  });
  /** E and the action button: the selected target, else stand up, a door, or the nearer of an object and a free seat. */
  const interact = () => {
    const state = session.state.current;
    const self = state.self;
    const you = state.you ? state.people.get(state.you) : undefined;
    if (!self || !you || golfActive()) return;
    const selected = interactStore.selected();
    if (selected) {
      hold.press(selected);
      return activate(selected);
    }
    const choice = pickInteraction(
      room,
      self.pos,
      you.person.seat !== null,
      nearestFreeSeat(state, self.pos),
      DOOR_RANGE,
    );
    // A pet in reach beats walking to a seat (doors, objects and standing up still win).
    if ((!choice || choice.kind === "seat") && patPetNear(self.pos)) return;
    if (!choice) return;
    if (choice.kind === "stand") return void getUp();
    if (choice.kind === "door") return session.enterDoor(choice.door.id);
    if (choice.kind === "object") return useObject(choice.object);
    walkToSeat(controlsRef.current, choice.seat);
  };
  /** Z: lie down on the nearest free bed or hammock, or get up from one. */
  const rest = () => {
    const state = session.state.current;
    const you = state.you ? state.people.get(state.you) : undefined;
    if (!state.self || !you) return;
    if (isRestSeat(seatOf(room, you.person.seat))) return void getUp();
    const bed = nearestRestSeat(room, takenSeats(state), state.self.pos);
    if (!bed)
      return showToast(
        room.seats.some((candidate) => isRestSeat(candidate))
          ? "Every bed nearby is taken."
          : "No bed or hammock here. The Rest Area has some.",
      );
    walkToSeat(controlsRef.current, bed);
  };

  /** /seat: walk to the nearest free chair (not a bed) anywhere in the room and sit. */
  const sitNearest = (): boolean => {
    const state = session.state.current;
    if (!state.self) return false;
    const taken = takenSeats(state);
    const { x, y } = state.self.pos;
    const free = room.seats.filter(
      (candidate) => !taken.has(candidate.id) && !isRestSeat(candidate) && !isPrivateSeat(candidate),
    );
    const nearest = free.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (!nearest) return false;
    walkToSeat(controlsRef.current, nearest);
    return true;
  };
  /** /sit: walk to the free chair nearest `sub` (in this room) and sit; false when none is near them. */
  const sitNear = (sub: string): boolean => {
    const state = session.state.current;
    const them = state.people.get(sub)?.person;
    if (!state.self || !them) return false;
    const taken = takenSeats(state);
    const free = room.seats.filter(
      (candidate) => !taken.has(candidate.id) && !isRestSeat(candidate) && !isPrivateSeat(candidate),
    );
    const distance = (seat: { x: number; y: number }) => Math.hypot(seat.x - them.x, seat.y - them.y);
    const nearest = free.sort((a, b) => distance(a) - distance(b))[0];
    if (!nearest || distance(nearest) > SIT_NEAR_MAX) return false;
    walkToSeat(controlsRef.current, nearest);
    return true;
  };
  const selfPos = session.state.current.self?.pos ?? null;
  // The palette's people: where they are, how far (tiles, in your room), their state and picture.
  const commandContext: CommandContext = {
    isAdmin,
    people: onlineList
      .filter((person) => person.sub !== view.you)
      .map((person) => {
        const here = person.room === view.room;
        const at = here ? session.state.current.people.get(person.sub)?.person : undefined;
        return {
          sub: person.sub,
          name: person.name,
          roomName: roomById(person.room).name,
          here,
          distance: at && selfPos ? Math.hypot(at.x - selfPos.x, at.y - selfPos.y) / TILE : null,
          away: person.away || person.idle,
          seated: person.seated,
          note: person.note ?? null,
          picture: person.picture ?? person.photo,
          look: person.avatar,
        };
      }),
    rooms: LOBBY_ROOMS.map((entry) => ({
      id: entry.id,
      name: entry.name,
      count: counts[entry.id] ?? 0,
      locked: entry.id === view.room ? "You are here" : (counts[entry.id] ?? 0) >= entry.capacity ? "Full" : null,
    })),
    recent: recentPeople(),
    notes: recentNotes(),
    changelog: workTools.some((tool) => tool.id === "changelog"),
  };
  const runCommand = (line: string) =>
    runCommandLine(line, {
      ctx: commandContext,
      online: onlineList,
      you: view.you,
      room: view.room,
      say: (text) => session.say(text),
      publish: (data) => ((data as { kind?: string }).kind === "stand" ? getUp() : publish(data)),
      interact: (sub, action) => {
        stopFollow("asked");
        queueInteraction(controlsRef.current, sub, action);
      },
      message: messagePerson,
      sitNearest: () => {
        stopFollow("asked");
        return sitNearest();
      },
      sitNear: (sub) => {
        stopFollow("asked");
        return sitNear(sub);
      },
      emote: playEmote,
      follow: (person) => {
        if (!person) return stopFollow("asked");
        cancelJourney();
        startFollow(person.sub, person.name);
        return true;
      },
      cinema: toggleCinema,
      watch: (person) => watchPerson(person && { sub: person.sub, name: person.name }),
      clearLog: () => session.clearLog(),
      remember: rememberPerson,
      rememberNote,
      toggleAway: () => session.toggleAway(),
      rememberPlace: rememberHere,
      goBack,
      open: (which) => {
        if (which === "changelog") return openTool("changelog");
        if (which === "map") return openMap();
        if (which === "look" || which === "showcase" || which === "settings") return setPanel({ kind: which });
        if (!openCollection(which === "pack")) session.say("The Collection is not switched on here.");
      },
    });

  // Every shortcut runs through here; `SHORTCUTS` says which key is which.
  /** Closes the topmost open layer; false when none was open. */
  const closeTop = (): boolean => {
    const full = document.fullscreenElement;
    // Something inside the room (the pack stage, a shared screen) fills the screen: it goes back first.
    if (full && full !== document.documentElement) {
      void document.exitFullscreen().catch(() => {});
      return true;
    }
    // The "save your look?" question first (it stays in the editor), then the studio, then its panel.
    if (leaving) {
      setLeaving(null);
      return true;
    }
    if (leaveStudio()) return true;
    const top = topLayer({
      apps: appsOpen,
      wheel: wheel.open,
      help,
      golf: golfActive(),
      lift: liftOpen !== null,
      drink: drinkAt !== null,
      picker,
      card: interactWith !== null,
      panel: panel !== null,
    });
    if (top === "apps") setAppsOpen(false);
    else if (top === "wheel") wheel.cancel();
    else if (top === "help") setHelp(false);
    else if (top === "golf") quitRound();
    else if (top === "lift") setLiftOpen(null);
    else if (top === "drink") setDrinkAt(null);
    else if (top === "picker") setPicker(false);
    else if (top === "card") closeCard();
    else if (top === "panel") close();
    else return closeCamera();
    return true;
  };
  // X: a tap opens the picker, held it opens the wheel round the pointer (or round you).
  const wheel = useDeskWheel({
    stage: cardRef,
    favourites,
    disabled,
    around: () => {
      const view = interactStore.view();
      const box = stageRef.current?.querySelector("[data-lobby-room]")?.getBoundingClientRect();
      const foot = view?.foot && view.project(view.foot);
      return foot && box ? { x: box.left + foot.x, y: box.top + foot.y - AVATAR_RADIUS * 2 * view.scale } : null;
    },
    onPlay: playEmote,
    onMore: () => setPicker(true),
  });
  const wheelFree = !(
    help ||
    (mapOpen && !layout.side) ||
    liftOpen ||
    appsOpen ||
    picker ||
    interactWith ||
    golfActive()
  );
  const emoteKey = {
    down: () => (wheelFree ? wheel.keyDown(() => setPicker(true)) : actions.emotes()),
    up: wheel.keyUp,
    cancel: wheel.cancel,
  };
  const actions: Record<ShortcutId, () => void> = {
    chat: openChat,
    command: openCommand,
    interact,
    // Tab itself is handled in the key handler, which knows Shift and where focus is.
    cycle: () => {},
    rest,
    map: toggleMap,
    people: () => toggle(social("people")),
    messages: () => boundShortcut("messages")?.(),
    apps: () => setAppsOpen((open) => !open),
    you: () => {
      if (!view.you) return;
      if (interactWith?.sub === view.you) closeCard();
      else openCard(view.you, view.people.find((one) => one.sub === view.you)?.name ?? name);
    },
    look: () => toggle({ kind: "look" }),
    showcase: () => toggle({ kind: "showcase" }),
    collection: () => void openCollection(false, true),
    packs: () => void openCollection(true, true),
    inventory: () => toggle({ kind: "inventory" }),
    emotes: () => setPicker((open) => !open),
    fullscreen: () => fullscreen.toggle(),
    hallway: () => view.room !== "hallway" && pickRoom("hallway"),
    help: () => setHelp((open) => !open),
    zoomIn: () => zoom.set(stepZoom(zoom.get(), 1)),
    zoomOut: () => zoom.set(stepZoom(zoom.get(), -1)),
    zoomReset: () => zoom.set(1),
    recenter: () => void watchPerson(null),
    cinema: toggleCinema,
    picture: () => {
      if (cinema.on) takePicture(cinema.choices.double ? 2 : 1);
      else showToast(`Pictures are taken in cinematic mode (${shortcut("cinema").label}).`);
    },
    clip: () => {
      if (!cinema.on) showToast(`Clips are recorded in cinematic mode (${shortcut("cinema").label}).`);
      else if (captureState().recordingSince === null) startClip();
      else stopClip();
    },
    watchPrev: () => void watchPerson(nextWatched(cameraPeople, watched?.sub ?? null, -1)),
    watchNext: () => void watchPerson(nextWatched(cameraPeople, watched?.sub ?? null, 1)),
    close: () => {
      if (!closeTop() && fullscreen.on) fullscreen.exit();
    },
  };
  useLayoutEffect(() => {
    closeTopRef.current = closeTop;
  });
  // The browser's Back closes what is open first. The chat docked beside the room is part of the page.
  const overRoom = appsOpen || help || picker || leaving !== null;
  const inHand = liftOpen !== null || drinkAt !== null || interactWith !== null;
  const panelOpen = panel !== null && !(layout.side && panel.kind === "social");
  useBackCloses(overRoom || inHand || panelOpen, closeTop);
  // A new room: what belonged to the old one (an object's panel, someone's card, the lift) closes,
  // never left open on an object or a person that is not here.
  const [boundRoom, setBoundRoom] = useState(view.room);
  if (boundRoom !== view.room) {
    setBoundRoom(view.room);
    if (panel?.kind === "object") putPanel(null);
    setInteractWith(null);
    setLiftOpen(null);
    setDrinkAt(null);
  }
  // The lobby opens with the keys on the room: walk, E, Tab, the shortcuts and the wheel work at
  // once, with no click first. preventScroll keeps Space's page where it is.
  useEffect(() => {
    const timer = window.setTimeout(() => claimFocus("mount"), 0);
    return () => window.clearTimeout(timer);
  }, [claimFocus]);
  // A new room: the keys come back to the room (from <body>, the room control, a panel's Go button).
  const firstRoom = useRef(true);
  useEffect(() => {
    if (firstRoom.current) return void (firstRoom.current = false);
    const timer = window.setTimeout(() => claimFocus("room"), 0);
    return () => window.clearTimeout(timer);
  }, [view.room, claimFocus]);
  // A panel, sheet, popover or dialog closed with focus inside it: focus fell to <body>, so the
  // room takes it back. After a timeout, so a Radix layer has put focus back first if it does.
  const layers = [
    panel ? panel.kind : "",
    liftOpen ?? "",
    drinkAt ?? "",
    help,
    appsOpen,
    picker,
    interactWith?.sub ?? "",
  ].join("|");
  useEffect(() => {
    const timer = window.setTimeout(() => claimFocus("lost"), 0);
    return () => window.clearTimeout(timer);
  }, [layers, claimFocus]);

  const live = useRef({ actions, favourites, playEmote, cycleTarget, hold, emoteKey });
  useLayoutEffect(() => {
    live.current = { actions, favourites, playEmote, cycleTarget, hold, emoteKey };
    holdRef.current = hold;
  });

  useEffect(() => {
    const stage = stageRef.current;
    // Set while the person is using an app in the panel (a game, a board): their clicks and keys
    // belong to it, even when the browser reports focus on <body> (a click on plain content, or
    // inside an iframe), and the character stands still. Clicking anywhere else, or focus going
    // back to the room when the panel closes, gives the room back.
    const app = createAppFocus();
    const onPointerDown = (event: PointerEvent) => {
      if (app.pointerDown(event.target)) controlsRef.current.keys.clear();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (app.focusIn(event.target)) controlsRef.current.keys.clear();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !stage) return;
      // Escape closes the topmost layer from anywhere in the stage, apps in a panel included.
      const escape = escapeAction(event, stage);
      if (escape) {
        event.preventDefault();
        if (escape === "leave-field") (event.target as HTMLElement).blur();
        else live.current.actions.close();
        return;
      }
      if (app.active) return;
      const target = event.target as Node | null;
      // The room's keys work with focus in the stage, or nowhere in particular; a Plaza app open
      // in the panel keeps its own keys.
      const where = target instanceof Element ? target : null;
      const inStage = !where || where === document.body || stage.contains(where);
      if (!inStage || where?.closest("[data-lobby-app]")) return;
      // Easter egg key codes (the TV code, the fountain jump) read the key without consuming it.
      eggKey(event.key, { repeat: event.repeat });
      const meaning = meaningOf(event);
      if (!meaning) return;
      if (meaning.kind === "walk") {
        event.preventDefault();
        // The arrows move a free camera in cinematic mode; W A S D always walks.
        if (pressPanKey(meaning.key, pan.get() !== null)) return;
        controlsRef.current.keys.add(meaning.key);
        return;
      }
      if (meaning.kind === "shortcut" && meaning.id === "cycle") {
        // Only with the room itself focused (or nothing): Tab anywhere else moves focus as usual.
        const onRoom = !where || where === document.body || where.tagName === "CANVAS";
        if (onRoom && live.current.cycleTarget(event.shiftKey ? -1 : 1)) event.preventDefault();
        return;
      }
      // Not scrolling or finding on a held key either.
      if (event.repeat) return;
      event.preventDefault();
      if (meaning.kind === "shortcut" && meaning.id === "emotes") return live.current.emoteKey.down();
      if (meaning.kind === "emote") {
        const emote = live.current.favourites[meaning.slot];
        if (emote) live.current.playEmote(emote);
        return;
      }
      live.current.actions[meaning.id]();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      controlsRef.current.keys.delete(key);
      releasePanKey(key);
      if (key === shortcut("interact").key) live.current.hold.release();
      if (key === shortcut("emotes").key) live.current.emoteKey.up();
    };
    const release = () => {
      controlsRef.current.keys.clear();
      live.current.hold.release();
      live.current.emoteKey.cancel();
      releasePanKeys();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", release);
    };
  }, [controlsRef, pan]);

  // Space, the touch Jump button and a double tap on yourself: a hop (jump.ts), drawn here at once
  // and relayed to the room. Its own listener, so the shortcut table and its handler stay as they are.
  const lastJump = useRef(-Infinity);
  const jumpLive = useRef({ layerOpen: false, panelUsesSpace: false, seated: false, joined: false, you: "" });
  useLayoutEffect(() => {
    jumpLive.current = {
      layerOpen:
        (mapOpen && !layout.side) ||
        appsOpen ||
        picker ||
        interactWith !== null ||
        liftOpen !== null ||
        drinkAt !== null ||
        view.travelling,
      // The arcade, mini golf and the photo studio read Space themselves; so does a Plaza app.
      panelUsesSpace: panel?.kind === "object" || panel?.kind === "app" || golfActive(),
      seated: (me?.seat ?? null) !== null,
      joined,
      you: view.you ?? "",
    };
  });
  const jump = useCallback(
    (ask: { repeat?: boolean; modifier?: boolean; onRoom: boolean }): boolean => {
      const state = jumpLive.current;
      const now = Date.now();
      if (!state.you || jumpBlocked({ ...ask, ...state, now, last: lastJump.current })) return false;
      lastJump.current = now;
      trainJump(session.state.current.people, state.you, now);
      session.publish({ kind: "jump" });
      return true;
    },
    [session],
  );
  useEffect(() => {
    const stage = stageRef.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== " " || event.defaultPrevented) return;
      const onRoom = keyOnRoom(event.target, stage);
      const state = jumpLive.current;
      if (!onRoom || state.layerOpen || state.panelUsesSpace || isTyping(event.target)) return;
      // Space on the room never scrolls the page, held or cooling down included.
      event.preventDefault();
      jump({
        repeat: event.repeat,
        modifier: event.ctrlKey || event.altKey || event.metaKey || event.shiftKey,
        onRoom,
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [jump]);

  /** The tour's things without a place of their own. */
  const openThing = (what: GuideThing["open"]) => {
    if (what === "chat") openChat();
    else if (what === "look") setPanel({ kind: "look" });
    else if (what === "map") {
      if (!layout.side) setPanel(null);
      openMap();
    } else if (hasCollection) setPanel({ kind: "app", app: "collection", path: "/collection/shop" });
    else showToast("The shop is not available here.");
  };

  const closeTitle = hints ? withKey("Close", "close") : "Close";
  const chatUnread = socialTab === "chat" ? 0 : view.unread;
  const dmUnread = chat ? unreadOf(chat) : 0;

  const mapData = {
    room: view.room,
    you: view.you,
    counts,
    online: onlineList,
    visited,
    positionOf: (sub: string) => {
      const { you, self, people } = session.state.current;
      // Yourself where you are now, not where the server last heard you were.
      if (sub === you && self) return self.pos;
      const person = people.get(sub)?.person;
      return person ? { x: person.x, y: person.y } : null;
    },
    isAdmin,
    onPick: pickRoom,
    onWalk: startWalk,
  };
  const socialView = (current: Extract<Panel, { kind: "social" }>): ReactNode => (
    <SocialPanel
      tab={current.tab}
      // The chat box focuses itself on a keyboard (`autoFocus`); a phone keeps its keyboard down.
      onTab={(tab) => {
        setQuietChat(false);
        setPanel(social(tab, tab === "messages" ? current.with : null));
      }}
      onClose={close}
      closeTitle={closeTitle}
      compact={layout.short}
      unread={{ chat: chatUnread, messages: dmUnread }}
      onlineCount={onlineList.length}
      chat={
        <PeopleStyles subs={view.lines.map((line) => line.sub)}>
          <ChatBox
            unread={view.unread}
            lines={view.lines}
            you={view.you}
            mutedUntil={view.mutedUntil}
            notice={view.notice}
            online={joined}
            autoFocus={!layout.coarse && !quietChat}
            onSend={(text, mentions, files) => publish(chatEvent(text, mentions, files))}
            commands={commandContext}
            people={commandContext.people}
            onCommand={runCommand}
            onTyping={(on) => session.typing(on)}
            onClose={close}
            onLeave={leaveCommand}
            prefill={chatPrefill}
            onPrefilled={() => setChatPrefill(null)}
            className="h-full"
          />
        </PeopleStyles>
      }
      messages={
        chat ? (
          <MessagesPanel
            chat={chat}
            online={onlineList}
            you={view.you}
            openWith={current.with}
            onOpen={(sub) => setPanel(social("messages", sub))}
            onTyping={(on, sub) => session.typing(on, sub)}
            typing={view.dmTyping}
            blocked={muted ? `You're muted in the lobby until ${clockText(new Date(view.mutedUntil!))}.` : null}
          />
        ) : null
      }
      people={
        <div className="flex flex-col gap-4">
          <PresenceList
            online={onlineList}
            you={view.you}
            room={view.room}
            division={division}
            canModerate={isAdmin}
            onGo={pickRoom}
          />
          {isAdmin && <ModerationPanel />}
          {isAdmin && <SeasonAdminPanel />}
        </div>
      }
    />
  );

  const hostTools = useHostLobbyTools();
  const showsPages = !!hostTools?.HostPage;
  const openers: LobbyOpeners = {
    openPath,
    openTool: (tool) => openTool(tool),
    openPanel: (which) => setPanel(which === "messages" ? social("messages") : { kind: which }),
    openPage: showsPages ? (href) => setPanel({ kind: "page", href }) : null,
    goToRoom: pickRoom,
    close,
    room: view.room,
    messages: !!chat,
  };
  const openPanelView =
    panel &&
    (panel.kind === "app" ? (
      <div data-lobby-app className="flex h-full min-h-0 flex-col">
        <LobbyAppPanel
          app={panel.app}
          path={panel.path}
          onClose={close}
          onAppChange={(app) => setPanel({ kind: "app", app })}
          closeTitle={closeTitle}
          compact={layout.short}
        />
      </div>
    ) : panel.kind === "object" ? (
      (() => {
        const object = objectById(room, panel.object);
        return object ? (
          <ObjectPanel
            object={object}
            room={room}
            onClose={close}
            closeTitle={closeTitle}
            compact={layout.short}
            goToRoom={pickRoom}
          />
        ) : null;
      })()
    ) : panel.kind === "tools" ? (
      <WorkPanel tool={panel.tool} onClose={close} closeTitle={closeTitle} compact={layout.short} />
    ) : panel.kind === "page" ? (
      <HostPagePanel href={panel.href} onClose={close} closeTitle={closeTitle} compact={layout.short} />
    ) : panel.kind === "social" ? (
      socialView(panel)
    ) : panel.kind === "showcase" ? (
      <ShowcasePanel sub={view.you} name={name} onClose={close} closeTitle={closeTitle} compact={layout.short} />
    ) : panel.kind === "map" ? (
      <div data-lobby-map className="contents">
        {/* Beside the room it stays open as you go; a phone's sheet makes way for the room. */}
        <MapPanel
          {...mapData}
          onClose={close}
          onGone={layout.side ? focusRoom : close}
          closeTitle={closeTitle}
          compact={layout.short}
        />
      </div>
    ) : panel.kind === "settings" ? (
      <SettingsPanel view={view} onClose={close} closeTitle={closeTitle} compact={layout.short} />
    ) : panel.kind === "guide" ? (
      <GuidePanel
        page={panel.page}
        onPage={(page) => setPanel({ kind: "guide", page })}
        onClose={close}
        closeTitle={closeTitle}
        compact={layout.short}
        onGo={(target) => {
          if (startWalk(target) && !layout.side) setPanel(null);
        }}
        onOpen={openThing}
      />
    ) : panel.kind === "inventory" ? (
      <InventoryPanel
        room={room}
        onClose={close}
        closeTitle={closeTitle}
        compact={layout.short}
        pad={panel.pad === true}
        onPad={(open) => setPanel({ kind: "inventory", pad: open })}
      />
    ) : !view.me ? (
      // Your look is still on its way (a slow line): the panel opens all the same.
      <PanelShell heading="Your look" onClose={close} closeTitle={closeTitle} compact={layout.short} />
    ) : (
      <AvatarCustomiser
        avatar={view.me.avatar}
        photoUrl={view.me.photo_url}
        unlocks={view.me.unlocks}
        onClose={close}
        closeTitle={closeTitle}
        compact={layout.short}
      />
    ));
  const panelView = openPanelView && (
    <LobbyOpenersContext.Provider value={openers}>{openPanelView}</LobbyOpenersContext.Provider>
  );
  const panelLabel = !panel
    ? ""
    : panel.kind === "app"
      ? lobbyApp(panel.app).label
      : panel.kind === "social"
        ? "Chat, messages and people"
        : panel.kind === "object"
          ? (objectById(room, panel.object)?.label ?? "Object")
          : panel.kind === "tools"
            ? lobbyTool(panel.tool).label
            : panel.kind === "page"
              ? (hostTools?.hostName ?? "Page")
              : panel.kind === "showcase"
                ? "Showcase"
                : panel.kind === "inventory"
                  ? "Inventory"
                  : panel.kind === "map"
                    ? "Rooms and map"
                    : panel.kind === "settings"
                      ? "Lobby settings"
                      : panel.kind === "guide"
                        ? "Pipo's guide"
                        : "Your look";
  const wide =
    panel !== null &&
    panel.kind !== "social" &&
    panel.kind !== "object" &&
    !(panel.kind === "guide" && panel.page === "hello");
  const socialLabel = chat ? "Chat, messages and people" : "Chat and people";
  const socialBadge = chatUnread + (socialTab === "messages" ? 0 : dmUnread);
  /** A panel is up that the keys belong to; the chat docked beside the room leaves E and its hint alone. */
  const covered = panel !== null && !(layout.side && (panel.kind === "social" || mapOpen));
  /** The person whose card is open, as they are now, and the train they are in. */
  const cardPerson = interactWith ? (view.people.find((person) => person.sub === interactWith.sub) ?? null) : null;
  const cardTrain = cardPerson ? trainOf(view.people, cardPerson.sub) : null;
  const openSocial = () => (lastTab === "chat" ? openChat() : setPanel(social(lastTab)));
  /** A phone or tablet: the panel is a sheet (or, sideways, a drawer) over the room, see lobby-sheet.tsx. */
  const sheet = Boolean(panelView) && !layout.side;
  /** Pulled all the way up: nothing of the room shows. */
  const fullSheet = sheet && sheetSnap === "full";
  /** Chat and things in the room open half way, with the room in view above them. */
  const sheetStart: Snap = wide || socialTab === "messages" ? "full" : "half";
  /** Above the thumb stick and the action buttons on a touch screen, else above the bar. */
  const dockBottom = layout.coarse ? touchActions.clearBottom : BAR_SPACE;

  const goneChip = gone && (
    <WatchGoneChip
      key={gone.at}
      name={gone.name}
      onGo={() => {
        dismissGone();
        cancelJourney();
        startFollow(gone.sub, gone.name);
      }}
      onDismiss={dismissGone}
    />
  );
  /** Half a sheet is up: what pops up in the rest of the room is drawn above the dimming (over-sheet.tsx). */
  const overSheet = sheet && !fullSheet;
  /** What asks for an answer: one at a time, the most pressing first. */
  const offerChip = askShown ? (
    <AskChip
      key={`${askShown.by}:${askShown.at}`}
      what={askShown.what}
      byName={askShown.byName}
      at={askShown.at}
      onAccept={() => answerAsk(askShown, true)}
      onDecline={() => answerAsk(askShown, false)}
      onDismiss={() => setAsk(null)}
    />
  ) : inviteShown ? (
    <InviteChip
      key={inviteShown.at}
      byName={inviteShown.byName}
      roomName={roomById(inviteShown.room).name}
      onGo={() => {
        setInvite(null);
        stopFollow("asked");
        startWalk({ room: inviteShown.room, at: null, label: roomById(inviteShown.room).name });
      }}
      onDismiss={() => setInvite(null)}
    />
  ) : !watched && goneChip ? (
    goneChip
  ) : null;
  const alert =
    statusText ||
    (view.link === "good" ? null : view.link === "offline" ? "Reconnecting…" : "Connection weak") ||
    (toastMatters ? toast : null);

  return (
    <LobbyMessagingProvider
      value={{
        onMessagePerson: messagePerson,
        yours: { inventory: () => setPanel({ kind: "inventory" }), look: () => setPanel({ kind: "look" }) },
        camera: (sub) => {
          if (!cameraPeople.some((one) => one.sub === sub)) return null;
          const on = watched?.sub === sub;
          return { on, toggle: (theirs) => void watchPerson(on ? null : { sub, name: theirs }) };
        },
      }}
    >
      <BoardFeedBridge />
      <PhoneBridge />
      <div
        ref={stageRef}
        data-fullscreen={fullscreen.on || undefined}
        className={cn(
          "relative isolate overflow-hidden text-primary",
          fullscreen.on && "fixed inset-0 z-40 h-dvh w-screen bg-canvas",
        )}
        style={fullscreen.on ? undefined : { height: layout.fillHeight }}
      >
        <CanvasCard
          ref={cardRef}
          rect={canvas}
          row={layout}
          still={dragging}
          bare={bare}
          square={fullscreen.on && canvas.x === 0}
        >
          <LobbyCanvas
            room={room}
            stateRef={session.state}
            controls={controlsRef}
            counts={counts}
            onWalk={(intent, dt) => session.walk(intent, dt)}
            onSit={(seatId) => session.seat(seatId)}
            onDoor={(door) => session.enterDoor(door.id)}
            offers={offers}
            isTravelling={() => session.getView().travelling}
            cover={cover}
            onLift={(object, floor) => session.rideLift(object, floor)}
            interact={interactStore}
            ringHidden={
              wheel.open || golfing || covered || liftOpen !== null || interactWith !== null || help || picker
            }
            covered={fullSheet}
            targetWidth={layout.side ? canvas.width : 0}
            // On a desk the room fills its card and the bar floats over it; a phone keeps its thumbs off the room.
            insetBottom={layout.coarse || golfing ? BAR_INSET : 0}
            zoom={zoom}
            pan={pan}
            onPersonTap={(sub, at) => {
              const person = session.state.current.people.get(sub)?.person;
              if (person && cinema.on) watchPerson(sub === view.you ? null : { sub, name: person.name });
              else if (person) setInteractWith({ sub, name: person.name, at });
            }}
            onInteract={(sub, action) => publish({ kind: "interact", to: sub, action })}
            onUseObject={useObject}
            onSelfDoubleTap={() => jump({ onRoom: true })}
            onTarget={activate}
            isAdmin={isAdmin}
            locate={(sub) => {
              const person = onlineRef.current.find((one) => one.sub === sub);
              return person ? { room: person.room, away: person.away || person.idle } : null;
            }}
          />

          <InteractPrompt
            store={interactStore}
            hidden={
              layout.coarse ||
              wheel.open ||
              golfing ||
              covered ||
              liftOpen !== null ||
              drinkAt !== null ||
              interactWith !== null ||
              help ||
              picker ||
              cover.up
            }
            onActivate={activate}
          />

          <LobbyHud
            room={room}
            count={view.people.length}
            link={view.link}
            hints={hints}
            bottom={dockBottom}
            clearLeft="0.75rem"
            clearRight="0.75rem"
            zoom={zoom}
            pan={pan}
            fullscreen={fullscreen}
            rooms={{
              open: mapOpen,
              onToggle: toggleMap,
              startFolded: layout.coarse,
              // Not over the course (the tee can lie right under it), nor beside the panel that shows more.
              minimap:
                golfing || mapOpen ? null : <Minimap room={room} stateRef={session.state} onWalkTo={walkToPoint} />,
            }}
            toast={overSheet && toast !== null ? null : (toast ?? (statusText || null))}
            onDismissToast={toast === null ? undefined : () => setToast(null)}
            toastOnTop={layout.coarse}
            lifted={golfing && !sheet}
            // One at a time, what needs an answer first.
            chips={
              offerChip ? (
                overSheet ? null : (
                  offerChip
                )
              ) : watched ? (
                <WatchChip name={watched.name} onStop={() => watchPerson(null)} />
              ) : ride ? (
                <RideChip name={ride.name} riding={ride.riding} onEnd={endRide} />
              ) : (
                following && <FollowChip name={following.name} onStop={() => stopFollow("asked")} />
              )
            }
            todayBlocks={focus.data?.today.blocks ?? null}
          />

          <ShowcaseInspector you={view.you} />
          <HeldCardInspector />
          <PhotoInvitePrompt />
          {interactWith && (
            <PersonCard
              sub={interactWith.sub}
              name={interactWith.name}
              person={onlineList.find((person) => person.sub === interactWith.sub) ?? null}
              at={interactWith.at}
              bottomInset={BAR_PX}
              canInteract={!disabled}
              canModerate={isAdmin}
              self={interactWith.sub === view.you}
              hasShowcase={(session.state.current.people.get(interactWith.sub)?.person.showcase?.length ?? 0) > 0}
              heldCard={heldCardInfo(session.state.current.people.get(interactWith.sub)?.person.card)}
              onInteract={(action) => {
                // Out of reach, you walk up first and it is sent on arrival (see `queueInteraction`).
                queueInteraction(controlsRef.current, interactWith.sub, action);
                closeCard();
              }}
              together={
                interactWith.sub === view.you
                  ? null
                  : {
                      following: following?.sub === interactWith.sub,
                      carrying: riderOnYou?.sub === interactWith.sub || carrier?.sub === interactWith.sub,
                      carriesYou: carrier?.sub === interactWith.sub,
                      canCarry: ride === null,
                      followsYou: cardPerson?.following?.sub === view.you,
                      train: cardTrain !== null && !cardTrain.includes(view.you ?? ""),
                      item: inventoryItem(me?.carry),
                      watched: cardPerson ? watched?.sub === interactWith.sub : undefined,
                      onAct: (act) => {
                        const { sub, name: theirs } = interactWith;
                        closeCard();
                        if (act === "watch" || act === "unwatch")
                          return void watchPerson(act === "watch" ? { sub, name: theirs } : null);
                        if (act === "unfollow") return void stopFollow("asked");
                        if (act === "end_ride") return endRide();
                        if (act === "show_item") return queueInteraction(controlsRef.current, sub, "show");
                        if (act === "join_train") {
                          const leader = cardTrain?.[0] ?? sub;
                          return joinTrain(leader, view.people.find((one) => one.sub === leader)?.name ?? theirs);
                        }
                        if (act === "follow") {
                          if (isRiding) endRide();
                          cancelJourney();
                          return startFollow(sub, theirs);
                        }
                        publish({ kind: "command", command: { cmd: act === "carry" ? "carry" : "follow-me", sub } });
                      },
                    }
              }
              onClose={closeCard}
            />
          )}
          {overSheet && (offerChip || toast !== null) && (
            <OverSheet over stage={cardRef}>
              <div className="absolute inset-x-3 top-14 flex flex-col items-start gap-2">
                {offerChip}
                {toast !== null && (
                  <LineToast
                    key={toast}
                    text={toast}
                    onDismiss={() => setToast(null)}
                    onTop
                    className="self-center rounded-full bg-surface-1 px-3 py-1.5 text-12 font-medium shadow-overlay-100"
                  />
                )}
              </div>
            </OverSheet>
          )}
          {/* Never over a full-height sheet's header (its close button): the bar's badge counts it. */}
          {messageToast.toast && !fullSheet && (
            <OverSheet over={overSheet} stage={cardRef}>
              <PeopleStyles subs={[messageToast.toast.sub]}>
                <MessageToast
                  key={messageToast.count}
                  message={messageToast.toast}
                  online={onlineList.find((person) => person.sub === messageToast.toast?.sub) ?? null}
                  onOpen={() => messagePerson?.(messageToast.toast!.sub)}
                  onDismiss={messageToast.dismiss}
                  onHold={messageToast.hold}
                />
              </PeopleStyles>
            </OverSheet>
          )}

          {/* Under a sheet the room is out of reach: the stick goes away and lets go. */}
          {layout.coarse && !sheet && !golfing && (
            <Joystick
              onSteer={(vector) => {
                controlsRef.current.joy = vector;
              }}
              layout={joystick}
            />
          )}
          {layout.coarse && !sheet && !golfing && (
            <TouchActions
              layout={touchActions}
              stage={canvas}
              store={interactStore}
              onActivate={activate}
              onPerson={openCard}
              onJump={() => (isRiding ? endRide() : jump({ onRoom: true }))}
              onEmote={() => setPicker((open) => !open)}
              favourites={favourites}
              emotesDisabled={disabled}
              onPlayEmote={playEmote}
              ride={ride}
              onEndRide={endRide}
            />
          )}

          {room.id === MASCOTS.pipo.room && joined && !covered && !cinema.on && !golfing && (
            <GuideOffer onYes={() => setPanel({ kind: "guide", page: "tour" })} />
          )}
          <PetWelcome quiet={cinema.on || golfing || !joined} />

          {view.phase === "full" && (
            <div
              className="absolute inset-0 z-10 grid place-items-center bg-surface-1/90 p-6 text-center"
              role="status"
            >
              <div className="flex flex-col items-center gap-3">
                <p className="text-16 font-semibold">{room.name} is full right now.</p>
                <Button className="h-11" onClick={() => session.pickRoom(otherRoom)}>
                  Go to the {roomById(otherRoom).name}
                </Button>
              </div>
            </div>
          )}

          {/* Into another room, whatever way: this one fades out, and the next fades in once it is drawn (room-cover.ts). */}
          <div
            ref={cover.ref}
            aria-hidden
            data-cinema-keep
            className={cn(
              "pointer-events-none absolute inset-0 z-10 bg-[#1c1f26] transition-opacity duration-200 motion-reduce:transition-none",
              cover.up ? "opacity-100" : "opacity-0",
            )}
          />

          {bare && (
            <CinemaControl
              stage={cardRef}
              people={cameraPeople}
              zoom={zoom}
              pan={pan}
              onFree={() => {
                // Where the camera looks now, as a drag would leave it (`cameraCentre`).
                const seen = interactStore.view();
                if (!seen || pan.get()) return;
                const corner = seen.project({ x: 0, y: 0 });
                pan.set({
                  x: (seen.stage.width / 2 - corner.x) / seen.scale,
                  y: ((seen.stage.height - BAR_PX) / 2 - corner.y) / seen.scale,
                });
              }}
              fullscreen={fullscreen}
              hints={hints}
              note={
                askShown ? (
                  <AskChip
                    key={`${askShown.by}:${askShown.at}`}
                    what={askShown.what}
                    byName={askShown.byName}
                    at={askShown.at}
                    onAccept={() => answerAsk(askShown, true)}
                    onDecline={() => answerAsk(askShown, false)}
                    onDismiss={() => setAsk(null)}
                  />
                ) : alert ? (
                  <LineToast
                    key={alert}
                    text={alert}
                    onDismiss={alert === toast ? () => setToast(null) : undefined}
                    onTop
                    className="rounded-full bg-surface-1/90 px-3 py-1.5 text-12 font-medium shadow-overlay-100"
                  />
                ) : (
                  goneChip
                )
              }
              onDone={focusRoom}
            />
          )}

          {/* Watch together: a TV's video docked in a corner while you walk; closes on leaving the room. */}
          <WatchDock
            room={view.room}
            bottom={dockBottom}
            onOpen={(object) => setPanel({ kind: "object", object: object.id })}
          />

          {/* Screen share: the "You are sharing" bar and the mini player; closes on leaving the room. */}
          <ShareDock
            room={view.room}
            bottom={BAR_SPACE}
            onOpen={(object) => setPanel({ kind: "object", object: object.id })}
          />

          {/* Mini golf: the aiming layer and scorecard over the garden while a round runs. */}
          <MinigolfOverlay
            room={view.room}
            controls={controlsRef}
            zoom={zoom}
            pan={pan}
            closeTitle={closeTitle}
            compact={layout.short}
          />

          {wheel.view}
          {picker && (
            // Over the bar, never taller than it: on a phone on its side the picker scrolls.
            <div ref={pickerRef} className="absolute z-20 flex flex-col" style={overBar(canvas, 352)}>
              <EmotePicker
                favourites={favourites}
                disabled={disabled}
                keyboard={!layout.coarse}
                onPlay={(emote) => {
                  playEmote(emote);
                  setPicker(false);
                  focusRoom();
                }}
                onFavourites={(next) => {
                  setFavourites(next);
                  saveFavourites(next);
                }}
                onClose={() => {
                  setPicker(false);
                  focusRoom();
                }}
              />
            </div>
          )}

          {drinkObject && !covered && (
            <DrinkPicker
              key={drinkObject.id}
              object={drinkObject}
              store={interactStore}
              onPick={(choice) => {
                pickedDrink.current = { object: drinkObject.id, choice };
                setDrinkAt(null);
                focusRoom();
                useObject(drinkObject);
              }}
              onClose={() => {
                setDrinkAt(null);
                focusRoom();
              }}
            />
          )}
          {help && (
            <ShortcutCard
              style={overBar(canvas, 640)}
              onClose={() => {
                setHelp(false);
                focusRoom();
              }}
              closeTitle={closeTitle}
            />
          )}
          {liftOpen && (
            <LiftPicker
              room={view.room}
              counts={counts}
              onPick={(floor) => {
                stopFollow("moved");
                session.rideLift(liftOpen, floor);
                setLiftOpen(null);
                focusRoom();
              }}
              onClose={() => {
                setLiftOpen(null);
                focusRoom();
              }}
            />
          )}

          <div
            className={cn(
              "@container pointer-events-none absolute inset-x-0 bottom-0 z-20 flex px-2",
              layout.coarse && joystick.barAlign === "end" ? "justify-end" : "justify-center",
            )}
            style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
          >
            <ActionBar ref={barRef}>
              <BarGroup label="Talk">
                <BarButton
                  label={socialLabel}
                  short="Chat"
                  icon={MessagesSquare}
                  keyId="chat"
                  hints={hints}
                  active={panel?.kind === "social"}
                  badge={socialBadge}
                  aria-haspopup="dialog"
                  onClick={() => (panel?.kind === "social" ? close() : openSocial())}
                />
                {/* Under the right thumb on touch (touch-actions.tsx). */}
                {!layout.coarse && (
                  <BarButton
                    label="Emote"
                    icon={Smile}
                    keyId="emotes"
                    hints={hints}
                    active={picker || wheel.open}
                    aria-haspopup="dialog"
                    data-emote-toggle
                    held="hold for the wheel"
                    onPointerDown={(event) => wheelFree && wheel.pressButton(event)}
                    onClick={() => setPicker(!picker)}
                  />
                )}
              </BarGroup>
              <BarGroup label="Go to">
                <AppsMenu
                  key={view.you}
                  open={appsOpen}
                  onOpenChange={setAppsOpen}
                  sub={view.you}
                  hints={hints}
                  active={["app", "tools", "showcase", "settings", "guide"].includes(panel?.kind ?? "")}
                  apps={apps}
                  tools={workTools}
                  hasCollection={hasCollection}
                  inboxUnread={inboxUnread}
                  changelogNew={changelogNew}
                  onApp={(app) => setPanel({ kind: "app", app })}
                  onTool={(tool) => setPanel({ kind: "tools", tool })}
                  onCollection={(packs) => openCollection(packs)}
                  onShowcase={() => setPanel({ kind: "showcase" })}
                  onInventory={() => setPanel({ kind: "inventory" })}
                  onSettings={() => setPanel({ kind: "settings" })}
                  onQuests={() => setPanel({ kind: "guide", page: "quests" })}
                  onTour={() => setPanel({ kind: "guide", page: "tour" })}
                  onCinema={() => {
                    if (privateRoom(room.id)) showToast("No pictures in here.");
                    else enterCinema();
                  }}
                  onHelp={() => setHelp(true)}
                />
              </BarGroup>
              <BarGroup label="You">
                <BarButton
                  label="Inventory"
                  icon={Backpack}
                  keyId="inventory"
                  onPointerEnter={ahead}
                  hints={hints}
                  active={panel?.kind === "inventory"}
                  aria-haspopup="dialog"
                  onClick={() => toggle({ kind: "inventory" })}
                />
                <BarButton
                  label="Look"
                  icon={Shirt}
                  keyId="look"
                  onPointerEnter={ahead}
                  hints={hints}
                  active={panel?.kind === "look"}
                  aria-haspopup="dialog"
                  onClick={() => toggle({ kind: "look" })}
                />
              </BarGroup>
            </ActionBar>
          </div>
        </CanvasCard>

        <DockPanel
          rect={panelView ? regions.panel : null}
          rowWidth={layout.width}
          still={dragging}
          limits={regions.panelLimits}
          label={panelLabel}
          expanded={expanded}
          onExpand={setExpanded}
          onWidth={resize(group ?? "talk")}
        >
          {layout.side && panelView}
        </DockPanel>
        <LobbySheet
          open={sheet}
          panelKey={panel ? `${panel.kind}:${panel.kind === "object" ? panel.object : sheetStart}` : ""}
          label={panelLabel}
          start={sheetStart}
          onClose={close}
          onSnap={setSheetSnap}
        >
          {panelView}
        </LobbySheet>

        <LookLeaveDialog
          open={leaving !== null}
          onStay={() => setLeaving(null)}
          onDrop={() => {
            discardLook();
            leaveLook();
          }}
          onSave={async () => {
            // Refused: back to the editor, which says why.
            if (await saveLook()) leaveLook();
            else setLeaving(null);
          }}
        />
      </div>
    </LobbyMessagingProvider>
  );
}

function KickedNotice({ until }: { until: string }) {
  return (
    <p className="rounded-xl bg-layer-1 p-5 text-14" role="status">
      You were removed from the lobby until {clockText(new Date(until))}.
    </p>
  );
}

/** `?app=radio` opens that app's panel on arrival, for links into the lobby. */
function initialAppFromUrl(): LobbyAppId | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("app");
  return value ? appForPath(`/${value}`) : null;
}

export function LobbyPage() {
  const me = useMe();
  useHoldLobby("page");
  const view = useLobbyView();
  const [initialApp] = useState(initialAppFromUrl);
  // `?room=warehouse` or `?floor=l1` takes you there, for links into the lobby.
  useEffect(() => {
    const room = typeof window === "undefined" ? null : roomFromQuery(window.location.search);
    if (room) lobbySession().pickRoom(room);
  }, []);

  const kicked = view.phase === "kicked" && view.kickedUntil;

  return (
    <section className="flex flex-col gap-3">
      {/* A phone on its side has no height to spare: the room takes it all. */}
      <header className="flex items-center gap-3 [@media(max-height:500px)]:hidden">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <UsersRound className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-20 font-semibold tracking-tight">Lobby</h1>
          <p className="truncate text-13 text-secondary">Hang out, sit down and focus together, or grab a coffee.</p>
        </div>
      </header>
      {!me.data || !view.me ? (
        me.isError || view.meError ? (
          <p className="text-14 text-danger-primary" role="status">
            The lobby did not load.
          </p>
        ) : (
          <p className="text-14 text-secondary" role="status">
            Connecting…
          </p>
        )
      ) : kicked ? (
        <KickedNotice until={view.kickedUntil!} />
      ) : (
        <LobbyRoom view={view} name={me.data.name} isAdmin={me.data.role === "admin"} initialApp={initialApp} />
      )}
    </section>
  );
}
