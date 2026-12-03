/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import useSWR from "swr";
// plane imports
import { Badge } from "@plane/propel/badge";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService, InstanceMemberService } from "@plane/services";
import type { TInternalApp, TInternalAppAccess, TInternalAppDefaultRole, TInternalAppRole } from "@plane/types";
import { AlertModalCore, CustomSelect, Input, Loader } from "@plane/ui";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { useDebounced } from "@/components/common/data-view";
import { Panel, PersonCell } from "@/components/common/paradise-ui";
import { StateBox } from "@/components/common/paradise";

const appsService = new InstanceAppsService();
const memberService = new InstanceMemberService();

const errorMessage = (err: unknown, fallback: string) => (err as { error?: string })?.error ?? fallback;

const SECTIONS: TInternalAppRole[] = ["admin", "none", "member"];

type TPerson = { id: string; name: string; email: string };
type TConfirm = TPerson | null;

const toPerson = (row: TInternalAppAccess): TPerson => ({
  id: row.user.id,
  name: row.user.display_name || row.user.full_name || row.user.email,
  email: row.user.email,
});

/** Buttons for one person. Shows only the actions that change something. */
function RoleActions({
  effective,
  hasOverride,
  allowMember,
  busy,
  onSet,
  onRemove,
  onReset,
}: {
  effective: TInternalAppRole;
  hasOverride: boolean;
  /** List rows offer an explicit "Make member"; search results do not. */
  allowMember: boolean;
  busy: boolean;
  onSet: (role: TInternalAppRole) => void;
  onRemove: () => void;
  onReset: () => void;
}) {
  const { s } = useGodmodeStrings();
  const a = s.apps;
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {effective !== "admin" && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onSet("admin")}>
          {a.make_admin}
        </Button>
      )}
      {allowMember && (!hasOverride || effective !== "member") && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onSet("member")}>
          {a.make_member}
        </Button>
      )}
      {effective !== "none" && (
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

  const rows = data ?? [];
  const byUser = new Map(rows.map((r) => [r.user.id, r]));
  const roleLabel: Record<TInternalAppRole, string> = { admin: a.role_admin, member: a.role_member, none: a.role_none };
  const sectionLabel: Record<TInternalAppRole, string> = {
    admin: a.section_admin,
    none: a.section_none,
    member: a.section_member,
  };

  const refresh = async () => {
    await mutate();
    onChanged();
  };

  const saveDefault = async (role: TInternalAppDefaultRole) => {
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
    <Panel title={fill(a.access_title, { name: app.name })} description={a.access_hint} flush>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle p-4">
        <span className="text-12 font-medium text-secondary">{a.default_label}</span>
        <CustomSelect
          value={app.default_role}
          label={app.default_role === "member" ? a.default_member : a.default_none}
          onChange={(v: TInternalAppDefaultRole) => void saveDefault(v)}
          disabled={defaultBusy}
          buttonClassName="min-w-40"
        >
          <CustomSelect.Option value="member">{a.default_member}</CustomSelect.Option>
          <CustomSelect.Option value="none">{a.default_none}</CustomSelect.Option>
        </CustomSelect>
      </div>
      <div className="border-b border-subtle p-4">
        <FindMember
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
          <StateBox>{app.default_role === "member" ? a.access_empty_member : a.access_empty_none}</StateBox>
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
            {SECTIONS.map((role) => {
              const group = rows.filter((r) => r.role === role);
              if (group.length === 0) return null;
              return (
                <tbody key={role}>
                  <tr className="border-b border-subtle bg-layer-1">
                    <th colSpan={4} className="px-4 py-1.5 text-left text-11 font-medium text-tertiary">
                      {sectionLabel[role]} ({group.length})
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
                        <td className="px-4 py-2">{roleLabel[row.role]}</td>
                        <td className="px-4 py-2">
                          <RoleActions
                            effective={row.role}
                            hasOverride
                            allowMember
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
        handleSubmit={() => confirm && void setRole(confirm, "none")}
      />
    </Panel>
  );
}

/** Debounced Space member search. Each result shows the effective role and the actions that apply. */
function FindMember({
  defaultRole,
  byUser,
  busy,
  onSet,
  onRemove,
  onReset,
}: {
  defaultRole: TInternalAppDefaultRole;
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

  const roleLabel: Record<TInternalAppRole, string> = { admin: a.role_admin, member: a.role_member, none: a.role_none };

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
                        {fill(a.effective, { role: roleLabel[effective] })} ·{" "}
                        {override ? a.effective_override : a.effective_default}
                      </span>
                      <RoleActions
                        effective={effective}
                        hasOverride={!!override}
                        allowMember={false}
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
