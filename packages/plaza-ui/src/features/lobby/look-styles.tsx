import { AVATAR_BORDERS, NAME_STYLES, type CosmeticDef, type LobbyAvatar } from "@plaza/contracts";
import { Lock } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { AvatarBorder, StyledName, TitleLine } from "../../components/cosmetics";
import { cn } from "../../lib/utils";
import { AvatarThumb } from "./avatar-preview";

/** One pickable style: its definition and, when shut, what opens it ("Level 12"). */
export type StyleOption = { def: CosmeticDef; locked: boolean; requirement: string };

const legendClass = "mb-1 text-12 font-medium text-secondary";
const tile =
  "relative flex h-auto min-w-0 flex-col items-center gap-1 px-1 py-1.5 text-12 leading-tight aria-pressed:bg-accent-subtle aria-pressed:ring-2 aria-pressed:ring-accent-strong";

/**
 * Avatar border and name style pickers. A locked tile is still focusable and says what opens it;
 * picking it only calls `onRefuse`. Nothing here writes: the customiser saves the pick.
 */
export function StylePicks({
  border,
  nameStyle,
  options,
  look,
  initials,
  photo,
  name,
  onBorder,
  onNameStyle,
  onRefuse,
  wornTitle,
  titleOptions,
  onTitle,
}: {
  border: string;
  nameStyle: string;
  options: { border: (id: string) => StyleOption; name_style: (id: string) => StyleOption };
  look: LobbyAvatar;
  initials: string;
  photo: string | null;
  name: string;
  onBorder: (id: string) => void;
  onNameStyle: (id: string) => void;
  onRefuse: (def: CosmeticDef, requirement: string) => void;
  wornTitle: string;
  titleOptions: readonly StyleOption[];
  onTitle: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={legendClass}>Preview</legend>
        <div className="flex items-center gap-3 rounded-lg bg-layer-transparent-hover p-3">
          <AvatarBorder border={border} size={56}>
            <AvatarThumb avatar={look} initials={initials} photo={photo} zoom="head" size={56} />
          </AvatarBorder>
          <span className="min-w-0">
            <StyledName nameStyle={nameStyle} className="block truncate text-16 font-semibold">
              {name}
            </StyledName>
            <TitleLine id={wornTitle} />
          </span>
        </div>
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={legendClass}>Avatar border</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
          {AVATAR_BORDERS.map((def) => {
            const option = options.border(def.id);
            return (
              <Hint key={def.id} label={option.locked ? `${def.name}: ${option.requirement}` : undefined}>
                <Button
                  variant="outline"
                  aria-pressed={border === def.id}
                  data-locked={option.locked ? "" : undefined}
                  className={cn(tile, option.locked && "text-secondary")}
                  onClick={() => (option.locked ? onRefuse(def, option.requirement) : onBorder(def.id))}
                >
                  <span className={cn("contents", option.locked && "[&>*]:opacity-60")}>
                    <AvatarBorder border={def.id} size={36}>
                      <AvatarThumb avatar={look} initials={initials} photo={photo} zoom="head" size={36} />
                    </AvatarBorder>
                  </span>
                  <span className="max-w-full text-center wrap-break-word">{def.name}</span>
                  {option.locked && <LockNote requirement={option.requirement} />}
                </Button>
              </Hint>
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
              <Hint key={def.id} label={option.locked ? `${def.name}: ${option.requirement}` : undefined}>
                <Button
                  variant="outline"
                  aria-pressed={nameStyle === def.id}
                  data-locked={option.locked ? "" : undefined}
                  className={cn(tile, "min-h-12 justify-center", option.locked && "text-secondary")}
                  onClick={() => (option.locked ? onRefuse(def, option.requirement) : onNameStyle(def.id))}
                >
                  <StyledName nameStyle={def.id} className="max-w-full truncate text-14 font-semibold">
                    {name}
                  </StyledName>
                  <span className="max-w-full text-center text-12 wrap-break-word text-secondary">{def.name}</span>
                  {option.locked && <LockNote requirement={option.requirement} />}
                </Button>
              </Hint>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={legendClass}>Title</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2">
          {titleOptions.map(({ def, locked, requirement }) => (
            <Hint key={def.id} label={locked ? `${def.name}: ${requirement}` : undefined}>
              <Button
                variant="outline"
                aria-pressed={wornTitle === def.id}
                data-locked={locked ? "" : undefined}
                className={cn(tile, "min-h-12 justify-center", locked && "pt-5 text-secondary")}
                onClick={() => (locked ? onRefuse(def, requirement) : onTitle(def.id))}
              >
                <span className="max-w-full text-center wrap-break-word whitespace-normal">{def.name}</span>
                {locked && <LockNote requirement={requirement} />}
              </Button>
            </Hint>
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
