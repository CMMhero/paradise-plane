# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: aplikasi internal milik orang yang sedang masuk
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""GET /api/users/me/apps/ (Screen di lobby Plaza).

Yang dijaga: hanya aplikasi aktif dengan peran efektif yang keluar, pengecualian
`none` menyembunyikan aplikasi, peran bawaan berlaku tanpa baris, tidak ada
rahasia atau URI redirect di jawaban, dan tamu tanpa sesi ditolak.
"""

import pytest
from rest_framework.test import APIClient

from plane.authentication.oidc.registri import DataAplikasi, daftarkan
from plane.db.models import AksesAplikasi
from plane.tests.contract.app.test_space_sso import (  # noqa: F401  (fixture pytest)
    KEMBALI,
    REDIRECT,
    _api,
    aplikasi,
    budi,
    oidc_hidup,
)

URL = "/api/users/me/apps/"


def _app(slug, nama, aktif=True, bawaan="member"):
    a, _ = daftarkan(
        DataAplikasi(
            slug=slug,
            nama=nama,
            base_url=f"https://{slug}.test",
            redirect_uris=(REDIRECT,),
            post_logout_redirect_uris=(KEMBALI,),
            aktif=aktif,
            peran_bawaan=bawaan,
        )
    )
    return a


@pytest.mark.django_db
class TestAplikasiSaya:
    def test_hanya_yang_boleh_dimasuki(self, budi, aplikasi):
        _app("sap-export", "SAP Export")
        _app("mati", "Mati", aktif=False)
        _app("tertutup", "Tertutup", bawaan="none")
        dilarang = _app("yard", "Yard")
        AksesAplikasi.objects.create(user=budi, aplikasi=dilarang, peran="none")
        dibuka = _app("rahasia", "Rahasia", bawaan="none")
        AksesAplikasi.objects.create(user=budi, aplikasi=dibuka, peran="admin")

        r = _api(budi).get(URL)
        assert r.status_code == 200
        slugs = {a["slug"]: a for a in r.json()}
        assert set(slugs) == {"inquiry", "sap-export", "rahasia"}
        assert slugs["rahasia"]["role"] == "admin"
        assert slugs["rahasia"]["role_label"] == "Admin"
        assert slugs["sap-export"] == {
            "slug": "sap-export",
            "name": "SAP Export",
            "description": "",
            "base_url": "https://sap-export.test",
            "logo_url": "/auth/oidc/apps/sap-export/logo.svg",
            "role": "member",
            "role_label": "Member",
        }

    def test_tanpa_rahasia(self, budi, aplikasi):
        teks = _api(budi).get(URL).content.decode()
        assert "secret" not in teks
        assert "redirect" not in teks
        assert aplikasi.application.client_id not in teks

    def test_tamu_ditolak(self, db):
        assert APIClient().get(URL).status_code in (401, 403)
