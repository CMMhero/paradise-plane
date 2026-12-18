# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: satu alamat klien untuk seluruh request
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Menetapkan alamat klien sekali, di pintu masuk, dari yang dilaporkan Caddy.

Sesudah middleware ini `REMOTE_ADDR` adalah alamat klien (`get_client_ip`), dan
`X-Forwarded-For` serta `X-Real-IP` dibuang. Semua pembaca hilir ikut benar tanpa
tahu apa-apa soal proxy: throttle DRF (yang memakai seluruh isi `X-Forwarded-For`
sebagai kunci kalau header itu ada, jadi klien bisa berganti kunci sesukanya),
audit log, jejak login, dan alamat yang ditampilkan di persetujuan QR.
"""

from plane.utils.ip_address import get_client_ip


class AlamatKlienMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.META["REMOTE_ADDR"] = get_client_ip(request)
        request.META.pop("HTTP_X_FORWARDED_FOR", None)
        request.META.pop("HTTP_X_REAL_IP", None)
        return self.get_response(request)
