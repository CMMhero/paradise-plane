# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: relying party WebAuthn untuk passkey
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""RP ID dan origin passkey, dari konfigurasi instance (God Mode) atau URL Space.

WebAuthn hanya jalan di secure context dengan nama domain: https, atau
http://localhost saat pengembangan. Alamat IP (mis. http://128.159.110.5 di
jaringan kantor) tidak pernah bisa menjadi RP ID, jadi passkey yang dibuat di
https://space.paradiseperkasa.com tidak bisa dipakai di sana. Web membaca
`origin` dari sini untuk menunjukkan alamat yang benar.
"""

import ipaddress
from dataclasses import dataclass
from urllib.parse import urlsplit

from django.conf import settings

from plane.license.utils.instance_value import get_configuration_value
from plane.utils.host import normalize_origin

PASSKEY_RP_ID = "PASSKEY_RP_ID"
PASSKEY_ORIGIN = "PASSKEY_ORIGIN"


class PihakTidakSah(ValueError):
    """RP ID atau origin ditolak. `str(e)` = pesan untuk God Mode (bahasa Inggris)."""


@dataclass(frozen=True)
class Pihak:
    rp_id: str
    origin: str


def _ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        return False
    return True


def periksa(rp_id: str, origin: str) -> Pihak:
    """Pasangan RP ID + origin yang sah, atau PihakTidakSah dengan alasannya."""
    rp_id = (rp_id or "").strip().lower().rstrip(".")
    asal = normalize_origin(origin)
    if asal is None or urlsplit((origin or "").strip()).path not in ("", "/"):
        raise PihakTidakSah("The origin must be a full address with no path, like https://space.example.com.")
    bagian = urlsplit(asal)
    host = bagian.hostname or ""
    if _ip(host) or _ip(rp_id):
        raise PihakTidakSah("Passkeys need a domain name. They never work on an IP address.")
    if bagian.scheme != "https" and host != "localhost":
        raise PihakTidakSah("Passkeys need https. Plain http only works on localhost.")
    if not rp_id or ("." not in rp_id and rp_id != "localhost"):
        raise PihakTidakSah("The RP ID must be a domain name, like space.example.com.")
    if host != rp_id and not host.endswith(f".{rp_id}"):
        raise PihakTidakSah("The origin's host must be the RP ID or a subdomain of it.")
    return Pihak(rp_id=rp_id, origin=asal)


def lengkapi(rp_id: str, origin: str) -> Pihak:
    """Seperti `periksa`, tapi satu sisi boleh kosong: origin = https://<rp_id>, RP ID = host origin."""
    rp_id, origin = (rp_id or "").strip(), (origin or "").strip()
    if not origin:
        origin = f"https://{rp_id}"
    if not rp_id:
        rp_id = urlsplit(origin).hostname or ""
    return periksa(rp_id, origin)


def _bawaan() -> Pihak | None:
    """Turunan dari WEB_URL lalu APP_BASE_URL: yang pertama yang sah."""
    for url in (settings.WEB_URL, settings.APP_BASE_URL):
        host = urlsplit(url or "").hostname or ""
        try:
            return periksa(host, url or "")
        except PihakTidakSah:
            continue
    return None


def baca() -> tuple[Pihak | None, str]:
    """(pihak, alasan). Pihak None = passkey tidak bisa dipakai; alasan menjelaskan kenapa."""
    rp_id, origin = get_configuration_value(
        [{"key": PASSKEY_RP_ID, "default": ""}, {"key": PASSKEY_ORIGIN, "default": ""}]
    )
    rp_id, origin = (rp_id or "").strip(), (origin or "").strip()
    if not rp_id and not origin:
        p = _bawaan()
        if p is None:
            return None, "Set the passkey RP ID and origin: the server's WEB_URL is not an https domain."
        return p, ""
    try:
        return lengkapi(rp_id, origin), ""
    except PihakTidakSah as e:
        return None, str(e)


def pihak() -> Pihak | None:
    return baca()[0]


def asal_god_mode(p: Pihak) -> list[str]:
    """Origins a God Mode passkey may come from: the Space origin, plus `ADMIN_BASE_URL`
    when God Mode runs on its own origin (a port in development, a subdomain such as
    https://admin.example.com). That second origin must pass the same rules as the
    Space one (https or localhost, host inside the RP ID), otherwise it is ignored and
    God Mode passkeys only work where Space itself runs. In production God Mode is
    served at /god-mode/ on the Space origin, so the list is just that one origin."""
    hasil = [p.origin]
    asal = normalize_origin(getattr(settings, "ADMIN_BASE_URL", None) or "")
    if asal and asal != p.origin:
        try:
            hasil.append(periksa(p.rp_id, asal).origin)
        except PihakTidakSah:
            pass
    return hasil
