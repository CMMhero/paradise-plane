# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: klaim dan penjagaan token SSO
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from collections import OrderedDict
from urllib.parse import urljoin

from django.conf import settings
from oauth2_provider.oauth2_validators import OAuth2Validator

from plane.authentication.oidc.akses import peran_efektif

# Klaim yang dibaca aplikasi untuk mencap riwayatnya. `role` ikut scope
# `openid`, jadi selalu ada tanpa scope tambahan.
KLAIM = ("sub", "email", "email_verified", "name", "preferred_username", "picture", "role")


def foto_absolut(user) -> str | None:
    url = user.avatar_url
    if not url:
        return None
    return urljoin(f"{(settings.WEB_URL or '').rstrip('/')}/", url) if url.startswith("/") else url


def sampul_absolut(user) -> str | None:
    """URL foto sampul profil yang bisa dibuka layanan lain, atau None.

    Jalur relatif (unggahan Space) disambung ke WEB_URL; URL http(s) penuh
    (mis. Unsplash) dipakai apa adanya; bentuk lain dibuang.
    """
    url = user.cover_image_url
    if not url:
        return None
    if url.startswith("/"):
        return urljoin(f"{(settings.WEB_URL or '').rstrip('/')}/", url)
    return url if url.startswith(("http://", "https://")) else None


class SpaceOIDCValidator(OAuth2Validator):
    oidc_claim_scope = {**OAuth2Validator.oidc_claim_scope, "role": "openid"}

    def get_additional_claims(self, request):
        user = request.user
        klaim = {
            "email": user.email,
            "email_verified": bool(user.is_email_verified),
            "name": user.full_name or user.display_name,
            "preferred_username": user.display_name,
            "role": peran_efektif(user, request.client),
        }
        foto = foto_absolut(user)
        if foto:
            klaim["picture"] = foto
        return klaim

    def get_discovery_claims(self, request):
        return list(KLAIM)

    # Aturan akses dicek lagi setiap kali token dipakai, bukan hanya saat layar
    # authorize: orang yang aksesnya dicabut berhenti mendapat token baru.

    def validate_code(self, client_id, code, client, request, *args, **kwargs):
        if not super().validate_code(client_id, code, client, request, *args, **kwargs):
            return False
        return peran_efektif(request.user, client) is not None

    def validate_refresh_token(self, refresh_token, client, request, *args, **kwargs):
        if not super().validate_refresh_token(refresh_token, client, request, *args, **kwargs):
            return False
        return peran_efektif(request.user, client) is not None

    def validate_bearer_token(self, token, scopes, request):
        if not super().validate_bearer_token(token, scopes, request):
            return False
        if peran_efektif(request.user, request.client) is None:
            request.oauth2_error = OrderedDict(
                [("error", "invalid_token"), ("error_description", "No access to this app.")]
            )
            return False
        return True
