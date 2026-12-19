/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Kata Pipa answers, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * The answer list is a spoiler, so Plaza has no screen for it. Space's API fetches and saves it
 * server-side with a short-lived Plaza admin token; this browser never talks to Plaza here.
 */

import { useState } from "react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { InstanceKataPipaService } from "@plane/services";
import type { TKataPipaAnswers } from "@plane/types";
// hooks
import { useGodmodeStrings } from "@/app/i18n/godmode";

const service = new InstanceKataPipaService();
const MIN_WORDS = 30;

const errorText = (e: unknown): string | null =>
  typeof (e as { error?: unknown })?.error === "string" ? (e as { error: string }).error : null;

/** Distinct five-letter words in the textarea, upper case, the way the server counts them. */
function wordsIn(text: string): { words: string[]; invalid: number } {
  const all = text.split(/[\s,]+/).filter(Boolean);
  const words = [...new Set(all.map((w) => w.toUpperCase()).filter((w) => /^[A-Z]{5}$/.test(w)))];
  return { words, invalid: all.filter((w) => !/^[A-Za-z]{5}$/.test(w)).length };
}

function Editor() {
  const { s } = useGodmodeStrings();
  const t = s.settings.plaza.answers;
  const { data, error, isLoading, mutate } = useSWR<TKataPipaAnswers>("PLAZA_KATA_PIPA_ANSWERS", () =>
    service.answers()
  );
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <p className="text-13 text-tertiary">{t.loading}</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-13 text-danger-primary" role="alert">
          {errorText(error) ?? t.not_saved}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void mutate()}>
          {t.retry}
        </Button>
      </div>
    );
  }

  const text = draft ?? data.words.join(" ");
  const { words, invalid } = wordsIn(text);
  const ready = draft !== null && invalid === 0 && words.length >= MIN_WORDS;

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await mutate(await service.replace(words), { revalidate: false });
      setDraft(null);
      setMessage(t.saved);
    } catch (e) {
      setMessage(errorText(e) ?? t.not_saved);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-12 text-tertiary">
        {t.note} {!data.custom && t.built_in}
      </p>
      <label className="sr-only" htmlFor="kata-pipa-answers">
        {t.label}
      </label>
      <textarea
        id="kata-pipa-answers"
        value={text}
        onChange={(e) => {
          setDraft(e.target.value);
          setMessage(null);
        }}
        rows={8}
        spellCheck={false}
        autoCapitalize="characters"
        className="w-full rounded-md border border-subtle bg-surface-1 px-3 py-2 font-mono text-12 text-primary uppercase focus:border-accent-strong focus:outline-none max-sm:text-16"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="sm" onClick={() => void save()} loading={saving} disabled={!ready || saving}>
          {t.save(words.length)}
        </Button>
        <span className="text-13 text-secondary tabular-nums">{t.count(words.length)}</span>
        <output className="text-13 text-secondary">
          {draft !== null && (invalid > 0 || words.length < MIN_WORDS) ? t.too_few : message}
        </output>
      </div>
    </div>
  );
}

/** Closed until asked for, so opening the Plaza page shows no spoilers. */
export function KataPipaAnswers({ enabled }: { enabled: boolean }) {
  const { s } = useGodmodeStrings();
  const t = s.settings.plaza.answers;
  const [open, setOpen] = useState(false);

  if (!enabled) return <p className="text-13 text-tertiary">{t.off}</p>;
  return (
    <div className="flex flex-col gap-3 rounded-card border border-subtle p-4">
      <div>
        <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? t.hide : t.show}
        </Button>
      </div>
      {open && <Editor />}
    </div>
  );
}
