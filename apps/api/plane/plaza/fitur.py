# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: fitur Plaza yang bisa dimatikan di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu sakelar per fitur Plaza: `PLAZA_FEATURE_<KUNCI>` ("1" nyala, "0" mati).

Daftar kuncinya kontrak dengan Plaza dan sama persis dengan `PLAZA_FEATURES`
di apps/web/core/lib/plaza-features.ts. Beranda selalu nyala dan tidak ada di
sini. Hanya "0" yang mematikan: baris kosong atau salah ketik tetap nyala,
supaya fitur tidak hilang diam-diam. Kunci yang sudah tidak ada di `KUNCI_FITUR`
(misalnya `PLAZA_FEATURE_NOTES` yang masih tersimpan di God Mode) tidak pernah dibaca,
jadi tidak ikut klaim.
"""

# Python imports
import os

# Module imports
from plane.license.utils.instance_value import get_configuration_value

KUNCI_FITUR = ("arena", "games", "sap-lab", "focus", "lobby", "radio", "display", "profiles")


def kunci_konfigurasi(fitur: str) -> str:
    return f"PLAZA_FEATURE_{fitur.upper().replace('-', '_')}"


def fitur_aktif() -> list[str]:
    """Kunci fitur yang menyala, urut seperti `KUNCI_FITUR`. Kosong = semua mati."""
    nilai = get_configuration_value(
        [{"key": kunci_konfigurasi(f), "default": os.environ.get(kunci_konfigurasi(f), "1")} for f in KUNCI_FITUR]
    )
    return [f for f, isi in zip(KUNCI_FITUR, nilai) if str(isi or "1").strip() != "0"]
