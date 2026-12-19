import { LOBBY_COLORS, LOBBY_EMOJI, type LobbyAvatar, type LobbyFace, type LobbyShape } from "@plaza/contracts";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { AvatarSwatch } from "./avatar-swatch";
import { useSaveAvatar } from "./use-lobby";

const COLOR_NAMES = ["Red", "Green", "Blue", "Brown", "Purple", "Pink", "Teal", "Amber", "Slate", "Forest"];
const SHAPES: { value: LobbyShape; label: string }[] = [
  { value: "circle", label: "Round" },
  { value: "blob", label: "Blob" },
  { value: "cat", label: "Cat ears" },
  { value: "bear", label: "Bear ears" },
  { value: "bunny", label: "Bunny ears" },
];

const radio = "peer sr-only";
const chip =
  "grid cursor-pointer place-items-center rounded-lg border bg-surface-1 text-14 peer-checked:border-accent-strong peer-checked:ring-3 peer-checked:ring-accent-strong/30 peer-focus-visible:ring-3 peer-focus-visible:ring-accent-strong/50";

/** Pick colour, head and face, see it, save it. The server tells the room when it saves. */
export function AvatarCustomiser({ avatar, initials }: { avatar: LobbyAvatar; initials: string }) {
  const [draft, setDraft] = useState(avatar);
  const save = useSaveAvatar();
  const dirty = JSON.stringify(draft) !== JSON.stringify(avatar);

  return (
    <form
      className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-5"
      aria-labelledby="avatar-heading"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(draft);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="avatar-heading" className="text-16 font-semibold">
          Your look
        </h2>
        <AvatarSwatch avatar={draft} initials={initials} size={48} />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-14 font-medium">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {LOBBY_COLORS.map((color, index) => (
            <label key={color} className="relative">
              <input
                type="radio"
                name="lobby-color"
                className={radio}
                checked={draft.color === color}
                onChange={() => setDraft({ ...draft, color })}
              />
              <span className={`${chip} size-8`} style={{ backgroundColor: color }}>
                <span className="sr-only">{COLOR_NAMES[index]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-14 font-medium">Head</legend>
        <div className="flex flex-wrap gap-2">
          {SHAPES.map(({ value, label }) => (
            <label key={value} className="relative">
              <input
                type="radio"
                name="lobby-shape"
                className={radio}
                checked={draft.shape === value}
                onChange={() => setDraft({ ...draft, shape: value })}
              />
              <span className={`${chip} h-8 px-3`}>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-14 font-medium">Face</legend>
        <div className="flex flex-wrap gap-2">
          {(["initials", ...LOBBY_EMOJI] as LobbyFace[]).map((face) => (
            <label key={face} className="relative">
              <input
                type="radio"
                name="lobby-face"
                className={radio}
                checked={draft.face === face}
                onChange={() => setDraft({ ...draft, face })}
              />
              <span className={`${chip} h-8 ${face === "initials" ? "px-3" : "w-8"}`}>
                {face === "initials" ? "Initials" : face}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending ? "Saving…" : "Save"}
        </Button>
        {save.isError && (
          <p className="text-14 text-danger-primary" role="alert">
            That did not save. Try again.
          </p>
        )}
        {save.isSuccess && !dirty && (
          <p className="text-14 text-secondary" role="status">
            Saved.
          </p>
        )}
      </div>
    </form>
  );
}
