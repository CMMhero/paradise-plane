/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { Upload } from "lucide-react";
// plane imports
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService } from "@plane/services";
import type { TInternalApp, TInternalAppRoleImportReport } from "@plane/types";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { StateBox } from "@/components/common/paradise";
import { EModalWidth, Field, ParadiseModal } from "@/components/common/paradise-ui";

const appsService = new InstanceAppsService();

const TEXTAREA_CLASS =
  "w-full rounded-md border border-subtle bg-surface-1 px-3 py-2 font-mono text-12 text-primary placeholder:text-placeholder focus:border-accent-strong focus:outline-none";

const errorMessage = (err: unknown, fallback: string) => (err as { error?: string })?.error ?? fallback;

function Stat({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "danger" }) {
  return (
    <div className="rounded-card border border-subtle bg-layer-1 px-3 py-2">
      <div
        className={
          tone === "danger" && value > 0
            ? "text-16 font-semibold text-danger-primary"
            : "text-16 font-semibold text-primary"
        }
      >
        {value}
      </div>
      <div className="text-11 text-tertiary">{label}</div>
    </div>
  );
}

function Problems({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="block text-12 font-medium text-secondary">{title}</span>
      <div className="max-h-32 overflow-y-auto rounded-card border border-subtle px-3 py-2 font-mono text-12 text-secondary">
        {children}
      </div>
    </div>
  );
}

/** CSV `email,role` import for one app: pick or paste, preview, then apply. Mount it only while open. */
export function ImportDialog({
  app,
  onClose,
  onApplied,
}: {
  app: TInternalApp;
  onClose: () => void;
  onApplied: () => void;
}) {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<TInternalAppRoleImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setText(await file.text());
    setPreview(null);
  };

  const run = async (apply: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const report = await appsService.importRoles(app.id, { csv: text, apply });
      if (apply) {
        setToast({
          type: TOAST_TYPE.SUCCESS,
          title: a.import_done,
          message: fill(a.import_done_body, { set: report.set, unchanged: report.unchanged }),
        });
        onApplied();
        onClose();
      } else {
        setPreview(report);
      }
    } catch (err) {
      setError(errorMessage(err, a.import_failed));
    } finally {
      setBusy(false);
    }
  };

  const keys = [...app.roles.map((r) => r.key), "none"].join(", ");

  return (
    <ParadiseModal
      isOpen
      onClose={onClose}
      width={EModalWidth.XXL}
      title={fill(a.import_title, { name: app.name })}
      subtitle={fill(a.import_subtitle, { keys })}
      footerNote={error ? <span className="text-danger-primary">{error}</span> : undefined}
      footer={
        preview ? (
          <>
            <Button variant="secondary" size="base" disabled={busy} onClick={() => setPreview(null)}>
              {a.import_back}
            </Button>
            <Button
              variant="primary"
              size="base"
              loading={busy}
              disabled={preview.set === 0}
              onClick={() => void run(true)}
            >
              {fill(a.import_apply, { n: preview.set })}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" size="base" disabled={busy} onClick={onClose}>
              {a.cancel}
            </Button>
            <Button
              variant="primary"
              size="base"
              loading={busy}
              disabled={!text.trim()}
              onClick={() => void run(false)}
            >
              {a.import_preview}
            </Button>
          </>
        )
      }
    >
      {preview ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={a.import_set} value={preview.set} />
            <Stat label={a.import_unchanged} value={preview.unchanged} />
            <Stat label={a.import_unknown_emails} value={preview.unknown_emails.length} tone="danger" />
            <Stat label={a.import_unknown_roles} value={preview.unknown_roles.length} tone="danger" />
          </div>
          {preview.changes.length === 0 ? (
            <StateBox>{a.import_nothing}</StateBox>
          ) : (
            <div className="max-h-72 overflow-auto rounded-card border border-subtle">
              <table className="w-full text-13">
                <thead>
                  <tr className="border-b border-subtle text-left text-11 text-tertiary">
                    <th className="px-3 py-2 font-medium">{a.col_person}</th>
                    <th className="px-3 py-2 font-medium">{a.import_col_from}</th>
                    <th className="px-3 py-2 font-medium">{a.import_col_to}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.changes.map((c) => (
                    <tr key={c.user_id} className="border-b border-subtle last:border-b-0">
                      <td className="px-3 py-1.5">
                        <span className="block text-primary">{c.name}</span>
                        <span className="block text-11 text-tertiary">{c.email}</span>
                      </td>
                      <td className="px-3 py-1.5 text-secondary">
                        {c.from === null ? fill(a.import_from_default, { role: c.from_label }) : c.from_label}
                      </td>
                      <td className="px-3 py-1.5 font-medium text-primary">{c.to_label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.unknown_emails.length > 0 && (
            <Problems title={fill(a.import_unknown_emails_title, { n: preview.unknown_emails.length })}>
              {preview.unknown_emails.map((email) => (
                <div key={email}>{email}</div>
              ))}
            </Problems>
          )}
          {preview.unknown_roles.length > 0 && (
            <Problems title={fill(a.import_unknown_roles_title, { n: preview.unknown_roles.length })}>
              {preview.unknown_roles.map((r) => (
                <div key={`${r.line}-${r.email}`}>
                  {fill(a.import_line, { line: r.line })}: {r.email} → "{r.role}"
                </div>
              ))}
            </Problems>
          )}
          {preview.duplicates.length > 0 && (
            <Problems title={fill(a.import_duplicates_title, { n: preview.duplicates.length })}>
              {preview.duplicates.map((email) => (
                <div key={email}>{email}</div>
              ))}
            </Problems>
          )}
          {preview.invalid_lines.length > 0 && (
            <Problems title={fill(a.import_invalid_title, { n: preview.invalid_lines.length })}>
              {preview.invalid_lines.join(", ")}
            </Problems>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Field label={a.import_file} hint={fileName ?? a.import_file_hint}>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-subtle bg-surface-1 px-3 py-1.5 text-13 text-secondary hover:bg-layer-1-hover">
              <Upload className="size-4" />
              {a.import_choose}
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                className="sr-only"
                onChange={(e) => void pickFile(e.target.files?.[0])}
              />
            </label>
          </Field>
          <Field label={a.import_paste} hint={a.import_format_hint}>
            <textarea
              className={TEXTAREA_CLASS}
              rows={8}
              spellCheck={false}
              placeholder={"email,role\nbudi@paradiseperkasa.com,admin"}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFileName(null);
              }}
            />
          </Field>
        </div>
      )}
    </ParadiseModal>
  );
}
