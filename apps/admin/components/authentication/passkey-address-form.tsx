/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: alamat passkey (RP ID dan origin), paradise/MASUK.md
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { Input } from "@plane/ui";
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { Section } from "@/components/common/paradise";
import { useInstance } from "@/hooks/store";

/**
 * Kosong = turunan WEB_URL. Server memeriksa pasangannya (tidak boleh IP, http,
 * atau host di luar RP ID) dan menolak dengan alasannya.
 */
export const PasskeyAddressForm = observer(function PasskeyAddressForm() {
  const { s, fill } = useGodmodeStrings();
  const m = s.masuk;
  const { config, formattedConfig, updateInstanceConfigurations, fetchInstanceInfo } = useInstance();
  const [draft, setDraft] = useState<{ rp?: string; origin?: string }>({});
  const [isSaving, setIsSaving] = useState(false);
  const status = config?.paradise_sign_in;
  const rp = draft.rp ?? formattedConfig?.PASSKEY_RP_ID ?? "";
  const origin = draft.origin ?? formattedConfig?.PASSKEY_ORIGIN ?? "";
  const isDirty = draft.rp !== undefined || draft.origin !== undefined;

  const save = async () => {
    setIsSaving(true);
    try {
      await updateInstanceConfigurations({ PASSKEY_RP_ID: rp.trim(), PASSKEY_ORIGIN: origin.trim() });
      setDraft({});
      await fetchInstanceInfo();
      setToast({ type: TOAST_TYPE.SUCCESS, title: m.rp_saved });
    } catch (e) {
      const pesan = (e as { error?: string } | undefined)?.error;
      setToast({ type: TOAST_TYPE.ERROR, title: m.rp_save_failed, message: pesan });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Section title={m.rp_title} description={m.rp_description}>
      <div className="space-y-3 rounded-lg border border-subtle p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-13">
            <span className="font-medium text-secondary">{m.rp_id}</span>
            <Input
              value={rp}
              placeholder={status?.passkey_rp_id || "space.example.com"}
              onChange={(e) => setDraft((d) => ({ ...d, rp: e.target.value }))}
              className="w-full"
            />
          </label>
          <label className="space-y-1 text-13">
            <span className="font-medium text-secondary">{m.rp_origin}</span>
            <Input
              value={origin}
              placeholder={status?.passkey_origin || "https://space.example.com"}
              onChange={(e) => setDraft((d) => ({ ...d, origin: e.target.value }))}
              className="w-full"
            />
          </label>
        </div>
        <p className="text-12 text-tertiary">{m.rp_placeholder_hint}</p>
        {status?.passkey_problem ? (
          <p role="alert" className="text-12 text-danger-primary">
            {fill(m.rp_problem, { problem: status.passkey_problem })}
          </p>
        ) : (
          status?.passkey_origin && (
            <p className="text-12 text-secondary">{fill(m.rp_effective, { origin: status.passkey_origin })}</p>
          )
        )}
        <div className="flex justify-end">
          <Button variant="primary" loading={isSaving} disabled={!isDirty} onClick={() => void save()}>
            {s.common.save}
          </Button>
        </div>
      </div>
    </Section>
  );
});
