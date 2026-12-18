# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: benih aplikasi internal SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`python manage.py daftarkan_aplikasi_internal [--dry-run]`

Mendaftarkan aplikasi internal sebagai klien OIDC Space, semuanya MATI dan tanpa
pengecualian. Enam aplikasi pertama: katalog peran admin/member, peran bawaan
`member`, redirect URI diisi di God Mode. PM Asset (2.19.0) datang lengkap:
katalog superadmin/admin/pic/user, peran bawaan `user`, URI terisi. Paradise
Plaza (2.25.0): admin/member, bawaan `member`, URI terisi. Menghidupkan
dan menunjuk peran per orang adalah tindakan God Mode > Sign-in & access > Apps.

PM Asset juga didaftarkan oleh migrasi 0194_aplikasi_pm_asset, jadi produksi
mendapatkannya tanpa menjalankan perintah ini; datanya harus tetap sama.

Idempoten: slug yang sudah ada dilewati apa adanya (tidak ditimpa), jadi aman
dijalankan ulang. Rahasia klien TIDAK dicetak; ambil yang baru lewat tombol
"Regenerate secret" di God Mode saat aplikasinya disambungkan.

Rahasia yang dibuat di sini (dan di migrasi) tidak pernah ditampilkan ke siapa
pun, jadi tidak ada rahasia yang bocor lewat log deploy.
"""

from django.core.management.base import BaseCommand

from plane.authentication.oidc.registri import DataAplikasi, daftarkan
from plane.db.models import AplikasiInternal

APLIKASI = (
    DataAplikasi("yard-visualizer", "Yard Planner", "https://yard-planner.paradiseperkasa.com"),
    DataAplikasi("sap-material", "SAP Automation", "https://sap-automation.paradiseperkasa.com"),
    DataAplikasi("tera", "Tera", "https://tera.paradiseperkasa.com"),
    DataAplikasi("cipl-saipem", "CIPL Saipem", "https://cipl-saipem.paradiseperkasa.com"),
    DataAplikasi("sap-export", "SAP Export", "https://sap-export.paradiseperkasa.com"),
    DataAplikasi("inquiry", "Inquiry Stock", "https://inquiry.paradiseperkasa.com"),
    DataAplikasi(
        slug="pm-asset",
        nama="PM Asset",
        base_url="https://pm.paradiseperkasa.com",
        redirect_uris=("https://pm.paradiseperkasa.com/api/auth/callback",),
        post_logout_redirect_uris=("https://pm.paradiseperkasa.com/",),
        deskripsi="Schedule preventive maintenance and keep track of the assets in each building.",
        daftar_peran=(("superadmin", "Superadmin"), ("admin", "Admin"), ("pic", "PIC"), ("user", "User")),
        peran_bawaan="user",
    ),
    # Paradise Plaza (paradise/PLAZA.md): peran admin/member, bawaan member.
    # Plaza tinggal di /plaza/ pada host Space. Staf masuk lewat token Contract 4;
    # klien OIDC ini hanya login cadangan pengembang dan sengaja dibiarkan mati.
    DataAplikasi(
        slug="plaza",
        nama="Paradise Plaza",
        base_url="https://space.paradiseperkasa.com/plaza",
        redirect_uris=("https://space.paradiseperkasa.com/plaza/api/auth/callback",),
        post_logout_redirect_uris=("https://space.paradiseperkasa.com/plaza/",),
        deskripsi="Focus timer, streaks, badges and daily games for the Space team.",
    ),
)


class Command(BaseCommand):
    help = "Register the internal apps as inactive Space SSO clients with their roles (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, dry_run=False, **options):
        ada = set(AplikasiInternal.objects.values_list("slug", flat=True))
        for data in APLIKASI:
            if data.slug in ada:
                self.stdout.write(f"skip    {data.slug} (already registered)")
                continue
            if not dry_run:
                daftarkan(data)
            aksi = "would add" if dry_run else "added  "
            self.stdout.write(f"{aksi} {data.slug} -> {data.base_url} (inactive, default role {data.peran_bawaan})")
