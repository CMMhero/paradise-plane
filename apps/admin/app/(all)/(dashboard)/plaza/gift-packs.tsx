/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gift Plaza card packs, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Space's API calls Plaza server-side. The gift ID is made once per form and kept across
 * retries, so a retry after a timeout cannot hand out the packs twice.
 */

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { InstancePlazaPacksService } from "@plane/services";
import type {
  TPlazaPackGift,
  TPlazaPackGiftPreview,
  TPlazaPackKind,
  TPlazaPackLevel,
  TPlazaPackOptions,
  TPlazaPackRecipients,
} from "@plane/types";
// local
import {
  CATEGORY_OPTIONS,
  LEVEL_NAMES,
  PACK_TIERS,
  categoryFromValue,
  errorText,
  packLine,
  tierOf,
  tierOptionLabel,
} from "./pack-tiers";

const service = new InstancePlazaPacksService();
const MAX_COUNT = 50;
const MAX_MESSAGE = 200;
const MAX_MEMBERS = 2000;

const TEXT = {
  off: "Turn Plaza on and save the settings above to gift packs.",
  loading: "Loading the member list from Plaza",
  retry: "Try again",
  who: "Who gets the packs",
  modes: { all: "All active members", org: "By division, department or level", members: "Specific members" },
  divisions: "Divisions",
  departments: "Departments",
  levels: "Levels",
  search: "Search members by name",
  nobody: "No match.",
  tier: "Pack size",
  category: "Category",
  amount: "Packs per member",
  message: "Message (optional)",
  placeholder: "Happy holidays!",
  preview: "Preview",
  previewing: "Counting recipients",
  pick: "Choose at least one recipient first.",
  send: "Send gift",
  confirmSend: "Send",
  cancel: "Cancel",
  sending: "Sending",
  history: "Gift history",
  empty: "No gifts sent yet.",
  historyFailed: "Could not load the history.",
  cols: ["When", "Sent by", "Size", "Category", "Amount", "Audience", "Members", "Packs", "Message"],
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-13 text-secondary">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

const packCategoryLabel = (category: string | null | undefined): string =>
  CATEGORY_OPTIONS.find((c) => c.value === (category ?? ""))?.label ?? category ?? "Mixed";

const toggle = <T,>(list: T[], item: T): T[] =>
  list.includes(item) ? list.filter((i) => i !== item) : [...list, item];

function History({ refreshKey }: { refreshKey: number }) {
  const { data, error } = useSWR(["PLAZA_PACK_GIFTS", refreshKey], () => service.gifts());
  if (error) return <p className="text-13 text-danger-primary">{errorText(error) ?? TEXT.historyFailed}</p>;
  if (!data) return <p className="text-13 text-tertiary">{TEXT.loading}</p>;
  if (data.gifts.length === 0) return <p className="text-13 text-tertiary">{TEXT.empty}</p>;
  return (
    <div className="overflow-x-auto rounded-card border border-subtle">
      <table className="w-full min-w-[800px] text-left text-12">
        <thead className="text-tertiary">
          <tr>
            {TEXT.cols.map((c) => (
              <th key={c} className="px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-subtle">
          {data.gifts.map((g) => (
            <tr key={g.id} className="align-top text-secondary">
              <td className="px-3 py-2 whitespace-nowrap">{new Date(g.created_at).toLocaleString()}</td>
              <td className="px-3 py-2">{g.sent_by.name}</td>
              <td className="px-3 py-2 whitespace-nowrap">
                {tierOf(g.kind).size === "God" ? "God" : `${tierOf(g.kind).size} (${tierOf(g.kind).cards} cards)`}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{packCategoryLabel(g.category)}</td>
              <td className="px-3 py-2 tabular-nums">{g.count}</td>
              <td className="px-3 py-2">{g.audience}</td>
              <td className="px-3 py-2 tabular-nums">{g.recipients}</td>
              <td className="px-3 py-2 tabular-nums">{g.total_packs}</td>
              <td className="px-3 py-2">{g.message ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Form({ options }: { options: TPlazaPackOptions }) {
  const [giftId, setGiftId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<TPlazaPackRecipients["mode"]>("all");
  const [divisionIds, setDivisionIds] = useState<string[]>([]);
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [levels, setLevels] = useState<TPlazaPackLevel[]>([]);
  const [subs, setSubs] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<TPlazaPackKind>("standard");
  const [category, setCategory] = useState("");
  const [count, setCount] = useState(1);
  const [message, setMessage] = useState("");
  const [confirmKey, setConfirmKey] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);

  const recipients: TPlazaPackRecipients | null = useMemo(() => {
    if (mode === "all") return { mode };
    if (mode === "org") {
      return divisionIds.length + departmentIds.length + levels.length > 0
        ? { mode, division_ids: divisionIds, department_ids: departmentIds, levels }
        : null;
    }
    return subs.length > 0 ? { mode, subs } : null;
  }, [mode, divisionIds, departmentIds, levels, subs]);

  const countValid = Number.isInteger(count) && count >= 1 && count <= MAX_COUNT;
  const body: TPlazaPackGift | null =
    recipients && countValid
      ? {
          gift_id: giftId,
          recipients,
          kind,
          count,
          ...(category ? { category } : {}),
          ...(message.trim() ? { message: message.trim() } : {}),
        }
      : null;
  const bodyKey = body ? JSON.stringify(body) : "";

  // Live preview: the key settles 400 ms after the last edit, then SWR asks Plaza.
  const [settledKey, setSettledKey] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSettledKey(bodyKey), 400);
    return () => clearTimeout(timer);
  }, [bodyKey]);
  const settled = bodyKey !== "" && settledKey === bodyKey;
  const { data: preview, error: previewFailure } = useSWR<TPlazaPackGiftPreview>(
    settled ? ["PLAZA_PACK_PREVIEW", settledKey] : null,
    () => service.preview(JSON.parse(settledKey) as TPlazaPackGift),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );
  const previewError = previewFailure ? (errorText(previewFailure) ?? "Could not count the recipients.") : null;
  // The confirm step only holds while the form still matches what was confirmed.
  const confirming = confirmKey !== "" && confirmKey === bodyKey;

  const names = useMemo(() => new Map(options.members.map((m) => [m.sub, m.name])), [options.members]);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return options.members.filter((m) => !subs.includes(m.sub) && m.name.toLowerCase().includes(q)).slice(0, 8);
  }, [query, options.members, subs]);

  const tier = tierOf(kind);
  const packText = packLine(kind, categoryFromValue(category));
  const sendable = body !== null && preview !== undefined && preview.recipients > 0 && !sending;

  const send = async () => {
    if (!body) return;
    setSending(true);
    setSendError(null);
    setResult(null);
    try {
      const r = await service.send(body);
      setResult(
        r.already_sent
          ? `Already sent earlier: ${plural(r.recipients, "member")} received ${plural(r.total_packs, "pack")}.`
          : `Sent ${plural(r.total_packs, "pack")} to ${plural(r.recipients, "member")}.`
      );
      // Fresh form with a fresh gift ID; the ID only survives while a send has not succeeded.
      setGiftId(crypto.randomUUID());
      setMode("all");
      setDivisionIds([]);
      setDepartmentIds([]);
      setLevels([]);
      setSubs([]);
      setQuery("");
      setKind("standard");
      setCategory("");
      setCount(1);
      setMessage("");
      setHistoryKey((k) => k + 1);
    } catch (e) {
      setSendError(errorText(e) ?? "The gift was not sent.");
      // 409: the ID belongs to a different gift, so a new one is safe.
      if ((e as { code?: unknown })?.code === "gift_id_reused") setGiftId(crypto.randomUUID());
    } finally {
      setSending(false);
      setConfirmKey("");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-card border border-subtle p-4">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-13 font-medium text-primary">{TEXT.who}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {(["all", "org", "members"] as const).map((m) => (
              <label key={m} className="flex cursor-pointer items-center gap-2 text-13 text-secondary">
                <input type="radio" name="gift-mode" checked={mode === m} onChange={() => setMode(m)} />
                <span>
                  {TEXT.modes[m]}
                  {m === "all" && ` (${options.active_members})`}
                </span>
              </label>
            ))}
          </div>

          {mode === "org" && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <div className="text-12 font-medium text-tertiary">{TEXT.divisions}</div>
                {options.divisions.map((d) => (
                  <Check
                    key={d.id}
                    label={`${d.emoji ? `${d.emoji} ` : ""}${d.name} (${d.members})`}
                    checked={divisionIds.includes(d.id)}
                    onChange={() => setDivisionIds((l) => toggle(l, d.id))}
                  />
                ))}
              </div>
              <div className="flex max-h-60 flex-col gap-1.5 overflow-y-auto">
                <div className="text-12 font-medium text-tertiary">{TEXT.departments}</div>
                {options.departments.map((d) => (
                  <Check
                    key={d.id}
                    label={`${d.name}${d.division ? ` - ${d.division}` : ""} (${d.members})`}
                    checked={departmentIds.includes(d.id)}
                    onChange={() => setDepartmentIds((l) => toggle(l, d.id))}
                  />
                ))}
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="text-12 font-medium text-tertiary">{TEXT.levels}</div>
                {options.levels.map((l) => (
                  <Check
                    key={l.level}
                    label={`${LEVEL_NAMES[l.level] ?? l.level} (${l.members})`}
                    checked={levels.includes(l.level)}
                    onChange={() => setLevels((x) => toggle(x, l.level))}
                  />
                ))}
              </div>
            </div>
          )}

          {mode === "members" && (
            <div className="flex flex-col gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={TEXT.search}
                aria-label={TEXT.search}
                className="w-full max-w-sm rounded-md border border-subtle bg-surface-1 px-3 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none max-sm:text-16"
              />
              {query.trim() && (
                <ul className="flex max-w-sm flex-col rounded-md border border-subtle">
                  {found.length === 0 && <li className="px-3 py-1.5 text-13 text-tertiary">{TEXT.nobody}</li>}
                  {found.map((m) => (
                    <li key={m.sub}>
                      <button
                        type="button"
                        disabled={subs.length >= MAX_MEMBERS}
                        onClick={() => {
                          setSubs((l) => [...l, m.sub]);
                          setQuery("");
                        }}
                        className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-13 text-primary hover:bg-layer-1"
                      >
                        <span>{m.name}</span>
                        {m.division && <span className="text-11 text-tertiary">{m.division}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-1.5">
                {subs.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1 rounded-full border border-subtle px-2 py-0.5 text-12 text-secondary"
                  >
                    {names.get(sub) ?? sub}
                    <button
                      type="button"
                      aria-label={`Remove ${names.get(sub) ?? sub}`}
                      onClick={() => setSubs((l) => l.filter((s) => s !== sub))}
                      className="text-tertiary hover:text-primary"
                    >
                      x
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </fieldset>

        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <label className="flex flex-col gap-1.5 text-13 font-medium text-primary">
            {TEXT.tier}
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as TPlazaPackKind)}
              className="font-normal rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none"
            >
              {PACK_TIERS.map((t) => (
                <option key={t.kind} value={t.kind}>
                  {tierOptionLabel(t)} ({t.rank})
                </option>
              ))}
            </select>
            <span className="font-normal text-11 text-tertiary">
              {tier.cards} cards. {tier.hint}.
            </span>
          </label>
          <label className="flex flex-col gap-1.5 text-13 font-medium text-primary">
            {TEXT.category}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="font-normal rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <span className="font-normal text-11 text-tertiary">{packText}.</span>
          </label>
          <label className="flex flex-col gap-1.5 text-13 font-medium text-primary">
            {TEXT.amount}
            <input
              type="number"
              min={1}
              max={MAX_COUNT}
              step={1}
              value={Number.isNaN(count) ? "" : count}
              onChange={(e) => setCount(e.target.valueAsNumber)}
              className="font-normal rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none max-sm:text-16"
            />
            <span className="font-normal text-11 text-tertiary">1 to {MAX_COUNT}.</span>
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-13 font-medium text-primary">
          {TEXT.message}
          <input
            type="text"
            value={message}
            maxLength={MAX_MESSAGE}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={TEXT.placeholder}
            className="font-normal rounded-md border border-subtle bg-surface-1 px-3 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none max-sm:text-16"
          />
        </label>

        <div className="rounded-md bg-layer-1 px-3 py-2 text-13 text-secondary" aria-live="polite">
          <div className="text-12 font-medium text-tertiary">{TEXT.preview}</div>
          {!recipients && <p>{TEXT.pick}</p>}
          {recipients && !countValid && <p>Packs per member must be 1 to {MAX_COUNT}.</p>}
          {body && !preview && !previewError && <p>{TEXT.previewing}</p>}
          {previewError && <p className="text-danger-primary">{previewError}</p>}
          {preview && (
            <>
              <p>
                {plural(preview.recipients, "member")} will get {plural(preview.total_packs, "pack")} in total
                {preview.skipped > 0 && ` (${preview.skipped} skipped)`}.
              </p>
              {preview.sample.length > 0 && (
                <p className="text-12 text-tertiary">
                  {preview.sample
                    .slice(0, 5)
                    .map((p) => p.name)
                    .join(", ")}
                  {preview.recipients > 5 && ", and more"}
                </p>
              )}
            </>
          )}
        </div>

        {confirming && preview ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-accent-strong px-3 py-2">
            <span className="text-13 font-medium text-primary">
              Send {plural(count, "pack")} ({packText}) to {plural(preview.recipients, "member")}?
            </span>
            <Button variant="primary" size="sm" onClick={() => void send()} loading={sending} disabled={sending}>
              {sending ? TEXT.sending : TEXT.confirmSend}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmKey("")} disabled={sending}>
              {TEXT.cancel}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" onClick={() => setConfirmKey(bodyKey)} disabled={!sendable}>
              {TEXT.send}
            </Button>
            {result && <output className="text-13 text-secondary">{result}</output>}
          </div>
        )}
        {sendError && (
          <p className="text-13 text-danger-primary" role="alert">
            {sendError}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-13 font-medium text-primary">{TEXT.history}</h4>
        <History refreshKey={historyKey} />
      </div>
    </div>
  );
}

export function GiftPacks({ enabled }: { enabled: boolean }) {
  const { data, error, isLoading, mutate } = useSWR<TPlazaPackOptions>(enabled ? "PLAZA_PACK_OPTIONS" : null, () =>
    service.options()
  );
  if (!enabled) return <p className="text-13 text-tertiary">{TEXT.off}</p>;
  if (isLoading) return <p className="text-13 text-tertiary">{TEXT.loading}</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-13 text-danger-primary" role="alert">
          {errorText(error) ?? "Could not load the member list."}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void mutate()}>
          {TEXT.retry}
        </Button>
      </div>
    );
  }
  return <Form options={data} />;
}
