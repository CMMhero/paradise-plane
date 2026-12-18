# Kustomisasi Paradise Task Tracker: menu grup Workspace bisa disembunyikan lagi
#
# Sejak 2.11 sidebar menampilkan SEMUA menu grup Workspace dan mengabaikan
# `is_pinned`. Mulai 2.25.0 `is_pinned` false berarti menu itu disembunyikan
# orangnya lewat Customize navigation. Baris lama bisa masih menyimpan false dari
# masa tombol More, jadi semuanya disetel true supaya tidak ada menu yang hilang
# diam-diam: sidebar tiap orang tetap persis seperti sebelum rilis ini.
# Idempotent; baris baru sesudahnya mengikuti bawaan God Mode (`navigasi.pinned`).
#
# Bawaan God Mode itu sendiri juga bisa menyimpan false: `simpan_bawaan` menulis
# SELURUH kamus `navigasi.pinned`, dan God Mode sudah punya saklar tiap menu
# Workspace sebelum rilis ini, saat saklarnya belum berpengaruh apa pun. Tanpa
# langkah kedua, member baru dan tombol "Apply to all" akan menyembunyikan menu
# yang tidak pernah dimaksud disembunyikan. Jadi false lama di bawaan ikut
# dikembalikan ke true. False yang ditulis SESUDAH rilis ini disengaja.
import json

from django.db import migrations

# Cermin KUNCI di plane/utils/bawaan_member.py.
KUNCI_BAWAAN = "PARADISE_BAWAAN_MEMBER"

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


def pulihkan_bawaan_god_mode(apps, schema_editor):
    InstanceConfiguration = apps.get_model("license", "InstanceConfiguration")
    baris = InstanceConfiguration.objects.filter(key=KUNCI_BAWAAN).first()
    if baris is None or not baris.value:
        return
    try:
        bawaan = json.loads(baris.value)
    except (TypeError, ValueError):
        return
    navigasi = bawaan.get("navigasi") if isinstance(bawaan, dict) else None
    semat = navigasi.get("pinned") if isinstance(navigasi, dict) else None
    if not isinstance(semat, dict):
        return
    berubah = [kunci for kunci in MENU_WORKSPACE if semat.get(kunci) is False]
    if not berubah:
        return
    for kunci in berubah:
        semat[kunci] = True
    baris.value = json.dumps(bawaan)
    baris.save(update_fields=["value", "updated_at"])


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0198_divisi_emoji"),
        ("license", "0006_instance_is_current_version_deprecated"),
    ]

    operations = [
        migrations.RunPython(tampilkan_semua, migrations.RunPython.noop),
        migrations.RunPython(pulihkan_bawaan_god_mode, migrations.RunPython.noop),
    ]
