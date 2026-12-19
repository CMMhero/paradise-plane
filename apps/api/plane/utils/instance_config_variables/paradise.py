# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: saklar fitur di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Benih untuk `configure_instance`: env hanya dibaca saat barisnya belum ada.
# Sesudah itu nilainya diatur dari God Mode > Fitur & otomasi.
#
# Kunci KEP-83 tidak punya env dengan namanya sendiri (`env_benih` mengembalikan
# bawaan untuk mereka): barisnya lahir berisi bawaan kode, yang untuk
# UPLOAD_MAX_MB dan SESSION_DAYS sudah berbenih env lama FILE_SIZE_LIMIT dan
# SESSION_COOKIE_AGE (lihat plane/utils/saklar_instance.py).

import os

from plane.utils.saklar_instance import SAKLAR_BAWAAN, SETELAN_ANGKA, env_benih
from plane.utils.setelan_instance import SETELAN_TEKS

paradise_config_variables = [
    *(
        {
            "key": kunci,
            "value": env_benih(kunci, bawaan),
            "category": "PARADISE",
            "is_encrypted": False,
        }
        for kunci, bawaan in SAKLAR_BAWAAN.items()
    ),
    *(
        {
            "key": kunci,
            "value": env_benih(kunci, str(bawaan)),
            "category": "PARADISE",
            "is_encrypted": False,
        }
        for kunci, (bawaan, _, _) in SETELAN_ANGKA.items()
    ),
    *(
        {
            "key": kunci,
            "value": bawaan,
            "category": "PARADISE",
            "is_encrypted": False,
        }
        for kunci, (_, bawaan) in SETELAN_TEKS.items()
    ),
    # Sengaja terpisah dari GOOGLE_CLIENT_ID milik login Google: scope-nya beda,
    # dan menggabungkannya berarti setiap orang yang login lewat Google ikut
    # dimintai izin kalender.
    {
        "key": "GOOGLE_CALENDAR_CLIENT_ID",
        "value": os.environ.get("GOOGLE_CALENDAR_CLIENT_ID"),
        "category": "GOOGLE_CALENDAR",
        "is_encrypted": False,
    },
    {
        "key": "GOOGLE_CALENDAR_CLIENT_SECRET",
        "value": os.environ.get("GOOGLE_CALENDAR_CLIENT_SECRET"),
        "category": "GOOGLE_CALENDAR",
        "is_encrypted": True,
    },
    # Paradise Plaza (paradise/PLAZA.md): kunci HMAC untuk /api/internal/plaza/.
    {
        "key": "PLAZA_ENABLED",
        "value": os.environ.get("PLAZA_ENABLED", "0"),
        "category": "PLAZA",
        "is_encrypted": False,
    },
    {
        "key": "PLAZA_KEY_ID",
        "value": os.environ.get("PLAZA_KEY_ID", "plaza"),
        "category": "PLAZA",
        "is_encrypted": False,
    },
    {
        "key": "PLAZA_SECRET",
        "value": os.environ.get("PLAZA_SECRET", ""),
        "category": "PLAZA",
        "is_encrypted": True,
    },
    {
        "key": "PLAZA_BASE_URL",
        "value": os.environ.get("PLAZA_BASE_URL", "https://space.paradiseperkasa.com/plaza"),
        "category": "PLAZA",
        "is_encrypted": False,
    },
    # Alamat Plaza dari dalam container api (jaringan compose), untuk panggilan
    # server-ke-server God Mode seperti jawaban Kata Pipa. Bukan host publik.
    {
        "key": "PLAZA_INTERNAL_URL",
        "value": "http://plaza:3000/plaza",
        "category": "PLAZA",
        "is_encrypted": False,
    },
    # Fitur Plaza yang bisa dimatikan satu per satu (plane/plaza/fitur.py). Hanya "0" mematikan.
    *(
        {
            "key": f"PLAZA_FEATURE_{fitur.upper().replace('-', '_')}",
            "value": os.environ.get(f"PLAZA_FEATURE_{fitur.upper().replace('-', '_')}", "1"),
            "category": "PLAZA",
            "is_encrypted": False,
        }
        for fitur in ("arena", "games", "sap-lab", "focus", "lobby", "radio", "display", "profiles")
    ),
    # Masuk tanpa kata sandi (paradise/MASUK.md). Saklar per cara masuk di God Mode >
    # Access methods; bawaan hidup karena setiap orang tetap memilih sendiri. RP ID dan
    # origin passkey kosong = turunan dari WEB_URL (plane/authentication/masuk/pihak.py).
    *(
        {"key": kunci, "value": "1", "category": "AUTHENTICATION", "is_encrypted": False}
        for kunci in ("ENABLE_PASSKEY_LOGIN", "ENABLE_TOTP_LOGIN", "ENABLE_QR_LOGIN")
    ),
    *(
        {"key": kunci, "value": "", "category": "AUTHENTICATION", "is_encrypted": False}
        for kunci in ("PASSKEY_RP_ID", "PASSKEY_ORIGIN")
    ),
]
