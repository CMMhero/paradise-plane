# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: katalog koleksi Plaza hanya di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""/api/instances/plaza/catalog/ dengan Plaza yang di-stub. BELUM DIJALANKAN (tanpa docker/pytest di mesin penulis).

Yang dijaga: hanya instance admin (401 anonim, 403 member dan admin workspace), Plaza mati 404,
token Plaza 60 detik ber-`role: admin`, alamat dan batas waktu (20 detik), kategori divalidasi
sebelum Plaza dipanggil dan diteruskan sebagai query, galat Plaza dipetakan seperti paket kartu
(404, 403 jadi 502, tak terjangkau 502 tanpa rahasia), bentuk rusak 502, kunci asing dibuang,
`no-store`, dan tidak ada entri audit (hanya baca).

Fixture `plaza` dan `super_admin` dipakai ulang dari `test_plaza_packs_god_mode`.
"""

import json

import pytest
import requests
from auditlog.models import LogEntry
from django.urls import resolve
from rest_framework.test import APIRequestFactory, force_authenticate

from plane.db.models import User, Workspace, WorkspaceMember
from plane.license.api.views.plaza_catalog import InstancePlazaCatalogEndpoint, InstancePlazaStudioEndpoint
from plane.tests.contract.app.test_plaza_packs_god_mode import (  # noqa: F401  (fixture pytest)
    ISSUER,
    PLAZA,
    _Jawaban,
    _klaim,
    _setel,
    _user,
    plaza,
    super_admin,
)

KATALOG = "/api/instances/plaza/catalog/"
KATALOG_PLAZA = {
    "generated_at": "2026-12-21T03:00:00.000Z",
    "cache_seconds": 60,
    "active_members": 12,
    "categories": [
        {"id": "border", "label": "Avatar borders", "total": 21, "released": 21, "counted": 21, "nobody": 3}
    ],
    "series": [{"id": "s2", "name": "Series 2", "released": False, "collections": []}],
    "items": [{"id": "rare", "category": "border", "name": "Duplex ring", "owned_by": 3, "owned_pct": 0.25}],
}


class _Klien:
    """Memanggil view lewat APIRequestFactory; tanpa aktor = anonim."""

    def __init__(self, aktor=None):
        self.aktor = aktor

    def get(self, url=KATALOG, **query):
        request = APIRequestFactory().get(url, query)
        if self.aktor is not None:
            force_authenticate(request, user=self.aktor)
        res = InstancePlazaCatalogEndpoint.as_view()(request)
        res.render()
        return res


def _isi(res):
    return json.loads(res.content)


@pytest.mark.django_db
class TestAkses:
    def test_url_menuju_endpoint_ini(self):
        assert resolve(KATALOG).func.view_class is InstancePlazaCatalogEndpoint

    def test_anonim_401(self, super_admin, plaza):
        assert _Klien().get().status_code == 401
        assert plaza["calls"] == []

    def test_member_biasa_403(self, super_admin, plaza):
        assert _Klien(_user("member")).get().status_code == 403
        assert plaza["calls"] == []

    def test_admin_workspace_bukan_instance_admin_403(self, super_admin, plaza):
        admin_ws = _user("adminws")
        ws = Workspace.objects.create(name="Paradise", slug=f"p-{admin_ws.username[-6:]}", owner=admin_ws)
        WorkspaceMember.objects.create(workspace=ws, member=admin_ws, role=20)
        assert _Klien(admin_ws).get().status_code == 403
        assert plaza["calls"] == []

    def test_plaza_mati_404(self, super_admin, plaza):
        _setel(PLAZA_ENABLED="0")
        assert _Klien(super_admin).get().status_code == 404
        assert plaza["calls"] == []


@pytest.mark.django_db
class TestPanggilPlaza:
    def test_token_admin_60_detik_alamat_batas_dan_no_store(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {**KATALOG_PLAZA, "rahasia": "jangan"}))
        res = _Klien(super_admin).get()

        assert res.status_code == 200
        assert _isi(res) == KATALOG_PLAZA
        assert res["Cache-Control"] == "no-store"
        (panggilan,) = plaza["calls"]
        assert panggilan["method"] == "GET"
        assert panggilan["url"] == f"{PLAZA}/catalog"
        assert panggilan["timeout"] == 20
        assert panggilan["allow_redirects"] is False
        klaim = _klaim(panggilan)
        assert klaim["role"] == "admin"
        assert klaim["aud"] == "plaza"
        assert klaim["iss"] == ISSUER
        assert klaim["exp"] - klaim["iat"] == 60

    def test_kategori_diteruskan_sebagai_query(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, KATALOG_PLAZA))
        assert _Klien(super_admin).get(category="border").status_code == 200
        assert plaza["calls"][0]["url"] == f"{PLAZA}/catalog?category=border"

    @pytest.mark.parametrize("kategori", ["nope", "border&x=1", "../gifts", ""])
    def test_kategori_asing_400_tanpa_memanggil_plaza(self, super_admin, plaza, kategori):
        res = _Klien(super_admin).get(category=kategori)
        assert res.status_code == 400
        assert plaza["calls"] == []

    def test_tak_terjangkau_502_tanpa_rahasia(self, super_admin, plaza):
        plaza["replies"].append(requests.ConnectTimeout("plaza:3000 timed out"))
        res = _Klien(super_admin).get()
        assert res.status_code == 502
        pesan = _isi(res)["error"]
        assert "Bearer" not in pesan and "rahasia" not in pesan

    def test_plaza_arena_mati_404(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(404, {"error": "not_found"}))
        res = _Klien(super_admin).get()
        assert res.status_code == 404
        assert "Arena turned off" in _isi(res)["error"]

    def test_plaza_menolak_token_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(403, {"error": "forbidden"}))
        res = _Klien(super_admin).get()
        assert res.status_code == 502
        assert "sign-in" in _isi(res)["error"]

    def test_bentuk_rusak_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {"items": "bukan daftar", "categories": []}))
        assert _Klien(super_admin).get().status_code == 502

    def test_hanya_baca_tanpa_entri_audit(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, KATALOG_PLAZA))
        sebelum = LogEntry.objects.count()
        _Klien(super_admin).get()
        assert LogEntry.objects.count() == sebelum


STUDIO = "/api/instances/plaza/studio/"
ISI_STUDIO = {
    "seasons": [],
    "cosmetics": [{"id": "hat:crown", "owned": False}],
    "border": [],
    "name_style": [],
    "card_style": [],
    "background": [],
    "achievements": [],
    "season_rewards": [],
    "covers": [{"id": "bara"}],
}


def _studio(aktor=None):
    request = APIRequestFactory().get(STUDIO)
    if aktor is not None:
        force_authenticate(request, user=aktor)
    res = InstancePlazaStudioEndpoint.as_view()(request)
    res.render()
    return res


@pytest.mark.django_db
class TestStudio:
    def test_hanya_instance_admin(self, super_admin, plaza):
        assert resolve(STUDIO).func.view_class is InstancePlazaStudioEndpoint
        assert _studio().status_code == 401
        assert _studio(_user("member")).status_code == 403
        assert plaza["calls"] == []

    def test_diteruskan_tanpa_kunci_asing_dan_tanpa_audit(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {**ISI_STUDIO, "rahasia": "x"}))
        sebelum = LogEntry.objects.count()
        res = _studio(super_admin)
        assert res.status_code == 200
        assert _isi(res) == ISI_STUDIO
        assert res["Cache-Control"] == "no-store"
        assert plaza["calls"][0]["url"] == f"{PLAZA}/studio"
        assert LogEntry.objects.count() == sebelum

    def test_bentuk_rusak_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {"cosmetics": "x"}))
        assert _studio(super_admin).status_code == 502
