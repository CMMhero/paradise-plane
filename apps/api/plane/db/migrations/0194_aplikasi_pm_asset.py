# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: daftarkan PM Asset sebagai aplikasi SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Daftarkan PM Asset (pm-asset) supaya produksi mendapatkannya tanpa langkah tangan.

MATI saat lahir: operator mengimpor peran (God Mode > Apps > Access > Import
CSV), mengambil rahasia lewat "Regenerate secret", lalu menghidupkannya.

Rahasia klien: dibuat acak dan langsung di-hash, nilai polosnya dibuang. Tidak
ada siapa pun yang pernah melihatnya, sama seperti benih
`daftarkan_aplikasi_internal` untuk keenam aplikasi lain; yang dipakai aplikasi
adalah rahasia dari "Regenerate secret".

Kalau slug sudah ada (didaftarkan dari God Mode lebih dulu), dibiarkan apa
adanya. Mundur menghapus aplikasi ini hanya kalau masih mati dan belum punya
pengecualian; selain itu dibiarkan, supaya data akses tidak hilang.
"""

import secrets

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import migrations

SLUG = "pm-asset"
NAMA = "PM Asset"
DESKRIPSI = "Schedule preventive maintenance and keep track of the assets in each building."
BASE_URL = "https://pm.paradiseperkasa.com"
REDIRECT = "https://pm.paradiseperkasa.com/api/auth/callback"
KEMBALI = "https://pm.paradiseperkasa.com/"
KATALOG = [
    {"key": "superadmin", "label": "Superadmin"},
    {"key": "admin", "label": "Admin"},
    {"key": "pic", "label": "PIC"},
    {"key": "user", "label": "User"},
]
BAWAAN = "user"


def _daftarkan(apps, schema_editor):
    AplikasiInternal = apps.get_model("db", "AplikasiInternal")
    Application = apps.get_model(settings.OAUTH2_PROVIDER_APPLICATION_MODEL)
    if AplikasiInternal.objects.filter(slug=SLUG).exists():
        return
    from oauth2_provider.generators import generate_client_id

    app = Application.objects.create(
        name=NAMA,
        client_id=generate_client_id(),
        client_type="confidential",
        authorization_grant_type="authorization-code",
        algorithm="RS256",
        skip_authorization=True,
        redirect_uris=REDIRECT,
        post_logout_redirect_uris=KEMBALI,
        hash_client_secret=True,
        client_secret=make_password(secrets.token_urlsafe(48)),
    )
    AplikasiInternal.objects.create(
        slug=SLUG,
        nama=NAMA,
        deskripsi=DESKRIPSI,
        base_url=BASE_URL,
        application=app,
        aktif=False,
        daftar_peran=KATALOG,
        peran_bawaan=BAWAAN,
    )


def _hapus(apps, schema_editor):
    AplikasiInternal = apps.get_model("db", "AplikasiInternal")
    Application = apps.get_model(settings.OAUTH2_PROVIDER_APPLICATION_MODEL)
    a = AplikasiInternal.objects.filter(slug=SLUG, aktif=False).first()
    if a is None or a.akses.exists():
        return
    Application.objects.filter(pk=a.application_id).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0193_aplikasi_daftar_peran"),
        # Bukan swappable_dependency (yang hanya menjamin 0001): baris Application
        # dibuat di sini, jadi model historisnya harus punya semua kolom DOT 3.4.1
        # (algorithm, hash_client_secret, post_logout_redirect_uris, dst.).
        ("oauth2_provider", "0022_refreshtoken_token_family_index"),
    ]

    operations = [migrations.RunPython(_daftarkan, _hapus)]
