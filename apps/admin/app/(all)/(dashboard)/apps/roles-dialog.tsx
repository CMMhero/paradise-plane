/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Sign-in & access > Apps
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
// plane imports
import { Badge } from "@plane/propel/badge";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { InstanceAppsService } from "@plane/services";
import type { TInternalApp, TInternalAppRoleDef } from "@plane/types";
import { Input } from "@plane/ui";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { EModalWidth, IconAction, ParadiseModal } from "@/components/common/paradise-ui";
import { NO_ACCESS, ROLE_KEY_PATTERN } from "./roles";

const appsService = new InstanceAppsService();

/** `saved` = the key exists on the server, so it is read-only (the app receives it in the `role` claim). */
type TRow = TInternalAppRoleDef & { saved: boolean; id: number };

type TProps = {
  app: TInternalApp;
  onClose: () => void;
  onSaved: (app: TInternalApp) => void;
};

/** Add, relabel, reorder and delete an app's roles. Mount it only while open. */
export function RolesDialog({ app, onClose, onSaved }: TProps) {
  const { s, fill } = useGodmodeStrings();
  const a = s.apps;
  const [rows, setRows] = useState<TRow[]>(() => app.roles.map((r, i) => ({ ...r, saved: true, id: i })));
  const [nextId, setNextId] = useState(app.roles.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (id: number, patch: Partial<TRow>) =>
    setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (index: number, by: -1 | 1) =>
    setRows((list) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });
  const add = () => {
    setRows((list) => [...list, { key: "", label: "", saved: false, id: nextId }]);
    setNextId((n) => n + 1);
  };

  /** Why this saved role cannot be deleted, or null. New rows can always go. */
  const blocker = (row: TRow): string | null => {
    if (!row.saved) return null;
    if (app.default_role === row.key) return a.roles_delete_default;
    const n = app.role_counts[row.key] ?? 0;
    return n > 0 ? fill(a.roles_delete_used, { n }) : null;
  };

  const validate = (): string | null => {
    if (rows.length === 0) return a.roles_need_one;
    const seen = new Set<string>();
    for (const row of rows) {
      if (row.key === NO_ACCESS) return a.roles_key_reserved;
      if (!ROLE_KEY_PATTERN.test(row.key)) return fill(a.roles_key_invalid, { key: row.key || "…" });
      if (seen.has(row.key)) return fill(a.roles_key_duplicate, { key: row.key });
      if (!row.label.trim()) return fill(a.roles_label_required, { key: row.key });
      seen.add(row.key);
    }
    return null;
  };

  const submit = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await appsService.replaceRoles(
        app.id,
        rows.map((r) => ({ key: r.key, label: r.label.trim() }))
      );
      setToast({ type: TOAST_TYPE.SUCCESS, title: a.roles_saved, message: app.name });
      onSaved(updated);
    } catch (err) {
      setError((err as { error?: string })?.error ?? a.roles_save_failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ParadiseModal
      isOpen
      onClose={onClose}
      width={EModalWidth.XL}
      title={fill(a.roles_title, { name: app.name })}
      subtitle={a.roles_subtitle}
      footerNote={error ? <span className="text-danger-primary">{error}</span> : a.roles_footer}
      footer={
        <>
          <Button variant="secondary" size="base" disabled={busy} onClick={onClose}>
            {a.cancel}
          </Button>
          <Button variant="primary" size="base" loading={busy} onClick={() => void submit()}>
            {a.save}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="overflow-x-auto rounded-card border border-subtle">
          <table className="w-full text-13">
            <thead>
              <tr className="border-b border-subtle text-left text-11 text-tertiary">
                <th className="w-20 px-3 py-2 font-medium">
                  <span className="sr-only">{a.roles_col_order}</span>
                </th>
                <th className="px-3 py-2 font-medium">{a.roles_col_key}</th>
                <th className="px-3 py-2 font-medium">{a.roles_col_label}</th>
                <th className="px-3 py-2 font-medium">{a.roles_col_usage}</th>
                <th className="w-12 px-3 py-2">
                  <span className="sr-only">{a.col_actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const reason = blocker(row);
                const count = app.role_counts[row.key] ?? 0;
                return (
                  <tr key={row.id} className="border-b border-subtle last:border-b-0">
                    <td className="px-2 py-1.5">
                      <div className="flex">
                        <IconAction
                          label={a.roles_move_up}
                          icon={ArrowUp}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        />
                        <IconAction
                          label={a.roles_move_down}
                          icon={ArrowDown}
                          disabled={index === rows.length - 1}
                          onClick={() => move(index, 1)}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      {row.saved ? (
                        <code className="font-mono text-12 text-primary">{row.key}</code>
                      ) : (
                        <Input
                          className="w-full min-w-28 font-mono"
                          placeholder="supervisor"
                          aria-label={a.roles_col_key}
                          maxLength={32}
                          value={row.key}
                          onChange={(e) => update(row.id, { key: e.target.value.trim().toLowerCase() })}
                        />
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <Input
                        className="w-full min-w-32"
                        placeholder="Supervisor"
                        aria-label={a.roles_col_label}
                        maxLength={60}
                        value={row.label}
                        onChange={(e) => update(row.id, { label: e.target.value })}
                      />
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-secondary">
                      <span className="flex items-center gap-1.5">
                        {row.saved ? fill(a.roles_usage, { n: count }) : a.roles_new}
                        {app.default_role === row.key && (
                          <Badge variant="neutral" size="sm">
                            {a.roles_default_badge}
                          </Badge>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <IconAction
                        label={reason ?? a.roles_delete}
                        icon={Trash2}
                        variant="error-outline"
                        disabled={reason !== null}
                        onClick={() => setRows((list) => list.filter((r) => r.id !== row.id))}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Button variant="secondary" size="base" prependIcon={<Plus />} onClick={add}>
          {a.roles_add}
        </Button>
        <p className="text-11 leading-4 text-tertiary">{a.roles_hint}</p>
      </div>
    </ParadiseModal>
  );
}
