# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: nama dan deskripsi aplikasi di layar masuk Space
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Deskripsi satu kalimat per aplikasi SSO, dan nama yang sama dengan aplikasinya.

Layar masuk Space menampilkan nama, logo, dan deskripsi aplikasi yang sedang
meminta masuk. Benih 2.17.0 memberi nama kerja ("Yard Visualizer") yang berbeda
dari nama di aplikasinya ("Yard Planner"). Nama hanya diganti selama masih sama
dengan nama benih, dan deskripsi hanya diisi selama masih kosong, jadi suntingan
God Mode tidak ditimpa. Mundur tidak mengubah data; kolomnya ikut terhapus.
"""

from django.conf import settings
from django.db import migrations, models

# slug -> (nama benih 2.17.0, nama aplikasi, deskripsi)
APLIKASI = {
    "inquiry": (
        "Inquiry",
        "Inquiry Stock",
        "Match customer inquiries, quotations and invoices against the SAP stock export.",
    ),
    "tera": (
        "Tera",
        "Tera",
        "Check a supplier's invoice and packing list against SAP PR and PO exports, line by line.",
    ),
    "cipl-saipem": (
        "CIPL Saipem",
        "CIPL Saipem",
        "Build Saipem CIPL invoice and packing-list workbooks from SO lists and vendor packing lists.",
    ),
    "sap-export": (
        "SAP Export",
        "SAP Export",
        "Scheduled exports of SAP S/4HANA Cloud list reports to the network share.",
    ),
    "sap-material": (
        "SAP Material",
        "SAP Automation",
        "Run SAP S/4HANA Cloud tasks such as material master creation without the clicking.",
    ),
    "yard-visualizer": (
        "Yard Visualizer",
        "Yard Planner",
        "Plan where pipe stock goes in Yards A to D, with a reason for each item.",
    ),
}


def _isi(apps, schema_editor):
    AplikasiInternal = apps.get_model("db", "AplikasiInternal")
    Application = apps.get_model(settings.OAUTH2_PROVIDER_APPLICATION_MODEL)
    for a in AplikasiInternal.objects.filter(slug__in=APLIKASI):
        nama_benih, nama, deskripsi = APLIKASI[a.slug]
        ubah = []
        if a.nama == nama_benih and nama != nama_benih:
            a.nama = nama
            ubah.append("nama")
            Application.objects.filter(pk=a.application_id).update(name=nama)
        if not a.deskripsi:
            a.deskripsi = deskripsi
            ubah.append("deskripsi")
        if ubah:
            a.save(update_fields=ubah)


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0191_nav_laporan_progres"),
        migrations.swappable_dependency(settings.OAUTH2_PROVIDER_APPLICATION_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="aplikasiinternal",
            name="deskripsi",
            field=models.CharField(blank=True, default="", max_length=200),
        ),
        migrations.RunPython(_isi, migrations.RunPython.noop),
    ]
