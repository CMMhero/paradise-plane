# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: SSO aplikasi internal (AplikasiInternal, AksesAplikasi)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import django.db.models.deletion
import uuid
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0187_tingkat_asisten_manager"),
        migrations.swappable_dependency(settings.OAUTH2_PROVIDER_APPLICATION_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="AplikasiInternal",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Last Modified At")),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True
                    ),
                ),
                ("slug", models.SlugField(max_length=64, unique=True)),
                ("nama", models.CharField(max_length=120)),
                ("base_url", models.URLField(max_length=255)),
                ("aktif", models.BooleanField(default=False)),
                (
                    "peran_bawaan",
                    models.CharField(
                        choices=[("member", "Member"), ("none", "No access")], default="member", max_length=16
                    ),
                ),
                (
                    "application",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="aplikasi_internal",
                        to=settings.OAUTH2_PROVIDER_APPLICATION_MODEL,
                    ),
                ),
                (
                    "created_by",
                    models.ForeignKey(
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="%(class)s_created_by",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Created By",
                    ),
                ),
                (
                    "updated_by",
                    models.ForeignKey(
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="%(class)s_updated_by",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Last Modified By",
                    ),
                ),
            ],
            options={
                "verbose_name": "Internal app",
                "verbose_name_plural": "Internal apps",
                "db_table": "aplikasi_internal",
                "ordering": ("nama",),
            },
        ),
        migrations.CreateModel(
            name="AksesAplikasi",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="Created At")),
                ("updated_at", models.DateTimeField(auto_now=True, verbose_name="Last Modified At")),
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True
                    ),
                ),
                (
                    "peran",
                    models.CharField(
                        choices=[("admin", "Admin"), ("member", "Member"), ("none", "No access")], max_length=16
                    ),
                ),
                (
                    "created_by",
                    models.ForeignKey(
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="%(class)s_created_by",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Created By",
                    ),
                ),
                (
                    "updated_by",
                    models.ForeignKey(
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="%(class)s_updated_by",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Last Modified By",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="akses_aplikasi",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "aplikasi",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE, related_name="akses", to="db.aplikasiinternal"
                    ),
                ),
            ],
            options={
                "verbose_name": "App access override",
                "verbose_name_plural": "App access overrides",
                "db_table": "akses_aplikasi",
                "constraints": [
                    models.UniqueConstraint(fields=("user", "aplikasi"), name="akses_aplikasi_unik_per_user")
                ],
            },
        ),
    ]
