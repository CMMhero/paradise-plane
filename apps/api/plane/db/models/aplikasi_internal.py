# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: login Space untuk aplikasi internal (SSO)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Aplikasi internal yang login lewat akun Space, dan siapa yang boleh masuk.

`AplikasiInternal` membungkus satu klien OIDC django-oauth-toolkit (`Application`).
`AksesAplikasi` adalah izin per orang per aplikasi. Tidak ada baris = tidak ada
akses; itu bawaan untuk semua orang. Keduanya dihapus KERAS (bukan soft delete):
baris yang "terhapus" tapi masih ada di tabel justru membuka celah aturan akses.
Jejak siapa mengubah apa ada di audit God Mode.
"""

import uuid

from django.db import models

from ..mixins import TimeAuditModel, UserAuditModel


class PeranAplikasi(models.TextChoices):
    ADMIN = "admin", "Admin"
    MEMBER = "member", "Member"


class AplikasiInternal(TimeAuditModel, UserAuditModel):
    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    slug = models.SlugField(max_length=64, unique=True)
    nama = models.CharField(max_length=120)
    base_url = models.URLField(max_length=255)
    application = models.OneToOneField(
        "oauth2_provider.Application",
        related_name="aplikasi_internal",
        on_delete=models.CASCADE,
    )
    aktif = models.BooleanField(default=False)

    class Meta:
        db_table = "aplikasi_internal"
        verbose_name = "Internal app"
        verbose_name_plural = "Internal apps"
        ordering = ("nama",)

    def __str__(self):
        return self.nama


class AksesAplikasi(TimeAuditModel, UserAuditModel):
    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    user = models.ForeignKey("db.User", related_name="akses_aplikasi", on_delete=models.CASCADE)
    aplikasi = models.ForeignKey(AplikasiInternal, related_name="akses", on_delete=models.CASCADE)
    peran = models.CharField(max_length=16, choices=PeranAplikasi.choices)

    class Meta:
        db_table = "akses_aplikasi"
        verbose_name = "App access"
        verbose_name_plural = "App access"
        constraints = [models.UniqueConstraint(fields=("user", "aplikasi"), name="akses_aplikasi_unik_per_user")]

    def __str__(self):
        return f"{self.user_id} {self.aplikasi_id} {self.peran}"
