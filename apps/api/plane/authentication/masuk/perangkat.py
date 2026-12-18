# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: nama peramban dan sistem dari User-Agent
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Peramban dan sistem operasi yang terbaca manusia, dari User-Agent.

Dipakai di layar persetujuan QR (ponsel melihat komputer mana yang minta masuk)
dan untuk nama bawaan passkey. Tabel berurutan: pola yang lebih khusus dulu
(Edge dan Opera juga menulis "Chrome", Chrome juga menulis "Safari").
"""

import re

_PERAMBAN = (
    (r"EdgA?/|Edg/", "Edge"),
    (r"OPR/|Opera", "Opera"),
    (r"SamsungBrowser/", "Samsung Internet"),
    (r"Firefox/|FxiOS/", "Firefox"),
    (r"Chrome/|CriOS/", "Chrome"),
    (r"Safari/", "Safari"),
)
_SISTEM = (
    (r"iPhone|iPad|iPod", "iOS"),
    (r"Android", "Android"),
    (r"Windows", "Windows"),
    (r"Mac OS X|Macintosh", "macOS"),
    (r"CrOS", "ChromeOS"),
    (r"Linux", "Linux"),
)


def _cari(tabel, ua: str) -> str:
    return next((nama for pola, nama in tabel if re.search(pola, ua)), "")


def peramban(ua: str) -> str:
    return _cari(_PERAMBAN, ua or "")


def sistem(ua: str) -> str:
    return _cari(_SISTEM, ua or "")


def ringkas(ua: str) -> str:
    """Ringkasan seperti "Chrome on Windows", atau satu bagian saja kalau hanya itu yang terbaca."""
    p, s = peramban(ua), sistem(ua)
    return f"{p} on {s}" if p and s else p or s
