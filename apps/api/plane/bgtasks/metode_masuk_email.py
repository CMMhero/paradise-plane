# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: email pemberitahuan cara masuk
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Email ke pemilik akun setiap kali cara masuk ditambah, dihapus, diatur ulang
admin, atau kode pemulihan dipakai. Orang yang akunnya diambil alih tahu dari sini."""

import logging

from celery import shared_task

from plane.db.models import User
from plane.utils.email_merek import bahasa_penerima, buat_pesan, render_email
from plane.utils.email_teks import teks
from plane.utils.exception_logger import log_exception

# Kunci registri cara masuk -> label di awal kalimat email.
LABEL = {
    "passkey": {"id": "Passkey", "en": "A passkey"},
    "totp": {"id": "Aplikasi autentikator", "en": "An authenticator app"},
    "recovery": {"id": "Kode pemulihan", "en": "Recovery codes"},
}
# Label di tengah kalimat (email reset admin).
LABEL_TENGAH = {
    "passkey": {"id": "semua passkey", "en": "all passkeys"},
    "totp": {"id": "aplikasi autentikator", "en": "the authenticator app"},
    "recovery": {"id": "kode pemulihan", "en": "the recovery codes"},
}
_DAN = {"id": " dan ", "en": " and "}
PERISTIWA = ("ditambah", "dihapus", "direset", "pemulihan_dipakai")


def _metode(peristiwa: str, kunci: list[str], nama: str, bahasa: str) -> str:
    if peristiwa == "direset":
        return _DAN[bahasa].join(LABEL_TENGAH[k][bahasa] for k in kunci if k in LABEL_TENGAH)
    label = LABEL[kunci[0]][bahasa]
    return f"{label} “{nama}”" if nama else label


def susun(user, peristiwa: str, kunci: list[str], nama: str = "", sisa: int = 0):
    """(subjek, html, teks) untuk satu peristiwa."""
    bahasa = bahasa_penerima(user)
    grup = "pemulihan_dipakai" if peristiwa == "pemulihan_dipakai" else f"metode_{peristiwa}"
    t = teks(grup, bahasa, metode=_metode(peristiwa, kunci, nama, bahasa) if kunci else "", sisa=sisa)
    html, polos = render_email(
        "emails/user/email_updated.html",
        {"t": t, "judul": t["judul"], "pratajuk": t["intro"], "email_penerima": user.email},
        bahasa,
    )
    return t["subjek"], html, polos


@shared_task
def kirim_pemberitahuan_metode(user_id, peristiwa, kunci, nama="", sisa=0):
    try:
        user = User.objects.select_related("profile").get(pk=user_id)
        subjek, html, polos = susun(user, peristiwa, list(kunci), nama, sisa)
        buat_pesan(ke=user.email, subjek=subjek, html=html, teks=polos).send()
        logging.getLogger("plane.worker").info("Sign-in method notice sent.")
    except Exception as e:
        log_exception(e)


def beri_tahu(user, peristiwa: str, kunci: list[str], nama: str = "", sisa: int = 0) -> None:
    """Antrekan email; kegagalan antrean tidak pernah menggagalkan permintaannya."""
    try:
        kirim_pemberitahuan_metode.delay(str(user.id), peristiwa, kunci, nama, sisa)
    except Exception as e:
        log_exception(e)
