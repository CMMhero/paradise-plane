# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: login Space untuk aplikasi internal (SSO)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Aplikasi internal yang login lewat akun Space, dan siapa yang boleh masuk.

`AplikasiInternal` membungkus satu klien OIDC django-oauth-toolkit (`Application`)
dan membawa katalog perannya sendiri (`daftar_peran`, berurutan, mis. superadmin,
admin, pic, user) plus `peran_bawaan`: peran setiap akun Space aktif yang tidak
punya pengecualian, termasuk orang yang baru bergabung nanti. `AksesAplikasi`
adalah PENGECUALIAN per orang (salah satu kunci katalog, atau none = tanpa
akses). Tidak ada baris = peran bawaan aplikasi. Kunci peran itulah yang dikirim
ke aplikasi sebagai klaim `role`; validasinya ada di
plane/authentication/oidc/peran.py, bukan di choices kolom. Keduanya dihapus KERAS (bukan soft delete): baris yang
"terhapus" tapi masih ada di tabel justru mengaburkan aturan akses.
Jejak siapa mengubah apa ada di audit God Mode.
"""

import uuid

from django.db import models

from ..mixins import TimeAuditModel, UserAuditModel


# Peran bawaan yang selalu ada: tanpa akses. Bukan bagian katalog dan tidak bisa
# dipakai sebagai kunci peran.
TANPA_AKSES = "none"


def katalog_awal() -> list[dict]:
    """Katalog aplikasi baru (dan semua aplikasi sebelum 2.19.0)."""
    return [{"key": "admin", "label": "Admin"}, {"key": "member", "label": "Member"}]


class AplikasiInternal(TimeAuditModel, UserAuditModel):
    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    slug = models.SlugField(max_length=64, unique=True)
    nama = models.CharField(max_length=120)
    # Satu kalimat di layar masuk Space saat orang masuk ke aplikasi ini.
    deskripsi = models.CharField(max_length=200, blank=True, default="")
    base_url = models.URLField(max_length=255)
    application = models.OneToOneField(
        "oauth2_provider.Application",
        related_name="aplikasi_internal",
        on_delete=models.CASCADE,
    )
    aktif = models.BooleanField(default=False)
    # Katalog peran berurutan: [{"key": "admin", "label": "Admin"}, ...]. JSON,
    # bukan tabel anak: selalu dibaca dan ditulis utuh, urutannya bagian data,
    # dan acuannya (peran_bawaan, AksesAplikasi.peran) cukup kunci string.
    daftar_peran = models.JSONField(default=katalog_awal)
    # Salah satu kunci `daftar_peran`, atau "none".
    peran_bawaan = models.CharField(max_length=32, default="member")

    class Meta:
        db_table = "aplikasi_internal"
        verbose_name = "Internal app"
        verbose_name_plural = "Internal apps"
        ordering = ("nama",)

    def __str__(self):
        return self.nama

    @property
    def kunci_peran(self) -> list[str]:
        return [p["key"] for p in self.daftar_peran or []]

    @property
    def logo_url(self) -> str:
        # Kontrak SSO.md: setiap aplikasi menyajikan /favicon.svg tanpa login.
        return f"{self.base_url.rstrip('/')}/favicon.svg"


class AksesAplikasi(TimeAuditModel, UserAuditModel):
    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    user = models.ForeignKey("db.User", related_name="akses_aplikasi", on_delete=models.CASCADE)
    aplikasi = models.ForeignKey(AplikasiInternal, related_name="akses", on_delete=models.CASCADE)
    # Salah satu kunci `aplikasi.daftar_peran`, atau "none". Dicek saat ditulis.
    peran = models.CharField(max_length=32)

    class Meta:
        db_table = "akses_aplikasi"
        verbose_name = "App access override"
        verbose_name_plural = "App access overrides"
        constraints = [models.UniqueConstraint(fields=("user", "aplikasi"), name="akses_aplikasi_unik_per_user")]

    def __str__(self):
        return f"{self.user_id} {self.aplikasi_id} {self.peran}"
