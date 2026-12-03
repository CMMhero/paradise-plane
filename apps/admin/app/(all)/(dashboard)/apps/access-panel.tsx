/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import useSWR from "swr";
// plane imports
import { Badge } from "@plane/propel/badge";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService, InstanceMemberService } from "@plane/services";
import type { TInstanceMember } from "@plane/services";
import type { TInternalApp, TInternalAppAccess, TInternalAppRole } from "@plane/types";
import { AlertModalCore, CustomSelect, Input, Loader } from "@plane/ui";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { useDebounced } from "@/components/common/data-view";
import { Panel, IconAction, PersonCell } from "@/components/common/paradise-ui";
import { StateBox } from "@/components/common/paradise";

const appsService = new InstanceAppsService();
const memberService = new InstanceMemberService();

const ROLES: TInternalAppRole[] = ["admin", "member"];

const errorMessage = (err: unknown, fallback: string) => (err as { error?: string })?.error ?? fallback;

/** People with a role in one app, plus the picker that adds more. No row = no access. */
export function AccessPanel({ app, onCountChange }: { app: TInternalApp; onCountChange: (n: number) => void }) {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const key = ["INSTANCE_APP_ACCESS", app.id];
  const { data, error, isLoading, mutate } = useSWR(key, () => appsService.listAccess(app.id), {
    revalidateOnFocus: false,
  });
  const [removing, setRemoving] = useState<TInternalAppAccess | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const rows = data ?? [];
  useEffect(() => {
    if (data) onCountChange(data.length);
  }, [data, onCountChange]);

  const roleLabel: Record<TInternalAppRole, string> = { admin: a.role_admin, member: a.role_member };

  const changeRole = async (row: TInternalAppAccess, role: TInternalAppRole) => {
    if (role === row.role) return;
    setBusyId(row.id);
    try {
      await appsService.updateAccess(app.id, row.id, role);
      await mutate();
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.role_changed, message: row.user.display_name || row.user.email });
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: s.common.failed, message: errorMessage(err, a.role_failed) });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      await appsService.removeAccess(app.id, removing.id);
      await mutate();
      setToast({
        type: TOAST_TYPE.SUCCESS,
        title: a.removed,
        message: removing.user.display_name || removing.user.email,
      });
      setRemoving(null);
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: s.common.failed, message: errorMessage(err, a.remove_failed) });
    } finally {
      setRemoveBusy(false);
    }
  };

  const removingName = removing ? removing.user.display_name || removing.user.email : "";

  return (
    <Panel title={fill(a.access_title, { name: app.name })} description={a.access_hint} flush>
      <div className="border-b border-subtle p-4">
        <AddPerson
          appId={app.id}
          existing={new Set(rows.map((r) => r.user.id))}
          onAdded={async () => {
            await mutate();
          }}
        />
      </div>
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
          <StateBox>{a.access_empty}</StateBox>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-13">
            <thead>
              <tr className="border-b border-subtle text-left text-11 text-tertiary">
                <th className="px-4 py-2 font-medium">{a.col_person}</th>
                <th className="px-4 py-2 font-medium">{a.col_department}</th>
                <th className="px-4 py-2 font-medium">{a.col_role}</th>
                <th className="w-12 px-4 py-2">
                  <span className="sr-only">{a.remove}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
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
                  <td className="px-4 py-2">
                    <CustomSelect
                      value={row.role}
                      label={roleLabel[row.role]}
                      onChange={(v: TInternalAppRole) => void changeRole(row, v)}
                      disabled={busyId === row.id}
                      buttonClassName="min-w-28"
                    >
                      {ROLES.map((r) => (
                        <CustomSelect.Option key={r} value={r}>
                          {roleLabel[r]}
                        </CustomSelect.Option>
                      ))}
                    </CustomSelect>
                  </td>
                  <td className="px-4 py-2">
                    <IconAction
                      label={a.remove}
                      icon={Trash2}
                      variant="error-outline"
                      onClick={() => setRemoving(row)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AlertModalCore
        isOpen={removing !== null}
        variant="danger"
        title={fill(a.remove_title, { name: removingName })}
        content={fill(a.remove_body, { app: app.name })}
        isSubmitting={removeBusy}
        primaryButtonText={{ default: a.remove_yes, loading: a.remove_busy }}
        secondaryButtonText={a.cancel}
        handleClose={() => setRemoving(null)}
        handleSubmit={() => void remove()}
      />
    </Panel>
  );
}

/** Debounced member search, pick one, choose a role, give access. */
function AddPerson({
  appId,
  existing,
  onAdded,
}: {
  appId: string;
  existing: Set<string>;
  onAdded: () => Promise<void>;
}) {
  const { s } = useGodmodeStrings();
  const a = s.apps;
  const [text, setText] = useState("");
  const query = useDebounced(text.trim());
  const [picked, setPicked] = useState<TInstanceMember | null>(null);
  const [role, setRole] = useState<TInternalAppRole>("member");
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useSWR(
    query ? ["INSTANCE_APP_MEMBER_SEARCH", query] : null,
    () => memberService.list({ search: query, per_page: 20, sort: "name" }),
    { revalidateOnFocus: false }
  );

  const roleLabel: Record<TInternalAppRole, string> = { admin: a.role_admin, member: a.role_member };

  const add = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      await appsService.addAccess(appId, { user_id: picked.id, role });
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.added, message: picked.display_name || picked.email });
      setPicked(null);
      setText("");
      await onAdded();
    } catch (err) {
      setToast({ type: TOAST_TYPE.ERROR, title: s.common.failed, message: errorMessage(err, a.add_failed) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <span className="block text-12 font-medium text-secondary">{a.add_title}</span>
      {picked ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-card border border-subtle px-3 py-1.5">
            <PersonCell name={picked.display_name} email={picked.email} size="sm" />
            <IconAction label={a.clear_pick} icon={X} onClick={() => setPicked(null)} />
          </div>
          <CustomSelect
            value={role}
            label={roleLabel[role]}
            onChange={(v: TInternalAppRole) => setRole(v)}
            buttonClassName="min-w-28"
          >
            {ROLES.map((r) => (
              <CustomSelect.Option key={r} value={r}>
                {roleLabel[r]}
              </CustomSelect.Option>
            ))}
          </CustomSelect>
          <Button variant="primary" size="base" loading={busy} onClick={() => void add()}>
            {a.add_button}
          </Button>
        </div>
      ) : (
        <>
          <Input
            className="w-full"
            placeholder={a.add_search}
            aria-label={a.add_title}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {query && (
            <div className="max-h-56 overflow-y-auto rounded-card border border-subtle">
              {isLoading ? (
                <div className="p-3">
                  <Loader.Item height="28px" />
                </div>
              ) : !data || data.results.length === 0 ? (
                <p className="p-3 text-12 text-tertiary">{a.add_no_results}</p>
              ) : (
                data.results.map((m) => {
                  const has = existing.has(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={has}
                      onClick={() => setPicked(m)}
                      className="flex w-full items-center justify-between gap-2 border-b border-subtle px-3 py-1.5 text-left last:border-b-0 hover:bg-layer-transparent-hover disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <PersonCell name={m.display_name} email={m.email} size="sm" muted={!m.is_active} />
                      {has && <span className="shrink-0 text-11 text-tertiary">{a.add_already}</span>}
                    </button>
                  );
                })
              )}
            </div>
          )}
          {!query && <p className="text-11 text-tertiary">{a.add_pick}</p>}
        </>
      )}
    </div>
  );
}
