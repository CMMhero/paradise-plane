# Kustomisasi Paradise Task Tracker: password bawaan yang terlacak (God Mode > Default password)
#
# Akun yang masih memakai "P@ssw0rd" diberi SATU hash bersama, supaya God Mode bisa
# menghitung dan menggantinya sekaligus tanpa `check_password` per akun (lihat
# plane/utils/password_bawaan.py). Password-nya tidak berubah: yang diganti hanya
# garam hash-nya. Sekali jalan, sekitar 0,3 detik per akun.
from django.contrib.auth.hashers import check_password, make_password
from django.db import migrations

PABRIK = "P@ssw0rd"


def tandai_password_bawaan(apps, schema_editor):
    from plane.license.utils.encryption import encrypt_data

    User = apps.get_model("db", "User")
    InstanceConfiguration = apps.get_model("license", "InstanceConfiguration")

    bersama = make_password(PABRIK)
    ids = [
        pk
        for pk, hash_akun in User.objects.filter(is_bot=False).values_list("pk", "password")
        if hash_akun and check_password(PABRIK, hash_akun)
    ]
    if ids:
        User.objects.filter(pk__in=ids).update(password=bersama)

    InstanceConfiguration.objects.update_or_create(
        key="PARADISE_DEFAULT_PASSWORD",
        defaults={"value": encrypt_data(PABRIK), "category": "PARADISE", "is_encrypted": True},
    )
    InstanceConfiguration.objects.update_or_create(
        key="PARADISE_DEFAULT_PASSWORD_HASH",
        defaults={"value": bersama, "category": "PARADISE", "is_encrypted": False},
    )


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0196_lepas_langganan_tugas_selesai"),
        ("license", "0006_instance_is_current_version_deprecated"),
    ]

    operations = [migrations.RunPython(tandai_password_bawaan, migrations.RunPython.noop)]
