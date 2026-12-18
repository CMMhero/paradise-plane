# Kustomisasi Paradise Task Tracker: menu grup Workspace bisa disembunyikan lagi
#
# Sejak 2.11 sidebar menampilkan SEMUA menu grup Workspace dan mengabaikan
# `is_pinned`. Mulai 2.25.0 `is_pinned` false berarti menu itu disembunyikan
# orangnya lewat Customize navigation. Baris lama bisa masih menyimpan false dari
# masa tombol More, jadi semuanya disetel true supaya tidak ada menu yang hilang
# diam-diam: sidebar tiap orang tetap persis seperti sebelum rilis ini.
# Idempotent; baris baru sesudahnya mengikuti bawaan God Mode (`navigasi.pinned`).
from django.db import migrations

# Cermin NAV_WORKSPACE di plane/utils/bawaan_member.py pada saat migrasi ini ditulis.
MENU_WORKSPACE = (
    "views",
    "analytics",
    "dashboard_divisi",
    "kinerja",
    "laporan_progres",
    "initiatives",
    "persetujuan",
    "tugas_lintas_divisi",
    "chat",
    "pengumuman",
    "wiki",
    "archives",
)


def tampilkan_semua(apps, schema_editor):
    WorkspaceUserPreference = apps.get_model("db", "WorkspaceUserPreference")
    WorkspaceUserPreference.objects.filter(key__in=MENU_WORKSPACE, is_pinned=False).update(is_pinned=True)


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0198_divisi_emoji"),
    ]

    operations = [
        migrations.RunPython(tampilkan_semua, migrations.RunPython.noop),
    ]
