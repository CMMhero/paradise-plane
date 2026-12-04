/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { FileUp } from "lucide-react";
import useSWR from "swr";
// plane imports
import { Badge } from "@plane/propel/badge";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService, InstanceMemberService } from "@plane/services";
import type { TInternalApp, TInternalAppAccess, TInternalAppRole, TInternalAppRoleDef } from "@plane/types";
import { AlertModalCore, CustomSelect, Input, Loader } from "@plane/ui";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { useDebounced } from "@/components/common/data-view";
import { Panel, PersonCell } from "@/components/common/paradise-ui";
import { StateBox } from "@/components/common/paradise";
import { ImportDialog } from "./import-dialog";
import { NO_ACCESS, roleChoices, roleLabel } from "./roles";

const appsService = new InstanceAppsService();
const memberService = new InstanceMemberService();

const errorMessage = (err: unknown, fallback: string) => (err as { error?: string })?.error ?? fallback;

type TPerson = { id: string; name: string; email: string };
type TConfirm = TPerson | null;

const toPerson = (row: TInternalAppAccess): TPerson => ({
  id: row.user.id,
  name: row.user.display_name || row.user.full_name || row.user.email,
  email: row.user.email,
});

/** Role picker plus the buttons that change something for one person. */
function RoleActions({
  roles,
  effective,
  hasOverride,
  busy,
  onSet,
  onRemove,
  onReset,
}: {
  /** The app's own roles. "No access" goes through `onRemove`, which asks first. */
  roles: TInternalAppRoleDef[];
  effective: TInternalAppRole;
  hasOverride: boolean;
  busy: boolean;
  onSet: (role: TInternalAppRole) => void;
  onRemove: () => void;
  onReset: () => void;
}) {
  const { s } = useGodmodeStrings();
  const a = s.apps;
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <CustomSelect
        value={effective}
        label={effective === NO_ACCESS ? a.set_role : roleLabel(roles, effective, a.role_none)}
        onChange={(v: TInternalAppRole) => v !== effective && onSet(v)}
        disabled={busy}
        buttonClassName="min-w-32"
        placement="bottom-end"
      >
        {roles.map((r) => (
          <CustomSelect.Option key={r.key} value={r.key}>
            {r.label}
          </CustomSelect.Option>
        ))}
      </CustomSelect>
      {effective !== NO_ACCESS && (
        <Button variant="error-outline" size="sm" disabled={busy} onClick={onRemove}>
          {a.remove}
        </Button>
      )}
      {hasOverride && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={onReset}>
          {a.reset}
        </Button>
      )}
    </div>
  );
}

/** Default role plus the per-person overrides of one app. Everyone else just has the default. */
export function AccessPanel({ app, onChanged }: { app: TInternalApp; onChanged: () => void }) {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const key = ["INSTANCE_APP_ACCESS", app.id];
  const { data, error, isLoading, mutate } = useSWR(key, () => appsService.listAccess(app.id), {
    revalidateOnFocus: false,
  });
  const [confirm, setConfirm] = useState<TConfirm>(null);
  const [busy, setBusy] = useState(false);
  const [defaultBusy, setDefaultBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  const rows = data ?? [];
  const byUser = new Map(rows.map((r) => [r.user.id, r]));
  const labelOf = (role: TInternalAppRole) => roleLabel(app.roles, role, a.role_none);
  // Catalogue order, then keys no longer in the catalogue (they grant nothing), then no access.
  const known = new Set([...app.roles.map((r) => r.key), NO_ACCESS]);
  const sections = [
    ...app.roles.map((r) => r.key),
    ...new Set(rows.map((r) => r.role).filter((k) => !known.has(k))),
    NO_ACCESS,
  ];

  const refresh = async () => {
    await mutate();
    onChanged();
  };

  const saveDefault = async (role: TInternalAppRole) => {
    if (role === app.default_role) return;
    setDefaultBusy(true);
    try {
      await appsService.update(app.id, { default_role: role });
      await refresh();
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.default_saved, message: app.name });
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: s.common.failed, message: errorMessage(err, a.default_failed) });
    } finally {
      setDefaultBusy(false);
    }
  };

  /** Upsert: creates the override or changes its role. */
  const setRole = async (person: TPerson, role: TInternalAppRole) => {
    setBusy(true);
    try {
      await appsService.addAccess(app.id, { user_id: person.id, role });
      await refresh();
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.role_changed, message: person.name });
      setConfirm(null);
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: s.common.failed, message: errorMessage(err, a.role_failed) });
    } finally {
      setBusy(false);
    }
  };

  const reset = async (person: TPerson) => {
    const row = byUser.get(person.id);
    if (!row) return;
    setBusy(true);
    try {
      await appsService.removeAccess(app.id, row.id);
      await refresh();
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.reset_done, message: person.name });
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: s.common.failed, message: errorMessage(err, a.reset_failed) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={fill(a.access_title, { name: app.name })}
      description={a.access_hint}
      flush
      actions={
        <Button variant="secondary" size="base" prependIcon={<FileUp />} onClick={() => setImporting(true)}>
          {a.import_open}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle p-4">
        <span className="text-12 font-medium text-secondary">{a.default_label}</span>
        <CustomSelect
          value={app.default_role}
          label={labelOf(app.default_role)}
          onChange={(v: TInternalAppRole) => void saveDefault(v)}
          disabled={defaultBusy}
          buttonClassName="min-w-40"
        >
          {roleChoices(app, a.default_none).map((r) => (
            <CustomSelect.Option key={r.key} value={r.key}>
              {r.label}
            </CustomSelect.Option>
          ))}
        </CustomSelect>
      </div>
      <div className="border-b border-subtle p-4">
        <FindMember
          roles={app.roles}
          defaultRole={app.default_role}
          byUser={byUser}
          busy={busy}
          onSet={(p, role) => void setRole(p, role)}
          onRemove={setConfirm}
          onReset={(p) => void reset(p)}
        />
      </div>
      <div className="border-b border-subtle px-4 py-2 text-12 font-medium text-secondary">{a.overrides_title}</div>
      {error ? (
        <div className="p-4">
          <StateBox tone="danger">{a.access_load_failed}</StateBox>
        </div>
      ) : isLoading ? (
        <div className="space-y-2 p-4">
          <Loader.Item height="36px" />
          <Loader.Item height="36px" />
        </div>
      ) : rows.length === 0 ? (
        <div className="p-4">
          <StateBox>
            {app.default_role === NO_ACCESS
              ? a.access_empty_none
              : fill(a.access_empty_role, { role: labelOf(app.default_role) })}
          </StateBox>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-13">
            <thead>
              <tr className="border-b border-subtle text-left text-11 text-tertiary">
                <th className="px-4 py-2 font-medium">{a.col_person}</th>
                <th className="px-4 py-2 font-medium">{a.col_department}</th>
                <th className="px-4 py-2 font-medium">{a.col_role}</th>
                <th className="px-4 py-2 text-right font-medium">{a.col_actions}</th>
              </tr>
            </thead>
            {sections.map((role) => {
              const group = rows.filter((r) => r.role === role);
              if (group.length === 0) return null;
              return (
                <tbody key={role}>
                  <tr className="border-b border-subtle bg-layer-1">
                    <th colSpan={4} className="px-4 py-1.5 text-left text-11 font-medium text-tertiary">
                      {role === NO_ACCESS ? a.section_none : labelOf(role)} ({group.length})
                    </th>
                  </tr>
                  {group.map((row) => {
                    const person = toPerson(row);
                    return (
                      <tr key={row.id} className="border-b border-subtle last:border-b-0">
                        <td className="px-4 py-2">
                          <PersonCell
                            userId={row.user.id}
                            name={row.user.display_name || row.user.full_name}
                            email={row.user.email}
                            muted={!row.user.is_active}
                            badges={
                              !row.user.is_active ? (
                                <Badge variant="danger" size="sm">
                                  {a.deactivated}
                                </Badge>
                              ) : undefined
                            }
                          />
                        </td>
                        <td className="px-4 py-2 text-secondary">{row.user.department || a.no_department}</td>
                        <td className="px-4 py-2">{labelOf(row.role)}</td>
                        <td className="px-4 py-2">
                          <RoleActions
                            roles={app.roles}
                            effective={row.role}
                            hasOverride
                            busy={busy}
                            onSet={(r) => void setRole(person, r)}
                            onRemove={() => setConfirm(person)}
                            onReset={() => void reset(person)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
      <AlertModalCore
        isOpen={confirm !== null}
        variant="danger"
        title={fill(a.remove_title, { name: confirm?.name ?? "" })}
        content={fill(a.remove_body, { app: app.name })}
        isSubmitting={busy}
        primaryButtonText={{ default: a.remove_yes, loading: a.remove_busy }}
        secondaryButtonText={a.cancel}
        handleClose={() => setConfirm(null)}
        handleSubmit={() => confirm && void setRole(confirm, NO_ACCESS)}
      />
      {importing && <ImportDialog app={app} onClose={() => setImporting(false)} onApplied={() => void refresh()} />}
    </Panel>
  );
}

/** Debounced Space member search. Each result shows the effective role and the actions that apply. */
function FindMember({
  roles,
  defaultRole,
  byUser,
  busy,
  onSet,
  onRemove,
  onReset,
}: {
  roles: TInternalAppRoleDef[];
  defaultRole: TInternalAppRole;
  byUser: Map<string, TInternalAppAccess>;
  busy: boolean;
  onSet: (person: TPerson, role: TInternalAppRole) => void;
  onRemove: (person: TPerson) => void;
  onReset: (person: TPerson) => void;
}) {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const [text, setText] = useState("");
  const query = useDebounced(text.trim());

  const { data, isLoading } = useSWR(
    query ? ["INSTANCE_APP_MEMBER_SEARCH", query] : null,
    () => memberService.list({ search: query, per_page: 20, sort: "name" }),
    { revalidateOnFocus: false }
  );

  return (
    <div className="space-y-2">
      <span className="block text-12 font-medium text-secondary">{a.search_title}</span>
      <Input
        className="w-full"
        placeholder={a.add_search}
        aria-label={a.search_title}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {query ? (
        <div className="max-h-72 overflow-y-auto rounded-card border border-subtle">
          {isLoading ? (
            <div className="p-3">
              <Loader.Item height="28px" />
            </div>
          ) : !data || data.results.length === 0 ? (
            <p className="p-3 text-12 text-tertiary">{a.add_no_results}</p>
          ) : (
            data.results.map((m) => {
              const person: TPerson = { id: m.id, name: m.display_name || m.email, email: m.email };
              const override = byUser.get(m.id);
              const effective: TInternalAppRole = override ? override.role : defaultRole;
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-3 py-1.5 last:border-b-0"
                >
                  <PersonCell name={m.display_name} email={m.email} size="sm" muted={!m.is_active} />
                  {m.is_active ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-11 text-tertiary">
                        {fill(a.effective, { role: roleLabel(roles, effective, a.role_none) })} ·{" "}
                        {override ? a.effective_override : a.effective_default}
                      </span>
                      <RoleActions
                        roles={roles}
                        effective={effective}
                        hasOverride={!!override}
                        busy={busy}
                        onSet={(r) => onSet(person, r)}
                        onRemove={() => onRemove(person)}
                        onReset={() => onReset(person)}
                      />
                    </div>
                  ) : (
                    <Badge variant="danger" size="sm">
                      {a.deactivated_no_access}
                    </Badge>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <p className="text-11 text-tertiary">{a.add_pick}</p>
      )}
    </div>
  );
}
