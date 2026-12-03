# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: benih aplikasi internal SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`python manage.py daftarkan_aplikasi_internal [--dry-run]`

Mendaftarkan enam aplikasi internal sebagai klien OIDC Space: MATI, peran bawaan
`member`, tanpa pengecualian. Begitu dihidupkan, setiap akun Space aktif masuk
sebagai member. Menghidupkannya, mengisi redirect URI, dan menunjuk admin adalah
tindakan God Mode > Sign-in & access > Apps.

Idempoten: slug yang sudah ada dilewati apa adanya (tidak ditimpa), jadi aman
dijalankan ulang. Rahasia klien TIDAK dicetak; ambil yang baru lewat tombol
"Regenerate secret" di God Mode saat aplikasinya disambungkan.

Sengaja perintah, bukan migrasi data: membuat klien berarti membuat rahasia, dan
rahasia tidak boleh lahir di dalam migrasi yang jalan otomatis tiap deploy.
"""

from django.core.management.base import BaseCommand

from plane.authentication.oidc.registri import DataAplikasi, daftarkan
from plane.db.models import AplikasiInternal

APLIKASI = (
    ("yard-visualizer", "Yard Planner", "https://yard-planner.paradiseperkasa.com"),
    ("sap-material", "SAP Automation", "https://sap-automation.paradiseperkasa.com"),
    ("tera", "Tera", "https://tera.paradiseperkasa.com"),
    ("cipl-saipem", "CIPL Saipem", "https://cipl-saipem.paradiseperkasa.com"),
    ("sap-export", "SAP Export", "https://sap-export.paradiseperkasa.com"),
    ("inquiry", "Inquiry Stock", "https://inquiry.paradiseperkasa.com"),
)


class Command(BaseCommand):
    help = "Register the six internal apps as inactive Space SSO clients, default role member (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, dry_run=False, **options):
        ada = set(AplikasiInternal.objects.values_list("slug", flat=True))
        for slug, nama, base_url in APLIKASI:
            if slug in ada:
                self.stdout.write(f"skip    {slug} (already registered)")
                continue
            if not dry_run:
                daftarkan(DataAplikasi(slug=slug, nama=nama, base_url=base_url, aktif=False))
            aksi = "would add" if dry_run else "added  "
            self.stdout.write(f"{aksi} {slug} -> {base_url} (inactive, default role member)")
