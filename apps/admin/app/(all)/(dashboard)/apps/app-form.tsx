/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
// plane imports
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService } from "@plane/services";
import type { TInternalApp, TInternalAppCreate, TInternalAppCreated, TInternalAppRole } from "@plane/types";
import { CustomSelect, Input, ToggleSwitch } from "@plane/ui";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { EModalWidth, Field, ParadiseModal } from "@/components/common/paradise-ui";
import { CopyButton } from "./copy-button";
import { roleChoices, roleLabel, STARTER_ROLES } from "./roles";

const appsService = new InstanceAppsService();

const TEXTAREA_CLASS =
  "w-full rounded-md border border-subtle bg-surface-1 px-3 py-2 font-mono text-12 text-primary placeholder:text-placeholder focus:border-accent-strong focus:outline-none";

const toLines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

type TForm = {
  name: string;
  description: string;
  slug: string;
  base_url: string;
  redirect: string;
  logout: string;
  is_active: boolean;
  default_role: TInternalAppRole;
};

const fromApp = (app: TInternalApp | null): TForm => ({
  name: app?.name ?? "",
  description: app?.description ?? "",
  slug: app?.slug ?? "",
  base_url: app?.base_url ?? "",
  redirect: (app?.redirect_uris ?? []).join("\n"),
  logout: (app?.post_logout_redirect_uris ?? []).join("\n"),
  is_active: app?.is_active ?? true,
  default_role: app?.default_role ?? "member",
});

type TProps = {
  /** null = register a new app. */
  app: TInternalApp | null;
  onClose: () => void;
  /** Called after a save. `created` carries the secret on registration only. */
  onSaved: (app: TInternalApp, created?: TInternalAppCreated) => void;
};

/** Create and edit form. Mount it only while open: state starts from `app` each time. */
export function AppForm({ app, onClose, onSaved }: TProps) {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const [form, setForm] = useState<TForm>(() => fromApp(app));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A new app starts with Admin + Member; roles are edited afterwards on the Roles screen.
  const roles = app?.roles ?? STARTER_ROLES;
  const set = <K extends keyof TForm>(key: K, value: TForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): string | null => {
    if (!form.name.trim()) return a.name_required;
    if (!form.slug.trim()) return a.slug_required;
    if (!form.base_url.trim()) return a.url_required;
    if (toLines(form.redirect).length === 0) return a.redirect_required;
    return null;
  };

  const submit = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    const payload: TInternalAppCreate = {
      name: form.name.trim(),
      description: form.description.trim(),
      slug: form.slug.trim(),
      base_url: form.base_url.trim(),
      redirect_uris: toLines(form.redirect),
      post_logout_redirect_uris: toLines(form.logout),
      is_active: form.is_active,
      default_role: form.default_role,
    };
    setBusy(true);
    setError(null);
    try {
      if (app) {
        const updated = await appsService.update(app.id, payload);
        setToast({ type: TOAST_TYPE.SUCCESS, title: a.saved, message: updated.name });
        onSaved(updated);
      } else {
        const created = await appsService.create(payload);
        onSaved(created, created);
      }
    } catch (err) {
      setError((err as { error?: string })?.error ?? a.save_failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ParadiseModal
      isOpen
      onClose={onClose}
      width={EModalWidth.XL}
      title={app ? fill(a.form_edit_title, { name: app.name }) : a.form_create_title}
      footerNote={error ? <span className="text-danger-primary">{error}</span> : undefined}
      footer={
        <>
          <Button variant="secondary" size="base" disabled={busy} onClick={onClose}>
            {a.cancel}
          </Button>
          <Button variant="primary" size="base" loading={busy} onClick={() => void submit()}>
            {app ? a.save : a.create}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.field_name}>
            <Input className="w-full" value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label={a.field_slug} hint={a.slug_hint}>
            <Input className="w-full" value={form.slug} onChange={(e) => set("slug", e.target.value)} />
          </Field>
        </div>
        <Field label={a.field_description} hint={a.description_hint}>
          <Input
            className="w-full"
            maxLength={200}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>
        <Field label={a.field_base_url} hint={a.base_url_hint}>
          <Input
            className="w-full"
            type="url"
            placeholder="https://app.example.com"
            value={form.base_url}
            onChange={(e) => set("base_url", e.target.value)}
          />
        </Field>
        <Field label={a.field_redirect_uris} hint={a.redirect_hint}>
          <textarea
            className={TEXTAREA_CLASS}
            rows={3}
            spellCheck={false}
            value={form.redirect}
            onChange={(e) => set("redirect", e.target.value)}
          />
        </Field>
        <Field label={a.field_logout_uris} hint={a.logout_hint}>
          <textarea
            className={TEXTAREA_CLASS}
            rows={2}
            spellCheck={false}
            value={form.logout}
            onChange={(e) => set("logout", e.target.value)}
          />
        </Field>
        <Field label={a.field_default_role} hint={a.default_role_hint}>
          <CustomSelect
            value={form.default_role}
            label={roleLabel(roles, form.default_role, a.default_none)}
            onChange={(v: TInternalAppRole) => set("default_role", v)}
            buttonClassName="min-w-40"
          >
            {roleChoices({ roles }, a.default_none).map((r) => (
              <CustomSelect.Option key={r.key} value={r.key}>
                {r.label}
              </CustomSelect.Option>
            ))}
          </CustomSelect>
        </Field>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-0.5">
            <span className="block text-12 font-medium text-secondary">{a.field_active}</span>
            <span className="block text-11 text-tertiary">{a.active_hint}</span>
          </div>
          <ToggleSwitch
            value={form.is_active}
            label={a.field_active}
            onChange={() => set("is_active", !form.is_active)}
          />
        </div>
        {app && (
          <Field label={a.field_client_id}>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-card border border-subtle bg-layer-1 px-3 py-2 font-mono text-12 break-all text-primary select-all">
                {app.client_id}
              </code>
              <CopyButton value={app.client_id} />
            </div>
          </Field>
        )}
      </div>
    </ParadiseModal>
  );
}
