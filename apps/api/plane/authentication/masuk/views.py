# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: endpoint masuk tanpa kata sandi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Endpoint di /auth/ untuk passkey, kode (autentikator/pemulihan), dan QR.

`django.views.View` biasa, jadi CsrfViewMiddleware menjaga setiap POST (web
mengirim X-CSRFToken dari /auth/get-csrf-token/), sama seperti formulir masuk
dengan kata sandi. Jawaban JSON; masuk yang berhasil membalas `{"redirect": url}`
dari `selesaikan_masuk`, dan web memuat alamat itu sebagai halaman penuh.

Jawaban untuk email yang tidak ada sama dengan jawaban untuk kode yang salah.
"""

import json

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.http import JsonResponse
from django.views import View
from rest_framework.throttling import SimpleRateThrottle

from plane.authentication.adapter.error import AUTHENTICATION_ERROR_CODES, AuthenticationException
from plane.authentication.masuk import batas, kunci_sandi, metode, qr, tantangan
from plane.authentication.masuk.metode import METODE
from plane.authentication.masuk.pemulihan import sisa as sisa_pemulihan
from plane.authentication.masuk.perangkat import peramban, sistem
from plane.authentication.masuk.sesi import baru_terverifikasi, selesaikan_masuk, tujuan
from plane.authentication.rate_limit import authentication_throttle_allows
from plane.authentication.utils.host import base_host
from plane.bgtasks.metode_masuk_email import beri_tahu
from plane.db.models import KunciSandi, User
from plane.license.audit_godmode import catat_godmode
from plane.utils.ip_address import get_client_ip


class _LajuIp(SimpleRateThrottle):
    """Batas per alamat jaringan dengan laju tetap, untuk langkah yang tidak memeriksa rahasia."""

    def __init__(self, scope: str, rate: str):
        self.scope = scope
        self.rate = rate
        self.num_requests, self.duration = self.parse_rate(rate)

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


# Saran passkey di kolom email meminta tantangan di setiap layar masuk yang terbuka,
# dan satu kantor keluar lewat satu alamat. Tantangan hanya entri cache 5 menit.
LAJU_PASSKEY = "300/minute"


def _laju(request, scope: str, rate: str) -> bool:
    return _LajuIp(scope, rate).allow_request(request, None)


def galat(kode: str, status: int = 400, **tambahan) -> JsonResponse:
    return JsonResponse(
        {"error_code": AUTHENTICATION_ERROR_CODES[kode], "error_message": kode, **tambahan}, status=status
    )


def baca_json(request) -> dict:
    try:
        isi = json.loads(request.body or b"{}")
    except (ValueError, UnicodeDecodeError):
        return {}
    return isi if isinstance(isi, dict) else {}


def _masuk(request, user, m, next_path) -> JsonResponse:
    try:
        return JsonResponse({"redirect": selesaikan_masuk(request, user, m, next_path)})
    except AuthenticationException as e:
        return JsonResponse(e.get_error_dict(), status=400)


def _sudah_masuk_sebagai(request, user) -> bool:
    return request.user.is_authenticated and user is not None and request.user.id == user.id


# ---------------------------------------------------------------- passkey


class PasskeyMulaiEndpoint(View):
    def post(self, request):
        if not _laju(request, "masuk_passkey", LAJU_PASSKEY):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return galat("PASSKEY_LOGIN_DISABLED")
        return JsonResponse({"options": kunci_sandi.opsi_masuk(s["pihak"])})


class PasskeySelesaiEndpoint(View):
    def post(self, request):
        if not _laju(request, "masuk_passkey", LAJU_PASSKEY):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return galat("PASSKEY_LOGIN_DISABLED")
        data = baca_json(request)
        credential = data.get("credential")
        credential_id = str(credential.get("id", ""))[:1400] if isinstance(credential, dict) else ""
        try:
            kunci, _ = kunci_sandi.periksa(s["pihak"], credential)
        except kunci_sandi.TidakDikenal:
            # credential_id dikembalikan supaya web bisa memberi tahu perangkatnya (Signal API).
            return galat("PASSKEY_NOT_RECOGNIZED", credential_id=credential_id)
        except kunci_sandi.GagalKunciSandi:
            # Permintaan yang diulang sesudah berhasil: sesinya sudah ada, jangan menolak pemiliknya.
            sudah = KunciSandi.objects.filter(credential_id=credential_id).first() if credential_id else None
            if sudah is not None and _sudah_masuk_sebagai(request, sudah.user):
                return JsonResponse({"redirect": tujuan(request, request.user, data.get("next_path"))})
            return galat("PASSKEY_FAILED")
        return _masuk(request, kunci.user, metode.KUNCI_SANDI, data.get("next_path"))


# ---------------------------------------------------------------- kode (autentikator / pemulihan)


class KodeMasukEndpoint(View):
    """Email + kode 6 digit autentikator, atau email + kode pemulihan.

    Kode pemulihan hanya berlaku selama orangnya punya passkey atau autentikator
    yang masih dinyalakan (`metode.pemulihan_berlaku`). Kalau tidak, kodenya tetap
    diperiksa terhadap hash tiruan supaya jawabannya sama lambat dan sama bunyinya.
    """

    def post(self, request):
        if not authentication_throttle_allows(request):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        data = baca_json(request)
        m = METODE.get(str(data.get("method", "")))
        if m is None or m.periksa_kode is None or not metode.aktif(m):
            return galat("SIGN_IN_METHOD_DISABLED")
        email = str(data.get("email", "")).strip().lower()
        kode = m.normalkan_kode(data.get("code"))
        try:
            validate_email(email)
        except ValidationError:
            return galat("INVALID_SIGN_IN_CODE")
        ip = get_client_ip(request) or ""
        if not batas.ambil_giliran(m.kunci, email, ip):
            return galat("SIGN_IN_CODE_LOCKED", 429)
        user = User.objects.filter(email=email).first()
        if m is metode.PEMULIHAN and not metode.pemulihan_berlaku(user):
            user = None
        if not kode or not m.periksa_kode(user, kode):
            return galat("INVALID_SIGN_IN_CODE")
        batas.berhasil(m.kunci, email, ip)
        jawaban = _masuk(request, user, m, data.get("next_path"))
        if m is metode.PEMULIHAN and jawaban.status_code == 200:
            beri_tahu(user, "pemulihan_dipakai", [m.kunci], sisa=sisa_pemulihan(user))
        return jawaban


# ---------------------------------------------------------------- QR: komputer


def _jalur_cookie(token: str) -> str:
    return f"/auth/qr/{token}/"


def _permintaan(token: str):
    return qr.PermintaanMasukQr.objects.filter(token=token).first()


class QrBuatEndpoint(View):
    def post(self, request):
        if not _laju(request, "masuk_qr_buat", "20/minute"):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        if not metode.aktif(metode.QR):
            return galat("QR_LOGIN_DISABLED")
        permintaan, rahasia = qr.buat(request)
        # Ponsel harus membuka alamat https Space yang asli, bukan IP kantor yang mungkin
        # dipakai komputernya: di sana passkey untuk konfirmasi tidak jalan.
        pihak = metode.status()["pihak"]
        asal = pihak.origin if pihak else base_host(request=request, is_app=True).rstrip("/")
        jawaban = JsonResponse(
            {
                "token": permintaan.token,
                "url": f"{asal}/qr/{permintaan.token}",
                "number": permintaan.angka,
                "expires_in": qr.UMUR_DETIK,
            },
            status=201,
        )
        jawaban.set_cookie(
            qr.COOKIE,
            rahasia,
            max_age=qr.UMUR_DETIK + qr.UMUR_TUKAR_DETIK,
            path=_jalur_cookie(permintaan.token),
            # Selalu Secure kecuali pengembangan lokal (DEBUG): rahasia ini setara satu sesi.
            secure=not settings.DEBUG,
            httponly=True,
            samesite="Strict",
        )
        return jawaban


class QrStatusEndpoint(View):
    def get(self, request, token):
        if not _laju(request, "masuk_qr_status", "600/minute"):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        permintaan = _permintaan(token)
        if permintaan is None:
            return JsonResponse({"status": "expired"})
        if not qr.milik_peminta(permintaan, request.COOKIES.get(qr.COOKIE)):
            return galat("QR_NOT_YOURS", 403)
        return JsonResponse({"status": qr.status(permintaan)})


class QrTukarEndpoint(View):
    def post(self, request, token):
        if not _laju(request, "masuk_qr_status", "600/minute"):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        if not metode.aktif(metode.QR):
            return galat("QR_LOGIN_DISABLED")
        data = baca_json(request)
        try:
            user = qr.tukar(token, request.COOKIES.get(qr.COOKIE))
        except qr.GagalQr as e:
            # Permintaan yang diulang sesudah berhasil (cookie-nya sudah dibuang): sesinya sudah ada.
            permintaan = _permintaan(token)
            if (
                permintaan is not None
                and permintaan.status == qr.Status.DITUKAR
                and _sudah_masuk_sebagai(request, permintaan.user)
            ):
                return JsonResponse({"redirect": tujuan(request, request.user, data.get("next_path"))})
            return galat(e.kode, 403 if e.kode == "QR_NOT_YOURS" else 400)
        jawaban = _masuk(request, user, metode.QR, data.get("next_path"))
        jawaban.delete_cookie(qr.COOKIE, path=_jalur_cookie(token), samesite="Strict")
        return jawaban


# ---------------------------------------------------------------- QR: ponsel yang menyetujui


def _bisa_passkey(user) -> bool:
    return metode.aktif(metode.KUNCI_SANDI) and KunciSandi.objects.filter(user=user).exists()


def _belum_masuk() -> JsonResponse:
    return JsonResponse({"error": "Sign in on this phone first."}, status=401)


def _catat_keputusan(request, permintaan) -> None:
    disetujui = permintaan.status == qr.Status.DISETUJUI
    perangkat = " on ".join(filter(None, [peramban(permintaan.ua_peminta), sistem(permintaan.ua_peminta)]))
    catat_godmode(
        request,
        kind="sign_in_approval",
        label=f"QR sign-in {'approved' if disetujui else 'denied'}: {request.user.email}",
        detail=(
            f"{'Approved' if disetujui else 'Denied'} a sign-in on {perangkat or 'an unknown browser'} "
            f"from {permintaan.ip_peminta or 'an unknown address'}"
        ),
        object_pk=str(permintaan.id),
        extra={"requester_ip": permintaan.ip_peminta, "requester_user_agent": permintaan.ua_peminta[:300]},
    )


class QrRincianEndpoint(View):
    def get(self, request, token):
        if not request.user.is_authenticated:
            return _belum_masuk()
        permintaan = _permintaan(token)
        if permintaan is None:
            return JsonResponse({"status": "expired"})
        return JsonResponse(
            {
                **qr.rincian(permintaan),
                "passkey_available": _bisa_passkey(request.user),
                "needs_verification": not baru_terverifikasi(request),
            }
        )


class QrOpsiPasskeyEndpoint(View):
    """Tantangan passkey untuk menyetujui satu permintaan QR (hanya passkey orang ini)."""

    def post(self, request, token):
        if not request.user.is_authenticated:
            return _belum_masuk()
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return galat("PASSKEY_LOGIN_DISABLED")
        return JsonResponse(
            {"options": kunci_sandi.opsi_masuk(s["pihak"], tantangan.SETUJUI_QR, user=request.user, token=token)}
        )


class QrSetujuiEndpoint(View):
    """Pilih angka yang tampil di komputer, dari sesi yang baru membuktikan pemiliknya.

    Setiap penyetuju membuktikan dirinya dalam 10 menit terakhir (`baru_terverifikasi`):
    dengan passkey di permintaan ini, atau lewat konfirmasi ulang di pengaturan
    (autentikator, kata sandi, kode email). Sesi yang hanya dicuri atau dibiarkan
    terbuka tidak bisa menyetujui komputer lain.
    """

    def post(self, request, token):
        if not request.user.is_authenticated:
            return _belum_masuk()
        if not metode.aktif(metode.QR):
            return galat("QR_LOGIN_DISABLED")
        data = baca_json(request)
        try:
            angka = int(data.get("number"))
        except (TypeError, ValueError):
            return galat("QR_WRONG_NUMBER")
        if data.get("credential"):
            if not _bisa_passkey(request.user):
                return galat("PASSKEY_LOGIN_DISABLED")
            try:
                _, isi = kunci_sandi.periksa(
                    metode.status()["pihak"], data["credential"], tantangan.SETUJUI_QR, user=request.user
                )
            except kunci_sandi.GagalKunciSandi:
                return galat("PASSKEY_FAILED")
            if isi.get("token") != token:
                return galat("PASSKEY_FAILED")
        elif not baru_terverifikasi(request):
            return galat("VERIFICATION_REQUIRED", 403)
        try:
            permintaan, baru = qr.setujui(token, request.user, request, angka)
        except qr.GagalQr as e:
            return galat(e.kode)
        if baru:
            _catat_keputusan(request, permintaan)
        if permintaan.status == qr.Status.DITOLAK:
            return galat("QR_WRONG_NUMBER")
        return JsonResponse({"status": qr.status(permintaan)})


class QrTolakEndpoint(View):
    def post(self, request, token):
        if not request.user.is_authenticated:
            return _belum_masuk()
        try:
            permintaan, baru = qr.tolak(token, request.user, request)
        except qr.GagalQr as e:
            return galat(e.kode)
        if baru:
            _catat_keputusan(request, permintaan)
        return JsonResponse({"status": qr.status(permintaan)})
