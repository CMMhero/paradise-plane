# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: rute OpenID Connect Space
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Dipasang di /auth/oidc/ (plane/urls.py). Hanya endpoint yang dipakai aplikasi
internal; halaman kelola aplikasi bawaan django-oauth-toolkit sengaja tidak
dipasang, karena aplikasi didaftarkan lewat God Mode."""

from django.urls import path, re_path

from . import views

# Namespace bawaan DOT: discovery membangun URL endpoint dari nama-nama ini.
app_name = "oauth2_provider"

urlpatterns = [
    path("authorize/", views.OtorisasiView.as_view(), name="authorize"),
    path("lanjut/<str:token>/", views.lanjut_otorisasi, name="lanjut"),
    path("lanjut/<str:token>/app/", views.info_lanjut, name="lanjut-app"),
    path("apps/<slug:slug>/logo.svg", views.logo_aplikasi, name="logo"),
    path("token/", views.TokenView.as_view(), name="token"),
    path("revoke_token/", views.RevokeTokenView.as_view(), name="revoke-token"),
    path("userinfo/", views.UserInfoView.as_view(), name="user-info"),
    path("logout/", views.KeluarView.as_view(), name="rp-initiated-logout"),
    re_path(
        r"^\.well-known/openid-configuration/?$", views.DiscoveryView.as_view(), name="oidc-connect-discovery-info"
    ),
    path(".well-known/jwks.json", views.JwksView.as_view(), name="jwks-info"),
]
