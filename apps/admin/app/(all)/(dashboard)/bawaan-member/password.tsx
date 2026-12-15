/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: password bawaan akun di God Mode
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Mengganti password bawaan sekaligus password semua akun yang MASIH memakainya.
 * Server: plane/utils/password_bawaan.py. Tombolnya terpisah dari Simpan halaman
 * ini karena menimpa password orang lain harus disengaja.
 */

import { useState } from "react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { setPromiseToast } from "@plane/propel/toast";
import { InstanceMemberService } from "@plane/services";
import { AlertModalCore, Input } from "@plane/ui";
// components
import { Field } from "@/components/common/paradise-ui";
// local
import { useGodmodeStrings } from "@/app/i18n/godmode";

const memberService = new InstanceMemberService();

const PANJANG_MIN = 8;

export function PasswordBawaan() {
  const { s, fill } = useGodmodeStrings();
  const t = s.bawaan.default_password;
  const { data, mutate } = useSWR("INSTANCE_DEFAULT_PASSWORD", () => memberService.passwordBawaan());
  const [baru, setBaru] = useState("");
  const [tampil, setTampil] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [sibuk, setSibuk] = useState(false);

  const pendek = baru.length > 0 && baru.length < PANJANG_MIN;
  const bisa = baru.length >= PANJANG_MIN && baru !== data?.password;

  const ganti = async () => {
    setSibuk(true);
    const janji = memberService.ubahPasswordBawaan(baru);
    setPromiseToast(janji, {
      loading: t.saving,
      success: { title: t.saved, message: (r) => fill(t.saved_message, { count: r.updated }) },
      error: { title: t.failed, message: (e) => (e as { error?: string })?.error ?? t.failed },
    });
    try {
      await mutate(await janji, { revalidate: false });
      setBaru("");
      setKonfirmasi(false);
    } catch {
      // Toast sudah memberi tahu; modal dibiarkan terbuka supaya bisa dicoba lagi.
    } finally {
      setSibuk(false);
    }
  };

  return (
    <section className="space-y-2">
      <div className="space-y-0.5">
        <h3 className="text-11 font-medium text-secondary">{t.title}</h3>
        <p className="text-12 text-tertiary">{t.note}</p>
      </div>
      <div className="space-y-3 rounded-card border border-subtle px-4 py-3">
        <Field label={t.current} hint={data ? fill(t.still_on, { count: data.count, total: data.total }) : undefined}>
          <div className="flex items-center gap-2">
            <Input
              className="w-full font-mono"
              readOnly
              type={tampil ? "text" : "password"}
              value={data?.password ?? ""}
              autoComplete="off"
            />
            <Button variant="secondary" size="base" onClick={() => setTampil((v) => !v)}>
              {tampil ? t.hide : t.show}
            </Button>
          </div>
        </Field>
        <Field label={t.new_label} hint={t.hint} error={pendek ? t.too_short : undefined}>
          <Input
            className="w-full"
            type="text"
            autoComplete="off"
            hasError={pendek}
            value={baru}
            onChange={(e) => setBaru(e.target.value)}
          />
        </Field>
        <Button variant="primary" size="base" disabled={!bisa || !data} onClick={() => setKonfirmasi(true)}>
          {t.save}
        </Button>
      </div>
      <AlertModalCore
        isOpen={konfirmasi}
        variant="primary"
        title={t.confirm_title}
        content={fill(t.confirm_body, { count: data?.count ?? 0 })}
        isSubmitting={sibuk}
        primaryButtonText={{ default: t.confirm_yes, loading: t.saving }}
        secondaryButtonText={s.common.cancel}
        handleClose={() => setKonfirmasi(false)}
        handleSubmit={() => void ganti()}
      />
    </section>
  );
}
