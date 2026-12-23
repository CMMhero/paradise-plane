import {
  ASK_MS,
  AVATAR_RADIUS,
  freeSpot,
  initialsOf,
  inUseRange,
  isRestSeat,
  LOBBY_ROOMS,
  objectById,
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
} from "@plaza/contracts";
import {
  BookMarked,
  LayoutGrid,
  PackageOpen,
  Map as MapIcon,
  MessagesSquare,
  Shirt,
  Smile,
  Sparkles,
  Backpack,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Hint } from "../../components/ui/tooltip";
import { useMe } from "../../hooks/use-me";
import { unreadOf, useHostChat } from "../../host-chat";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import { useFocus, useStartFocus } from "../focus/use-focus";
import { appForPath, LobbyAppPanel, lobbyApp, useLobbyApps, type LobbyAppId } from "./apps";
import { AvatarCustomiser, lookHasUnsavedChanges } from "./avatar-customiser";
import { OPEN_LOOK_EVENT } from "./world-wardrobe";
import { BoardFeedBridge } from "./boards/board-bridge";
import { PhoneBridge } from "./world-phone";
import { InboxBadge, useInboxUnread } from "./boards/inbox-panel";
import { lobbyTool, useLobbyTools, WorkPanel, type ToolSection } from "./boards/work-panel";
import { computerAt } from "./boards/screen-tabs";
import { createPanStore, createZoomStore, readZoom, stepZoom } from "./camera";
import { ChatBox } from "./chat-box";
import { MessageToast, useMessageToast } from "./dm/dm-toast";
import { messagesFromUrl } from "./dm/inbox";
import { MessagesPanel } from "./dm/messages-panel";
import { PersonCard, type CardAnchor } from "./dm/person-card";
import { EmotePicker } from "./emote-picker";
import { readFavourites, saveFavourites } from "./emotes";
import { Joystick } from "./joystick";
import { InteractPrompt } from "./interact-prompt";
import { createInteractStore } from "./interact-store";
import { cycle, type InteractTarget } from "./interact-targets";
import {
  DOOR_RANGE,
  LobbyCanvas,
  queueInteraction,
  useControls,
  walkTo,
  walkToSeat,
  type SeatOffers,
} from "./lobby-canvas";
import { runCommandLine } from "./chat-command-run";
import type { CommandContext } from "./chat-commands";
import { recentNotes, recentPeople, rememberNote, rememberPerson } from "./command-memory";
import { AskChip, FollowChip, InviteChip, RideChip } from "./command-chips";
import { useLiveProgress } from "./use-live-progress";
import { followNow, followStopped, followStopText, startFollow, stopFollow, subscribeFollow } from "./follow";
import { openShowcaseInspect } from "./showcase-inspect";
import { ShowcasePanel, ShowcaseSection } from "./showcase-panel";
import { ShowcaseInspector } from "./showcase-popover";
import { InventoryPanel } from "./panel-inventory";
import { playCarried } from "./world-items";
import { needsSpot, takenByOther, useSpot } from "./stations";
import { touchOwn } from "./touch";
import { eggKey, eggObjectUsed } from "./easter-eggs";
import { PhotoInvitePrompt } from "./photobooth/invite-prompt";
import { Minimap } from "./minimap";
import { LobbyMap } from "./lobby-map";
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
import { createAppFocus, escapeAction, mayFocusRoom, useOutsideClose } from "./lobby-layers";
import { ObjectPanel } from "./object-panel";
import { PanelHeader } from "./panel-header";
import { WatchDock } from "./watch-dock";
import { ShareDock } from "./share-dock";
import { MinigolfOverlay } from "./panel-minigolf";
import { golfActive, quitRound, subscribeGolf } from "./minigolf-game";
import { trainOf } from "./train";
import { ModerationPanel } from "./moderation";
import { SeasonAdminPanel } from "./season-admin";
import { PresenceList } from "./presence-list";
import { dedupeOnline } from "./presence-order";
import {
  bindShortcut,
  boundShortcut,
  isTyping,
  meaningOf,
  shortcut,
  SHORTCUTS,
  withKey,
  type ShortcutId,
} from "./shortcuts";
import { jumpBlocked, keyOnRoom } from "./jump";
import { trainJump } from "./train";
import { SocialPanel, type SocialTab } from "./social-panel";
import { lobbySession, useHoldLobby, useLobbyEvents, useLobbyView, useReadingChat } from "./use-lobby-session";
import { useFullscreen } from "./use-fullscreen";
import { TouchActions } from "./touch-actions";
import { actionsLayout, joystickLayout } from "./touch-layout";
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
/** The action bar's height plus its gap: panels, chips and the joystick stay above it. */
const BAR_SPACE = "calc(4.25rem + env(safe-area-inset-bottom))";
/** `BAR_SPACE` without the safe area, in CSS pixels, for layout maths. */
const BAR_PX = 68;
/** The docked side panel's width (wide screens), so the chips over the room stay clear of it. */
const SIDE_WIDTH = "min(22rem,42%)";
const SIDE_WIDE_WIDTH = "min(30rem,48%)";
/** The work panels hold a full create form and the wiki library, so they get more room. */
const SIDE_WORK_WIDTH = "min(46rem,62%)";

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
  wave: "waved at you 👋",
  "high-five": "high-fived you 🙌",
  pat: "gave you a pat 🫶",
  hug: "gave you a hug 🤗",
  "fist-bump": "fist-bumped you 👊",
  dance: "is dancing with you 🕺",
  poke: "poked you 👉",
  cheer: "is cheering you on 📣",
  show: "is showing you something 👀",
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
  /** The Showcase menu: pin what you own beside your figure (showcase-panel.tsx). */
  | { kind: "showcase" }
  /** The Inventory: carry, use and show off your items (panel-inventory.tsx); `pad` opens the sketch pad. */
  | { kind: "inventory"; pad?: boolean }
  | { kind: "app"; app: LobbyAppId; path?: string }
  /** A screen, board, rack or terminal you used (see world-objects.ts). */
  | { kind: "object"; object: string }
  /** A work panel: new work item, wiki library, quick links, department work (boards/work-panel.tsx). */
  | { kind: "tools"; tool: ToolSection };

const social = (tab: SocialTab, withSub: string | null = null): Panel => ({ kind: "social", tab, with: withSub });

const samePanel = (a: Panel | null, b: Panel) =>
  a !== null &&
  a.kind === b.kind &&
  (a.kind !== "app" || (b.kind === "app" && a.app === b.app)) &&
  (a.kind !== "social" || (b.kind === "social" && a.tab === b.tab)) &&
  (a.kind !== "object" || (b.kind === "object" && a.object === b.object)) &&
  (a.kind !== "tools" || (b.kind === "tools" && a.tool === b.tool));

/** The key of a shortcut as a small badge on a button, for keyboards only. */
function KeyHint({ id, show }: { id: ShortcutId; show: boolean }) {
  if (!show) return null;
  return (
    <kbd
      aria-hidden
      className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-surface-1 px-1 text-[10px] leading-3.5 font-medium text-tertiary shadow-overlay-100"
    >
      {shortcut(id).label}
    </kbd>
  );
}

function BarButton({
  label,
  short,
  icon: Icon,
  active,
  badge,
  keyId,
  hints,
  onClick,
  ...rest
}: {
  label: string;
  /** The text shown beside the icon on a wide bar, when shorter than `label`. */
  short?: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: number;
  keyId?: ShortcutId;
  /** Show the shortcut key (a keyboard is at hand). */
  hints: boolean;
  onClick?: () => void;
  "aria-haspopup"?: "menu" | "dialog";
  "data-emote-toggle"?: boolean;
  disabled?: boolean;
}) {
  return (
    <Hint label={hints && keyId ? withKey(label, keyId) : label}>
      <Button
        variant={active ? "secondary" : "ghost"}
        className="relative size-11 shrink-0 rounded-full p-0 max-sm:size-11 @3xl:w-auto @3xl:px-3"
        aria-label={badge ? `${label}, ${badge} unread` : label}
        aria-keyshortcuts={keyId ? shortcut(keyId).label.replace("⇧", "Shift+") : undefined}
        aria-pressed={active}
        onClick={onClick}
        {...rest}
      >
        <Icon className="size-5" aria-hidden />
        <span className="hidden text-13 @3xl:inline">{short ?? label}</span>
        {keyId && <KeyHint id={keyId} show={hints} />}
        {badge !== undefined && badge > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent-primary px-1 text-12 font-semibold text-on-color tabular-nums"
          >
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </Button>
    </Hint>
  );
}

function SettingsSwitch({ view }: { view: SessionView }) {
  const [failed, setFailed] = useState(false);
  const on = view.me?.stay_online ?? true;
  return (
    <Label className="min-h-10 cursor-pointer items-start gap-3 rounded-lg bg-layer-1 p-3 font-regular">
      <Switch
        className="mt-0.5"
        checked={on}
        disabled={!view.me}
        onCheckedChange={(checked) => {
          setFailed(false);
          lobbySession()
            .saveSettings({ stay_online: checked })
            .catch(() => setFailed(true));
        }}
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-14 font-medium">Stay in the lobby while I'm online</span>
        <span className="text-12 leading-snug text-secondary">
          {failed
            ? "That did not save. Try again."
            : "You stay in your room on every Space page, and chat keeps coming in. Off: you leave when you close the lobby."}
        </span>
      </span>
    </Label>
  );
}

/** Every shortcut, from the one table that also drives the keys and the badges. */
function ShortcutSheet({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[26rem]">
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-14">
          <dt>
            <kbd className="rounded border px-1.5 text-12">W A S D</kbd>{" "}
            <kbd className="rounded border px-1.5 text-12">↑ ↓ ← →</kbd>
          </dt>
          <dd>Walk</dd>
          <dt>
            <kbd className="rounded border px-1.5 text-12">1 – 9</kbd>
          </dt>
          <dd>Your favourite emotes</dd>
          <dt>
            <kbd className="rounded border px-1.5 text-12">Space</kbd>
          </dt>
          <dd>Jump (on a touch screen: double tap yourself)</dd>
          {SHORTCUTS.map((entry) => (
            <div key={entry.id} className="contents">
              <dt>
                <kbd className="rounded border px-1.5 text-12">{entry.label}</kbd>
              </dt>
              <dd>{entry.action}</dd>
            </div>
          ))}
        </dl>
        <p className="text-12 text-secondary">Shortcuts pause while you type.</p>
      </DialogContent>
    </Dialog>
  );
}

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
  const stageRef = useRef<HTMLDivElement>(null);
  const layout = useStageLayout(stageRef);
  const fullscreen = useFullscreen(view.you);
  const controlsRef = useControls();
  const [panel, setPanel] = useState<Panel | null>(() =>
    initialApp ? { kind: "app", app: initialApp } : messagesFromUrl() ? social("messages") : null,
  );
  /** The social tab last open, for the bar button to reopen. */
  const [lastTab, setLastTab] = useState<SocialTab>("chat");
  const [docked, setDocked] = useState(false);
  /**
   * The chat docked by itself on a wide screen: its box must not take the keys from the room. Any
   * time the person opens the chat (T, the bar button, its tab) the box focuses as usual.
   */
  const [quietChat, setQuietChat] = useState(false);
  const [picker, setPicker] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [favourites, setFavourites] = useState<LobbyEmote[]>(readFavourites);
  const [toast, setToast] = useState<string | null>(null);
  /** The lift whose floor picker is open. */
  const [liftOpen, setLiftOpen] = useState<string | null>(null);
  const [interactWith, setInteractWith] = useState<{ sub: string; name: string; at: CardAnchor } | null>(null);
  const [zoom] = useState(() => createZoomStore(readZoom()));
  /** What you can act on from where you stand and which one E would take (interact-targets.ts); the canvas writes it. */
  const [interactStore] = useState(createInteractStore);
  /** Where the person dragged the room to look (camera.ts); null while the camera follows them. */
  const [pan] = useState(createPanStore);
  const barRef = useRef<HTMLElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  // A tap on the room (or anywhere off the picker) puts the emote picker away; its bar button toggles it.
  useOutsideClose(pickerRef, () => setPicker(false), { active: picker, ignore: "[data-emote-toggle]" });
  const barWidth = useWidth(barRef);
  const joystick = joystickLayout({ width: layout.width, height: layout.height }, barWidth, fullscreen.on);
  const touchActions = actionsLayout(joystick, fullscreen.on);
  const toastTimer = useRef<number | undefined>(undefined);
  const focus = useFocus();
  const startFocus = useStartFocus();
  const apps = useLobbyApps();
  const workTools = useLobbyTools();
  const inboxUnread = useInboxUnread();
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

  const showToast = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };
  useLobbyEvents((event: SessionEvent) => {
    if (event.kind === "seat_taken") showToast("Someone just took that seat.");
    else if (event.kind === "door_refused") showToast(DOOR_REFUSED[event.reason](roomById(event.room).name));
    else if (event.kind === "use_refused") {
      const object = objectById(session.state.current.room, event.object);
      showToast(
        aquariumRefusal(session.state.current.room, event.object, event.reason) ??
          USE_REFUSED[event.reason](object ? objectLabel(object) : "machine"),
      );
    } else if (event.kind === "interaction" && event.interaction.to === session.state.current.you)
      showToast(`${event.interaction.fromName} ${INTERACTION_TEXT[event.interaction.action]}`);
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
  const otherRoom: LobbyRoomId = view.room === "hallway" ? "lounge" : "hallway";
  // What the prompt offers beside getting up while you sit: the desk's computer, a focus block.
  const offers: SeatOffers = {
    computer: computerAt(seat) && workTools.some((tool) => tool.id === "screen") ? computerAt(seat) : null,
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
    // The look editor keeps a draft until Save: ask before throwing it away.
    if (lookHasUnsavedChanges() && !window.confirm("Close without saving your look changes?")) return;
    setPanel(null);
    focusRoom();
  }, [focusRoom, setPanel]);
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
      showToast(event.room ? event.text : `${event.byName} mentioned you: ${event.text}`);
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
    if (layout.side)
      setPanel((current) => {
        if (current?.kind !== "social") return current;
        foldedPanel.current = current;
        return null;
      });
    return () => {
      const folded = foldedPanel.current;
      foldedPanel.current = null;
      if (folded) setPanel((current) => current ?? folded);
    };
    // Only when a round starts or ends.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [golfing]);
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
  useLiveProgress();
  // Leaving the lobby page ends a follow: nobody to walk behind.
  useEffect(() => () => void stopFollow("asked"), []);
  /** Where /back goes: the spot before your last jump (room picker, map walk, /tp, /room). */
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
  const openPath = useCallback(
    (path: string) => {
      const app = appForPath(path);
      if (app) setPanel({ kind: "app", app, path });
    },
    [setPanel],
  );
  const hasCollection = apps.some((app) => app.id === "collection");
  const otherApps = apps.filter((app) => app.id !== "collection");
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
    session.pickRoom(next);
    setRoomsOpen(false);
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
      stageRef.current?.querySelector<HTMLInputElement>("#lobby-chat")?.focus({ preventScroll: true }),
    );
  };
  /**
   * Uses a room object: the server's machines, the lift's floor picker, or a screen's panel. Using
   * the object whose panel is open (E or a tap again) closes it.
   */
  const useObject = (object: RoomObject) => {
    eggObjectUsed(object, room.id);
    touchOwn(object, session.state.current.you, Date.now());
    switch (objectAction(object)) {
      case "use":
        session.useObject(object.id);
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
            if (app) toggle({ kind: "app", app, path });
          },
          openTool: (tool) => openTool(tool, true),
          toast: showToast,
          openPanel: (which) => {
            if (which === "showcase") toggle({ kind: "showcase" });
            else if (which === "inventory") toggle({ kind: "inventory" });
            else if (!openCollection(which === "packs", true)) showToast("The Collection is not available here.");
          },
        });
        return;
      case "panel":
        toggle({ kind: "object", object: object.id });
    }
  };
  /** Acts on one target of the prompt: a door, a machine or seat (walking up first), a pet, someone, a showcase, getting up, a desk's computer or focus block, an area's link. */
  const activate = (target: InteractTarget) => {
    const controls = controlsRef.current;
    const self = session.state.current.self;
    switch (target.kind) {
      case "door":
        return session.enterDoor(target.door.id);
      case "object":
        // Machines and tables start on their own spot: walk there first, unless someone else is on it.
        const others = [...session.state.current.people.values()]
          .map((entry) => entry.person)
          .filter((person) => person.sub !== session.state.current.you);
        const spot = useSpot(target.object, self?.pos ?? target.object.stand, others);
        const use = session.state.current.objects.get(target.object.id);
        const walk =
          self &&
          needsSpot(target.object) &&
          Math.hypot(spot.x - self.pos.x, spot.y - self.pos.y) > 4 &&
          !takenByOther(target.object, use, session.state.current.you, Date.now());
        if (!self || (inUseRange(target.object, self.pos) && !walk)) return useObject(target.object);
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
        return publish({ kind: "stand" });
      case "computer":
        return openTool("screen");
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
  /** E and the action button: the selected target, else stand up, a door, or the nearer of an object and a free seat. */
  const interact = () => {
    const state = session.state.current;
    const self = state.self;
    const you = state.you ? state.people.get(state.you) : undefined;
    if (!self || !you || golfActive()) return;
    const selected = interactStore.selected();
    if (selected) return activate(selected);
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
    if (choice.kind === "stand") return void publish({ kind: "stand" });
    if (choice.kind === "door") return session.enterDoor(choice.door.id);
    if (choice.kind === "object") return useObject(choice.object);
    walkToSeat(controlsRef.current, choice.seat);
  };
  /** Z: lie down on the nearest free bed or hammock, or get up from one. */
  const rest = () => {
    const state = session.state.current;
    const you = state.you ? state.people.get(state.you) : undefined;
    if (!state.self || !you) return;
    if (isRestSeat(seatOf(room, you.person.seat))) return void publish({ kind: "stand" });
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
    const free = room.seats.filter((candidate) => !taken.has(candidate.id) && !isRestSeat(candidate));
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
    const free = room.seats.filter((candidate) => !taken.has(candidate.id) && !isRestSeat(candidate));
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
  };
  const runCommand = (line: string) =>
    runCommandLine(line, {
      ctx: commandContext,
      online: onlineList,
      you: view.you,
      room: view.room,
      say: (text) => session.say(text),
      publish,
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
      clearLog: () => session.clearLog(),
      remember: rememberPerson,
      rememberNote,
      toggleAway: () => session.toggleAway(),
      rememberPlace: rememberHere,
      goBack,
      open: (which) => {
        if (which === "look" || which === "showcase") return setPanel({ kind: which });
        if (!openCollection(which === "pack")) session.say("The Collection is not switched on here.");
      },
    });

  // Every shortcut runs through here; `SHORTCUTS` says which key is which.
  const actions: Record<ShortcutId, () => void> = {
    chat: openChat,
    command: openCommand,
    interact,
    // Tab itself is handled in the key handler, which knows Shift and where focus is.
    cycle: () => {},
    rest,
    rooms: () => setRoomsOpen((open) => !open),
    map: () => setMapOpen((open) => !open),
    people: () => toggle(social("people")),
    messages: () => boundShortcut("messages")?.(),
    apps: () => setAppsOpen((open) => !open),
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
    recenter: () => pan.clear(),
    close: () => {
      if (help) return setHelp(false);
      if (mapOpen) return setMapOpen(false);
      if (golfActive()) return quitRound();
      if (liftOpen) return setLiftOpen(null);
      if (roomsOpen) return setRoomsOpen(false);
      if (picker) return setPicker(false);
      if (interactWith) return closeCard();
      if (panel) return close();
      if (fullscreen.on) fullscreen.exit();
    },
  };
  // A new room: what belonged to the old one (an object's panel, someone's card, the lift) closes,
  // never left open on an object or a person that is not here.
  const [boundRoom, setBoundRoom] = useState(view.room);
  if (boundRoom !== view.room) {
    setBoundRoom(view.room);
    if (panel?.kind === "object") setPanel(null);
    setInteractWith(null);
    setLiftOpen(null);
  }
  // The lobby opens with the keys on the room: walk, E, Tab, the shortcuts and the wheel work at
  // once, with no click first. preventScroll keeps Space's page where it is.
  useEffect(() => {
    const timer = window.setTimeout(() => claimFocus("mount"), 0);
    return () => window.clearTimeout(timer);
  }, [claimFocus]);
  // A new room: the keys come back to the room (from <body>, the room chip, a panel's Go button).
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
    mapOpen,
    help,
    roomsOpen,
    appsOpen,
    picker,
    interactWith?.sub ?? "",
  ].join("|");
  useEffect(() => {
    const timer = window.setTimeout(() => claimFocus("lost"), 0);
    return () => window.clearTimeout(timer);
  }, [layers, claimFocus]);

  const live = useRef({ actions, favourites, playEmote, cycleTarget });
  useLayoutEffect(() => {
    live.current = { actions, favourites, playEmote, cycleTarget };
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
        controlsRef.current.keys.add(meaning.key);
        return;
      }
      if (meaning.kind === "shortcut" && meaning.id === "cycle") {
        // Only with the room itself focused (or nothing): Tab anywhere else moves focus as usual.
        const onRoom = !where || where === document.body || where.tagName === "CANVAS";
        if (onRoom && live.current.cycleTarget(event.shiftKey ? -1 : 1)) event.preventDefault();
        return;
      }
      if (event.repeat) return;
      event.preventDefault();
      if (meaning.kind === "emote") {
        const emote = live.current.favourites[meaning.slot];
        if (emote) live.current.playEmote(emote);
        return;
      }
      live.current.actions[meaning.id]();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      controlsRef.current.keys.delete(event.key.toLowerCase());
    };
    const release = () => controlsRef.current.keys.clear();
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
  }, [controlsRef]);

  // Space, the touch Jump button and a double tap on yourself: a hop (jump.ts), drawn here at once
  // and relayed to the room. Its own listener, so the shortcut table and its handler stay as they are.
  const lastJump = useRef(-Infinity);
  const jumpLive = useRef({ layerOpen: false, panelUsesSpace: false, seated: false, joined: false, you: "" });
  useLayoutEffect(() => {
    jumpLive.current = {
      layerOpen:
        help ||
        mapOpen ||
        roomsOpen ||
        appsOpen ||
        picker ||
        interactWith !== null ||
        liftOpen !== null ||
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

  const closeTitle = hints ? withKey("Close", "close") : "Close";
  const chatUnread = socialTab === "chat" ? 0 : view.unread;
  const dmUnread = chat ? unreadOf(chat) : 0;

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
        <ChatBox
          lines={view.lines}
          you={view.you}
          mutedUntil={view.mutedUntil}
          notice={view.notice}
          online={joined}
          autoFocus={!layout.coarse && !quietChat}
          onSend={(text, mentions) => publish({ kind: "chat", text, ...(mentions ? { mentions } : {}) })}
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

  const panelView =
    panel &&
    (panel.kind === "app" ? (
      <div data-lobby-app className="flex h-full min-h-0 flex-col">
        <LobbyAppPanel
          app={panel.app}
          path={panel.path}
          onClose={close}
          onAppChange={(app) => setPanel({ kind: "app", app })}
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
    ) : panel.kind === "social" ? (
      socialView(panel)
    ) : panel.kind === "showcase" ? (
      <ShowcasePanel name={name} onClose={close} closeTitle={closeTitle} compact={layout.short} />
    ) : panel.kind === "inventory" ? (
      <InventoryPanel
        room={room}
        onClose={close}
        closeTitle={closeTitle}
        compact={layout.short}
        pad={panel.pad === true}
        onPad={(open) => setPanel({ kind: "inventory", pad: open })}
      />
    ) : (
      <div className="flex h-full min-h-0 flex-col">
        <PanelHeader heading="Look and settings" onClose={close} closeTitle={closeTitle} compact={layout.short} />
        <div className={cn("min-h-0 flex-1 overflow-y-auto", layout.short ? "p-2" : "p-4")}>
          {view.me && (
            <div className="flex flex-col gap-5">
              <AvatarCustomiser
                avatar={view.me.avatar}
                initials={initialsOf(name)}
                photoUrl={view.me.photo_url}
                unlocks={view.me.unlocks}
              />
              <SettingsSwitch view={view} />
              <ShowcaseSection onOpen={() => setPanel({ kind: "showcase" })} />
            </div>
          )}
        </div>
      </div>
    ));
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
            : panel.kind === "showcase"
              ? "Showcase"
              : panel.kind === "inventory"
                ? "Inventory"
                : "Look and settings";
  const wide =
    panel?.kind === "app" || panel?.kind === "tools" || panel?.kind === "showcase" || panel?.kind === "inventory";
  const sideWidth = panel?.kind === "tools" ? SIDE_WORK_WIDTH : wide ? SIDE_WIDE_WIDTH : SIDE_WIDTH;
  const socialLabel = chat ? "Chat, messages and people" : "Chat and people";
  const socialBadge = chatUnread + (socialTab === "messages" ? 0 : dmUnread);
  /** A panel is up that the keys belong to; the chat docked beside the room leaves E and its hint alone. */
  const covered = panel !== null && !(layout.side && panel.kind === "social");
  /** The person whose card is open, as they are now, and the train they are in. */
  const cardPerson = interactWith ? (view.people.find((person) => person.sub === interactWith.sub) ?? null) : null;
  const cardTrain = cardPerson ? trainOf(view.people, cardPerson.sub) : null;
  const openSocial = () => (lastTab === "chat" ? openChat() : setPanel(social(lastTab)));
  /** A phone or tablet: the panel is a sheet over the room, with a backdrop that closes it. */
  const sheet = Boolean(panelView) && !layout.side;
  /** The sheet takes the whole stage above the bar (else it is a part-height sheet at the bottom). */
  const fullSheet = sheet && (wide || layout.short || panel?.kind === "look" || socialTab === "messages");
  /** How far from the right the room's own overlays stay: clear of the docked side panel. */
  const clearRight = layout.side && panelView ? `calc(${sideWidth} + 1.25rem)` : "0.75rem";
  /** Above the thumb stick and the action buttons on a touch screen, else above the bar. */
  const dockBottom = layout.coarse ? touchActions.clearBottom : BAR_SPACE;

  return (
    <LobbyMessagingProvider value={{ onMessagePerson: messagePerson }}>
      <BoardFeedBridge />
      <PhoneBridge />
      <div
        ref={stageRef}
        data-fullscreen={fullscreen.on || undefined}
        className={cn(
          "relative isolate overflow-hidden bg-[#1c1f26] text-primary",
          fullscreen.on ? "fixed inset-0 z-40 h-dvh w-screen" : "rounded-xl",
        )}
        style={fullscreen.on ? undefined : { height: layout.fillHeight }}
      >
        <LobbyCanvas
          room={room}
          stateRef={session.state}
          controls={controlsRef}
          counts={counts}
          onWalk={(intent, dt) => session.walk(intent, dt)}
          onSit={(seatId) => publish({ kind: "sit", seat: seatId })}
          onDoor={(door) => session.enterDoor(door.id)}
          offers={offers}
          isTravelling={() => session.getView().travelling}
          onLift={(object, floor) => session.rideLift(object, floor)}
          interact={interactStore}
          ringHidden={golfing || covered || liftOpen !== null || interactWith !== null || help || picker || roomsOpen}
          covered={fullSheet}
          zoom={zoom}
          pan={pan}
          onPersonTap={(sub, at) => {
            const person = session.state.current.people.get(sub)?.person;
            if (person) setInteractWith({ sub, name: person.name, at });
          }}
          onInteract={(sub, action) => publish({ kind: "interact", to: sub, action })}
          onUseObject={useObject}
          onSelfDoubleTap={() => jump({ onRoom: true })}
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
            golfing ||
            covered ||
            liftOpen !== null ||
            interactWith !== null ||
            help ||
            picker ||
            roomsOpen ||
            view.travelling
          }
          onActivate={activate}
        />

        <LobbyHud
          room={room}
          count={view.people.length}
          online={joined}
          muted={muted}
          link={view.link}
          hints={hints}
          bottom={dockBottom}
          clearLeft="0.75rem"
          clearRight={clearRight}
          zoom={zoom}
          pan={pan}
          fullscreen={fullscreen}
          rooms={{ open: roomsOpen, onOpenChange: setRoomsOpen, counts, onPick: pickRoom }}
          toast={toast ?? (statusText || null)}
          toastOnTop={layout.coarse}
          lifted={golfing && !sheet}
          // One at a time, what needs an answer first.
          chips={
            askShown ? (
              <AskChip
                key={`${askShown.by}:${askShown.at}`}
                what={askShown.what}
                byName={askShown.byName}
                at={askShown.at}
                onAccept={() => answerAsk(askShown, true)}
                onDecline={() => answerAsk(askShown, false)}
                onExpire={() => setAsk(null)}
              />
            ) : inviteShown ? (
              <InviteChip
                byName={inviteShown.byName}
                roomName={roomById(inviteShown.room).name}
                onGo={() => {
                  setInvite(null);
                  stopFollow("asked");
                  startWalk({ room: inviteShown.room, at: null, label: roomById(inviteShown.room).name });
                }}
                onDismiss={() => setInvite(null)}
              />
            ) : ride ? (
              <RideChip name={ride.name} riding={ride.riding} onEnd={endRide} />
            ) : (
              following && <FollowChip name={following.name} onStop={() => stopFollow("asked")} />
            )
          }
          // The minimap sits under the room chip, clear of the chat panel, the prompt and the action bar.
          corner={
            // Not over the course: the tee can lie right under it.
            !golfing && (
              <Minimap
                room={room}
                stateRef={session.state}
                defaultOpen={!layout.coarse}
                onOpenMap={() => setMapOpen(true)}
                onWalkTo={walkToPoint}
              />
            )
          }
          todayBlocks={focus.data?.today.blocks ?? null}
          interactWith={null}
          onCloseInteract={() => setInteractWith(null)}
          onInteract={(action) => {
            if (interactWith) publish({ kind: "interact", to: interactWith.sub, action });
            setInteractWith(null);
          }}
        />

        <ShowcaseInspector />
        <LobbyMap
          open={mapOpen}
          onClose={() => {
            setMapOpen(false);
            focusRoom();
          }}
          room={view.room}
          you={view.you}
          counts={counts}
          online={onlineList}
          visited={visited}
          positionOf={(sub) => {
            const person = session.state.current.people.get(sub)?.person;
            return person ? { x: person.x, y: person.y } : null;
          }}
          onGo={startWalk}
        />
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
                    onAct: (act) => {
                      const { sub, name: theirs } = interactWith;
                      closeCard();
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
        {/* Never over a full-height sheet's header (its close button): the bar's badge counts it. */}
        {messageToast.toast && !fullSheet && (
          <MessageToast
            clearRight={layout.side && panelView ? clearRight : null}
            message={messageToast.toast}
            online={onlineList.find((person) => person.sub === messageToast.toast?.sub) ?? null}
            onOpen={() => messagePerson?.(messageToast.toast!.sub)}
            onDismiss={messageToast.dismiss}
          />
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
            stage={layout}
            store={interactStore}
            onActivate={activate}
            onPerson={openCard}
            onJump={() => (isRiding ? endRide() : jump({ onRoom: true }))}
            onEmote={() => setPicker((open) => !open)}
            ride={ride}
            onEndRide={endRide}
          />
        )}

        {view.phase === "full" && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-surface-1/90 p-6 text-center" role="status">
            <div className="flex flex-col items-center gap-3">
              <p className="text-16 font-semibold">{room.name} is full right now.</p>
              <Button className="h-11" onClick={() => session.pickRoom(otherRoom)}>
                Go to the {roomById(otherRoom).name}
              </Button>
            </div>
          </div>
        )}

        {/* Walking through a door: the room fades out until the next one arrives. */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 z-10 bg-[#1c1f26] transition-opacity duration-200 motion-reduce:transition-none",
            view.travelling ? "opacity-100" : "opacity-0",
          )}
        />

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
          right={clearRight}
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

        {panelView &&
          (layout.side ? (
            <aside
              data-lobby-side
              aria-label={panelLabel}
              className="absolute z-20 flex flex-col overflow-hidden rounded-2xl bg-surface-1 shadow-overlay-200"
              // Clear of the notch and rounded corners of a phone on its side, in full screen.
              style={{
                top: "max(0.5rem, env(safe-area-inset-top))",
                right: "max(0.5rem, env(safe-area-inset-right))",
                bottom: BAR_SPACE,
                width: sideWidth,
              }}
            >
              {panelView}
            </aside>
          ) : (
            // A sheet over the room, above the action bar, so the other panels stay one tap away.
            // A tap on the dimmed room around it closes it (the X and Escape do too).
            <>
              <div
                aria-hidden
                data-lobby-backdrop
                className="absolute inset-x-0 top-0 z-20 bg-black/30"
                style={{ bottom: BAR_SPACE }}
                onClick={close}
              />
              <div
                role="dialog"
                aria-modal="false"
                aria-label={panelLabel}
                className={cn(
                  "absolute inset-x-2 z-20 flex flex-col overflow-hidden rounded-2xl bg-surface-1 shadow-overlay-200",
                  wide || layout.short || panel?.kind === "look" || socialTab === "messages"
                    ? "top-2"
                    : "max-h-[70%] min-h-[45%]",
                )}
                style={{ bottom: BAR_SPACE }}
              >
                {panelView}
              </div>
            </>
          ))}

        {picker && (
          // Never taller than the room above the bar: on a phone on its side the picker scrolls.
          <div
            ref={pickerRef}
            className="absolute left-1/2 z-20 flex -translate-x-1/2 flex-col"
            style={{ bottom: BAR_SPACE, maxHeight: `calc(100% - ${BAR_SPACE} - 0.5rem)` }}
          >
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

        {help && <ShortcutSheet onClose={() => setHelp(false)} />}
        {liftOpen && (
          <LiftPicker
            room={view.room}
            counts={counts}
            onPick={(floor) => {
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
          <nav
            ref={barRef}
            aria-label="Lobby actions"
            className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-surface-1/90 px-1.5 py-1 shadow-overlay-200"
          >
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
            <BarButton
              label="Map"
              icon={MapIcon}
              keyId="map"
              hints={hints}
              active={mapOpen}
              aria-haspopup="dialog"
              onClick={() => setMapOpen((open) => !open)}
            />
            {/* Under the right thumb on touch (touch-actions.tsx). */}
            {!layout.coarse && (
              <BarButton
                label="Emote"
                icon={Smile}
                keyId="emotes"
                hints={hints}
                active={picker}
                aria-haspopup="dialog"
                data-emote-toggle
                onClick={() => setPicker(!picker)}
              />
            )}
            <BarButton
              label="Inventory"
              icon={Backpack}
              keyId="inventory"
              hints={hints}
              active={panel?.kind === "inventory"}
              aria-haspopup="dialog"
              onClick={() => toggle({ kind: "inventory" })}
            />
            {/* Always there: the Showcase menu lives in it, whatever apps the host serves. */}
            <DropdownMenu open={appsOpen} onOpenChange={setAppsOpen}>
              <Hint label={hints ? withKey("Apps", "apps") : "Apps"}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant={panel?.kind === "app" || panel?.kind === "tools" ? "secondary" : "ghost"}
                    className="relative size-11 shrink-0 rounded-full p-0 max-sm:size-11 @3xl:w-auto @3xl:px-3"
                    aria-label="Apps"
                    aria-keyshortcuts="Shift+A"
                  >
                    <LayoutGrid className="size-5" aria-hidden />
                    <span className="hidden text-13 @3xl:inline">Apps</span>
                    {inboxUnread > 0 && (
                      <span
                        aria-hidden
                        className="absolute top-0 right-0 size-3 rounded-full bg-danger-primary ring-2 ring-surface-1"
                      />
                    )}
                    <KeyHint id="apps" show={hints} />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent
                side="top"
                align="center"
                className="max-h-[min(28rem,70dvh)] min-w-48 overflow-y-auto"
                // The keys go back to the room (or into the panel it opened), not to this button.
                onCloseAutoFocus={(event) => event.preventDefault()}
              >
                <DropdownMenuLabel>You</DropdownMenuLabel>
                <DropdownMenuItem className="min-h-11" onSelect={() => setPanel({ kind: "showcase" })}>
                  <Sparkles aria-hidden />
                  Showcase
                  {hints && <DropdownMenuShortcut>{shortcut("showcase").label}</DropdownMenuShortcut>}
                </DropdownMenuItem>
                {hasCollection && (
                  <DropdownMenuItem className="min-h-11" onSelect={() => openCollection()}>
                    <BookMarked aria-hidden />
                    Collection
                    {hints && <DropdownMenuShortcut>{shortcut("collection").label}</DropdownMenuShortcut>}
                  </DropdownMenuItem>
                )}
                {hasCollection && (
                  <DropdownMenuItem className="min-h-11" onSelect={() => openCollection(true)}>
                    <PackageOpen aria-hidden />
                    Open packs
                    {hints && <DropdownMenuShortcut>{shortcut("packs").label}</DropdownMenuShortcut>}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="min-h-11" onSelect={() => setPanel({ kind: "inventory" })}>
                  <Backpack aria-hidden />
                  Inventory
                  {hints && <DropdownMenuShortcut>{shortcut("inventory").label}</DropdownMenuShortcut>}
                </DropdownMenuItem>
                {/* Collection has its own rows above; listing it here again was a duplicate. */}
                {otherApps.length > 0 && <DropdownMenuLabel>Open in the lobby</DropdownMenuLabel>}
                {otherApps.map((app) => (
                  <DropdownMenuItem
                    key={app.id}
                    className="min-h-11"
                    onSelect={() => setPanel({ kind: "app", app: app.id })}
                  >
                    <app.icon aria-hidden />
                    {app.label}
                  </DropdownMenuItem>
                ))}
                {workTools.length > 0 && <DropdownMenuLabel>Work</DropdownMenuLabel>}
                {workTools.map((tool) => (
                  <DropdownMenuItem
                    key={tool.id}
                    className="min-h-11"
                    onSelect={() => setPanel({ kind: "tools", tool: tool.id })}
                  >
                    <tool.icon aria-hidden />
                    {tool.label}
                    {tool.id === "inbox" && <InboxBadge count={inboxUnread} className="ml-auto" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <BarButton
              label="Look"
              icon={Shirt}
              keyId="look"
              hints={hints}
              active={panel?.kind === "look"}
              aria-haspopup="dialog"
              onClick={() => toggle({ kind: "look" })}
            />
          </nav>
        </div>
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
