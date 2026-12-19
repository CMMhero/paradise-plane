import type { HolidayKind } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { Card, Section } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { usePlazaLocation } from "../../plaza-context";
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
const field = "h-10 rounded-md border bg-surface-1 px-3 text-14 max-sm:text-16 sm:h-9";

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
    <Section
      title="Office holidays"
      action={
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
      }
    >
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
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
      {(save.isError || remove.isError) && <p className="text-13 text-danger-primary">That did not save.</p>}
      {list.isError && <p className="text-13 text-danger-primary">Could not load holidays.</p>}
      <ul className="divide-y">
        {shown.map((holiday) => (
          <li key={holiday.date} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-13 font-medium">{holiday.name}</p>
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
        {list.data && shown.length === 0 && <li className="py-2 text-13 text-secondary">No days in {year}.</li>}
      </ul>
    </Section>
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
    <Section title="Approved leave">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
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
      {(add.isError || remove.isError) && <p className="text-13 text-danger-primary">That did not save.</p>}
      {book.isError && <p className="text-13 text-danger-primary">Could not load leave.</p>}
      <ul className="divide-y">
        {(book.data?.leave ?? []).map((leave) => (
          <li key={leave.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-13 font-medium">{leave.name}</p>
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
        {book.data?.leave.length === 0 && <li className="py-2 text-13 text-secondary">No leave entered.</li>}
      </ul>
    </Section>
  );
}

/** Admins only: the office holiday list and approved leave the streak is measured against. */
export function OfficeCalendarPage() {
  const me = useMe();
  const { href } = usePlazaLocation();
  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: href("/profile"), label: "Profile" }}
        title="Holidays and leave"
        subtitle="Streaks never break on these days."
      />
      {me.data && me.data.role !== "admin" ? (
        <Card className="text-13 text-secondary">Admins only.</Card>
      ) : (
        <>
          <Holidays />
          <Leave />
        </>
      )}
    </section>
  );
}
