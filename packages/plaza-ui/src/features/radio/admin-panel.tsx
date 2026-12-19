import {
  MAX_TRACK_SECONDS_LIMIT,
  MIN_TRACK_SECONDS_LIMIT,
  PLAYLIST_IMPORT_CAP,
  type BanKind,
  type RadioPreset,
  type RadioSnapshot,
  type StationPatch,
} from "@plaza/contracts";
import { ChevronDown, ChevronRight, Power, Trash2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { clockText } from "../common/time";
import { fieldClass } from "../common/work-item-select";
import { apiErrorCopy, AUDIT_COPY, auditTitle } from "./radio-format";
import {
  useAddBan,
  useAudit,
  useBans,
  useClearQueue,
  useCreatePreset,
  useDeletePreset,
  usePatchPreset,
  usePatchSettings,
  usePatchStation,
  usePresets,
  useRadioSettings,
  useRemoveBan,
} from "./use-radio";

type ConfirmProps = {
  open: boolean;
  title: string;
  description: string;
  action: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

function Confirm({ open, title, description, action, busy, error, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && <p className="text-14 text-danger-primary">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-14 font-medium">
        {label} {hint && <span className="font-regular text-secondary">{hint}</span>}
      </label>
      {children(id)}
    </div>
  );
}

/** The station's settings. Sends only what changed. */
function SettingsForm({ station }: { station: RadioSnapshot["station"] }) {
  const patch = usePatchStation(station.id);
  const [name, setName] = useState(station.name);
  const [pending, setPending] = useState(String(station.max_pending_per_person));
  const [minutes, setMinutes] = useState(String(Math.round(station.max_track_seconds / 60)));
  const [listeners, setListeners] = useState(String(station.max_listeners));
  const [problem, setProblem] = useState<string | null>(null);

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const next: StationPatch = {};
    const trimmed = name.trim();
    const pendingN = Number(pending);
    const seconds = Math.round(Number(minutes) * 60);
    const listenersN = Number(listeners);
    if (!trimmed || trimmed.length > 40) return setProblem("Name must be 1 to 40 characters.");
    if (!Number.isInteger(pendingN) || pendingN < 1 || pendingN > PLAYLIST_IMPORT_CAP)
      return setProblem(`Songs per person must be 1 to ${PLAYLIST_IMPORT_CAP}.`);
    if (!Number.isFinite(seconds) || seconds < MIN_TRACK_SECONDS_LIMIT || seconds > MAX_TRACK_SECONDS_LIMIT)
      return setProblem(
        `Song length must be ${MIN_TRACK_SECONDS_LIMIT / 60} to ${MAX_TRACK_SECONDS_LIMIT / 60} minutes.`,
      );
    if (!Number.isInteger(listenersN) || listenersN < 1 || listenersN > 500)
      return setProblem("Listeners must be 1 to 500.");
    setProblem(null);
    if (trimmed !== station.name) next.name = trimmed;
    if (pendingN !== station.max_pending_per_person) next.max_pending_per_person = pendingN;
    if (seconds !== station.max_track_seconds) next.max_track_seconds = seconds;
    if (listenersN !== station.max_listeners) next.max_listeners = listenersN;
    if (Object.keys(next).length === 0) return setProblem("Nothing changed.");
    patch.mutate(next);
  };

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <Field label="Room name">
        {(id) => (
          <input id={id} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={fieldClass} />
        )}
      </Field>
      <Field label="Songs per person" hint="waiting at once">
        {(id) => (
          <input
            id={id}
            type="number"
            min={1}
            max={PLAYLIST_IMPORT_CAP}
            value={pending}
            onChange={(e) => setPending(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <Field label="Longest song" hint="minutes">
        {(id) => (
          <input
            id={id}
            type="number"
            min={MIN_TRACK_SECONDS_LIMIT / 60}
            max={MAX_TRACK_SECONDS_LIMIT / 60}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <Field label="Most listeners">
        {(id) => (
          <input
            id={id}
            type="number"
            min={1}
            max={500}
            value={listeners}
            onChange={(e) => setListeners(e.target.value)}
            className={fieldClass}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={patch.isPending}>
          Save settings
        </Button>
        <p className="text-14" role="status">
          {problem ? (
            <span className="text-danger-primary">{problem}</span>
          ) : patch.isError ? (
            <span className="text-danger-primary">{apiErrorCopy(patch.error)}</span>
          ) : patch.isSuccess ? (
            <span className="text-secondary">Saved.</span>
          ) : null}
        </p>
      </div>
    </form>
  );
}

/** Radio-wide: whether rooms show lyrics (looked up on LRCLIB by track and artist name only). */
function LyricsSwitch() {
  const settings = useRadioSettings(true);
  const patch = usePatchSettings();
  const on = settings.data?.lyrics ?? false;
  return (
    <label className="flex items-center gap-2 text-14">
      <input
        type="checkbox"
        checked={on}
        disabled={!settings.data || patch.isPending}
        onChange={(event) => patch.mutate({ lyrics: event.target.checked })}
        className="size-4 accent-accent-primary"
      />
      Show lyrics in every room
      {patch.isError && <span className="text-danger-primary">{apiErrorCopy(patch.error)}</span>}
    </label>
  );
}

function StationTab({ snapshot }: { snapshot: RadioSnapshot }) {
  const { station } = snapshot;
  const patch = usePatchStation(station.id);
  const clear = useClearQueue(station.id);
  const [confirm, setConfirm] = useState<"off" | "clear" | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={station.enabled ? "destructive" : "default"}
          onClick={() => (station.enabled ? setConfirm("off") : patch.mutate({ enabled: true }))}
          disabled={patch.isPending}
        >
          <Power />
          {station.enabled ? "Switch room off" : "Switch room on"}
        </Button>
        <Button variant="outline" onClick={() => setConfirm("clear")} disabled={snapshot.queue.length === 0}>
          Clear queue
        </Button>
        <p className="text-14 text-secondary" role="status">
          {clear.isSuccess ? `Removed ${clear.data.removed} ${clear.data.removed === 1 ? "song" : "songs"}.` : ""}
          {patch.isError && !confirm ? apiErrorCopy(patch.error) : ""}
        </p>
      </div>
      <LyricsSwitch />
      <SettingsForm station={station} />
      <Confirm
        open={confirm === "off"}
        title="Switch the room off?"
        description="The music stops for everyone and nobody can listen or add songs until you switch it on again."
        action="Switch off"
        busy={patch.isPending}
        error={patch.isError ? apiErrorCopy(patch.error) : null}
        onClose={() => setConfirm(null)}
        onConfirm={() => patch.mutate({ enabled: false }, { onSuccess: () => setConfirm(null) })}
      />
      <Confirm
        open={confirm === "clear"}
        title="Clear the queue?"
        description={`This removes all ${snapshot.queue.length} waiting songs. The song on air keeps playing.`}
        action="Clear queue"
        busy={clear.isPending}
        error={clear.isError ? apiErrorCopy(clear.error) : null}
        onClose={() => setConfirm(null)}
        onConfirm={() => clear.mutate(undefined, { onSuccess: () => setConfirm(null) })}
      />
    </>
  );
}

function PresetRow({ preset }: { preset: RadioPreset }) {
  const patch = usePatchPreset();
  const remove = useDeletePreset();
  const [asking, setAsking] = useState(false);
  const [sort, setSort] = useState(String(preset.sort));
  const saveSort = () => {
    const next = Number(sort);
    if (Number.isInteger(next) && next >= 0 && next <= 10_000 && next !== preset.sort)
      patch.mutate({ id: preset.id, patch: { sort: next } });
    else setSort(String(preset.sort));
  };
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-layer-2 p-2.5">
      <div className="flex items-center gap-2">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center text-18">
          {preset.emoji ?? "📻"}
        </span>
        <span className="min-w-0 flex-1 text-14">
          <span className="block truncate font-medium">{preset.name}</span>
          <span className="block truncate text-12 text-secondary">
            {[preset.genre, preset.kind === "live" ? "YouTube live" : "Stream"].filter(Boolean).join(" · ")}
          </span>
        </span>
        <label className="flex items-center gap-1.5 text-14">
          <input
            type="checkbox"
            checked={preset.enabled}
            disabled={patch.isPending}
            onChange={(event) => patch.mutate({ id: preset.id, patch: { enabled: event.target.checked } })}
            className="size-4 accent-accent-primary"
            aria-label={`${preset.name} enabled`}
          />
          On
        </label>
      </div>
      <p className="truncate text-12 text-secondary">{preset.url}</p>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5 text-12 text-secondary">
          Order
          <input
            type="number"
            min={0}
            max={10000}
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            onBlur={saveSort}
            aria-label={`${preset.name} sort order`}
            className={`${fieldClass} w-20`}
          />
        </label>
        <div className="ml-auto flex items-center gap-1">
          {asking ? (
            <>
              <Button
                size="sm"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(preset.id)}
              >
                Delete
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
                Keep
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setAsking(true)} aria-label={`Delete ${preset.name}`}>
              <Trash2 />
            </Button>
          )}
        </div>
      </div>
      {(patch.isError || remove.isError) && (
        <p className="text-12 text-danger-primary">{apiErrorCopy(patch.error ?? remove.error)}</p>
      )}
    </li>
  );
}

function PresetsTab() {
  const presets = usePresets();
  const create = useCreatePreset();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [url, setUrl] = useState("");
  const [genre, setGenre] = useState("");
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !url.trim()) return;
    create.mutate(
      {
        name: name.trim(),
        emoji: emoji.trim() || null,
        url: url.trim(),
        genre: genre.trim(),
        sort: (presets.data?.reduce((top, preset) => Math.max(top, preset.sort), 0) ?? 0) + 10,
      },
      {
        onSuccess: () => {
          setName("");
          setEmoji("");
          setUrl("");
          setGenre("");
        },
      },
    );
  };
  return (
    <>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          {(id) => (
            <input
              id={id}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Field label="Emoji">
          {(id) => (
            <input
              id={id}
              value={emoji}
              maxLength={8}
              onChange={(e) => setEmoji(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Field label="Link" hint="(YouTube live or stream URL)">
          {(id) => (
            <input
              id={id}
              value={url}
              maxLength={300}
              onChange={(e) => setUrl(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Field label="Genre">
          {(id) => (
            <input
              id={id}
              value={genre}
              maxLength={40}
              onChange={(e) => setGenre(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={!name.trim() || !url.trim() || create.isPending}>
            Add station
          </Button>
          {create.isError && <p className="text-14 text-danger-primary">{apiErrorCopy(create.error)}</p>}
        </div>
      </form>
      {presets.isLoading ? (
        <p className="text-14 text-secondary">Loading…</p>
      ) : presets.data && presets.data.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {[...presets.data]
            .sort((a, b) => a.sort - b.sort || a.id - b.id)
            .map((preset) => (
              <PresetRow key={preset.id} preset={preset} />
            ))}
        </ul>
      ) : (
        <p className="text-14 text-secondary">No stations yet.</p>
      )}
    </>
  );
}

function BansTab() {
  const bans = useBans(true);
  const add = useAddBan();
  const remove = useRemoveBan();
  const [kind, setKind] = useState<BanKind>("link");
  const [pattern, setPattern] = useState("");
  const [reason, setReason] = useState("");
  const kindId = useId();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    add.mutate(
      { kind, pattern: pattern.trim(), reason: reason.trim() },
      {
        onSuccess: () => {
          setPattern("");
          setReason("");
        },
      },
    );
  };

  return (
    <>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div className="flex flex-col gap-1">
          <label htmlFor={kindId} className="text-14 font-medium">
            Ban type
          </label>
          <select id={kindId} value={kind} onChange={(e) => setKind(e.target.value as BanKind)} className={fieldClass}>
            <option value="link">Link</option>
            <option value="keyword">Keyword</option>
          </select>
        </div>
        <Field
          label={kind === "link" ? "YouTube or Spotify link" : "Keyword"}
          hint={kind === "keyword" ? "* matches any text" : undefined}
        >
          {(id) => (
            <input
              id={id}
              value={pattern}
              maxLength={300}
              onChange={(e) => setPattern(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Field label="Reason" hint="optional">
          {(id) => (
            <input
              id={id}
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              className={fieldClass}
            />
          )}
        </Field>
        <Button type="submit" disabled={add.isPending || pattern.trim().length < 2}>
          Add ban
        </Button>
      </form>
      <p className="min-h-5 text-14 text-danger-primary" role="status">
        {add.isError ? apiErrorCopy(add.error) : remove.isError ? apiErrorCopy(remove.error) : ""}
      </p>
      {bans.isError && <p className="text-14 text-danger-primary">The bans did not load.</p>}
      {bans.data?.length === 0 && <p className="text-14 text-secondary">Nothing is banned.</p>}
      {bans.data && bans.data.length > 0 && (
        <ul className="flex flex-col gap-2">
          {bans.data.map((ban) => (
            <li key={ban.id} className="flex items-center gap-3 text-14">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  <span className="font-regular text-secondary">{ban.kind === "link" ? "Link" : "Keyword"} </span>
                  {ban.pattern}
                </span>
                <span className="block truncate text-12 text-secondary">
                  {ban.reason ? `${ban.reason} · ` : ""}by {ban.created_by.name}
                </span>
              </span>
              <Button
                variant="outline"
                size="xs"
                disabled={remove.isPending}
                onClick={() => remove.mutate(ban.id)}
                aria-label={`Remove ban ${ban.pattern}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function AuditTab({ station }: { station: string }) {
  const audit = useAudit(station, true);
  const entries = audit.data?.pages.flat() ?? [];
  return (
    <>
      {audit.isError && <p className="text-14 text-danger-primary">The log did not load.</p>}
      {audit.data && entries.length === 0 && <p className="text-14 text-secondary">Nothing logged yet.</p>}
      {entries.length > 0 && (
        <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
          {entries.map((entry) => {
            const title = auditTitle(entry.detail);
            return (
              <li key={entry.id} className="flex items-baseline gap-3 text-14">
                <span className="w-24 shrink-0 text-12 text-secondary tabular-nums">
                  {new Date(entry.at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Jakarta",
                  })}{" "}
                  {clockText(new Date(entry.at))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{entry.actor?.name ?? "The radio"}</span> {AUDIT_COPY[entry.action]}
                  {title && <span className="text-secondary"> · {title}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {audit.hasNextPage && (
        <Button
          variant="outline"
          className="w-fit"
          disabled={audit.isFetchingNextPage}
          onClick={() => audit.fetchNextPage()}
        >
          Load older
        </Button>
      )}
    </>
  );
}

/** Admins only. Collapsed by default so nothing loads until it is opened. */
export function AdminPanel({ snapshot }: { snapshot: RadioSnapshot }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section aria-labelledby={`${bodyId}-heading`} className="flex flex-col gap-4 rounded-xl bg-layer-1 p-5">
      <h2 id={`${bodyId}-heading`} className="text-16 font-semibold">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
        >
          <Chevron className="size-4" aria-hidden />
          Radio admin
        </button>
      </h2>
      <div id={bodyId} hidden={!open}>
        {open && (
          <Tabs defaultValue="station">
            <TabsList>
              <TabsTrigger value="station">Station</TabsTrigger>
              <TabsTrigger value="presets">Stations</TabsTrigger>
              <TabsTrigger value="bans">Bans</TabsTrigger>
              <TabsTrigger value="audit">Audit log</TabsTrigger>
            </TabsList>
            <TabsContent value="station">
              <StationTab snapshot={snapshot} />
            </TabsContent>
            <TabsContent value="presets">
              <PresetsTab />
            </TabsContent>
            <TabsContent value="bans">
              <BansTab />
            </TabsContent>
            <TabsContent value="audit">
              <AuditTab station={snapshot.station.id} />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </section>
  );
}
