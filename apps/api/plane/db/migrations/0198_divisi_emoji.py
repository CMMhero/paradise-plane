# Kustomisasi Paradise Task Tracker: emoji divisi + logo emoji project departemen
#
# Kolom `Divisi.emoji`, lalu isi data lama dari nama/kode (utils/emoji_organisasi.py).
# Idempotent: hanya divisi ber-emoji kosong dan project ber-logo kosong yang disentuh,
# jadi pilihan manual dan logo yang sudah ada tidak pernah tertimpa.
from django.db import migrations, models

from plane.utils.emoji_organisasi import logo_props_emoji, pilih_emoji


def isi_emoji(apps, schema_editor):
    Divisi = apps.get_model("db", "Divisi")
    DepartemenProject = apps.get_model("db", "DepartemenProject")
    Project = apps.get_model("db", "Project")

    for divisi in Divisi.objects.filter(emoji=""):
        Divisi.objects.filter(pk=divisi.pk).update(emoji=pilih_emoji(divisi.nama, divisi.kode))

    for peta in DepartemenProject.objects.select_related("departemen", "project"):
        project = peta.project
        if project.logo_props:
            continue
        Project.objects.filter(pk=project.pk, logo_props={}).update(
            logo_props=logo_props_emoji(peta.departemen.nama, peta.departemen.kode)
        )


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0197_password_bawaan_terlacak"),
    ]

    operations = [
        migrations.AddField(
            model_name="divisi",
            name="emoji",
            field=models.CharField(blank=True, default="", max_length=16),
        ),
        migrations.RunPython(isi_emoji, migrations.RunPython.noop),
    ]
