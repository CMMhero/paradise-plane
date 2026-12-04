/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { KeyRound, Pencil, ShieldCheck, Users } from "lucide-react";
import { observer } from "mobx-react";
import useSWR from "swr";
// plane imports
import { API_BASE_URL } from "@plane/constants";
import { Badge } from "@plane/propel/badge";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService } from "@plane/services";
import type { TInternalApp, TInternalAppCreated } from "@plane/types";
import { AlertModalCore, Loader } from "@plane/ui";
// local
import { godmodeStrings, useGodmodeStrings } from "@/app/i18n/godmode";
import { PageWrapper } from "@/components/common/page-wrapper";
import { StateBox } from "@/components/common/paradise";
import { Panel } from "@/components/common/paradise-ui";
import { MenuTabs } from "@/components/common/section-tabs";
import { AccessPanel } from "./access-panel";
import { AppForm } from "./app-form";
import { NO_ACCESS, roleLabel } from "./roles";
import { RolesDialog } from "./roles-dialog";
import { SecretDialog } from "./secret-dialog";

const appsService = new InstanceAppsService();

type TFormState = { app: TInternalApp | null } | null;
// The secret is held only while the dialog is open, in this component state, never in a store or SWR cache.
type TSecretState = { appName: string; secret: string } | null;

const AppsPage = observer(function AppsPage() {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const header = s.settings.tabs.access_apps;
  const { data, error, isLoading, mutate } = useSWR("INSTANCE_APPS", () => appsService.list(), {
    revalidateOnFocus: false,
  });
  const [form, setForm] = useState<TFormState>(null);
  const [secret, setSecret] = useState<TSecretState>(null);
  const [regen, setRegen] = useState<TInternalApp | null>(null);
  const [regenBusy, setRegenBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [rolesFor, setRolesFor] = useState<TInternalApp | null>(null);

  /** "2 Superadmin, 1 No access": overrides per role, in catalogue order. */
  const overrideSummary = (app: TInternalApp): string =>
    [...app.roles.map((r) => r.key), NO_ACCESS]
      .filter((key) => (app.role_counts[key] ?? 0) > 0)
      .map((key) => `${app.role_counts[key]} ${roleLabel(app.roles, key, a.role_none)}`)
      .join(", ");

  const handleSaved = async (app: TInternalApp, created?: TInternalAppCreated) => {
    setForm(null);
    if (created) {
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.created, message: created.name });
      setSecret({ appName: created.name, secret: created.client_secret });
    }
    await mutate();
    if (created) setOpenId(app.id);
  };

  const regenerate = async () => {
    if (!regen) return;
    setRegenBusy(true);
    try {
      const res = await appsService.regenerateSecret(regen.id);
      setSecret({ appName: regen.name, secret: res.client_secret });
      setRegen(null);
    } catch (err) {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: s.common.failed,
        message: (err as { error?: string })?.error ?? a.regen_failed,
      });
    } finally {
      setRegenBusy(false);
    }
  };

  return (
    <PageWrapper
      header={{
        title: header.title,
        description: a.description,
        actions: (
          <Button variant="primary" size="base" onClick={() => setForm({ app: null })}>
            {a.register}
          </Button>
        ),
      }}
    >
      <MenuTabs menu="access" />
      <div className="space-y-4">
        {error ? (
          <StateBox tone="danger">{a.load_failed}</StateBox>
        ) : isLoading ? (
          <Loader className="space-y-3">
            <Loader.Item height="72px" />
            <Loader.Item height="72px" />
          </Loader>
        ) : !data || data.length === 0 ? (
          <StateBox>{a.empty}</StateBox>
        ) : (
          data.map((app) => (
            <div key={app.id} className="space-y-3">
              <Panel
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    <img src={`${API_BASE_URL}${app.logo_url}`} alt="" className="size-5 object-contain" />
                    {app.name}
                    <Badge variant={app.is_active ? "success" : "neutral"} size="sm">
                      {app.is_active ? a.active : a.inactive}
                    </Badge>
                  </span>
                }
                description={
                  <>
                    <span className="font-mono">{app.slug}</span> · {app.base_url} ·{" "}
                    {fill(a.default_everyone, { role: roleLabel(app.roles, app.default_role, a.role_none) })} ·{" "}
                    {fill(a.role_count, { n: app.roles.length })} ·{" "}
                    {app.override_count > 0
                      ? fill(a.override_summary, { n: app.override_count, list: overrideSummary(app) })
                      : fill(a.override_count, { n: 0 })}
                  </>
                }
                actions={
                  <>
                    <Button
                      variant="secondary"
                      size="base"
                      prependIcon={<Users />}
                      onClick={() => setOpenId(openId === app.id ? null : app.id)}
                    >
                      {openId === app.id ? a.hide_people : a.people}
                    </Button>
                    <Button
                      variant="secondary"
                      size="base"
                      prependIcon={<ShieldCheck />}
                      onClick={() => setRolesFor(app)}
                    >
                      {a.roles}
                    </Button>
                    <Button variant="secondary" size="base" prependIcon={<Pencil />} onClick={() => setForm({ app })}>
                      {a.edit}
                    </Button>
                    <Button variant="secondary" size="base" prependIcon={<KeyRound />} onClick={() => setRegen(app)}>
                      {a.regenerate}
                    </Button>
                  </>
                }
              />
              {openId === app.id && <AccessPanel app={app} onChanged={() => void mutate()} />}
            </div>
          ))
        )}
      </div>

      {form && (
        <AppForm
          app={form.app}
          onClose={() => setForm(null)}
          onSaved={(app, created) => void handleSaved(app, created)}
        />
      )}
      {rolesFor && (
        <RolesDialog
          app={rolesFor}
          onClose={() => setRolesFor(null)}
          onSaved={() => {
            setRolesFor(null);
            void mutate();
          }}
        />
      )}
      <SecretDialog appName={secret?.appName ?? ""} secret={secret?.secret ?? null} onClose={() => setSecret(null)} />
      <AlertModalCore
        isOpen={regen !== null}
        variant="danger"
        title={fill(a.regen_title, { name: regen?.name ?? "" })}
        content={fill(a.regen_body, { name: regen?.name ?? "" })}
        isSubmitting={regenBusy}
        primaryButtonText={{ default: a.regen_yes, loading: a.regen_busy }}
        secondaryButtonText={a.cancel}
        handleClose={() => setRegen(null)}
        handleSubmit={() => void regenerate()}
      />
    </PageWrapper>
  );
});

export default AppsPage;

export const meta = () => [{ title: `${godmodeStrings.settings.tabs.access_apps.title} - God Mode` }];
