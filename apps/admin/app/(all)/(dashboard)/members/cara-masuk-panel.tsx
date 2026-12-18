/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: cara masuk member di editor God Mode (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Langsung tersimpan saat dikonfirmasi, tidak ikut tombol Simpan editor:
 * mengatur ulang cara masuk adalah tindakan darurat (ponsel hilang), bukan suntingan.
 */

import { useState } from "react";
import { Fingerprint } from "lucide-react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { InstanceMemberService } from "@plane/services";
import type { TInstanceMember } from "@plane/services";
import type { TSignInMethodKey } from "@plane/types";
import { AlertModalCore } from "@plane/ui";
import { renderFormattedDate } from "@plane/utils";
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { Panel } from "@/components/common/paradise-ui";

const memberService = new InstanceMemberService();

type TSasaran = TSignInMethodKey | "all";

export function CaraMasukPanel({ member }: { member: TInstanceMember }) {
  const { s, fill } = useGodmodeStrings();
  const m = s.masuk;
  const kunciSwr = ["godmode-cara-masuk", member.id];
  const { data, mutate } = useSWR(kunciSwr, () => memberService.caraMasuk(member.id), { revalidateOnFocus: false });
  const [sasaran, setSasaran] = useState<TSasaran | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [membuka, setMembuka] = useState(false);

  const apa: Record<TSasaran, string> = {
    all: m.reset_what_all,
    passkey: m.reset_what_passkey,
    totp: m.reset_what_totp,
    recovery: m.reset_what_recovery,
    qr: m.reset_what_all,
  };
  const kosong = !data || (!data.passkeys.length && !data.authenticator && !data.recovery_codes);
  const tanggal = (iso: string | null) => (iso ? renderFormattedDate(iso) : m.never_used);

  const aturUlang = async () => {
    if (!sasaran) return;
    setSibuk(true);
    try {
      const hasil = await memberService.aturUlangCaraMasuk(member.id, [sasaran]);
      await mutate(hasil, false);
      setToast({
        type: TOAST_TYPE.SUCCESS,
        title: m.reset_done,
        message: fill(m.reset_done_body, { n: hasil.sessions_ended, name: member.display_name }),
      });
    } catch (e) {
      setToast({ type: TOAST_TYPE.ERROR, title: m.reset_failed, message: (e as { error?: string })?.error });
    } finally {
      setSibuk(false);
      setSasaran(null);
    }
  };

  const bukaKunci = async () => {
    setMembuka(true);
    try {
      const hasil = await memberService.bukaKunciCaraMasuk(member.id);
      await mutate(hasil, false);
      setToast({
        type: TOAST_TYPE.SUCCESS,
        title: m.unlock_done,
        message: fill(m.unlock_done_body, { name: member.display_name }),
      });
    } catch (e) {
      setToast({ type: TOAST_TYPE.ERROR, title: m.unlock_failed, message: (e as { error?: string })?.error });
    } finally {
      setMembuka(false);
    }
  };

  const tombol = (kunci: TSasaran) => (
    <Button variant="ghost" size="sm" onClick={() => setSasaran(kunci)}>
      {m.reset_one}
    </Button>
  );

  return (
    <Panel
      icon={<Fingerprint className="size-4" />}
      title={m.panel_title}
      description={m.panel_note}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="base" loading={membuka} onClick={() => void bukaKunci()}>
            {m.unlock}
          </Button>
          {!kosong && (
            <Button variant="secondary" size="base" onClick={() => setSasaran("all")}>
              {m.reset_all}
            </Button>
          )}
        </div>
      }
    >
      {kosong ? (
        <p className="text-12 text-tertiary">{m.none}</p>
      ) : (
        <ul className="space-y-1.5 text-12">
          {data.passkeys.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 text-secondary">
                <span className="font-medium text-primary">{fill(m.passkey_row, { name: p.name })}</span>
                {` · ${fill(m.added, { date: renderFormattedDate(p.created_at) ?? "" })} · `}
                {p.last_used_at ? fill(m.last_used, { date: tanggal(p.last_used_at) ?? "" }) : m.never_used}
              </span>
            </li>
          ))}
          {data.passkeys.length > 0 && <li className="flex justify-end">{tombol("passkey")}</li>}
          {data.authenticator && (
            <li className="flex items-center justify-between gap-2">
              <span className="text-secondary">
                <span className="font-medium text-primary">{m.authenticator_row}</span>
                {` · ${fill(m.added, { date: renderFormattedDate(data.authenticator.created_at) ?? "" })}`}
              </span>
              {tombol("totp")}
            </li>
          )}
          {data.recovery_codes && (
            <li className="flex items-center justify-between gap-2">
              <span className="font-medium text-primary">
                {fill(m.recovery_row, { n: data.recovery_codes.remaining })}
              </span>
              {tombol("recovery")}
            </li>
          )}
        </ul>
      )}
      <AlertModalCore
        isOpen={sasaran !== null}
        variant="danger"
        title={fill(m.reset_title, { name: member.display_name })}
        content={fill(m.reset_body, { what: sasaran ? apa[sasaran] : "" })}
        primaryButtonText={{ default: m.reset_confirm, loading: m.reset_confirm }}
        secondaryButtonText={s.common.cancel}
        isSubmitting={sibuk}
        handleClose={() => setSasaran(null)}
        handleSubmit={() => void aturUlang()}
      />
    </Panel>
  );
}
