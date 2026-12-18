import {
  MAX_MULTIPLIER_PCT,
  SAP_TRACK_INFO,
  SAP_TRACKS,
  TOURNAMENT_GAME_INFO,
  type EventDetail,
  type ThemeGoal,
  type TournamentGame,
} from "@plaza/contracts";
import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { fieldClass } from "../common/work-item-select";
import { eventErrorText } from "./api";
import { initialState, MULTIPLIERS, problemWith, toInput, type FormState, type GoalForm } from "./editor-state";
import { TYPE_INFO } from "./format";
import { useAudiences, useCreateEvent, useUpdateEvent } from "./use-events";

const GOAL_KINDS: { kind: ThemeGoal["kind"]; label: string }[] = [
  { kind: "close_with_comment", label: "Close items with a comment" },
  { kind: "finish_items", label: "Finish items" },
  { kind: "focus_sessions", label: "Focus sessions" },
  { kind: "sap_daily_days", label: "Daily SAP days finished" },
  { kind: "sap_track", label: "Finish a SAP Lab track" },
];

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-14 font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-12 text-secondary">{hint}</p>}
    </div>
  );
}

function Checklist({
  legend,
  options,
  value,
  disabled,
  onChange,
}: {
  legend: string;
  options: { id: string; name: string }[];
  value: string[];
  disabled: boolean;
  onChange: (value: string[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1" disabled={disabled}>
      <legend className="text-12 font-medium text-secondary">{legend}</legend>
      <div className="grid max-h-36 gap-1 overflow-y-auto sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.id} className="flex items-center gap-2 text-14">
            <input
              type="checkbox"
              checked={value.includes(option.id)}
              onChange={(event) =>
                onChange(event.target.checked ? [...value, option.id] : value.filter((id) => id !== option.id))
              }
            />
            {option.name}
          </label>
        ))}
        {options.length === 0 && <p className="text-12 text-secondary">None known yet.</p>}
      </div>
    </fieldset>
  );
}

function GoalRow({
  goal,
  locked,
  onChange,
  onRemove,
}: {
  goal: GoalForm;
  locked: boolean;
  onChange: (goal: GoalForm) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Goal"
        className={`${fieldClass} w-56`}
        disabled={locked}
        value={goal.kind}
        onChange={(event) => onChange({ ...goal, kind: event.target.value as GoalForm["kind"] })}
      >
        {GOAL_KINDS.map((k) => (
          <option key={k.kind} value={k.kind}>
            {k.label}
          </option>
        ))}
      </select>
      {goal.kind === "sap_track" ? (
        <select
          aria-label="Track"
          className={`${fieldClass} w-48`}
          disabled={locked}
          value={goal.track}
          onChange={(event) => onChange({ ...goal, track: event.target.value as GoalForm["track"] })}
        >
          {SAP_TRACKS.map((track) => (
            <option key={track} value={track}>
              {SAP_TRACK_INFO[track].label}
            </option>
          ))}
        </select>
      ) : (
        <input
          aria-label="How many"
          type="number"
          min={1}
          max={100}
          className={`${fieldClass} w-24`}
          disabled={locked}
          value={goal.target}
          onChange={(event) => onChange({ ...goal, target: event.target.value })}
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={locked}
        onClick={onRemove}
        aria-label="Remove goal"
      >
        <Trash2 aria-hidden />
      </Button>
    </li>
  );
}

/** Create an event (no `event`) or edit one. From the start on only the unlocked fields can change. */
export function EventEditor({ event, onClose }: { event?: EventDetail; onClose: () => void }) {
  const id = useId();
  const navigate = useNavigate();
  const { href } = usePlazaLocation();
  const create = useCreateEvent();
  const update = useUpdateEvent(event?.id ?? "");
  const audiences = useAudiences(true);
  const [form, setForm] = useState(() => initialState(event));
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const locked = event?.locked ?? false;
  const problem = problemWith(form) ?? (form.rewardOn && form.badgeName.trim().length < 2 ? "Name the badge." : null);
  const pending = create.isPending || update.isPending;

  async function save(submit: React.FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    const input = toInput(form);
    if (!input || problem || pending) return;
    setError(null);
    try {
      if (event) {
        await update.mutateAsync(input);
        onClose();
      } else {
        const created = await create.mutateAsync(input);
        onClose();
        void navigate(href(`/events/${created.id}`));
      }
    } catch (failure) {
      setError(eventErrorText(failure instanceof ApiError ? failure.code : null));
    }
  }

  const divisions = (audiences.data?.divisions ?? []).map((d) => ({ id: d.id, name: `${d.emoji} ${d.nama}`.trim() }));
  const departments = (audiences.data?.departments ?? []).map((d) => ({ id: d.id, name: d.nama }));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
          <DialogDescription>
            {locked
              ? "This event has started. You can change the text, the badge look and push the end later."
              : "Times are Jakarta time. Once it starts, scoring and audience are locked."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
            <Field label="Title" htmlFor={`${id}-title`}>
              <input
                id={`${id}-title`}
                className={fieldClass}
                value={form.title}
                maxLength={80}
                required
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <Field label="Emoji" htmlFor={`${id}-emoji`}>
              <input
                id={`${id}-emoji`}
                className={fieldClass}
                value={form.emoji}
                maxLength={8}
                required
                onChange={(e) => set("emoji", e.target.value)}
              />
            </Field>
          </div>
          <Field label="Description" htmlFor={`${id}-desc`}>
            <textarea
              id={`${id}-desc`}
              rows={2}
              maxLength={1000}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className="w-full rounded-lg border bg-surface-1 p-3 text-14 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
            />
          </Field>
          <Field label="Type" htmlFor={`${id}-type`} hint={TYPE_INFO[form.type].blurb}>
            <select
              id={`${id}-type`}
              className={fieldClass}
              disabled={locked}
              value={form.type}
              onChange={(e) => set("type", e.target.value as FormState["type"])}
            >
              {(Object.keys(TYPE_INFO) as (keyof typeof TYPE_INFO)[]).map((type) => (
                <option key={type} value={type}>
                  {TYPE_INFO[type].label}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Starts (WIB)" htmlFor={`${id}-start`}>
              <input
                id={`${id}-start`}
                type="datetime-local"
                className={fieldClass}
                disabled={locked}
                value={form.start}
                onChange={(e) => set("start", e.target.value)}
              />
            </Field>
            <Field label="Ends (WIB)" htmlFor={`${id}-end`}>
              <input
                id={`${id}-end`}
                type="datetime-local"
                className={fieldClass}
                value={form.end}
                onChange={(e) => set("end", e.target.value)}
              />
            </Field>
          </div>

          {form.type === "sprint" && (
            <Field
              label="XP multiplier"
              htmlFor={`${id}-mult`}
              hint={`Optional, at most ${MAX_MULTIPLIER_PCT / 100}x. Applies only to task XP earned inside the window and respects the 400 XP daily cap.`}
            >
              <select
                id={`${id}-mult`}
                className={fieldClass}
                disabled={locked}
                value={form.multiplierPct}
                onChange={(e) => set("multiplierPct", Number(e.target.value))}
              >
                {MULTIPLIERS.map((pct) => (
                  <option key={pct} value={pct}>
                    {pct === 100 ? "None" : `${pct / 100}x`}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {form.type === "tournament" && (
            <Field label="Game" htmlFor={`${id}-game`}>
              <select
                id={`${id}-game`}
                className={fieldClass}
                disabled={locked}
                value={form.game}
                onChange={(e) => set("game", e.target.value as TournamentGame)}
              >
                {(Object.keys(TOURNAMENT_GAME_INFO) as TournamentGame[]).map((game) => (
                  <option key={game} value={game}>
                    {TOURNAMENT_GAME_INFO[game].label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {form.type === "theme_week" && (
            <fieldset className="flex flex-col gap-2" disabled={locked}>
              <legend className="text-14 font-medium">Goals</legend>
              <ul className="flex flex-col gap-2">
                {form.goals.map((goal, index) => (
                  <GoalRow
                    key={index}
                    goal={goal}
                    locked={locked}
                    onChange={(next) =>
                      set(
                        "goals",
                        form.goals.map((g, i) => (i === index ? next : g)),
                      )
                    }
                    onRemove={() =>
                      set(
                        "goals",
                        form.goals.filter((_, i) => i !== index),
                      )
                    }
                  />
                ))}
              </ul>
              {form.goals.length < 6 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() => set("goals", [...form.goals, { kind: "finish_items", target: "5", track: "p2p" }])}
                >
                  <Plus aria-hidden />
                  Add a goal
                </Button>
              )}
            </fieldset>
          )}

          <fieldset className="flex flex-col gap-2" disabled={locked}>
            <legend className="text-14 font-medium">Who takes part</legend>
            <label className="flex items-center gap-2 text-14">
              <input
                type="radio"
                name={`${id}-aud`}
                checked={form.audienceKind === "all"}
                onChange={() => set("audienceKind", "all")}
              />
              Everyone
            </label>
            <label className="flex items-center gap-2 text-14">
              <input
                type="radio"
                name={`${id}-aud`}
                checked={form.audienceKind === "selected"}
                onChange={() => set("audienceKind", "selected")}
              />
              Selected divisions and departments
            </label>
            {form.audienceKind === "selected" && (
              <>
                <Checklist
                  legend="Divisions"
                  options={divisions}
                  value={form.divisions}
                  disabled={locked}
                  onChange={(v) => set("divisions", v)}
                />
                <Checklist
                  legend="Departments"
                  options={departments}
                  value={form.departments}
                  disabled={locked}
                  onChange={(v) => set("departments", v)}
                />
              </>
            )}
          </fieldset>
          <Field label="Teams are" htmlFor={`${id}-group`}>
            <select
              id={`${id}-group`}
              className={fieldClass}
              disabled={locked}
              value={form.groupBy}
              onChange={(e) => set("groupBy", e.target.value as FormState["groupBy"])}
            >
              <option value="division">Divisions</option>
              <option value="department">Departments</option>
            </select>
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-14 font-medium">Badge</legend>
            <label className="flex items-center gap-2 text-14">
              <input
                type="checkbox"
                checked={form.rewardOn}
                disabled={locked}
                onChange={(e) => set("rewardOn", e.target.checked)}
              />
              {form.type === "theme_week"
                ? "Badge for everyone who reaches every goal"
                : "Gold, silver and bronze badge for the top three"}
            </label>
            {form.rewardOn && (
              <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
                <Field label="Badge name" htmlFor={`${id}-bname`}>
                  <input
                    id={`${id}-bname`}
                    className={fieldClass}
                    value={form.badgeName}
                    maxLength={40}
                    onChange={(e) => set("badgeName", e.target.value)}
                  />
                </Field>
                <Field label="Badge emoji" htmlFor={`${id}-bemoji`}>
                  <input
                    id={`${id}-bemoji`}
                    className={fieldClass}
                    value={form.badgeEmoji}
                    maxLength={8}
                    onChange={(e) => set("badgeEmoji", e.target.value)}
                  />
                </Field>
              </div>
            )}
            <p className="text-12 text-secondary">Prizes are badges only, never money or goods.</p>
          </fieldset>

          {(error ?? problem) && (
            <p role="alert" className="text-14 text-danger-primary">
              {error ?? problem}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={pending || problem !== null}>
              {event ? "Save changes" : "Create event"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
