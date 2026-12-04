# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: katalog peran per aplikasi internal SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Setiap aplikasi internal membawa katalog perannya sendiri.

Sebelum ini peran terkunci di enum global {admin, member, none}. Aplikasi yang
sudah ada mendapat katalog [admin "Admin", member "Member"], jadi peran bawaan
dan pengecualian yang tersimpan tetap sah dan klaim `role` yang diterima
keenam aplikasi tidak berubah satu nilai pun. Kolom peran melebar ke 32 karakter
(batas kunci) dan kehilangan `choices`; validasinya kini per aplikasi saat
ditulis (plane/authentication/oidc/peran.py).

Mundur: kolom katalog dihapus, kolom peran kembali 16 karakter. Gagal kalau ada
kunci lebih dari 16 karakter, dan memang sebaiknya begitu: kunci itu tidak
punya padanan di model lama.
"""

from django.db import migrations, models

import plane.db.models.aplikasi_internal

KATALOG_LAMA = [{"key": "admin", "label": "Admin"}, {"key": "member", "label": "Member"}]


def _isi(apps, schema_editor):
    AplikasiInternal = apps.get_model("db", "AplikasiInternal")
    AplikasiInternal.objects.all().update(daftar_peran=KATALOG_LAMA)


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0192_aplikasi_deskripsi"),
    ]

    operations = [
        migrations.AddField(
            model_name="aplikasiinternal",
            name="daftar_peran",
            field=models.JSONField(default=plane.db.models.aplikasi_internal.katalog_awal),
        ),
        migrations.RunPython(_isi, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="aksesaplikasi",
            name="peran",
            field=models.CharField(max_length=32),
        ),
        migrations.AlterField(
            model_name="aplikasiinternal",
            name="peran_bawaan",
            field=models.CharField(default="member", max_length=32),
        ),
    ]
