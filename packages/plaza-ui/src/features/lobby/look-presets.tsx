import { MAX_PRESETS, type CosmeticPreset, type LobbyAvatar, type PresetLook } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, RefreshCw, Trash2, Undo2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Hint } from "../../components/ui/tooltip";
import {
  CollectionApiError,
  createPreset,
  deletePreset,
  PRESETS_KEY,
  updatePreset,
  usePresets,
} from "../../lib/collection-api";
import { AvatarThumb } from "./avatar-preview";

const legendClass = "mb-1 text-12 font-medium text-secondary";

type Shared = { initials: string; photo: string | null };

/** The look the customiser shows right now, as a preset saves it. */
export type CurrentLook = PresetLook;

/** What the person reads when a preset write fails. */
function presetError(err: unknown): string {
  if (err instanceof CollectionApiError) {
    if (err.code === "full") return `You already have ${MAX_PRESETS} saved looks. Delete one to make room.`;
    if (err.code === "name_taken") return "You already have a saved look with that name.";
    if (err.code === "not_found") return "That saved look is gone. The list was refreshed.";
  }
  return "Could not save that look. Try again.";
}

/** The "Autosaved last look" slot: the look from before the latest change, with Undo. */
export function AutosaveSlot({
  initials,
  photo,
  onUndo,
  disabled,
}: Shared & { onUndo: (slot: PresetLook) => void; disabled: boolean }) {
  const slot = usePresets().data?.autosave ?? null;
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>Autosaved last look</legend>
      {slot ? (
        <div className="flex items-center gap-3 rounded-lg border bg-surface-1 p-2">
          <AvatarThumb avatar={slot.look} initials={initials} photo={photo} zoom="all" />
          <p className="min-w-0 flex-1 text-12 text-secondary">
            Your look from before your latest changes. Undo puts it back.
          </p>
          <Button variant="outline" className="h-9" disabled={disabled} onClick={() => onUndo(slot)}>
            <Undo2 aria-hidden />
            Undo
          </Button>
        </div>
      ) : (
        <p className="text-12 text-secondary">Nothing yet. The look you had is kept here when you change it.</p>
      )}
    </fieldset>
  );
}

/**
 * Up to `MAX_PRESETS` named looks (appearance, outfit, border, name style, card style): save the
 * current one, apply with one tap, rename, overwrite or delete. `readOnly` (the admin simulation)
 * keeps the list visible but writes nothing.
 */
export function PresetList({
  current,
  initials,
  photo,
  readOnly,
  onApply,
}: Shared & {
  current: CurrentLook;
  readOnly: boolean;
  onApply: (preset: CosmeticPreset) => void;
}) {
  const client = useQueryClient();
  const list = usePresets().data?.presets ?? [];
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const run = async (write: () => Promise<unknown>, done?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await write();
      done?.();
    } catch (err) {
      setError(presetError(err));
    } finally {
      await client.invalidateQueries({ queryKey: PRESETS_KEY });
      setBusy(false);
    }
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (readOnly || trimmed === "") return;
    void run(
      () => createPreset({ ...current, name: trimmed }),
      () => setName(""),
    );
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={legendClass}>
        Saved looks ({list.length}/{MAX_PRESETS})
      </legend>
      {list.length === 0 && <p className="text-12 text-secondary">Save a look to wear it again in one tap.</p>}
      <ul className="flex flex-col gap-2">
        {list.map((preset) => (
          <li key={preset.id} className="flex min-w-0 items-center gap-2 rounded-lg border bg-surface-1 p-2">
            <AvatarThumb avatar={preset.look as LobbyAvatar} initials={initials} photo={photo} zoom="all" />
            {renaming?.id === preset.id ? (
              <form
                className="flex min-w-0 flex-1 items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  const next = renaming.name.trim();
                  if (next === "" || readOnly) return;
                  void run(
                    () => updatePreset(preset.id, { name: next }),
                    () => setRenaming(null),
                  );
                }}
              >
                <Input
                  aria-label={`Rename ${preset.name}`}
                  value={renaming.name}
                  maxLength={40}
                  autoFocus
                  onChange={(event) => setRenaming({ id: preset.id, name: event.target.value })}
                />
                <Hint label="Save name">
                  <Button type="submit" variant="ghost" size="icon" className="size-8" aria-label="Save name">
                    <Check aria-hidden />
                  </Button>
                </Hint>
                <Hint label="Cancel">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label="Cancel rename"
                    onClick={() => setRenaming(null)}
                  >
                    <X aria-hidden />
                  </Button>
                </Hint>
              </form>
            ) : deleting === preset.id ? (
              <>
                <p className="min-w-0 flex-1 text-13">Delete “{preset.name}”?</p>
                <Button
                  variant="destructive"
                  className="h-8"
                  disabled={busy || readOnly}
                  onClick={() =>
                    void run(
                      () => deletePreset(preset.id),
                      () => setDeleting(null),
                    )
                  }
                >
                  Delete
                </Button>
                <Button variant="ghost" className="h-8" onClick={() => setDeleting(null)}>
                  Keep
                </Button>
              </>
            ) : (
              <>
                <p className="min-w-0 flex-1 truncate text-13 font-medium">{preset.name}</p>
                <Button variant="outline" className="h-8" disabled={busy} onClick={() => onApply(preset)}>
                  Wear
                </Button>
                <Hint label="Rename">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Rename ${preset.name}`}
                    disabled={busy || readOnly}
                    onClick={() => setRenaming({ id: preset.id, name: preset.name })}
                  >
                    <Pencil aria-hidden />
                  </Button>
                </Hint>
                <Hint label="Overwrite with what you wear now">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Overwrite ${preset.name} with the current look`}
                    disabled={busy || readOnly}
                    onClick={() => void run(() => updatePreset(preset.id, current))}
                  >
                    <RefreshCw aria-hidden />
                  </Button>
                </Hint>
                <Hint label="Delete">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Delete ${preset.name}`}
                    disabled={busy || readOnly}
                    onClick={() => setDeleting(preset.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </Hint>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="flex items-center gap-2" onSubmit={create}>
        <Input
          aria-label="Name for the new saved look"
          placeholder="Name this look"
          value={name}
          maxLength={40}
          disabled={readOnly}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" className="h-9 shrink-0" disabled={busy || readOnly || name.trim() === ""}>
          Save look
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-12 text-danger-primary">
          {error}
        </p>
      )}
      {readOnly && <p className="text-12 text-secondary">Simulation: saved looks are read only.</p>}
    </fieldset>
  );
}
