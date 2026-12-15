/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bawaan member baru di God Mode
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Setelan yang diterima akun baru (KEP-44). Server: plane/utils/bawaan_member.py.
 * Profil dan tabel email per jabatan ditulis sekali saat akun lahir (akun lama tak
 * berubah); keanggotaan dipakai saat akun dibuat.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { setPromiseToast } from "@plane/propel/toast";
import { InstanceMemberService, type TMemberDefaults, type TTingkatBawaan } from "@plane/services";
import { CustomSelect, Loader, ToggleSwitch } from "@plane/ui";
// components
import { PageWrapper } from "@/components/common/page-wrapper";
import { Field } from "@/components/common/paradise-ui";
import { UnsavedBar } from "@/components/common/unsaved-changes";
// local
import { godmodeStrings, useGodmodeStrings } from "@/app/i18n/godmode";
import { MenuTabs } from "@/components/common/section-tabs";
import { BidangProfil } from "../members/bidang-profil";
import { BidangNavigasi, BidangTataLetak } from "../members/bidang-tampilan";
import { PasswordBawaan } from "./password";
import { TerapkanKeSemua } from "./terapkan";
import type { Route } from "./+types/page";

const memberService = new InstanceMemberService();

// The notification matrix lives on Notifications > Defaults by role (KEP-83), so this
// page never reads or writes the email section.
type TDefaults = Omit<TMemberDefaults, "email">;
type TKeanggotaan = TMemberDefaults["keanggotaan"];

const withoutEmail = (d: TMemberDefaults): TDefaults => ({
  profile: d.profile,
  keanggotaan: d.keanggotaan,
  navigasi: d.navigasi,
  work_items: d.work_items,
  tampilan: d.tampilan,
});

const sama = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function Bagian({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="space-y-0.5">
        <h3 className="text-11 font-medium text-secondary">{title}</h3>
        <p className="text-12 text-tertiary">{note}</p>
      </div>
      <div className="space-y-3 rounded-card border border-subtle px-4 py-3">{children}</div>
    </section>
  );
}

function BawaanMemberPage(_props: Route.ComponentProps) {
  const { s } = useGodmodeStrings();
  const t = s.bawaan;
  const { data, error, mutate } = useSWR("INSTANCE_MEMBER_DEFAULTS", () => memberService.bawaan());
  // null = belum disentuh, tampilkan nilai server apa adanya.
  const [draf, setDraf] = useState<TDefaults | null>(null);
  const [sedangSimpan, setSedangSimpan] = useState(false);

  const tersimpan: TDefaults | null = data
    ? {
        profile: data.profile,
        keanggotaan: data.keanggotaan,
        navigasi: data.navigasi,
        work_items: data.work_items,
        tampilan: data.tampilan,
      }
    : null;
  const nilai = draf ?? tersimpan;
  const berubah = Boolean(draf && tersimpan && !sama(draf, tersimpan));

  const ubah = (f: (b: TDefaults) => TDefaults) => {
    if (!tersimpan) return;
    setDraf((d) => f(d ?? tersimpan));
  };

  const ubahKeanggotaan = (k: Partial<TKeanggotaan>) =>
    ubah((b) => ({ ...b, keanggotaan: { ...b.keanggotaan, ...k } }));

  const simpan = async () => {
    if (!draf) return;
    setSedangSimpan(true);
    const janji = memberService.ubahBawaan(draf);
    setPromiseToast(janji, {
      loading: t.saving,
      success: { title: t.saved, message: () => t.title },
      error: { title: t.save_failed, message: (e) => (e as { error?: string })?.error ?? t.save_failed },
    });
    try {
      await mutate(await janji, { revalidate: false });
      setDraf(null);
    } catch {
      // Toast sudah memberi tahu; draf dibiarkan supaya tidak hilang.
    } finally {
      setSedangSimpan(false);
    }
  };

  const tingkatPilihan: { value: TTingkatBawaan; label: string }[] = [
    { value: 10, label: s.editor.position_member },
    { value: 20, label: s.editor.position_supervisor },
    { value: 25, label: s.editor.position_assistant_manager },
    { value: 30, label: s.editor.position_manager },
  ];

  // Data lama bisa menyimpan null; server menghitungnya staf, jadi tampilkan Staff.
  const tingkatTerpilih = nilai?.keanggotaan.tingkat ?? 10;

  return (
    <PageWrapper
      header={{
        title: s.settings.tabs.people_defaults.title,
        description: s.settings.tabs.people_defaults.description,
      }}
    >
      <MenuTabs menu="people" />
      <UnsavedBar isDirty={berubah} isSaving={sedangSimpan} onSave={simpan} onDiscard={() => setDraf(null)} />
      {error && <p className="text-13 text-danger-primary">{t.load_failed}</p>}
      {!error && !nilai && (
        <Loader className="space-y-4">
          <Loader.Item height="120px" />
          <Loader.Item height="120px" />
        </Loader>
      )}
      {nilai && data && (
        <div className="space-y-8">
          <Bagian title={t.group_profile} note={t.profile_note}>
            <BidangProfil
              profile={nilai.profile}
              onProfil={(p) => ubah((b) => ({ ...b, profile: { ...b.profile, ...p } }))}
            />
          </Bagian>

          <Bagian title={t.group_membership} note={t.membership_note}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={s.editor.workspace_role} hint={t.role_note}>
                <CustomSelect
                  value={nilai.keanggotaan.workspace_role}
                  label={nilai.keanggotaan.workspace_role === 5 ? s.members.role_guest : s.members.role_member}
                  onChange={(v: 5 | 15) => ubahKeanggotaan({ workspace_role: Number(v) as 5 | 15 })}
                  buttonClassName="w-full"
                  className="w-full"
                  input
                >
                  <CustomSelect.Option value={15}>{s.members.role_member}</CustomSelect.Option>
                  <CustomSelect.Option value={5}>{s.members.role_guest}</CustomSelect.Option>
                </CustomSelect>
              </Field>
              <Field label={s.editor.position} hint={t.position_note}>
                <CustomSelect
                  value={tingkatTerpilih}
                  label={tingkatPilihan.find((p) => p.value === tingkatTerpilih)?.label}
                  onChange={(v: number) => ubahKeanggotaan({ tingkat: Number(v) as TTingkatBawaan })}
                  buttonClassName="w-full"
                  className="w-full"
                  input
                >
                  {tingkatPilihan.map((p) => (
                    <CustomSelect.Option key={p.value} value={p.value}>
                      {p.label}
                    </CustomSelect.Option>
                  ))}
                </CustomSelect>
              </Field>
            </div>
          </Bagian>

          <Bagian title={t.group_navigation} note={t.navigation_note}>
            <BidangNavigasi
              nilai={nilai.navigasi}
              onUbah={(n) => ubah((b) => ({ ...b, navigasi: { ...b.navigasi, ...n } }))}
            />
          </Bagian>

          <Bagian title={t.group_work_items} note={t.work_items_note}>
            <BidangTataLetak
              nilai={nilai.work_items.layout}
              onUbah={(layout) => ubah((b) => ({ ...b, work_items: { ...b.work_items, layout } }))}
            />
          </Bagian>

          <Bagian title={t.group_display} note={t.display_note}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-0.5">
                <div className="text-13 font-medium text-primary">{t.activity_newest_first}</div>
                <div className="text-11 leading-5 text-tertiary">{t.activity_newest_first_help}</div>
              </div>
              <ToggleSwitch
                value={nilai.tampilan.aktivitas_terbaru_di_atas}
                onChange={(v) => ubah((b) => ({ ...b, tampilan: { ...b.tampilan, aktivitas_terbaru_di_atas: v } }))}
                size="md"
                label={t.activity_newest_first}
              />
            </div>
          </Bagian>

          <div className="flex flex-wrap items-center gap-3 border-t border-subtle pt-4">
            <Button variant="primary" size="base" disabled={!berubah || sedangSimpan} onClick={() => void simpan()}>
              {t.save}
            </Button>
            <Button
              variant="secondary"
              size="base"
              disabled={sedangSimpan || sama(nilai, withoutEmail(data.pabrik))}
              onClick={() => setDraf(withoutEmail(data.pabrik))}
            >
              {t.reset}
            </Button>
            {berubah && <span className="text-11 text-warning-primary">{t.unsaved}</span>}
          </div>

          <PasswordBawaan />
          <TerapkanKeSemua isDirty={berubah} />
        </div>
      )}
    </PageWrapper>
  );
}

export const meta: Route.MetaFunction = () => [
  { title: `${godmodeStrings.settings.tabs.people_defaults.title} - God Mode` },
];

export default BawaanMemberPage;
