import {
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_COLORS,
  LOBBY_EMOJI,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  randomLook,
  type LobbyAvatar,
  type LobbyFace,
} from "@plaza/contracts";
import { Dices, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { cn } from "../../lib/utils";
import { AvatarPreview, AvatarThumb, type ThumbZoom } from "./avatar-preview";
import { COLOR_NAMES, HAIR_COLOR_NAMES, PARTS, SKIN_NAMES } from "./avatar-parts";
import { lobbySession } from "./use-lobby-session";

type PartField = keyof typeof PARTS;

/** Saves this long after the last pick, so a run of taps is one request. */
const SAVE_AFTER_MS = 350;

const option =
  "relative grid min-h-10 cursor-pointer place-items-center rounded-lg border bg-surface-1 px-3 text-14 transition-colors hover:bg-layer-1-hover has-checked:border-accent-strong has-checked:bg-accent-subtle has-checked:font-medium has-focus-visible:ring-3 has-focus-visible:ring-accent-strong/50";
const legendClass = "mb-1 text-12 font-medium text-secondary";

/** Plain text chips, for the face type and emoji. */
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
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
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

/**
 * One part of the look as a grid of tiles: a still thumbnail of the draft with just that option
 * swapped in, and its name underneath. The grid wraps at any width, so nothing overflows a phone.
 */
function PartChoices<K extends PartField>({
  field,
  legend,
  options,
  draft,
  initials,
  photo,
  zoom,
  onPick,
}: {
  field: K;
  legend: string;
  options: readonly LobbyAvatar[K][];
  draft: LobbyAvatar;
  initials: string;
  photo: string | null;
  zoom: ThumbZoom;
  onPick: (value: LobbyAvatar[K]) => void;
}) {
  const labels: Record<string, string> = PARTS[field];
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
        {options.map((choice) => (
          <label
            key={String(choice)}
            className={cn(option, "flex min-w-0 flex-col items-center gap-1 px-1 py-1.5 text-12 leading-tight")}
          >
            <input
              type="radio"
              name={`lobby-${field}`}
              className="sr-only"
              checked={draft[field] === choice}
              onChange={() => onPick(choice)}
            />
            <AvatarThumb
              avatar={{ ...draft, [field]: choice } as LobbyAvatar}
              initials={initials}
              photo={photo}
              zoom={zoom}
            />
            <span className="max-w-full text-center wrap-break-word">{labels[String(choice)]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Round colour swatches. `none` adds a first chip that picks null (the style's own colour). */
function Swatches<T extends string>({
  legend,
  name,
  value,
  options,
  names,
  onPick,
  none,
}: {
  legend: string;
  name: string;
  value: T | null;
  options: readonly T[];
  names: Record<T, string>;
  onPick: (value: T | null) => void;
  none?: string;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {none && (
          <label className={cn(option, "px-2.5")}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === null}
              onChange={() => onPick(null)}
            />
            {none}
          </label>
        )}
        {options.map((color) => (
          <label key={color} className={cn(option, "size-10 p-0")}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === color}
              onChange={() => onPick(color)}
            />
            <span className="size-6 rounded-full ring-1 ring-black/20" style={{ backgroundColor: color }} />
            <span className="sr-only">{names[color]}</span>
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
  const faces: LobbyFace[] = ["drawn", "initials", ...(photoUrl !== null ? (["photo"] as const) : []), ...LOBBY_EMOJI];
  /** Props every thumbnail grid shares. */
  const grid = { draft, initials, photo: photoUrl };

  return (
    <section aria-labelledby="avatar-heading" className="flex min-w-0 flex-col gap-4">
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
            <Button
              variant="outline"
              className="h-10"
              onClick={() => change(randomLook(Math.random, photoUrl !== null))}
            >
              <Dices aria-hidden />
              Randomise
            </Button>
            <Button variant="ghost" className="h-10" onClick={() => change(DEFAULT_AVATAR)}>
              <RotateCcw aria-hidden />
              Plain look
            </Button>
          </div>
        </div>
      </div>

      <Tabs defaultValue="body" className="flex min-w-0 flex-col gap-3">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="body">Body</TabsTrigger>
          <TabsTrigger value="face">Face</TabsTrigger>
          <TabsTrigger value="hair">Hair</TabsTrigger>
          <TabsTrigger value="outfit">Outfit</TabsTrigger>
          <TabsTrigger value="wear">Wear</TabsTrigger>
          <TabsTrigger value="fun">Pet</TabsTrigger>
        </TabsList>

        <TabsContent value="body" className="flex flex-col gap-4">
          <Swatches
            legend="Colour"
            name="lobby-color"
            value={draft.color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={(color) => color && set("color")(color)}
          />
          <Swatches
            legend="Skin tone"
            name="lobby-skin"
            value={draft.skin}
            options={LOBBY_SKINS}
            names={SKIN_NAMES}
            onPick={set("skin")}
            none="Same as body"
          />
          <PartChoices
            field="shape"
            legend="Head"
            options={LobbyShape.options}
            zoom="head"
            onPick={set("shape")}
            {...grid}
          />
        </TabsContent>

        <TabsContent value="face" className="flex flex-col gap-4">
          <Choices
            legend="Face"
            name="lobby-face"
            value={draft.face}
            options={faces}
            onPick={set("face")}
            className={(face) =>
              face === "drawn" || face === "initials" || face === "photo" ? "" : "size-10 p-0 text-20"
            }
            render={(face) =>
              face === "drawn" ? "Drawn" : face === "initials" ? "Initials" : face === "photo" ? "Profile photo" : face
            }
          />
          {photoUrl === null && (
            <p className="text-12 text-secondary">Add a profile photo in Space to use it as your face here.</p>
          )}
          {draft.face === "drawn" ? (
            <>
              <PartChoices field="eyes" legend="Eyes" options={LOBBY_EYES} zoom="face" onPick={set("eyes")} {...grid} />
              <PartChoices
                field="brows"
                legend="Eyebrows"
                options={LOBBY_BROWS}
                zoom="face"
                onPick={set("brows")}
                {...grid}
              />
              <PartChoices
                field="nose"
                legend="Nose"
                options={LOBBY_NOSES}
                zoom="face"
                onPick={set("nose")}
                {...grid}
              />
              <PartChoices
                field="mouth"
                legend="Mouth"
                options={LOBBY_MOUTHS}
                zoom="face"
                onPick={set("mouth")}
                {...grid}
              />
              <PartChoices
                field="cheeks"
                legend="Cheeks"
                options={LOBBY_CHEEKS}
                zoom="face"
                onPick={set("cheeks")}
                {...grid}
              />
              <PartChoices
                field="beard"
                legend="Facial hair"
                options={LOBBY_BEARDS}
                zoom="face"
                onPick={set("beard")}
                {...grid}
              />
              <p className="text-12 text-secondary">Facial hair uses your hair colour.</p>
            </>
          ) : (
            <p className="text-12 text-secondary">
              Pick Drawn to build your own face: eyes, brows, nose, mouth and more.
            </p>
          )}
        </TabsContent>

        <TabsContent value="hair" className="flex flex-col gap-4">
          <PartChoices
            field="hair"
            legend="Style"
            options={LOBBY_HAIR_STYLES}
            zoom="head"
            onPick={set("hair")}
            {...grid}
          />
          <Swatches
            legend="Hair colour"
            name="lobby-hair-color"
            value={draft.hair_color}
            options={LOBBY_HAIR_COLORS}
            names={HAIR_COLOR_NAMES}
            onPick={(color) => color && set("hair_color")(color)}
          />
        </TabsContent>

        <TabsContent value="outfit" className="flex flex-col gap-4">
          <PartChoices
            field="outfit"
            legend="Style"
            options={LOBBY_OUTFITS}
            zoom="body"
            onPick={set("outfit")}
            {...grid}
          />
          <Swatches
            legend="Outfit colour"
            name="lobby-outfit-color"
            value={draft.outfit_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={set("outfit_color")}
            none="Same as body"
          />
          <PartChoices field="pants" legend="Pants" options={LOBBY_PANTS} zoom="body" onPick={set("pants")} {...grid} />
          <Swatches
            legend="Pants colour"
            name="lobby-pants-color"
            value={draft.pants_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={set("pants_color")}
            none="Style default"
          />
          <PartChoices field="shoes" legend="Shoes" options={LOBBY_SHOES} zoom="body" onPick={set("shoes")} {...grid} />
          <Swatches
            legend="Shoe colour"
            name="lobby-shoes-color"
            value={draft.shoes_color}
            options={LOBBY_COLORS}
            names={COLOR_NAMES}
            onPick={set("shoes_color")}
            none="Style default"
          />
        </TabsContent>

        <TabsContent value="wear" className="flex flex-col gap-4">
          <PartChoices field="hat" legend="Hat" options={LOBBY_HATS} zoom="head" onPick={set("hat")} {...grid} />
          <PartChoices
            field="glasses"
            legend="Glasses"
            options={LOBBY_GLASSES}
            zoom="head"
            onPick={set("glasses")}
            {...grid}
          />
          <PartChoices
            field="extra"
            legend="Extra"
            options={LOBBY_EXTRAS}
            zoom="body"
            onPick={set("extra")}
            {...grid}
          />
        </TabsContent>

        <TabsContent value="fun" className="flex flex-col gap-4">
          <PartChoices field="pet" legend="Pet" options={LOBBY_PETS} zoom="all" onPick={set("pet")} {...grid} />
          <PartChoices field="aura" legend="Aura" options={LOBBY_AURAS} zoom="all" onPick={set("aura")} {...grid} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
