# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi (passkey, autentikator, QR, kode pemulihan)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Cara masuk tanpa kata sandi. Panduan: paradise/MASUK.md.

Semua dihapus KERAS (bukan soft delete): passkey atau rahasia autentikator yang
"terhapus" tapi masih tersimpan tetap bisa dipakai siapa pun yang membaca tabelnya.
Aturan, saklar, dan alur ada di plane/authentication/masuk/.
"""

import uuid

from django.db import models

from ..mixins import TimeAuditModel


class KunciSandi(TimeAuditModel):
    """Satu passkey (kredensial WebAuthn yang bisa ditemukan) milik satu akun."""

    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    user = models.ForeignKey("db.User", related_name="kunci_sandi", on_delete=models.CASCADE)
    # base64url tanpa padding, persis `id` yang dikirim peramban. Unik di seluruh
    # instance: masuk dengan passkey mencari pemiliknya dari sini.
    credential_id = models.CharField(max_length=1400, unique=True)
    # Kunci publik COSE apa adanya dari attestation.
    public_key = models.BinaryField()
    sign_count = models.BigIntegerField(default=0)
    # "internal", "hybrid", "usb", ... dari peramban, untuk allowCredentials.
    transports = models.JSONField(default=list)
    aaguid = models.CharField(max_length=36, blank=True, default="")
    # Tersalin ke awan (iCloud Keychain, Google Password Manager): bisa dipakai di perangkat lain.
    tersinkron = models.BooleanField(default=False)
    nama = models.CharField(max_length=64)
    terakhir_dipakai = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kunci_sandi"
        verbose_name = "Passkey"
        verbose_name_plural = "Passkeys"
        ordering = ("created_at",)

    def __str__(self):
        return f"{self.user_id} {self.nama}"


class Autentikator(TimeAuditModel):
    """Aplikasi autentikator (TOTP, 30 detik, 6 digit, SHA1) milik satu akun.

    `aktif_sejak` kosong = pendaftaran belum dikonfirmasi dengan kode; baris
    seperti itu tidak pernah dipakai untuk masuk. `langkah_terakhir` = langkah 30
    detik terakhir yang diterima: kode dari langkah yang sama atau lebih lama
    ditolak, jadi satu kode tidak bisa dipakai dua kali.
    """

    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    user = models.OneToOneField("db.User", related_name="autentikator", on_delete=models.CASCADE)
    # Rahasia base32, dienkripsi dengan SECRET_KEY (plane.license.utils.encryption).
    rahasia = models.TextField()
    aktif_sejak = models.DateTimeField(null=True, blank=True)
    langkah_terakhir = models.BigIntegerField(default=0)
    terakhir_dipakai = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "autentikator"
        verbose_name = "Authenticator app"
        verbose_name_plural = "Authenticator apps"


class KodePemulihan(TimeAuditModel):
    """Satu kode pemulihan sekali pakai. Disimpan sebagai hash, tidak pernah teks asli."""

    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    user = models.ForeignKey("db.User", related_name="kode_pemulihan", on_delete=models.CASCADE)
    sandi = models.CharField(max_length=256)
    dipakai_pada = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "kode_pemulihan"
        verbose_name = "Recovery code"
        verbose_name_plural = "Recovery codes"


class PermintaanMasukQr(TimeAuditModel):
    """Komputer minta masuk; ponsel yang sudah masuk menyetujuinya lewat QR.

    Status hanya bergerak maju: menunggu -> disetujui -> ditukar, atau
    menunggu -> ditolak. Lewat `kedaluwarsa_pada` permintaan mati apa pun
    statusnya. Baris yang disetujui adalah jejak siapa menyetujui dari mana.
    """

    class Status(models.TextChoices):
        MENUNGGU = "menunggu", "Pending"
        DISETUJUI = "disetujui", "Approved"
        DITOLAK = "ditolak", "Denied"
        DITUKAR = "ditukar", "Used"

    id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, primary_key=True)
    # Bagian alamat di QR (256 bit). Tidak memberi apa-apa tanpa rahasia di cookie komputer.
    token = models.CharField(max_length=64, unique=True)
    # sha256 hex rahasia yang hanya ada di cookie komputer peminta.
    rahasia_hash = models.CharField(max_length=64)
    # Angka dua digit di layar komputer, dan tiga pilihan yang ditawarkan ke ponsel.
    angka = models.PositiveSmallIntegerField()
    pilihan = models.JSONField(default=list)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.MENUNGGU)
    kedaluwarsa_pada = models.DateTimeField(db_index=True)
    ip_peminta = models.CharField(max_length=255, blank=True, default="")
    ua_peminta = models.TextField(blank=True, default="")
    # Yang menyetujui (atau menolak) dari ponsel.
    user = models.ForeignKey(
        "db.User", related_name="persetujuan_masuk_qr", on_delete=models.CASCADE, null=True, blank=True
    )
    diputuskan_pada = models.DateTimeField(null=True, blank=True)
    ip_penyetuju = models.CharField(max_length=255, blank=True, default="")
    ua_penyetuju = models.TextField(blank=True, default="")
    ditukar_pada = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "permintaan_masuk_qr"
        verbose_name = "QR sign-in request"
        verbose_name_plural = "QR sign-in requests"
        ordering = ("-created_at",)
