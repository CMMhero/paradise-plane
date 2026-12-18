# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: rute masuk tanpa kata sandi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`urlpatterns` dipasang di /auth/ (layar masuk dan ponsel yang menyetujui QR),
`urlpatterns_akun` di /api/users/me/sign-in-methods/ (Pengaturan > Keamanan)."""

from django.urls import path, re_path

from plane.authentication.masuk import views, views_akun

_TOKEN = r"(?P<token>[A-Za-z0-9_-]{20,64})"

urlpatterns = [
    path("passkey/begin/", views.PasskeyMulaiEndpoint.as_view(), name="masuk-passkey-begin"),
    path("passkey/finish/", views.PasskeySelesaiEndpoint.as_view(), name="masuk-passkey-finish"),
    path("code-sign-in/", views.KodeMasukEndpoint.as_view(), name="masuk-code"),
    path("qr/", views.QrBuatEndpoint.as_view(), name="masuk-qr"),
    re_path(rf"^qr/{_TOKEN}/$", views.QrRincianEndpoint.as_view(), name="masuk-qr-detail"),
    re_path(rf"^qr/{_TOKEN}/status/$", views.QrStatusEndpoint.as_view(), name="masuk-qr-status"),
    re_path(rf"^qr/{_TOKEN}/redeem/$", views.QrTukarEndpoint.as_view(), name="masuk-qr-redeem"),
    re_path(rf"^qr/{_TOKEN}/approve/$", views.QrSetujuiEndpoint.as_view(), name="masuk-qr-approve"),
    re_path(rf"^qr/{_TOKEN}/deny/$", views.QrTolakEndpoint.as_view(), name="masuk-qr-deny"),
    re_path(rf"^qr/{_TOKEN}/passkey/$", views.QrOpsiPasskeyEndpoint.as_view(), name="masuk-qr-passkey"),
]

urlpatterns_akun = [
    path("", views_akun.MetodeMasukEndpoint.as_view(), name="sign-in-methods"),
    path("verify/", views_akun.VerifikasiEndpoint.as_view(), name="sign-in-methods-verify"),
    path("verify/email-code/", views_akun.VerifikasiKodeEmailEndpoint.as_view(), name="sign-in-methods-verify-email"),
    path(
        "verify/passkey-options/",
        views_akun.VerifikasiOpsiPasskeyEndpoint.as_view(),
        name="sign-in-methods-verify-passkey",
    ),
    path("passkeys/options/", views_akun.PasskeyOpsiDaftarEndpoint.as_view(), name="sign-in-methods-passkey-options"),
    path("passkeys/", views_akun.PasskeyEndpoint.as_view(), name="sign-in-methods-passkeys"),
    path("passkeys/<uuid:pk>/", views_akun.PasskeySatuEndpoint.as_view(), name="sign-in-methods-passkey"),
    path(
        "authenticator/setup/",
        views_akun.AutentikatorSiapkanEndpoint.as_view(),
        name="sign-in-methods-authenticator-setup",
    ),
    path("authenticator/", views_akun.AutentikatorEndpoint.as_view(), name="sign-in-methods-authenticator"),
    path("recovery-codes/", views_akun.KodePemulihanEndpoint.as_view(), name="sign-in-methods-recovery-codes"),
]
