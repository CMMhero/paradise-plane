# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: paket kartu Plaza (harian gratis + hadiah) hanya di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Paket kartu Plaza di God Mode: `/api/instances/plaza/packs/...`.

Pola sama dengan `kata_pipa.py`: endpoint khusus instance admin mencetak token Plaza
60 detik ber-`role: "admin"` untuk admin yang bertindak, lalu memanggil
`/api/collection/admin/...` di Plaza dari server ke server lewat `PLAZA_INTERNAL_URL`.

- `plaza/packs/daily/`          GET/PUT  paket harian gratis
- `plaza/packs/options/`        GET      pilihan penerima (divisi, departemen, level, member)
- `plaza/packs/gifts/`          GET      riwayat hadiah, POST kirim hadiah
- `plaza/packs/gifts/preview/`  POST     pratinjau tanpa mengirim

Isian divalidasi di sini sebelum Plaza dipanggil. Token tidak pernah masuk pesan galat
maupun log. Hadiah yang diulang (`already_sent`) tidak menulis entri audit kedua:
pengiriman pertamanya sudah tercatat.
"""

# Python imports
import logging
import re
import uuid

# Third party imports
import requests
from auditlog.models import LogEntry
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.license.api.views.base import BaseAPIView
from plane.license.api.views.kata_pipa import _SesiDenganTantangan, _token_admin, alamat_internal
from plane.license.audit_godmode import catat_godmode
from plane.plaza.autentikasi import konfigurasi_plaza
from plane.plaza.token import kunci_oidc

JALUR_DASAR = "/api/collection/admin"
BATAS_BACA_DETIK = 5
BATAS_KIRIM_DETIK = 30
JENIS_PAKET = ("mini", "standard", "premium", "deluxe", "elite", "god")
# Paket item (sejak 2.48) hanya bisa dihadiahkan, bukan jadi paket harian, dan tidak punya kategori.
JENIS_PAKET_ITEM = ("wardrobe", "gadget", "style")
MAKS_PANJANG_KATEGORI = 64
POLA_KATEGORI = re.compile(r"[a-z0-9_-]+")
LEVEL = (
    "staff",
    "leader",
    "supervisor",
    "assistant_manager",
    "manager",
    "branch_manager",
    "secretary",
    "director",
)
MAKS_JUMLAH = 50
MAKS_PESAN = 200
MAKS_ANGGOTA = 2000
MAKS_ID = 500
MAKS_PANJANG_ID = 100
BIDANG_HARIAN = {"enabled": bool, "base_tier": str, "streak_bonus": bool, "notify": bool}
# `base_category` boleh null (Mixed) dan boleh belum ada pada Plaza lama, jadi dicek terpisah.
BIDANG_HARIAN_PUT = (*BIDANG_HARIAN, "base_category")

logger = logging.getLogger("plane.api")


class _GagalPlaza(Exception):
    def __init__(self, pesan: str, kode_http: int = status.HTTP_502_BAD_GATEWAY, kode: str | None = None):
        super().__init__(pesan)
        self.pesan = pesan
        self.kode_http = kode_http
        self.kode = kode


def _galat(pesan: str, kode_http: int, kode: str | None = None) -> Response:
    isi = {"error": pesan}
    if kode:
        isi["code"] = kode
    return Response(isi, status=kode_http, headers={"Cache-Control": "no-store"})


def _ok(isi, kode_http: int = status.HTTP_200_OK) -> Response:
    return Response(isi, status=kode_http, headers={"Cache-Control": "no-store"})


def _panggil_plaza(request, metode: str, jalur: str, badan: dict | None = None, batas: int = BATAS_BACA_DETIK):
    """Kembalikan (kode_http, isi_json) untuk 200/201; selain itu lempar `_GagalPlaza`."""
    kunci = kunci_oidc()
    if kunci is None:
        raise _GagalPlaza(
            "Plaza sign-in is off: OIDC_RSA_PRIVATE_KEY is missing or invalid.", status.HTTP_503_SERVICE_UNAVAILABLE
        )
    alamat = alamat_internal()
    try:
        jawaban = requests.request(
            metode,
            f"{alamat}{JALUR_DASAR}{jalur}",
            json=badan,
            headers={"Authorization": f"Bearer {_token_admin(request, kunci)}", "Accept": "application/json"},
            timeout=batas,
            allow_redirects=False,
        )
    except requests.RequestException as galat:
        logger.warning(
            "plaza packs unreachable", extra={"method": metode, "path": jalur, "error": type(galat).__name__}
        )
        raise _GagalPlaza(
            f"Plaza did not answer at {alamat}. Check that the Plaza server is running and joined "
            "Space's network, or fix the internal address in the Plaza settings above."
        )
    kode = jawaban.status_code
    if kode in (200, 201):
        try:
            isi = jawaban.json()
        except ValueError:
            isi = None
        if not isinstance(isi, dict):
            raise _GagalPlaza("Plaza sent an answer Space could not read.")
        return kode, isi
    logger.warning("plaza packs refused", extra={"method": metode, "path": jalur, "status": kode})
    if kode == 404:
        raise _GagalPlaza(
            "Plaza has Arena turned off, or the internal address does not point at Plaza.",
            status.HTTP_404_NOT_FOUND,
        )
    if kode in (401, 403):
        raise _GagalPlaza("Plaza refused Space's sign-in. Check Plaza's OIDC_ISSUER and that your account is active.")
    if kode == 400:
        detail = _teks_detail(jawaban)
        raise _GagalPlaza(
            "Plaza refused the request." + (f" {detail}" if detail else ""), status.HTTP_400_BAD_REQUEST, "bad_request"
        )
    if kode == 409:
        raise _GagalPlaza(
            "This gift ID was already used for a different gift. Reload the form and try again.",
            status.HTTP_409_CONFLICT,
            "gift_id_reused",
        )
    if kode == 422:
        raise _GagalPlaza(
            "No active member matches these recipients, so nothing was sent.",
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "no_recipients",
        )
    if kode == 429:
        raise _GagalPlaza(
            "Too many gifts in a short time. Wait a moment and try again.",
            status.HTTP_429_TOO_MANY_REQUESTS,
            "rate_limited",
        )
    raise _GagalPlaza(f"Plaza answered with an error ({kode}).")


def _teks_detail(jawaban) -> str:
    try:
        isi = jawaban.json()
    except ValueError:
        return ""
    detail = isi.get("detail") if isinstance(isi, dict) else None
    return detail[:200] if isinstance(detail, str) else ""


def kategori_sah(nilai) -> bool:
    """Kategori paket: null (Mixed) atau id koleksi singkat. Id sebenarnya divalidasi Plaza."""
    return nilai is None or (
        isinstance(nilai, str) and len(nilai) <= MAKS_PANJANG_KATEGORI and POLA_KATEGORI.fullmatch(nilai) is not None
    )


def _harian_bersih(isi: dict) -> dict:
    """Hanya bidang paket harian yang diteruskan; bentuk lain dianggap rusak."""
    hasil = {}
    for bidang, tipe in BIDANG_HARIAN.items():
        nilai = isi.get(bidang)
        if not isinstance(nilai, tipe):
            raise _GagalPlaza("Plaza sent daily-pack settings Space could not read.")
        hasil[bidang] = nilai
    kategori = isi.get("base_category")
    if not kategori_sah(kategori):
        raise _GagalPlaza("Plaza sent daily-pack settings Space could not read.")
    hasil["base_category"] = kategori
    return hasil


def _daftar_id(nilai, nama: str) -> list[str]:
    if nilai is None:
        return []
    if (
        not isinstance(nilai, list)
        or len(nilai) > MAKS_ID
        or not all(isinstance(i, str) and 0 < len(i) <= MAKS_PANJANG_ID for i in nilai)
    ):
        raise ValueError(f"{nama} must be a list of IDs.")
    return list(dict.fromkeys(nilai))


def _penerima(nilai) -> dict:
    if not isinstance(nilai, dict):
        raise ValueError("Choose who receives the packs.")
    mode = nilai.get("mode")
    if mode == "all":
        return {"mode": "all"}
    if mode == "org":
        divisi = _daftar_id(nilai.get("division_ids"), "Divisions")
        departemen = _daftar_id(nilai.get("department_ids"), "Departments")
        level = _daftar_id(nilai.get("levels"), "Levels")
        if any(lv not in LEVEL for lv in level):
            raise ValueError("Unknown level.")
        if not (divisi or departemen or level):
            raise ValueError("Pick at least one division, department or level.")
        return {"mode": "org", "division_ids": divisi, "department_ids": departemen, "levels": level}
    if mode == "members":
        subs = _daftar_id(nilai.get("subs"), "Members")
        if not 1 <= len(subs) <= MAKS_ANGGOTA:
            raise ValueError(f"Pick 1 to {MAKS_ANGGOTA} members.")
        return {"mode": "members", "subs": subs}
    raise ValueError("Recipients must be all members, an organization filter, or specific members.")


def _badan_hadiah(data) -> dict:
    """Validasi badan `GiftPacks`; `ValueError` berisi pesan Inggris untuk admin."""
    if not isinstance(data, dict):
        raise ValueError("Send the gift as a JSON object.")
    gift_id = data.get("gift_id")
    try:
        if not isinstance(gift_id, str):
            raise ValueError
        gift_id = str(uuid.UUID(gift_id))
    except ValueError:
        raise ValueError("The gift ID must be a UUID.")
    jenis = data.get("kind")
    if jenis not in JENIS_PAKET + JENIS_PAKET_ITEM:
        raise ValueError("Unknown pack.")
    if jenis in JENIS_PAKET_ITEM and data.get("category") is not None:
        raise ValueError("An item pack has no category.")
    jumlah = data.get("count")
    if isinstance(jumlah, bool) or not isinstance(jumlah, int) or not 1 <= jumlah <= MAKS_JUMLAH:
        raise ValueError(f"Packs per member must be a whole number from 1 to {MAKS_JUMLAH}.")
    badan = {"gift_id": gift_id, "recipients": _penerima(data.get("recipients")), "kind": jenis, "count": jumlah}
    if "category" in data:
        if not kategori_sah(data["category"]):
            raise ValueError("The pack category is not valid.")
        badan["category"] = data["category"]
    pesan = data.get("message")
    if pesan is not None:
        if not isinstance(pesan, str) or len(pesan) > MAKS_PESAN:
            raise ValueError(f"The message must be text of {MAKS_PESAN} characters or fewer.")
        if pesan.strip():
            badan["message"] = pesan.strip()
    return badan


class _DasarPaket(BaseAPIView):
    authentication_classes = [_SesiDenganTantangan]

    def _jalankan(self, request, kerja):
        if konfigurasi_plaza() is None:
            return _galat("Paradise Plaza is off.", status.HTTP_404_NOT_FOUND)
        try:
            return kerja()
        except _GagalPlaza as galat:
            return _galat(galat.pesan, galat.kode_http, galat.kode)


class InstancePlazaDailyPackEndpoint(_DasarPaket):
    def get(self, request):
        def kerja():
            _, isi = _panggil_plaza(request, "GET", "/daily-pack")
            return _ok(_harian_bersih(isi))

        return self._jalankan(request, kerja)

    def put(self, request):
        data = request.data if isinstance(request.data, dict) else None
        if not data or any(k not in BIDANG_HARIAN_PUT for k in data):
            return _galat("Send at least one of: enabled, base_tier, base_category, streak_bonus, notify.", 400)
        for bidang, nilai in data.items():
            if bidang == "base_category":
                if not kategori_sah(nilai):
                    return _galat("The pack category is not valid.", 400)
            elif not isinstance(nilai, BIDANG_HARIAN[bidang]):
                return _galat(f"'{bidang}' has the wrong type.", 400)
        if "base_tier" in data and data["base_tier"] not in JENIS_PAKET:
            return _galat("Unknown pack tier.", 400)

        def kerja():
            _, sebelum = _panggil_plaza(request, "GET", "/daily-pack")
            sebelum = _harian_bersih(sebelum)
            _, sesudah = _panggil_plaza(request, "PUT", "/daily-pack", dict(data))
            sesudah = _harian_bersih(sesudah)
            berubah = {k: [sebelum[k], sesudah[k]] for k in BIDANG_HARIAN_PUT if sebelum[k] != sesudah[k]}
            ringkas = ", ".join(f"{k} {v[0]} -> {v[1]}" for k, v in berubah.items()) or "no change"
            catat_godmode(
                request,
                kind="plaza_daily_pack",
                label="Plaza daily pack",
                action=LogEntry.Action.UPDATE,
                changes=berubah,
                detail=f"Plaza daily pack: {ringkas}",
            )
            return _ok(sesudah)

        return self._jalankan(request, kerja)


class InstancePlazaPackOptionsEndpoint(_DasarPaket):
    def get(self, request):
        def kerja():
            _, isi = _panggil_plaza(request, "GET", "/gift/options")
            kunci = ("active_members", "divisions", "departments", "levels", "members")
            return _ok({k: isi[k] for k in kunci if k in isi})

        return self._jalankan(request, kerja)


class InstancePlazaPackGiftsEndpoint(_DasarPaket):
    def get(self, request):
        def kerja():
            _, isi = _panggil_plaza(request, "GET", "/gifts")
            gifts = isi.get("gifts")
            if not isinstance(gifts, list):
                raise _GagalPlaza("Plaza sent a gift history Space could not read.")
            return _ok({"gifts": gifts})

        return self._jalankan(request, kerja)

    def post(self, request):
        try:
            badan = _badan_hadiah(request.data)
        except ValueError as galat:
            return _galat(str(galat), 400)

        def kerja():
            _, isi = _panggil_plaza(request, "POST", "/gift", badan, BATAS_KIRIM_DETIK)
            sudah = isi.get("already_sent") is True
            if sudah:
                # Pengiriman pertama sudah tercatat; ulangan tidak ditulis ulang sebagai kiriman baru.
                logger.info("plaza pack gift repeated", extra={"gift_id": badan["gift_id"]})
            else:
                catat_godmode(
                    request,
                    kind="plaza_pack_gift",
                    label="Plaza pack gift",
                    action=LogEntry.Action.CREATE,
                    object_pk=badan["gift_id"],
                    changes={"packs": [0, isi.get("total_packs")]},
                    detail=(
                        f"Gifted {badan['count']} {badan.get('category') or 'mixed'} {badan['kind']} pack(s) "
                        f"to {isi.get('recipients')} member(s) "
                        f"({isi.get('total_packs')} packs, audience {badan['recipients']['mode']})"
                    ),
                    extra={
                        "gift_id": badan["gift_id"],
                        "tier": badan["kind"],
                        "category": badan.get("category"),
                        "count": badan["count"],
                        "recipients": isi.get("recipients"),
                        "total_packs": isi.get("total_packs"),
                        "audience": badan["recipients"]["mode"],
                        "already_sent": False,
                        "message": badan.get("message", ""),
                    },
                )
            hasil = {k: isi.get(k) for k in ("gift_id", "recipients", "total_packs", "created")}
            hasil["already_sent"] = sudah
            return _ok(hasil, status.HTTP_200_OK if sudah else status.HTTP_201_CREATED)

        return self._jalankan(request, kerja)


class InstancePlazaPackGiftPreviewEndpoint(_DasarPaket):
    def post(self, request):
        try:
            badan = _badan_hadiah(request.data)
        except ValueError as galat:
            return _galat(str(galat), 400)

        def kerja():
            _, isi = _panggil_plaza(request, "POST", "/gift/preview", badan)
            kunci = ("recipients", "total_packs", "kind", "category", "count", "sample", "skipped", "already_sent")
            return _ok({k: isi[k] for k in kunci if k in isi})

        return self._jalankan(request, kerja)
