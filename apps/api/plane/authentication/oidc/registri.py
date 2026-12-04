# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: daftarkan dan ubah aplikasi internal SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu pintu untuk membuat dan mengubah `AplikasiInternal` beserta klien DOT-nya.

Dipakai God Mode (plane/license/api/views/aplikasi.py) dan perintah benih
`daftarkan_aplikasi_internal`. Rahasia klien disimpan ter-hash oleh DOT; nilai
polosnya hanya dikembalikan sekali dari `daftarkan` dan `ganti_rahasia`.
"""

from dataclasses import dataclass

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator
from django.db import transaction
from django.utils.text import slugify
from oauth2_provider.generators import generate_client_secret
from oauth2_provider.models import get_application_model

from plane.authentication.oidc.akses import cabut_token, peran_dari
from plane.authentication.oidc.peran import baca_katalog, pesan_peran_salah, peran_sah
from plane.db.models import TANPA_AKSES, AksesAplikasi, AplikasiInternal, katalog_awal

Application = get_application_model()


@dataclass(frozen=True)
class DataAplikasi:
    slug: str
    nama: str
    base_url: str
    redirect_uris: tuple[str, ...] = ()
    post_logout_redirect_uris: tuple[str, ...] = ()
    aktif: bool = False
    peran_bawaan: str = "member"
    deskripsi: str = ""
    # ((kunci, label), ...) berurutan. Hanya dipakai saat mendaftarkan; sesudahnya
    # katalog diubah lewat peran.ganti_katalog (ada pemeriksaan pemakaian).
    daftar_peran: tuple[tuple[str, str], ...] = tuple((p["key"], p["label"]) for p in katalog_awal())

    @property
    def katalog(self) -> list[dict]:
        return [{"key": k, "label": label} for k, label in self.daftar_peran]


def _uris(nilai) -> tuple[str, ...]:
    if nilai is None:
        return ()
    if isinstance(nilai, str):
        nilai = nilai.split()
    if not isinstance(nilai, (list, tuple)) or not all(isinstance(u, str) for u in nilai):
        raise ValidationError("URIs must be a list of strings.")
    return tuple(dict.fromkeys(u.strip() for u in nilai if u.strip()))


def baca_data(masukan: dict, lama: DataAplikasi | None = None) -> DataAplikasi:
    """Parse body God Mode (kunci Inggris) jadi `DataAplikasi`; ValidationError kalau salah."""

    def ambil(kunci, bawaan):
        return masukan[kunci] if kunci in masukan else bawaan

    slug = str(ambil("slug", lama.slug if lama else "") or "").strip()
    if slug != slugify(slug) or not slug:
        raise ValidationError("Slug may only contain lowercase letters, digits and hyphens.")
    nama = str(ambil("name", lama.nama if lama else "") or "").strip()
    if not nama or len(nama) > 120:
        raise ValidationError("Name is required (at most 120 characters).")
    deskripsi = str(ambil("description", lama.deskripsi if lama else "") or "").strip()
    if len(deskripsi) > 200:
        raise ValidationError("Description is at most 200 characters.")
    base_url = str(ambil("base_url", lama.base_url if lama else "") or "").strip()
    URLValidator(schemes=["http", "https"])(base_url)
    aktif = ambil("is_active", lama.aktif if lama else False)
    if not isinstance(aktif, bool):
        raise ValidationError("is_active must be true or false.")
    if lama is None:
        katalog = baca_katalog(masukan["roles"]) if "roles" in masukan else katalog_awal()
    elif "roles" in masukan:
        raise ValidationError("Change an app's roles on its Roles screen (PUT .../roles/).")
    else:
        katalog = lama.katalog
    kunci = [p["key"] for p in katalog]
    peran_bawaan = ambil("default_role", lama.peran_bawaan if lama else ("member" if "member" in kunci else kunci[0]))
    if peran_bawaan != TANPA_AKSES and peran_bawaan not in kunci:
        raise ValidationError(f"default_role must be one of this app's roles ({', '.join(kunci)}) or none.")
    data = DataAplikasi(
        slug=slug,
        nama=nama,
        base_url=base_url,
        redirect_uris=_uris(ambil("redirect_uris", lama.redirect_uris if lama else ())),
        post_logout_redirect_uris=_uris(
            ambil("post_logout_redirect_uris", lama.post_logout_redirect_uris if lama else ())
        ),
        aktif=aktif,
        peran_bawaan=peran_bawaan,
        deskripsi=deskripsi,
        daftar_peran=tuple((p["key"], p["label"]) for p in katalog),
    )
    if data.aktif and not data.redirect_uris:
        raise ValidationError("Add at least one redirect URI before turning the app on.")
    return data


def data_dari(aplikasi: AplikasiInternal) -> DataAplikasi:
    app = aplikasi.application
    return DataAplikasi(
        slug=aplikasi.slug,
        nama=aplikasi.nama,
        base_url=aplikasi.base_url,
        redirect_uris=tuple(app.redirect_uris.split()),
        post_logout_redirect_uris=tuple(app.post_logout_redirect_uris.split()),
        aktif=aplikasi.aktif,
        peran_bawaan=aplikasi.peran_bawaan,
        deskripsi=aplikasi.deskripsi,
        daftar_peran=tuple((p["key"], p["label"]) for p in aplikasi.daftar_peran or []),
    )


def _terapkan(app, data: DataAplikasi) -> None:
    app.name = data.nama
    app.redirect_uris = " ".join(data.redirect_uris)
    app.post_logout_redirect_uris = " ".join(data.post_logout_redirect_uris)
    if data.redirect_uris:
        # Validasi DOT: skema yang diizinkan, tanpa fragmen, dst.
        app.clean()


def daftarkan(data: DataAplikasi, oleh=None) -> tuple[AplikasiInternal, str]:
    """Buat klien OIDC rahasia (authorization code + PKCE, RS256). Balikkan (aplikasi, rahasia polos)."""
    if AplikasiInternal.objects.filter(slug=data.slug).exists():
        raise ValidationError(f"An app with slug '{data.slug}' already exists.")
    rahasia = generate_client_secret()
    app = Application(
        client_type=Application.CLIENT_CONFIDENTIAL,
        authorization_grant_type=Application.GRANT_AUTHORIZATION_CODE,
        algorithm=Application.RS256_ALGORITHM,
        # Aplikasi milik sendiri: tidak ada layar persetujuan; aksesnya dijaga AksesAplikasi.
        skip_authorization=True,
        client_secret=rahasia,
        hash_client_secret=True,
    )
    _terapkan(app, data)
    with transaction.atomic():
        app.save()
        aplikasi = AplikasiInternal.objects.create(
            slug=data.slug,
            nama=data.nama,
            deskripsi=data.deskripsi,
            base_url=data.base_url,
            application=app,
            aktif=data.aktif,
            peran_bawaan=data.peran_bawaan,
            daftar_peran=data.katalog,
            created_by=oleh,
        )
    return aplikasi, rahasia


def ubah(aplikasi: AplikasiInternal, data: DataAplikasi, oleh=None) -> None:
    """Simpan data aplikasi. Katalog peran tidak diubah di sini (lihat peran.ganti_katalog).

    Token dicabut seketika untuk setiap orang yang peran efektifnya berubah:
    semua orang kalau aplikasi dimatikan; semua orang tanpa pengecualian kalau
    peran bawaan berganti (ke none atau ke peran lain), supaya aplikasi tidak
    memakai peran lama sampai satu jam lagi.
    """
    if AplikasiInternal.objects.filter(slug=data.slug).exclude(pk=aplikasi.pk).exists():
        raise ValidationError(f"An app with slug '{data.slug}' already exists.")
    app = aplikasi.application
    _terapkan(app, data)
    with transaction.atomic():
        # Kunci baris: katalog yang disunting bersamaan tidak boleh menghapus
        # kunci yang sedang dijadikan peran bawaan.
        terkini = AplikasiInternal.objects.select_for_update().get(pk=aplikasi.pk)
        if not peran_sah(terkini, data.peran_bawaan):
            raise ValidationError(pesan_peran_salah(terkini))
        dimatikan = aplikasi.aktif and not data.aktif
        bawaan_berubah = peran_dari(terkini, None) != peran_dari(
            AplikasiInternal(daftar_peran=terkini.daftar_peran, peran_bawaan=data.peran_bawaan), None
        )
        app.save()
        aplikasi.slug, aplikasi.nama, aplikasi.base_url = data.slug, data.nama, data.base_url
        aplikasi.deskripsi = data.deskripsi
        aplikasi.aktif, aplikasi.peran_bawaan = data.aktif, data.peran_bawaan
        aplikasi.daftar_peran = terkini.daftar_peran
        aplikasi.updated_by = oleh
        aplikasi.save()
        if dimatikan:
            cabut_token(app)
        elif bawaan_berubah:
            # Orang dengan pengecualian tidak terpengaruh peran bawaan.
            pengecualian = AksesAplikasi.objects.filter(aplikasi=aplikasi).values_list("user_id", flat=True)
            cabut_token(app, kecuali_user_ids=list(pengecualian))


def ganti_rahasia(aplikasi: AplikasiInternal) -> str:
    """Rahasia baru; yang lama langsung tidak berlaku. Token yang beredar tetap hidup."""
    rahasia = generate_client_secret()
    app = aplikasi.application
    app.client_secret = rahasia
    app.save()
    return rahasia
