import type { HolidayKind } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { Card, Section } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { LoadError, LoadingBlocks } from "../../components/ui/load-state";
import { PageHeader } from "../../components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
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
import { PersonLink } from "../../features/profiles/profile-popup";

const KIND_LABEL: Record<HolidayKind, string> = {
  national: "National holiday",
  cuti_bersama: "Cuti bersama",
  office: "Office day off",
};
const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const formatDate = (date: string) => DATE.format(new Date(`${date}T00:00:00Z`));
const fieldLabel = "flex-col items-start gap-1 text-12 font-regular leading-normal text-secondary";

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
        <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
          <SelectTrigger aria-label="Year" className="w-auto">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <Label htmlFor="holiday-date" className={fieldLabel}>
          Date
          <Input
            id="holiday-date"
            type="date"
            required
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </Label>
        <Label htmlFor="holiday-name" className={`min-w-48 flex-1 ${fieldLabel}`}>
          Name
          <Input
            id="holiday-name"
            required
            maxLength={120}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Label>
        <Label htmlFor="holiday-kind" className={fieldLabel}>
          Kind
          <Select value={draft.kind} onValueChange={(value) => setDraft({ ...draft, kind: value as HolidayKind })}>
            <SelectTrigger id="holiday-kind" className="w-auto">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(KIND_LABEL).map(([kind, label]) => (
                <SelectItem key={kind} value={kind}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
        <Button type="submit" disabled={save.isPending}>
          Save day
        </Button>
      </form>
      {(save.isError || remove.isError) && <p className="text-13 text-danger-primary">That did not save.</p>}
      {list.isError && <LoadError onRetry={() => void list.refetch()}>Could not load holidays.</LoadError>}
      {list.isPending && <LoadingBlocks count={12} className="h-13" listClassName="gap-1 min-h-dvh" />}
      <ul className="flex flex-col gap-1">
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
        <Label htmlFor="leave-person" className={`min-w-48 flex-1 ${fieldLabel}`}>
          Person
          <Select required value={draft.user_sub} onValueChange={(value) => setDraft({ ...draft, user_sub: value })}>
            <SelectTrigger id="leave-person">
              <SelectValue placeholder="Choose…" />
            </SelectTrigger>
            <SelectContent>
              {(book.data?.people ?? []).map((person) => (
                <SelectItem key={person.sub} value={person.sub}>
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
        <Label htmlFor="leave-start" className={fieldLabel}>
          From
          <Input
            id="leave-start"
            type="date"
            required
            value={draft.start}
            onChange={(e) => setDraft({ ...draft, start: e.target.value })}
          />
        </Label>
        <Label htmlFor="leave-end" className={fieldLabel}>
          To
          <Input
            id="leave-end"
            type="date"
            required
            min={draft.start || undefined}
            value={draft.end}
            onChange={(e) => setDraft({ ...draft, end: e.target.value })}
          />
        </Label>
        <Label htmlFor="leave-note" className={`min-w-40 flex-1 ${fieldLabel}`}>
          Note
          <Input
            id="leave-note"
            maxLength={200}
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
        </Label>
        <Button type="submit" disabled={add.isPending}>
          Add leave
        </Button>
      </form>
      {(add.isError || remove.isError) && <p className="text-13 text-danger-primary">That did not save.</p>}
      {book.isError && <LoadError onRetry={() => void book.refetch()}>Could not load leave.</LoadError>}
      <ul className="flex flex-col gap-1">
        {(book.data?.leave ?? []).map((leave) => (
          <li key={leave.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-13 font-medium">
                <PersonLink sub={leave.user_sub} name={leave.name} />
              </p>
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
