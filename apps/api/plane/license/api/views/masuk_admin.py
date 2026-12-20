# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: God Mode sign-in without a password
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""God Mode signs in with the same methods as Space (paradise/MASUK.md, "God Mode sign-in").

Every route lives under /api/instances/, so `SessionMiddleware` reads and writes the
admin cookie (`admin-session-id`), never the Space one. The methods reuse the Space
checks as they are (passkey verification, authenticator and recovery codes with their
wrong-code limits, the emailed code) and only the last step differs: the person must
hold an `InstanceAdmin` row (role 15 or more, the same rule as `InstanceAdminPermission`)
or no admin session is made. A person who proved who they are but is not an admin gets
`ADMIN_NOT_INSTANCE_ADMIN`; a wrong code or unknown passkey answers exactly like the
Space sign-in, so nothing here tells a stranger which emails are admins.

QR sign-in is deliberately not offered: a QR session proves nothing about the computer
itself (`Metode.membuktikan`), and Space already refuses such sessions for its own
sensitive changes. God Mode is the most sensitive surface there is.

"Continue as" (`space-session`) reuses a Space session in the same browser: the Space
cookie is read here by hand, checked like Django's own `get_user` (session hash), and
refused when it is a "view as member" session or a QR session that has not confirmed
since. The admin session it makes is a new, short God Mode session; the Space session
is not touched.

Plain `django.views.View`, so CsrfViewMiddleware checks every POST (X-CSRFToken from
/auth/get-csrf-token/), the same as the Space sign-in endpoints.
"""

from importlib import import_module
from types import SimpleNamespace
from urllib.parse import urljoin

from django.conf import settings
from django.contrib.auth import get_user
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.http import JsonResponse
from django.utils import timezone
from django.views import View

from plane.authentication.adapter.error import AuthenticationException
from plane.authentication.masuk import batas, kunci_sandi, metode, tantangan
from plane.authentication.masuk.metode import METODE
from plane.authentication.masuk.pemulihan import sisa as sisa_pemulihan
from plane.authentication.masuk.pihak import asal_god_mode
from plane.authentication.masuk.sesi import UMUR_VERIFIKASI_DETIK
from plane.authentication.masuk.views import LAJU_PASSKEY, _laju, baca_json, galat
from plane.authentication.provider.credentials.magic_code import MagicCodeProvider
from plane.authentication.rate_limit import authentication_throttle_allows
from plane.authentication.utils.akun import akun_boleh_masuk
from plane.authentication.utils.host import base_host
from plane.authentication.utils.login import KUNCI_TANPA_BUKTI, KUNCI_TERVERIFIKASI, user_login
from plane.bgtasks.metode_masuk_email import beri_tahu
from plane.db.models import User
from plane.license.models import Instance, InstanceAdmin
from plane.license.utils.instance_value import email_aktif, get_configuration_value
from plane.utils.ip_address import get_client_ip

# Session key the "view as member" sign-in sets (views/app/masuk_sebagai.py).
KUNCI_LIHAT_SEBAGAI = "impersonated_by"
# Same floor as InstanceAdminPermission: a lower role cannot open any God Mode page.
PERAN_MINIMUM = 15
EMAIL = "email"


def adalah_admin(user) -> bool:
    instance = Instance.objects.first()
    return bool(
        instance
        and user is not None
        and InstanceAdmin.objects.filter(instance=instance, user=user, role__gte=PERAN_MINIMUM).exists()
    )


def _bukan_admin() -> JsonResponse:
    return galat("ADMIN_NOT_INSTANCE_ADMIN", 403)


def _tujuan(request) -> str:
    return urljoin(base_host(request=request, is_admin=True), "general/")


def masuk_god_mode(request, user, medium: str, terverifikasi: bool = True) -> JsonResponse:
    """The only way any of these methods makes an admin session."""
    if user is None or getattr(user, "is_bot", False):
        return galat("ADMIN_AUTHENTICATION_FAILED")
    if not akun_boleh_masuk(user):
        return galat("ADMIN_USER_DEACTIVATED")
    if not adalah_admin(user):
        return _bukan_admin()
    # Same bookkeeping as the password sign-in (admin.py), without switching the account on.
    user.last_active = timezone.now()
    user.last_login_time = timezone.now()
    user.last_login_ip = get_client_ip(request=request)
    user.last_login_uagent = request.META.get("HTTP_USER_AGENT", "")
    user.last_login_medium = medium[:20]
    user.token_updated_at = timezone.now()
    user.save(
        update_fields=[
            "last_active",
            "last_login_time",
            "last_login_ip",
            "last_login_uagent",
            "last_login_medium",
            "token_updated_at",
        ]
    )
    user_login(request=request, user=user, is_admin=True, terverifikasi=terverifikasi)
    return JsonResponse({"redirect": _tujuan(request)})


# ---------------------------------------------------------------- Space session ("Continue as")


def _sesi_space(request):
    """(user, session) of the Space session cookie in this browser, or (None, None)."""
    kunci = request.COOKIES.get(settings.SESSION_COOKIE_NAME)
    if not kunci:
        return None, None
    sesi = import_module(settings.SESSION_ENGINE).SessionStore(kunci)
    # get_user checks the backend and the session hash exactly as AuthenticationMiddleware does.
    user = get_user(SimpleNamespace(session=sesi))
    if not getattr(user, "is_authenticated", False):
        return None, None
    return user, sesi


def _sesi_space_boleh(sesi) -> bool:
    if sesi.get(KUNCI_LIHAT_SEBAGAI):
        return False
    if not sesi.get(KUNCI_TANPA_BUKTI):
        return True
    # A QR-born session must have confirmed in the last 10 minutes (masuk/sesi.py).
    cap = int(sesi.get(KUNCI_TERVERIFIKASI) or 0)
    return bool(cap) and cap + UMUR_VERIFIKASI_DETIK >= timezone.now().timestamp()


def calon_sesi_space(request):
    """The Space user who may continue into God Mode without signing in again, or None."""
    user, sesi = _sesi_space(request)
    if user is None or not _sesi_space_boleh(sesi) or user.is_bot or not akun_boleh_masuk(user):
        return None
    return user if adalah_admin(user) else None


def _email_kode_aktif() -> bool:
    (magic,) = get_configuration_value([{"key": "ENABLE_MAGIC_LINK_LOGIN", "default": "0"}])
    return str(magic).strip() == "1" and email_aktif()


class GodModeSignInOptionsEndpoint(View):
    """What the God Mode sign-in screen offers. GET, no secrets."""

    def get(self, request):
        s = metode.status()
        p = s["pihak"]
        calon = calon_sesi_space(request)
        return JsonResponse(
            {
                "passkey": bool(s["aktif"][metode.KUNCI_SANDI.kunci]),
                "passkey_rp_id": p.rp_id if p else "",
                "passkey_origins": asal_god_mode(p) if p else [],
                "totp": bool(s["aktif"][metode.AUTENTIKATOR.kunci]),
                "recovery": bool(s["aktif"][metode.PEMULIHAN.kunci]),
                "email_code": _email_kode_aktif(),
                "space_session": (
                    {"email": calon.email, "display_name": calon.display_name or calon.email} if calon else None
                ),
            }
        )


class GodModeSpaceSessionEndpoint(View):
    """Enter God Mode with the Space session already open in this browser."""

    def post(self, request):
        if not _laju(request, "god_mode_space_session", "20/minute"):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        user, sesi = _sesi_space(request)
        if user is None:
            return galat("ADMIN_AUTHENTICATION_FAILED", 401)
        if not _sesi_space_boleh(sesi):
            return galat("VERIFICATION_REQUIRED", 403)
        return masuk_god_mode(request, user, "space-session", terverifikasi=False)


# ---------------------------------------------------------------- passkey


class GodModePasskeyBeginEndpoint(View):
    def post(self, request):
        if not _laju(request, "masuk_passkey", LAJU_PASSKEY):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return galat("PASSKEY_LOGIN_DISABLED")
        return JsonResponse({"options": kunci_sandi.opsi_masuk(s["pihak"], tantangan.MASUK_ADMIN)})


class GodModePasskeyFinishEndpoint(View):
    def post(self, request):
        if not _laju(request, "masuk_passkey", LAJU_PASSKEY):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        s = metode.status()
        if not s["aktif"][metode.KUNCI_SANDI.kunci]:
            return galat("PASSKEY_LOGIN_DISABLED")
        credential = baca_json(request).get("credential")
        credential_id = str(credential.get("id", ""))[:1400] if isinstance(credential, dict) else ""
        try:
            kunci, _ = kunci_sandi.periksa(
                s["pihak"], credential, tantangan.MASUK_ADMIN, origins=asal_god_mode(s["pihak"])
            )
        except kunci_sandi.TidakDikenal:
            return galat("PASSKEY_NOT_RECOGNIZED", credential_id=credential_id)
        except kunci_sandi.GagalKunciSandi:
            return galat("PASSKEY_FAILED")
        return masuk_god_mode(request, kunci.user, metode.KUNCI_SANDI.medium)


# ---------------------------------------------------------------- codes


class GodModeCodeSignInEndpoint(View):
    """Email + authenticator code, recovery code, or the emailed sign-in code.

    Authenticator and recovery codes go through the same checks and wrong-code limits
    as /auth/code-sign-in/. The emailed code is the one /auth/magic-generate/ sends,
    checked (and used up) by the same provider as the Space email-code sign-in, but
    without creating an account for an unknown email.
    """

    def post(self, request):
        if not authentication_throttle_allows(request):
            return galat("RATE_LIMIT_EXCEEDED", 429)
        data = baca_json(request)
        cara = str(data.get("method", ""))
        email = str(data.get("email", "")).strip().lower()
        try:
            validate_email(email)
        except ValidationError:
            return galat("INVALID_SIGN_IN_CODE")
        if cara == EMAIL:
            return self._kode_email(request, email, str(data.get("code", "")).strip())

        m = METODE.get(cara)
        if m is None or m.periksa_kode is None or not metode.aktif(m):
            return galat("SIGN_IN_METHOD_DISABLED")
        kode = m.normalkan_kode(data.get("code"))
        ip = get_client_ip(request) or ""
        if not batas.ambil_giliran(m.kunci, email, ip):
            return galat("SIGN_IN_CODE_LOCKED", 429)
        user = User.objects.filter(email=email).first()
        if m is metode.PEMULIHAN and not metode.pemulihan_berlaku(user):
            user = None
        if not kode or not m.periksa_kode(user, kode):
            return galat("INVALID_SIGN_IN_CODE")
        batas.berhasil(m.kunci, email, ip)
        if m is metode.PEMULIHAN:
            # The code is spent whether or not this person is an admin: tell them.
            beri_tahu(user, "pemulihan_dipakai", [m.kunci], sisa=sisa_pemulihan(user))
        return masuk_god_mode(request, user, m.medium)

    def _kode_email(self, request, email: str, kode: str) -> JsonResponse:
        if not kode:
            return galat("INVALID_SIGN_IN_CODE")
        try:
            # set_user_data checks and spends the code; authenticate() would also sign
            # up an unknown email, which God Mode must never do.
            MagicCodeProvider(request=request, key=f"magic_{email}", code=kode).set_user_data()
        except AuthenticationException as e:
            return JsonResponse(e.get_error_dict(), status=400)
        return masuk_god_mode(request, User.objects.filter(email=email).first(), "magic-code")
