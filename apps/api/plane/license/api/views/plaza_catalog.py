# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: katalog koleksi Plaza (hanya baca) di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Katalog koleksi Plaza di God Mode: `GET /api/instances/plaza/catalog/?category=` dan `.../plaza/studio/`.

Pola sama dengan `plaza_packs.py` (dan memakai pemanggil dan pemetaan galat yang sama):
endpoint khusus instance admin mencetak token Plaza 60 detik ber-`role: "admin"`, lalu
memanggil `GET /api/collection/admin/catalog` di Plaza dari server ke server. Hanya baca:
tidak ada entri audit. Jawaban tidak pernah di-cache oleh peramban (`no-store`); Plaza
sendiri menyimpan hitungan 60 detik.

Bentuk jawaban diperiksa seperlunya (kunci tingkat atas dan tipe daftar) sebelum diteruskan,
dan kunci lain dibuang. Token tidak pernah masuk pesan galat maupun log.
"""

from rest_framework import status

from plane.license.api.views.plaza_packs import _DasarPaket, _galat, _GagalPlaza, _ok, _panggil_plaza

KATEGORI = (
    "cards",
    "border",
    "name_style",
    "card_style",
    "background",
    "lobby",
    "achievements",
    "trophies",
    "covers",
    "stickers",
    "packs",
    "season_rewards",
    "level_rewards",
    "daily",
)
KUNCI_TINGKAT_ATAS = ("generated_at", "cache_seconds", "active_members", "categories", "series", "items")
# Membangun katalog memakai beberapa kueri agregat; lebih lama dari baca biasa (5 detik).
BATAS_KATALOG_DETIK = 20


class InstancePlazaCatalogEndpoint(_DasarPaket):
    def get(self, request):
        kategori = request.query_params.get("category")
        if kategori is not None and kategori not in KATEGORI:
            return _galat("Unknown category.", status.HTTP_400_BAD_REQUEST, "bad_request")
        jalur = "/catalog" + (f"?category={kategori}" if kategori else "")

        def kerja():
            _, isi = _panggil_plaza(request, "GET", jalur, batas=BATAS_KATALOG_DETIK)
            if not isinstance(isi.get("items"), list) or not isinstance(isi.get("categories"), list):
                raise _GagalPlaza("Plaza sent a catalog Space could not read.")
            return _ok({k: isi[k] for k in KUNCI_TINGKAT_ATAS if k in isi})

        return self._jalankan(request, kerja)


# `GET /api/collection/admin/studio`: seluruh katalog tanpa data siapa pun, untuk Collection dan
# pembukaan paket yang asli di God Mode (`@plaza/ui/studio`). Pemilikan dan isi paket diputuskan
# di peramban; tidak ada yang disimpan. Kunci disaring seperti katalog.
KUNCI_STUDIO = (
    "seasons",
    "cosmetics",
    "border",
    "name_style",
    "card_style",
    "background",
    "achievements",
    "season_rewards",
    "covers",
)


class InstancePlazaStudioEndpoint(_DasarPaket):
    def get(self, request):
        def kerja():
            _, isi = _panggil_plaza(request, "GET", "/studio", batas=BATAS_KATALOG_DETIK)
            if any(not isinstance(isi.get(k), list) for k in KUNCI_STUDIO):
                raise _GagalPlaza("Plaza sent a collection Space could not read.")
            return _ok({k: isi[k] for k in KUNCI_STUDIO})

        return self._jalankan(request, kerja)
