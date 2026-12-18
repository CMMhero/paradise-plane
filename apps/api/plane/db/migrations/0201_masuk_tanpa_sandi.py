# Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi (paradise/MASUK.md)
#
# Empat tabel baru, tidak menyentuh tabel lama: passkey, aplikasi autentikator,
# kode pemulihan, dan permintaan masuk lewat QR.
#
# Bernomor 0201 karena 0198-0200 sudah dipakai cabang lain di jalur rilis yang
# sama (divisi_emoji, tampilkan_menu_workspace, issue_completed_by). Saat cabang
# ini digabung sesudah mereka, `dependencies` harus menunjuk 0200_issue_completed_by.
import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0197_password_bawaan_terlacak"),
    ]

    operations = [
        migrations.CreateModel(
            name="KunciSandi",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Last Modified At")),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True
                    ),
                ),
                ("credential_id", models.CharField(max_length=1400, unique=True)),
                ("public_key", models.BinaryField()),
                ("sign_count", models.BigIntegerField(default=0)),
                ("transports", models.JSONField(default=list)),
                ("aaguid", models.CharField(blank=True, default="", max_length=36)),
                ("tersinkron", models.BooleanField(default=False)),
                ("nama", models.CharField(max_length=64)),
                ("terakhir_dipakai", models.DateTimeField(blank=True, null=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="kunci_sandi",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Passkey",
                "verbose_name_plural": "Passkeys",
                "db_table": "kunci_sandi",
                "ordering": ("created_at",),
            },
        ),
        migrations.CreateModel(
            name="Autentikator",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Last Modified At")),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True
                    ),
                ),
                ("rahasia", models.TextField()),
                ("aktif_sejak", models.DateTimeField(blank=True, null=True)),
                ("langkah_terakhir", models.BigIntegerField(default=0)),
                ("terakhir_dipakai", models.DateTimeField(blank=True, null=True)),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="autentikator",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Authenticator app",
                "verbose_name_plural": "Authenticator apps",
                "db_table": "autentikator",
            },
        ),
        migrations.CreateModel(
            name="KodePemulihan",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Last Modified At")),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True
                    ),
                ),
                ("sandi", models.CharField(max_length=256)),
                ("dipakai_pada", models.DateTimeField(blank=True, null=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="kode_pemulihan",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Recovery code",
                "verbose_name_plural": "Recovery codes",
                "db_table": "kode_pemulihan",
            },
        ),
        migrations.CreateModel(
            name="PermintaanMasukQr",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Last Modified At")),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True
                    ),
                ),
                ("token", models.CharField(max_length=64, unique=True)),
                ("rahasia_hash", models.CharField(max_length=64)),
                ("angka", models.PositiveSmallIntegerField()),
                ("pilihan", models.JSONField(default=list)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("menunggu", "Pending"),
                            ("disetujui", "Approved"),
                            ("ditolak", "Denied"),
                            ("ditukar", "Used"),
                        ],
                        default="menunggu",
                        max_length=16,
                    ),
                ),
                ("kedaluwarsa_pada", models.DateTimeField(db_index=True)),
                ("ip_peminta", models.CharField(blank=True, default="", max_length=255)),
                ("ua_peminta", models.TextField(blank=True, default="")),
                ("diputuskan_pada", models.DateTimeField(blank=True, null=True)),
                ("ip_penyetuju", models.CharField(blank=True, default="", max_length=255)),
                ("ua_penyetuju", models.TextField(blank=True, default="")),
                ("ditukar_pada", models.DateTimeField(blank=True, null=True)),
                (
                    "user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="persetujuan_masuk_qr",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "QR sign-in request",
                "verbose_name_plural": "QR sign-in requests",
                "db_table": "permintaan_masuk_qr",
                "ordering": ("-created_at",),
            },
        ),
    ]
