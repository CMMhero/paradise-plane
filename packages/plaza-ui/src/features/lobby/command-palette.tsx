import type { LobbyCommandName } from "@plaza/contracts";
import {
  ArrowDownToLine,
  Armchair,
  CircleHelp,
  CircleStop,
  Clapperboard,
  Clock,
  DoorOpen,
  Eraser,
  Footprints,
  Hand,
  HandHeart,
  HandMetal,
  HeartHandshake,
  History,
  Laugh,
  Library,
  Magnet,
  Map as MapIcon,
  MapPin,
  Megaphone,
  MessageSquare,
  MessageSquareOff,
  Moon,
  Music,
  Package,
  PartyPopper,
  PersonStanding,
  Pin,
  Settings,
  Shirt,
  Smile,
  Sparkles,
  StickyNote,
  Sun,
  ThumbsUp,
  UserPlus,
  UserX,
  Video,
  UsersRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";
import { PersonAvatar, StatusDot } from "../../components/person-avatar";
import { cn } from "../../lib/utils";
import { isAdminCommand, usageOf, type Suggestion } from "./chat-commands";
import { shortcut } from "./shortcuts";

type Props = {
  id: string;
  suggestions: readonly Suggestion[];
  active: number;
  onPick: (suggestion: Suggestion) => void;
  onHover: (index: number) => void;
  /** What the list is, for screen readers. */
  label?: string;
  /** What Enter does with a row. */
  enter?: string;
};

export const optionId = (listId: string, index: number) => `${listId}-${index}`;

/** One icon per command; the Record fails to compile (and the test fails) when a command has none. */
export const COMMAND_ICON: Record<LobbyCommandName, LucideIcon> = {
  help: CircleHelp,
  cinema: Clapperboard,
  watch: Video,
  me: Sparkles,
  wave: Hand,
  highfive: HandMetal,
  pat: HandHeart,
  dance: Music,
  cheer: PartyPopper,
  laugh: Laugh,
  clap: ThumbsUp,
  dm: MessageSquare,
  invite: UserPlus,
  status: StickyNote,
  afk: Moon,
  back: Sun,
  where: MapPin,
  follow: Footprints,
  "follow-me": UsersRound,
  carry: HeartHandshake,
  drop: ArrowDownToLine,
  unfollow: CircleStop,
  sit: Armchair,
  seat: Armchair,
  stand: PersonStanding,
  map: MapIcon,
  collection: Library,
  pack: Package,
  showcase: Pin,
  look: Shirt,
  settings: Settings,
  changelog: Megaphone,
  clear: Eraser,
  tp: Zap,
  room: DoorOpen,
  bring: Magnet,
  mute: MessageSquareOff,
  unmute: MessageSquare,
  kick: UserX,
};

const VALUE_ICON: Record<string, LucideIcon> = {
  Length: Clock,
  Emotes: Smile,
  Presets: StickyNote,
  "Your recent notes": History,
};

/** `text` with the code points at `indices` in the accent colour (the fuzzy match). */
function Highlight({ text, indices }: { text: string; indices: readonly number[] }) {
  if (indices.length === 0) return <>{text}</>;
  const marked = new Set(indices);
  const runs: { text: string; on: boolean }[] = [];
  Array.from(text).forEach((char, index) => {
    const on = marked.has(index);
    const last = runs.at(-1);
    if (last && last.on === on) last.text += char;
    else runs.push({ text: char, on });
  });
  return (
    <>
      {runs.map((run, index) =>
        run.on ? (
          <mark key={index} className="bg-transparent font-semibold text-accent-primary">
            {run.text}
          </mark>
        ) : (
          <span key={index}>{run.text}</span>
        ),
      )}
    </>
  );
}

/** A small square glyph slot, so every row lines up whatever leads it. */
function Glyph({ icon: Icon, muted }: { icon: LucideIcon; muted?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-md bg-layer-1",
        muted ? "text-tertiary" : "text-secondary",
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}

function AdminBadge() {
  return (
    <span className="shrink-0 rounded-sm bg-warning-primary/15 px-1.5 py-0.5 text-11 leading-none font-medium text-warning-primary">
      Admin
    </span>
  );
}

function Row({ suggestion }: { suggestion: Suggestion }) {
  const { kind, spec, person, room } = suggestion;
  if (kind === "command" && spec) {
    const usage = usageOf(spec).slice(spec.name.length + 1);
    const key = spec.shortcut ? shortcut(spec.shortcut).label : null;
    return (
      <>
        <Glyph icon={COMMAND_ICON[spec.name]} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-1.5 font-mono text-13">
            <span className="shrink-0">
              <Highlight text={suggestion.label} indices={suggestion.match} />
            </span>
            {usage && <span className="truncate text-12 text-tertiary">{usage.trim()}</span>}
          </span>
          <span className="truncate text-12 text-secondary">{spec.description}</span>
        </span>
        {isAdminCommand(spec.name) && <AdminBadge />}
        {key && (
          <kbd
            aria-label={`Shortcut ${key}`}
            className="shrink-0 rounded-md bg-layer-1 px-1.5 py-0.5 font-mono text-11 leading-none text-secondary pointer-coarse:hidden"
          >
            {key}
          </kbd>
        )}
      </>
    );
  }
  if (kind === "person" && person) {
    return (
      <>
        <PersonAvatar
          name={person.name}
          url={person.picture}
          look={person.look}
          sub={person.sub}
          size={28}
          dot={<StatusDot status={person.away ? "away" : "online"} size={9} />}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-13 font-medium">
            <Highlight text={suggestion.label} indices={suggestion.match} />
          </span>
          {suggestion.detail && <span className="truncate text-12 text-secondary">{suggestion.detail}</span>}
        </span>
      </>
    );
  }
  const icon = kind === "room" ? DoorOpen : (VALUE_ICON[suggestion.group] ?? Sparkles);
  return (
    <>
      <Glyph icon={icon} muted={Boolean(suggestion.disabled)} />
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className={cn("truncate text-13", kind === "room" && "font-medium")}>
          <Highlight text={suggestion.label} indices={suggestion.match} />
        </span>
        {room && room.count !== undefined && !suggestion.disabled && (
          <span className="ml-auto shrink-0 text-12 text-secondary tabular-nums">{suggestion.detail}</span>
        )}
        {(suggestion.disabled || (!room && suggestion.detail)) && (
          <span className="ml-auto shrink-0 truncate text-12 text-tertiary">
            {suggestion.disabled ?? suggestion.detail}
          </span>
        )}
      </span>
    </>
  );
}

/**
 * The slash-command palette above the chat box: commands by category, then people, rooms,
 * lengths or notes as the command needs them. The input keeps focus (combobox pattern); rows are
 * 44px on touch and never take focus on tap, so the phone keyboard stays up.
 */
export function CommandPalette({ id, suggestions, active, onPick, onHover, label = "Commands", enter = "run" }: Props) {
  // Keep the highlighted row in view as the arrows move it.
  useEffect(() => {
    document.getElementById(optionId(id, active))?.scrollIntoView?.({ block: "nearest" });
  }, [id, active]);
  if (suggestions.length === 0) return null;
  return (
    <div className="absolute right-0 bottom-full left-0 z-10 mb-2 flex flex-col overflow-hidden rounded-xl bg-surface-1 shadow-overlay-200">
      <ul id={id} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto overscroll-contain p-1">
        {suggestions.map((suggestion, index) => {
          const heading = index === 0 || suggestions[index - 1]!.group !== suggestion.group;
          return [
            heading && (
              <li
                key={`group:${suggestion.group}`}
                role="presentation"
                className="px-2 pt-2 pb-1 text-11 font-medium text-tertiary first:pt-1"
              >
                {suggestion.group}
              </li>
            ),
            <li
              key={suggestion.key}
              id={optionId(id, index)}
              role="option"
              aria-selected={index === active}
              aria-disabled={suggestion.disabled ? true : undefined}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5",
                index === active && "bg-layer-1-hover",
                suggestion.disabled && "cursor-not-allowed opacity-60",
              )}
              // Keep focus in the input: a tap must not close the phone keyboard.
              onMouseDown={(event) => event.preventDefault()}
              onPointerEnter={() => onHover(index)}
              onClick={() => onPick(suggestion)}
            >
              <Row suggestion={suggestion} />
            </li>,
          ];
        })}
      </ul>
      <p
        aria-hidden
        className="flex gap-3 border-t border-subtle px-3 py-1.5 text-11 text-tertiary pointer-coarse:hidden"
      >
        <span>
          <kbd className="font-mono">Tab</kbd> complete
        </span>
        <span>
          <kbd className="font-mono">↑↓</kbd> pick
        </span>
        <span>
          <kbd className="font-mono">Enter</kbd> {enter}
        </span>
        <span>
          <kbd className="font-mono">Esc</kbd> close
        </span>
      </p>
    </div>
  );
}
