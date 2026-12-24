import { LiveSlug, RoomEmoji, type LiveStation, type LiveStationPatch } from "@plaza/contracts";
import { ChevronDown, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { apiErrorCopy } from "./radio-format";
import { useCreateLiveStation, useDeleteLiveStation, useLiveStations, usePatchLiveStation } from "./use-radio";

/** The editable part of a station, as the form holds it (strings, as typed). */
type Draft = {
  name: string;
  genre: string;
  description: string;
  stream_url: string;
  emoji: string;
  color: string;
  artwork_url: string;
  source: string;
  homepage_url: string;
};

const EMPTY: Draft = {
  name: "",
  genre: "",
  description: "",
  stream_url: "",
  emoji: "",
  color: "#6366f1",
  artwork_url: "",
  source: "",
  homepage_url: "",
};

const draftOf = (station: LiveStation): Draft => ({
  name: station.name,
  genre: station.genre,
  description: station.description,
  stream_url: station.stream_url,
  emoji: station.emoji ?? "",
  color: station.color,
  artwork_url: station.artwork_url ?? "",
  source: station.source,
  homepage_url: station.homepage_url ?? "",
});

/** What the server takes from a draft. An emoji that is not one is dropped rather than refused. */
function fieldsOf(draft: Draft) {
  const emoji = draft.emoji.trim();
  return {
    name: draft.name.trim(),
    genre: draft.genre.trim(),
    description: draft.description.trim(),
    stream_url: draft.stream_url.trim(),
    emoji: emoji && RoomEmoji.safeParse(emoji).success ? emoji : null,
    color: draft.color,
    artwork_url: draft.artwork_url.trim() || null,
    source: draft.source.trim(),
    homepage_url: draft.homepage_url.trim() || null,
  };
}

/** Only the fields that changed, so a save never rewrites what someone else just edited. */
export function changedFields(station: LiveStation, draft: Draft): LiveStationPatch | null {
  const next = fieldsOf(draft);
  const patch: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(next)) {
    if (value !== station[field as keyof typeof next]) patch[field] = value;
  }
  return Object.keys(patch).length > 0 ? (patch as LiveStationPatch) : null;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="block text-14 leading-normal">
        {label} {hint && <span className="font-regular text-secondary">{hint}</span>}
      </Label>
      {children(id)}
    </div>
  );
}

function DraftFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const text = (field: keyof Draft, max: number) => (id: string) => (
    <Input
      id={id}
      value={draft[field]}
      maxLength={max}
      autoComplete="off"
      onChange={(event) => onChange({ ...draft, [field]: event.target.value })}
    />
  );
  return (
    <>
      <Field label="Name">{text("name", 40)}</Field>
      <Field label="Genre">{text("genre", 40)}</Field>
      <div className="@xl/page:col-span-2">
        <Field label="Description">{text("description", 200)}</Field>
      </div>
      <div className="@xl/page:col-span-2">
        <Field label="Stream link" hint="(https, on an allowed host)">
          {text("stream_url", 500)}
        </Field>
      </div>
      <Field label="Emoji">{text("emoji", 16)}</Field>
      <Field label="Colour">
        {(id) => (
          <Input
            id={id}
            type="color"
            value={draft.color}
            onChange={(event) => onChange({ ...draft, color: event.target.value })}
            className="h-9 w-16 p-1"
          />
        )}
      </Field>
      <Field label="Source" hint="(who runs it)">
        {text("source", 60)}
      </Field>
      <Field label="Homepage" hint="(optional)">
        {text("homepage_url", 500)}
      </Field>
      <div className="@xl/page:col-span-2">
        <Field label="Artwork link" hint="(optional, https)">
          {text("artwork_url", 500)}
        </Field>
      </div>
    </>
  );
}

function StationRow({ station }: { station: LiveStation }) {
  const patch = usePatchLiveStation();
  const remove = useDeleteLiveStation();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [asking, setAsking] = useState(false);
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const changes = changedFields(station, editing);
    if (!changes) return setEditing(null);
    patch.mutate({ id: station.id, patch: changes }, { onSuccess: () => setEditing(null) });
  };
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-layer-2 p-2.5">
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-lg text-18"
          style={{ backgroundColor: `${station.color}26` }}
        >
          {station.emoji ?? "📻"}
        </span>
        <span className="min-w-0 flex-1 text-14">
          <span className="block truncate font-medium">{station.name}</span>
          <span className="block truncate text-12 text-secondary">
            {[station.genre, station.source].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Label className="gap-1.5 text-14 leading-normal font-regular">
          <Checkbox
            checked={station.enabled}
            disabled={patch.isPending}
            onCheckedChange={(value) => patch.mutate({ id: station.id, patch: { enabled: value === true } })}
            aria-label={`${station.name} on`}
          />
          On
        </Label>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => setEditing(editing ? null : draftOf(station))}
          aria-label={`Edit ${station.name}`}
          aria-expanded={editing !== null}
        >
          <Pencil />
        </Button>
        {asking ? (
          <>
            <Button
              size="sm"
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate(station.id)}
            >
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
              Keep
            </Button>
          </>
        ) : (
          <Button size="icon-sm" variant="ghost" onClick={() => setAsking(true)} aria-label={`Delete ${station.name}`}>
            <Trash2 />
          </Button>
        )}
      </div>
      <p className="truncate text-12 text-secondary">{station.stream_url}</p>
      {editing && (
        <form onSubmit={save} className="grid gap-3 @xl/page:grid-cols-2">
          <DraftFields draft={editing} onChange={setEditing} />
          <div className="flex items-center gap-2 @xl/page:col-span-2">
            <Button type="submit" size="sm" disabled={patch.isPending || !editing.name.trim()}>
              Save
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {(patch.isError || remove.isError) && (
        <p className="text-12 text-danger-primary">{apiErrorCopy(patch.error ?? remove.error)}</p>
      )}
    </li>
  );
}

function AddStation({ nextSort }: { nextSort: number }) {
  const create = useCreateLiveStation();
  const [slug, setSlug] = useState("");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const slugOk = LiveSlug.safeParse(slug).success;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!slugOk || !draft.name.trim() || !draft.stream_url.trim()) return;
    create.mutate(
      { slug, ...fieldsOf(draft), sort: nextSort },
      {
        onSuccess: () => {
          setSlug("");
          setDraft(EMPTY);
        },
      },
    );
  };
  return (
    <form onSubmit={submit} className="grid gap-3 @xl/page:grid-cols-2" aria-label="Add a 24/7 station">
      <div className="@xl/page:col-span-2">
        <Field label="Id" hint="(lowercase letters, digits and -; cannot change later)">
          {(id) => (
            <Input
              id={id}
              value={slug}
              maxLength={27}
              autoComplete="off"
              onChange={(event) => setSlug(event.target.value.toLowerCase())}
              aria-invalid={slug !== "" && !slugOk}
            />
          )}
        </Field>
      </div>
      <DraftFields draft={draft} onChange={setDraft} />
      <div className="flex items-center gap-3 @xl/page:col-span-2">
        <Button type="submit" disabled={!slugOk || !draft.name.trim() || !draft.stream_url.trim() || create.isPending}>
          Add 24/7 station
        </Button>
        {create.isError && <p className="text-14 text-danger-primary">{apiErrorCopy(create.error)}</p>}
      </div>
    </form>
  );
}

/**
 * Admins only: the 24/7 catalog. Switch stations on and off, edit them, add and delete. Collapsed
 * by default, so nothing loads until it is opened.
 */
export function LiveStationsAdmin() {
  const [open, setOpen] = useState(false);
  const stations = useLiveStations(open);
  const bodyId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  const list = stations.data ?? [];
  return (
    <section aria-labelledby={`${bodyId}-heading`} className="flex flex-col gap-4 rounded-xl bg-layer-1 p-5">
      <h2 id={`${bodyId}-heading`} className="text-16 font-semibold">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
          className="h-auto gap-1.5 rounded-md p-0 text-16 font-semibold hover:bg-transparent"
        >
          <Chevron className="size-4" aria-hidden />
          Manage 24/7 stations
        </Button>
      </h2>
      <div id={bodyId} hidden={!open} className="flex flex-col gap-4">
        {open && (
          <>
            <p className="text-14 text-secondary">
              Played straight from the source, never relayed. Only add stations whose terms allow listening in other
              players; links must be https on an allowed host.
            </p>
            {stations.isLoading ? (
              <p className="text-14 text-secondary">Loading…</p>
            ) : list.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {list.map((station) => (
                  <StationRow key={station.id} station={station} />
                ))}
              </ul>
            ) : (
              <p className="text-14 text-secondary">No 24/7 stations yet.</p>
            )}
            <AddStation nextSort={list.reduce((top, station) => Math.max(top, station.sort), 0) + 10} />
          </>
        )}
      </div>
    </section>
  );
}
