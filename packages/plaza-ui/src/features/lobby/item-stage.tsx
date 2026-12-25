import type { InventoryItemId, LobbyArrival, LobbyAvatar } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { arrivalMs, type Coming } from "./arrival-fx";
import { withPart } from "./avatar-parts";
import { isAnimated, moveWords, TRIGGER_WORDS, triggersOf, type Trigger } from "./live-moves";
import { LookStage, type StageFocus } from "./look-stage";
import { PetPreview, type PetMode } from "./pet-preview";

const COMINGS = [
  ["in", "Arrive"],
  ["exit", "Leave"],
  ["tp", "Teleport"],
] as const satisfies readonly (readonly [Coming, string])[];
const PET_MODES = [
  ["walk", "Walk"],
  ["sit", "Rest"],
  ["nap", "Nap"],
] as const satisfies readonly (readonly [PetMode, string])[];
/** After arriving you stand there this long, then leave. */
const STAND_MS = 1_600;
/** How long the pet does each thing before the next, until you pick one. */
const PET_TURN_MS = 4_500;
const PET_PARTS = new Set(["pet", "pet_coat", "pet_tint", "pet_extra", "pet_size"]);
const FACE_PARTS = new Set([
  "shape",
  "ears",
  "eyes",
  "eye_color",
  "brows",
  "nose",
  "mouth",
  "cheeks",
  "beard",
  "hair",
  "hair_color",
  "hat",
  "glasses",
  "face_mask",
  "face_mask_color",
]);

export type ItemStageProps = {
  /** A look part (`arrival`, `aura`, `pet`...) or `gadget`, and which one. */
  field: string;
  value: string;
  /** Your own look: the item plays on you. */
  avatar: LobbyAvatar;
  /** With buttons to play it again and to pick what plays. */
  controls: boolean;
  /** Play pressed under reduced motion: it moves all the same. */
  asked: boolean;
};

/** One collectible, playing for real on your own figure, as the room draws it. Fills its box. */
export function ItemStage(props: ItemStageProps) {
  if (props.field === "arrival") return <Comings {...props} />;
  if (PET_PARTS.has(props.field)) return <Pet {...props} />;
  return <Worn {...props} />;
}

const box = "flex size-full min-h-0 flex-col gap-1.5";
/** The picture; the buttons stand under it, never over the feet. */
const stage = "relative min-h-0 flex-1";
const bar = "flex shrink-0 flex-wrap items-center justify-center gap-1";
const press = "h-9 px-3 text-12 pointer-coarse:h-11";

/** You arrive, stand there and leave; or one of the three, as often as you like. */
function Comings({ value, avatar, controls, asked }: ItemStageProps) {
  const effect = value as LobbyArrival;
  const look = { ...avatar, arrival: effect, leaving: effect, teleport: effect };
  const [play, setPlay] = useState({ what: "in" as Coming, n: 0, tour: controls });
  const { what, tour } = play;
  useEffect(() => {
    if (!tour || what !== "in") return;
    const timer = setTimeout(
      () => setPlay((now) => ({ what: "exit", n: now.n + 1, tour: false })),
      250 + arrivalMs(effect) + STAND_MS,
    );
    return () => clearTimeout(timer);
  }, [tour, what, effect]);
  const start = (next: Coming) => setPlay((now) => ({ what: next, n: now.n + 1, tour: false }));
  return (
    <div className={box} data-item-stage="arrival" data-playing={what}>
      <div className={stage}>
        <LookStage
          avatar={look}
          photo={null}
          focus="coming"
          play={{ what, id: `${value}:${play.n}`, once: controls }}
          note={null}
          bare
          asked={asked}
        />
      </div>
      {controls && (
        <div className={bar}>
          <ToggleGroup
            type="single"
            value={what}
            onValueChange={(next) => next && start(next as Coming)}
            aria-label="What to play"
          >
            {COMINGS.map(([id, label]) => (
              <ToggleGroupItem key={id} value={id} className={press}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button variant="secondary" className={press} onClick={() => start(what)}>
            Replay
          </Button>
        </div>
      )}
    </div>
  );
}

/** The pet on its own: it trots, sits about doing what its kind does, and naps. */
function Pet({ field, value, avatar, controls, asked }: ItemStageProps) {
  const [picked, setPicked] = useState<PetMode | null>(null);
  const [turn, setTurn] = useState(0);
  const goesRound = controls && picked === null;
  useEffect(() => {
    if (!goesRound) return;
    const timer = setInterval(() => setTurn((now) => now + 1), PET_TURN_MS);
    return () => clearInterval(timer);
  }, [goesRound]);
  const mode = picked ?? PET_MODES[turn % PET_MODES.length]![0];
  // What a pet wears needs a pet to wear it.
  const look = withPart(field !== "pet" && avatar.pet === "none" ? { ...avatar, pet: "cat" } : avatar, field, value);
  return (
    <div className={box} data-item-stage="pet" data-playing={mode}>
      <div className={stage}>
        <PetPreview avatar={look} mode={mode} height="100%" asked={asked} />
      </div>
      {controls && (
        <div className={bar}>
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(next) => next && setPicked(next as PetMode)}
            aria-label="What the pet does"
          >
            {PET_MODES.map(([id, label]) => (
              <ToggleGroupItem key={id} value={id} className={press}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
    </div>
  );
}

/** An aura, a bubble, a gadget in the hand or something to wear: you, standing there with it, and what it does by itself. */
function Worn({ field, value, avatar, controls, asked }: ItemStageProps) {
  const gadget = field === "gadget";
  const talk = field === "chat_bubble";
  const moves = isAnimated(field, value) ? triggersOf(field, value) : null;
  const [one, setOne] = useState<Trigger | null>(null);
  const [said, setSaid] = useState(0);
  const focus: StageFocus = talk ? "talk" : FACE_PARTS.has(field) ? "head" : "all";
  return (
    <div className={box} data-item-stage={field} data-playing={talk ? "talk" : moves ? (one ?? "moves") : "stand"}>
      <div className={stage}>
        <LookStage
          avatar={gadget ? avatar : withPart(avatar, field, value)}
          photo={null}
          focus={focus}
          play={
            talk
              ? { what: "talk", id: `${value}:${said}`, once: true }
              : moves && { what: "moves", id: `${value}:${said}`, once: controls, moves: one ? [one] : moves }
          }
          note={null}
          bare={!controls || talk || moves !== null}
          holding={gadget ? (value as InventoryItemId) : null}
          asked={asked}
        />
      </div>
      {controls && talk && (
        <div className={bar}>
          <Button variant="secondary" className={press} onClick={() => setSaid(said + 1)}>
            Say it again
          </Button>
        </div>
      )}
      {controls && moves && (
        <>
          <p className="shrink-0 text-center text-12 text-secondary">{moveWords(field, value)}</p>
          <div className={bar} role="group" aria-label="Play a move">
            {moves.map((move) => (
              <Button
                key={move}
                variant="secondary"
                className={press}
                onClick={() => {
                  setOne(move);
                  setSaid(said + 1);
                }}
              >
                {TRIGGER_WORDS[move]}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
