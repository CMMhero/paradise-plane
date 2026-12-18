import type { HolidayKind } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { useMe } from "../../hooks/use-me";
import {
  addLeave,
  deleteHoliday,
  deleteLeave,
  fetchHolidays,
  fetchLeave,
  HOLIDAYS_KEY,
  LEAVE_KEY,
  saveHoliday,
  STREAK_KEY,
} from "../../lib/streaks-api";

const KIND_LABEL: Record<HolidayKind, string> = {
  national: "National holiday",
  cuti_bersama: "Cuti bersama",
  office: "Office day off",
};
const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const formatDate = (date: string) => DATE.format(new Date(`${date}T00:00:00Z`));
const field = "h-9 rounded-md border bg-surface-1 px-3 text-14";

function Holidays() {
  const client = useQueryClient();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [draft, setDraft] = useState({ date: "", name: "", kind: "office" as HolidayKind });
  const list = useQuery({ queryKey: HOLIDAYS_KEY, queryFn: fetchHolidays });
  const onDone = (data: Awaited<ReturnType<typeof fetchHolidays>>) => {
    client.setQueryData(HOLIDAYS_KEY, data);
    void client.invalidateQueries({ queryKey: STREAK_KEY });
  };
  const save = useMutation({ mutationFn: saveHoliday, onSuccess: onDone });
  const remove = useMutation({ mutationFn: deleteHoliday, onSuccess: onDone });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: () => setDraft({ ...draft, date: "", name: "" }) });
  };
  const years = [...new Set([year, ...(list.data ?? []).map((holiday) => Number(holiday.date.slice(0, 4)))])].sort(
    (a, b) => a - b,
  );
  const shown = (list.data ?? []).filter((holiday) => holiday.date.startsWith(String(year)));

  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="holidays-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="holidays-heading" className="text-14 font-semibold">
          Office holidays
        </h2>
        <select
          className={field}
          value={year}
          onChange={(event) => setYear(Number(event.target.value))}
          aria-label="Year"
        >
          {years.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-1 text-14 text-secondary">
        Seeded with the SKB 3 Menteri national holidays and cuti bersama for 2026 and 2027. Cuti bersama is optional for
        private companies: remove the days the office works. Nobody's streak breaks on these days.
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-12 text-secondary">
          Date
          <input
            type="date"
            required
            className={field}
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </label>
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-12 text-secondary">
          Name
          <input
            required
            maxLength={120}
            className={field}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1 text-12 text-secondary">
          Kind
          <select
            className={field}
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value as HolidayKind })}
          >
            {Object.entries(KIND_LABEL).map(([kind, label]) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={save.isPending}>
          Save day
        </Button>
      </form>
      {(save.isError || remove.isError) && <p className="mt-2 text-14 text-danger-primary">That did not save.</p>}
      {list.isError && <p className="mt-3 text-14 text-danger-primary">Could not load holidays.</p>}
      <ul className="mt-4 divide-y">
        {shown.map((holiday) => (
          <li key={holiday.date} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-14 font-medium">{holiday.name}</p>
              <p className="text-12 text-secondary">
                {formatDate(holiday.date)} · {KIND_LABEL[holiday.kind]}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove ${holiday.name} on ${holiday.date}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(holiday.date)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
        {list.data && shown.length === 0 && <li className="py-2 text-14 text-secondary">No days in {year}.</li>}
      </ul>
    </section>
  );
}

function Leave() {
  const client = useQueryClient();
  const [draft, setDraft] = useState({ user_sub: "", start: "", end: "", note: "" });
  const book = useQuery({ queryKey: LEAVE_KEY, queryFn: fetchLeave });
  const onDone = (data: Awaited<ReturnType<typeof fetchLeave>>) => {
    client.setQueryData(LEAVE_KEY, data);
    void client.invalidateQueries({ queryKey: STREAK_KEY });
  };
  const add = useMutation({ mutationFn: addLeave, onSuccess: onDone });
  const remove = useMutation({ mutationFn: deleteLeave, onSuccess: onDone });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate(draft, { onSuccess: () => setDraft({ user_sub: "", start: "", end: "", note: "" }) });
  };

  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="leave-heading">
      <h2 id="leave-heading" className="text-14 font-semibold">
        Approved leave
      </h2>
      <p className="mt-1 text-14 text-secondary">
        Space has no leave records, so enter approved leave here. A person's streak never breaks on their leave days.
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-12 text-secondary">
          Person
          <select
            required
            className={field}
            value={draft.user_sub}
            onChange={(e) => setDraft({ ...draft, user_sub: e.target.value })}
          >
            <option value="">Choose…</option>
            {(book.data?.people ?? []).map((person) => (
              <option key={person.sub} value={person.sub}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-12 text-secondary">
          From
          <input
            type="date"
            required
            className={field}
            value={draft.start}
            onChange={(e) => setDraft({ ...draft, start: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1 text-12 text-secondary">
          To
          <input
            type="date"
            required
            min={draft.start || undefined}
            className={field}
            value={draft.end}
            onChange={(e) => setDraft({ ...draft, end: e.target.value })}
          />
        </label>
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-12 text-secondary">
          Note
          <input
            maxLength={200}
            className={field}
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
        </label>
        <Button type="submit" disabled={add.isPending}>
          Add leave
        </Button>
      </form>
      {(add.isError || remove.isError) && <p className="mt-2 text-14 text-danger-primary">That did not save.</p>}
      {book.isError && <p className="mt-3 text-14 text-danger-primary">Could not load leave.</p>}
      <ul className="mt-4 divide-y">
        {(book.data?.leave ?? []).map((leave) => (
          <li key={leave.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-14 font-medium">{leave.name}</p>
              <p className="text-12 text-secondary">
                {formatDate(leave.start)}
                {leave.end !== leave.start && ` to ${formatDate(leave.end)}`}
                {leave.note && ` · ${leave.note}`}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove leave for ${leave.name} from ${leave.start}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(leave.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
        {book.data?.leave.length === 0 && <li className="py-2 text-14 text-secondary">No leave entered.</li>}
      </ul>
    </section>
  );
}

/** Admins only: the office holiday list and approved leave the streak is measured against. */
export function OfficeCalendarPage() {
  const me = useMe();
  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <CalendarDays className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Holidays and leave</h1>
          <p className="text-secondary">Days that never break anyone's work-day streak.</p>
        </div>
      </header>
      {me.data && me.data.role !== "admin" ? (
        <p className="rounded-xl border bg-layer-1 p-5 text-14 text-secondary">Only Plaza admins can see this page.</p>
      ) : (
        <>
          <Holidays />
          <Leave />
        </>
      )}
    </section>
  );
}
