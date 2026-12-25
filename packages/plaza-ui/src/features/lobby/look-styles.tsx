import { AVATAR_BORDERS, NAME_STYLES, type CosmeticDef, type LobbyAvatar } from "@plaza/contracts";
import { Lock } from "lucide-react";
import { Button } from "../../components/ui/button";
import { AvatarBorder, StyledName, TitleLine } from "../../components/cosmetics";
import { cn } from "../../lib/utils";
import { AvatarThumb } from "./avatar-preview";
import { useHoverPreview, useShown, type HoverPreview } from "./hover-preview";
import { tipKey } from "./item-tip";

/** One pickable style: its definition and, when shut, what opens it ("Level 12"). */
export type StyleOption = { def: CosmeticDef; locked: boolean; requirement: string };

const legendClass = "mb-1 text-12 font-medium text-secondary";
const tile =
  "relative flex h-auto min-w-0 whitespace-normal flex-col items-center gap-1 px-1 py-1.5 text-12 leading-tight aria-pressed:bg-accent-subtle aria-pressed:ring-2 aria-pressed:ring-accent-strong";

/**
 * Avatar border and name style pickers. A locked tile is still focusable and says what opens it;
 * picking it only calls `onRefuse`. Nothing here writes: the customiser saves the pick.
 */
export function StylePicks({
  border,
  nameStyle,
  options,
  look,
  photo,
  name,
  onBorder,
  onNameStyle,
  onRefuse,
  wornTitle,
  titleOptions,
  onTitle,
  onTapped,
}: {
  border: string;
  nameStyle: string;
  options: { border: (id: string) => StyleOption; name_style: (id: string) => StyleOption };
  look: LobbyAvatar;
  photo: string | null;
  name: string;
  onBorder: (id: string) => void;
  onNameStyle: (id: string) => void;
  onRefuse: (def: CosmeticDef, requirement: string) => void;
  wornTitle: string;
  titleOptions: readonly StyleOption[];
  onTitle: (id: string) => void;
  /** A finger picked one (`border:<id>`): there is no tip for it, so its facts are told elsewhere. */
  onTapped: (key: string) => void;
}) {
  // Under the mouse, a style shows on the card at the top; only a click picks it.
  const hover = useHoverPreview<Partial<Worn>>();
  const pick = (put: (id: string) => void, kind: "border" | "name_style" | "title", id: string) => {
    put(id);
    if (hover.touched()) onTapped(`${kind}:${id}`);
  };
  return (
    <div className="flex flex-col gap-4">
      <StyleCard hover={hover} worn={{ border, nameStyle, title: wornTitle }} look={look} photo={photo} name={name} />

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={legendClass}>Avatar border</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
          {AVATAR_BORDERS.map((def) => {
            const option = options.border(def.id);
            return (
              <Button
                key={def.id}
                variant="outline"
                aria-pressed={border === def.id}
                data-locked={option.locked ? "" : undefined}
                className={cn(tile, option.locked && "text-secondary")}
                {...tipKey(`border:${def.id}`)}
                {...hover.on(() => ({ border: def.id }))}
                onClick={() => (option.locked ? onRefuse(def, option.requirement) : pick(onBorder, "border", def.id))}
              >
                <span className={cn("contents", option.locked && "[&>*]:opacity-60")}>
                  <AvatarBorder border={def.id} size={36}>
                    <AvatarThumb avatar={look} photo={photo} zoom="head" size={36} />
                  </AvatarBorder>
                </span>
                <span className="max-w-full text-center wrap-break-word">{def.name}</span>
                {option.locked && <LockNote requirement={option.requirement} />}
              </Button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={legendClass}>Name style</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
          {NAME_STYLES.map((def) => {
            const option = options.name_style(def.id);
            return (
              <Button
                key={def.id}
                variant="outline"
                aria-pressed={nameStyle === def.id}
                data-locked={option.locked ? "" : undefined}
                className={cn(tile, "min-h-12 justify-center", option.locked && "text-secondary")}
                {...tipKey(`name_style:${def.id}`)}
                {...hover.on(() => ({ nameStyle: def.id }))}
                onClick={() =>
                  option.locked ? onRefuse(def, option.requirement) : pick(onNameStyle, "name_style", def.id)
                }
              >
                <StyledName nameStyle={def.id} className="max-w-full truncate text-14 font-semibold">
                  {name}
                </StyledName>
                <span className="max-w-full text-center text-12 wrap-break-word text-secondary">{def.name}</span>
                {option.locked && <LockNote requirement={option.requirement} />}
              </Button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={legendClass}>Title</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2">
          {titleOptions.map(({ def, locked, requirement }) => (
            <Button
              key={def.id}
              variant="outline"
              aria-pressed={wornTitle === def.id}
              data-locked={locked ? "" : undefined}
              className={cn(tile, "min-h-12 justify-center", locked && "pt-5 text-secondary")}
              {...tipKey(`title:${def.id}`)}
              {...hover.on(() => ({ title: def.id }))}
              onClick={() => (locked ? onRefuse(def, requirement) : pick(onTitle, "title", def.id))}
            >
              <span className="max-w-full text-center wrap-break-word whitespace-normal">{def.name}</span>
              {locked && <LockNote requirement={requirement} />}
            </Button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function LockNote({ requirement }: { requirement: string }) {
  return (
    <>
      <span
        aria-hidden
        className="absolute top-0.5 right-0.5 inline-flex max-w-[90%] items-center gap-0.5 truncate rounded-sm bg-layer-3 px-1 text-12 leading-4 font-medium text-secondary"
      >
        <Lock className="size-2.5 shrink-0" />
        {requirement}
      </span>
      <span className="sr-only">. Locked. {requirement}.</span>
    </>
  );
}

type Worn = { border: string; nameStyle: string; title: string };

/** You, small, in what is picked, or in the style under the mouse. */
function StyleCard({
  hover,
  worn,
  look,
  photo,
  name,
}: {
  hover: HoverPreview<Partial<Worn>>;
  worn: Worn;
  look: LobbyAvatar;
  photo: string | null;
  name: string;
}) {
  const over = useShown(hover);
  const shown = { ...worn, ...over };
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>Preview</legend>
      <div
        data-previewing={over ? "" : undefined}
        className="flex items-center gap-3 rounded-lg bg-layer-transparent-hover p-3"
      >
        <AvatarBorder border={shown.border} size={56}>
          <AvatarThumb avatar={look} photo={photo} zoom="head" size={56} />
        </AvatarBorder>
        <span className="min-w-0">
          <StyledName nameStyle={shown.nameStyle} className="block truncate text-16 font-semibold">
            {name}
          </StyledName>
          <TitleLine id={shown.title} />
        </span>
      </div>
    </fieldset>
  );
}
