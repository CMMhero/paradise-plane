# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""plane URL Configuration"""

from django.apps import apps
from django.conf import settings
from django.urls import include, path, re_path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from plane.plaza.token import PlazaTokenEndpoint

handler404 = "plane.app.views.error_404.custom_404_view"

urlpatterns = [
    # Paradise: API internal server-ke-server untuk Paradise Plaza (paradise/PLAZA.md).
    path("api/internal/plaza/", include("plane.plaza.urls")),
    # Paradise: token Bearer untuk Plaza di dalam Space, dari sesi web (Contract 4).
    path("api/plaza/token/", PlazaTokenEndpoint.as_view(), name="plaza-token"),
    # Paradise: kelola cara masuk sendiri (Pengaturan > Keamanan, paradise/MASUK.md).
    path(
        "api/users/me/sign-in-methods/",
        include(("plane.authentication.masuk.urls_akun", "masuk_akun"), namespace="masuk_akun"),
    ),
    path("api/", include("plane.app.urls")),
    path("api/public/", include("plane.space.urls")),
    path("api/instances/", include("plane.license.urls")),
    path("api/v1/", include("plane.api.urls")),
    # Paradise: Space sebagai penyedia OIDC untuk aplikasi internal (paradise/SSO.md).
    path("auth/oidc/", include("plane.authentication.oidc.urls")),
    path("auth/", include("plane.authentication.urls")),
    path("", include("plane.web.urls")),
]

# Rute bidang kendali tidak pernah ada di instance pelanggan. Endpoint yang
# tidak terdaftar tidak bisa ditebak, tidak bisa di-fuzz, dan tidak bisa salah
# konfigurasi jadi terbuka.
if settings.ENABLE_CONTROL_PLANE:
    urlpatterns += [path("control/", include("plane.control.urls"))]

if settings.ENABLE_DRF_SPECTACULAR:
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
        path(
            "api/schema/swagger-ui/",
            SpectacularSwaggerView.as_view(url_name="schema"),
            name="swagger-ui",
        ),
        path(
            "api/schema/redoc/",
            SpectacularRedocView.as_view(url_name="schema"),
            name="redoc",
        ),
    ]

if settings.DEBUG and apps.is_installed("debug_toolbar"):
    try:
        import debug_toolbar

        urlpatterns = [re_path(r"^__debug__/", include(debug_toolbar.urls))] + urlpatterns
    except ImportError:
        pass
