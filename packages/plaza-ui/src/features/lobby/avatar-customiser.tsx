import {
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_COLORS,
  LOBBY_EMOJI,
  LOBBY_EXTRAS,
  LOBBY_GLASSES,
  LOBBY_HATS,
  LOBBY_OUTFITS,
  LOBBY_PETS,
  LobbyShape,
  type LobbyAvatar,
  type LobbyColor,
  type LobbyFace,
} from "@plaza/contracts";
import { Dices, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { cn } from "../../lib/utils";
import { AvatarPreview } from "./avatar-preview";
import { lobbySession } from "./use-lobby-session";

const COLOR_NAMES: Record<LobbyColor, string> = {
  "#c81e2c": "Red",
  "#2f7d5b": "Green",
  "#3c64b1": "Blue",
  "#8a5a2b": "Brown",
  "#7a4fa3": "Purple",
  "#b2477d": "Pink",
  "#0f7686": "Teal",
  "#b45309": "Amber",
  "#4b5563": "Slate",
  "#1d6f42": "Forest",
};

/** Every part and the words for its choices. The tabs, the randomiser and the labels all read this. */
const PARTS = {
  shape: {
    circle: "Round",
    blob: "Blob",
    cat: "Cat ears",
    bear: "Bear ears",
    bunny: "Bunny ears",
  },
  outfit: {
    tee: "T-shirt",
    hoodie: "Hoodie",
    shirt: "Shirt",
    suit: "Suit",
    dress: "Dress",
    overalls: "Overalls",
    jacket: "Jacket",
  },
  hat: {
    none: "None",
    cap: "Cap",
    beanie: "Beanie",
    hardhat: "Hard hat",
    party: "Party hat",
    crown: "Crown",
    flower: "Flower",
  },
  glasses: { none: "None", round: "Round", shades: "Shades", visor: "Visor" },
  extra: { none: "None", headphones: "Headphones", scarf: "Scarf", bowtie: "Bow tie", backpack: "Backpack" },
  pet: { none: "None", cat: "Cat", dog: "Dog", duck: "Duck", bot: "Robot" },
  aura: { none: "None", glow: "Glow", sparkle: "Sparkles", hearts: "Hearts", leaves: "Leaves" },
} as const satisfies {
  shape: Record<LobbyShape, string>;
  outfit: Record<(typeof LOBBY_OUTFITS)[number], string>;
  hat: Record<(typeof LOBBY_HATS)[number], string>;
  glasses: Record<(typeof LOBBY_GLASSES)[number], string>;
  extra: Record<(typeof LOBBY_EXTRAS)[number], string>;
  pet: Record<(typeof LOBBY_PETS)[number], string>;
  aura: Record<(typeof LOBBY_AURAS)[number], string>;
};

/** Saves this long after the last pick, so a run of taps is one request. */
const SAVE_AFTER_MS = 350;

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

/** A random look from the whitelists; half the time without a hat or glasses, so it stays wearable. */
export function randomAvatar(canPhoto: boolean): LobbyAvatar {
  const faces: LobbyFace[] = ["initials", ...LOBBY_EMOJI, ...(canPhoto ? (["photo"] as const) : [])];
  const maybe = <T,>(list: readonly T[], none: T) => (Math.random() < 0.5 ? none : pick(list));
  return {
    color: pick(LOBBY_COLORS),
    shape: pick(LobbyShape.options),
    face: pick(faces),
    outfit: pick(LOBBY_OUTFITS),
    outfit_color: Math.random() < 0.3 ? null : pick(LOBBY_COLORS),
    hat: maybe(LOBBY_HATS, "none"),
    glasses: maybe(LOBBY_GLASSES, "none"),
    extra: maybe(LOBBY_EXTRAS, "none"),
    pet: Math.random() < 0.7 ? "none" : pick(LOBBY_PETS),
    aura: Math.random() < 0.75 ? "none" : pick(LOBBY_AURAS),
  };
}

const option =
  "relative grid min-h-10 cursor-pointer place-items-center rounded-lg border bg-surface-1 px-3 text-14 transition-colors hover:bg-layer-1-hover has-checked:border-accent-strong has-checked:bg-accent-subtle has-checked:font-medium has-focus-visible:ring-3 has-focus-visible:ring-accent-strong/50";

function Choices<T extends string>({
  legend,
  name,
  value,
  options,
  onPick,
  render,
  className,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly T[];
  onPick: (value: T) => void;
  render: (value: T) => ReactNode;
  className?: (value: T) => string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-12 font-medium text-secondary">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((choice) => (
          <label key={choice} className={cn(option, className?.(choice))}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === choice}
              onChange={() => onPick(choice)}
            />
            {render(choice)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Colours({
  legend,
  name,
  value,
  onPick,
  allowSame,
}: {
  legend: string;
  name: string;
  value: LobbyColor | null;
  onPick: (value: LobbyColor | null) => void;
  allowSame?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-12 font-medium text-secondary">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {allowSame && (
          <label className={cn(option, "px-2.5")}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === null}
              onChange={() => onPick(null)}
            />
            Same as body
          </label>
        )}
        {LOBBY_COLORS.map((color) => (
          <label key={color} className={cn(option, "size-10 p-0")}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === color}
              onChange={() => onPick(color)}
            />
            <span className="size-6 rounded-full" style={{ backgroundColor: color }} />
            <span className="sr-only">{COLOR_NAMES[color]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = {
  avatar: LobbyAvatar;
  initials: string;
  /** The person's checked Space photo, or null when there is none to use. */
  photoUrl: string | null;
};

/**
 * The look editor: a live preview that turns, and the parts in tabs. Every pick shows at once and
 * saves on its own a moment later; the room sees it as soon as the server has it.
 */
export function AvatarCustomiser({ avatar, initials, photoUrl }: Props) {
  const [draft, setDraft] = useState(avatar);
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef(false);

  // A save from another tab or the server's answer: follow it unless a pick is still waiting.
  useEffect(() => {
    if (!pending.current) setDraft(avatar);
  }, [avatar]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const change = (next: LobbyAvatar) => {
    setDraft(next);
    setFailed(false);
    pending.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      pending.current = false;
      lobbySession()
        .saveAvatar(next)
        .catch(() => setFailed(true));
    }, SAVE_AFTER_MS);
  };
  const set =
    <K extends keyof LobbyAvatar>(key: K) =>
    (value: LobbyAvatar[K]) =>
      change({ ...draft, [key]: value });
  const faces: LobbyFace[] = ["initials", "photo", ...LOBBY_EMOJI];

  return (
    <section aria-labelledby="avatar-heading" className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <AvatarPreview avatar={draft} initials={initials} photo={photoUrl} size={112} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 id="avatar-heading" className="text-16 font-semibold">
            Your look
          </h2>
          <p className="text-12 text-secondary" role="status">
            {failed ? "That did not save. Pick again to retry." : "Changes save on their own."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-10" onClick={() => change(randomAvatar(photoUrl !== null))}>
              <Dices aria-hidden />
              Randomise
            </Button>
            <Button variant="ghost" className="h-10" onClick={() => change(DEFAULT_AVATAR)}>
              <RotateCcw aria-hidden />
              Reset
            </Button>
          </div>
        </div>
      </div>

      <Tabs defaultValue="body" className="flex flex-col gap-3">
        <TabsList className="w-full overflow-x-auto">
          <TabsTrigger value="body">Body</TabsTrigger>
          <TabsTrigger value="face">Face</TabsTrigger>
          <TabsTrigger value="outfit">Outfit</TabsTrigger>
          <TabsTrigger value="wear">Wear</TabsTrigger>
          <TabsTrigger value="fun">Pet</TabsTrigger>
        </TabsList>

        <TabsContent value="body" className="flex flex-col gap-4">
          <Colours
            legend="Colour"
            name="lobby-color"
            value={draft.color}
            onPick={(color) => color && set("color")(color)}
          />
          <Choices
            legend="Head"
            name="lobby-shape"
            value={draft.shape}
            options={LobbyShape.options}
            onPick={set("shape")}
            render={(shape) => PARTS.shape[shape]}
          />
        </TabsContent>

        <TabsContent value="face" className="flex flex-col gap-4">
          <Choices
            legend="Face"
            name="lobby-face"
            value={draft.face}
            options={faces.filter((face) => face !== "photo" || photoUrl !== null)}
            onPick={set("face")}
            className={(face) => (face === "initials" || face === "photo" ? "" : "size-10 p-0 text-20")}
            render={(face) => (face === "initials" ? "Initials" : face === "photo" ? "Profile photo" : face)}
          />
          {photoUrl === null && (
            <p className="text-12 text-secondary">Add a profile photo in Space to use it as your face here.</p>
          )}
        </TabsContent>

        <TabsContent value="outfit" className="flex flex-col gap-4">
          <Choices
            legend="Style"
            name="lobby-outfit"
            value={draft.outfit}
            options={LOBBY_OUTFITS}
            onPick={set("outfit")}
            render={(outfit) => PARTS.outfit[outfit]}
          />
          <Colours
            legend="Outfit colour"
            name="lobby-outfit-color"
            value={draft.outfit_color}
            onPick={set("outfit_color")}
            allowSame
          />
        </TabsContent>

        <TabsContent value="wear" className="flex flex-col gap-4">
          <Choices
            legend="Hat"
            name="lobby-hat"
            value={draft.hat}
            options={LOBBY_HATS}
            onPick={set("hat")}
            render={(hat) => PARTS.hat[hat]}
          />
          <Choices
            legend="Glasses"
            name="lobby-glasses"
            value={draft.glasses}
            options={LOBBY_GLASSES}
            onPick={set("glasses")}
            render={(glasses) => PARTS.glasses[glasses]}
          />
          <Choices
            legend="Extra"
            name="lobby-extra"
            value={draft.extra}
            options={LOBBY_EXTRAS}
            onPick={set("extra")}
            render={(extra) => PARTS.extra[extra]}
          />
        </TabsContent>

        <TabsContent value="fun" className="flex flex-col gap-4">
          <Choices
            legend="Pet"
            name="lobby-pet"
            value={draft.pet}
            options={LOBBY_PETS}
            onPick={set("pet")}
            render={(pet) => PARTS.pet[pet]}
          />
          <Choices
            legend="Aura"
            name="lobby-aura"
            value={draft.aura}
            options={LOBBY_AURAS}
            onPick={set("aura")}
            render={(aura) => PARTS.aura[aura]}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
