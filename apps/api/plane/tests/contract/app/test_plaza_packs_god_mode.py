# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: paket kartu Plaza hanya di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""/api/instances/plaza/packs/... dengan Plaza yang di-stub. BELUM DIJALANKAN (tanpa docker/pytest di mesin penulis).

Yang dijaga: hanya instance admin (401 anonim, 403 member dan admin workspace),
Plaza mati 404, token Plaza 60 detik ber-`role: admin`, alamat internal dan batas
waktu (5 detik baca, 30 detik kirim hadiah), validasi sebelum Plaza dipanggil,
galat Plaza 409/422/429 diteruskan, 502 tanpa rahasia, dan jejak audit: satu entri
untuk hadiah baru, tidak ada entri baru untuk hadiah ulangan (`already_sent`).
"""

import json
from uuid import uuid4

import pytest
import requests
from auditlog.models import LogEntry
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.core.cache import cache
from django.urls import resolve
from django.utils import timezone
from jwcrypto import jwk, jwt
from rest_framework.test import APIRequestFactory, force_authenticate

from plane.db.models import User, Workspace, WorkspaceMember
from plane.license.api.views import plaza_packs
from plane.license.api.views.plaza_packs import (
    InstancePlazaDailyPackEndpoint,
    InstancePlazaPackGiftPreviewEndpoint,
    InstancePlazaPackGiftsEndpoint,
    InstancePlazaPackOptionsEndpoint,
)
from plane.license.models import Instance, InstanceAdmin, InstanceConfiguration
from plane.license.utils.encryption import encrypt_data

DASAR = "/api/instances/plaza/packs/"
HARIAN = DASAR + "daily/"
OPSI = DASAR + "options/"
HADIAH = DASAR + "gifts/"
PRATINJAU = DASAR + "gifts/preview/"
ISSUER = "https://space.test/auth/oidc"
PLAZA = "http://plaza:3000/plaza/api/collection/admin"
VIEWS = {
    HARIAN: InstancePlazaDailyPackEndpoint,
    OPSI: InstancePlazaPackOptionsEndpoint,
    HADIAH: InstancePlazaPackGiftsEndpoint,
    PRATINJAU: InstancePlazaPackGiftPreviewEndpoint,
}
HARIAN_PLAZA = {
    "enabled": True,
    "base_tier": "standard",
    "base_category": None,
    "streak_bonus": True,
    "notify": False,
}

_kunci = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PEM = _kunci.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
).decode()


def _hadiah(**ganti):
    badan = {
        "gift_id": str(uuid4()),
        "recipients": {"mode": "all"},
        "kind": "deluxe",
        "count": 3,
        "message": "Happy holidays!",
    }
    badan.update(ganti)
    return badan


def _kirim_ok(badan, penerima, total):
    return {
        "gift_id": badan["gift_id"],
        "recipients": penerima,
        "total_packs": total,
        "created": total,
        "already_sent": False,
    }


def _setel(**nilai):
    for kunci, isi in nilai.items():
        rahasia = kunci == "PLAZA_SECRET"
        InstanceConfiguration.objects.update_or_create(
            key=kunci,
            defaults={"value": encrypt_data(isi) if rahasia else isi, "category": "PLAZA", "is_encrypted": rahasia},
        )


class _Jawaban:
    def __init__(self, status_code, isi):
        self.status_code = status_code
        self._isi = isi

    def json(self):
        if isinstance(self._isi, Exception):
            raise self._isi
        return self._isi


@pytest.fixture
def plaza(db, settings, monkeypatch):
    settings.OAUTH2_PROVIDER = {**settings.OAUTH2_PROVIDER, "OIDC_RSA_PRIVATE_KEY": PEM, "OIDC_ISS_ENDPOINT": ISSUER}
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": uuid4().hex}}
    _setel(PLAZA_ENABLED="1", PLAZA_KEY_ID="plaza", PLAZA_SECRET="rahasia-uji")
    stub = {"calls": [], "replies": []}

    def palsu(method, url, **kw):
        stub["calls"].append({"method": method, "url": url, **kw})
        balasan = stub["replies"].pop(0)
        if isinstance(balasan, Exception):
            raise balasan
        return balasan

    monkeypatch.setattr(plaza_packs.requests, "request", palsu)
    cache.clear()
    yield stub
    cache.clear()


def _user(prefix):
    unik = uuid4().hex[:8]
    return User.objects.create(email=f"{prefix}-{unik}@uji.id", username=f"{prefix}_{unik}")


@pytest.fixture
def super_admin(plaza):
    instance = Instance.objects.create(
        instance_name="uji",
        instance_id=f"uji-paket-{uuid4().hex[:8]}",
        current_version="uji",
        last_checked_at=timezone.now(),
    )
    user = _user("super")
    InstanceAdmin.objects.create(instance=instance, user=user, role=20)
    return user


class _Klien:
    """Memanggil view lewat APIRequestFactory; tanpa aktor = anonim."""

    def __init__(self, aktor=None):
        self.aktor = aktor

    def _panggil(self, metode, url, badan=None):
        pabrik = getattr(APIRequestFactory(), metode)
        request = pabrik(url, badan, format="json") if badan is not None else pabrik(url)
        if self.aktor is not None:
            force_authenticate(request, user=self.aktor)
        res = VIEWS[url].as_view()(request)
        res.render()
        return res

    def get(self, url):
        return self._panggil("get", url)

    def put(self, url, badan):
        return self._panggil("put", url, badan)

    def post(self, url, badan):
        return self._panggil("post", url, badan)


def _klaim(panggilan) -> dict:
    token = panggilan["headers"]["Authorization"].removeprefix("Bearer ")
    publik = jwk.JWK.from_pem(
        _kunci.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    )
    return json.loads(jwt.JWT(jwt=token, key=publik, algs=["RS256"]).claims)


def _isi(res):
    return json.loads(res.content)


@pytest.mark.django_db
class TestAkses:
    @pytest.mark.parametrize("url", list(VIEWS))
    def test_url_menuju_endpoint_ini(self, url):
        assert resolve(url).func.view_class is VIEWS[url]

    def test_anonim_401(self, super_admin, plaza):
        assert _Klien().get(HARIAN).status_code == 401
        assert _Klien().put(HARIAN, {"enabled": True}).status_code == 401
        assert _Klien().get(OPSI).status_code == 401
        assert _Klien().get(HADIAH).status_code == 401
        assert _Klien().post(HADIAH, _hadiah()).status_code == 401
        assert _Klien().post(PRATINJAU, _hadiah()).status_code == 401
        assert plaza["calls"] == []

    def test_member_biasa_403(self, super_admin, plaza):
        klien = _Klien(_user("member"))
        assert klien.get(HARIAN).status_code == 403
        assert klien.post(HADIAH, _hadiah()).status_code == 403
        assert plaza["calls"] == []

    def test_admin_workspace_bukan_instance_admin_403(self, super_admin, plaza):
        admin_ws = _user("adminws")
        ws = Workspace.objects.create(name="Paradise", slug=f"p-{uuid4().hex[:6]}", owner=admin_ws)
        WorkspaceMember.objects.create(workspace=ws, member=admin_ws, role=20)
        klien = _Klien(admin_ws)
        assert klien.get(HARIAN).status_code == 403
        assert klien.put(HARIAN, {"enabled": False}).status_code == 403
        assert klien.get(OPSI).status_code == 403
        assert klien.post(HADIAH, _hadiah()).status_code == 403
        assert klien.post(PRATINJAU, _hadiah()).status_code == 403
        assert plaza["calls"] == []

    def test_plaza_mati_404(self, super_admin, plaza):
        _setel(PLAZA_ENABLED="0")
        klien = _Klien(super_admin)
        assert klien.get(HARIAN).status_code == 404
        assert klien.get(OPSI).status_code == 404
        assert klien.get(HADIAH).status_code == 404
        assert klien.post(HADIAH, _hadiah()).status_code == 404
        assert plaza["calls"] == []


@pytest.mark.django_db
class TestPanggilPlaza:
    def test_harian_token_admin_60_detik_alamat_internal_dan_batas_baca(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {**HARIAN_PLAZA, "extra": "jangan"}))
        res = _Klien(super_admin).get(HARIAN)

        assert res.status_code == 200
        assert _isi(res) == HARIAN_PLAZA
        assert res["Cache-Control"] == "no-store"
        (panggilan,) = plaza["calls"]
        assert panggilan["method"] == "GET"
        assert panggilan["url"] == f"{PLAZA}/daily-pack"
        assert panggilan["timeout"] == 5
        assert panggilan["allow_redirects"] is False
        klaim = _klaim(panggilan)
        assert klaim["sub"] == str(super_admin.id)
        assert klaim["role"] == "admin"
        assert klaim["aud"] == "plaza"
        assert klaim["iss"] == ISSUER
        assert klaim["exp"] - klaim["iat"] == 60
        assert "view_as" not in klaim

    def test_alamat_internal_bisa_diubah(self, super_admin, plaza):
        _setel(PLAZA_INTERNAL_URL="http://plaza-lain:4000/plaza/")
        plaza["replies"].append(_Jawaban(200, {"gifts": []}))
        assert _Klien(super_admin).get(HADIAH).status_code == 200
        assert plaza["calls"][0]["url"] == "http://plaza-lain:4000/plaza/api/collection/admin/gifts"

    def test_opsi_dan_riwayat_diteruskan(self, super_admin, plaza):
        opsi = {"active_members": 2, "divisions": [], "departments": [], "levels": [], "members": [], "x": 1}
        plaza["replies"] += [_Jawaban(200, opsi), _Jawaban(200, {"gifts": [{"id": "g1"}]})]
        klien = _Klien(super_admin)
        assert "x" not in _isi(klien.get(OPSI))
        assert _isi(klien.get(HADIAH)) == {"gifts": [{"id": "g1"}]}
        assert plaza["calls"][0]["url"] == f"{PLAZA}/gift/options"

    def test_kirim_hadiah_batas_30_detik_dan_pratinjau_5_detik(self, super_admin, plaza):
        badan = _hadiah()
        plaza["replies"] += [
            _Jawaban(200, {"recipients": 5, "total_packs": 15, "sample": [], "skipped": 0, "already_sent": False}),
            _Jawaban(201, _kirim_ok(badan, 5, 15)),
        ]
        klien = _Klien(super_admin)
        assert klien.post(PRATINJAU, badan).status_code == 200
        assert klien.post(HADIAH, badan).status_code == 201
        pratinjau, kirim = plaza["calls"]
        assert pratinjau["url"] == f"{PLAZA}/gift/preview" and pratinjau["timeout"] == 5
        assert kirim["url"] == f"{PLAZA}/gift" and kirim["timeout"] == 30
        assert kirim["json"]["gift_id"] == badan["gift_id"]
        assert kirim["json"]["recipients"] == {"mode": "all"}
        assert _klaim(kirim)["role"] == "admin"

    def test_plaza_tak_terjangkau_502_tanpa_rahasia(self, super_admin, plaza):
        plaza["replies"].append(requests.ConnectTimeout("plaza:3000 timed out"))
        res = _Klien(super_admin).post(HADIAH, _hadiah())
        assert res.status_code == 502
        pesan = _isi(res)["error"]
        assert "http://plaza:3000/plaza" in pesan
        assert "Bearer" not in pesan and "rahasia" not in pesan

    def test_plaza_arena_mati_404(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(404, {"error": "not_found"}))
        res = _Klien(super_admin).get(OPSI)
        assert res.status_code == 404
        assert "Arena turned off" in _isi(res)["error"]

    def test_plaza_menolak_token_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(403, {"error": "forbidden"}))
        res = _Klien(super_admin).get(OPSI)
        assert res.status_code == 502
        assert "sign-in" in _isi(res)["error"]

    @pytest.mark.parametrize(
        "kode,nama,pesan",
        [(409, "gift_id_reused", "gift ID"), (422, "no_recipients", "nothing was sent"), (429, "rate_limited", "Wait")],
    )
    def test_galat_plaza_diteruskan(self, super_admin, plaza, kode, nama, pesan):
        plaza["replies"].append(_Jawaban(kode, {"error": nama}))
        res = _Klien(super_admin).post(HADIAH, _hadiah())
        assert res.status_code == kode
        assert _isi(res)["code"] == nama
        assert pesan in _isi(res)["error"]
        assert LogEntry.objects.filter(additional_data__kind="plaza_pack_gift").count() == 0

    def test_plaza_400_diteruskan_dengan_detail(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(400, {"error": "bad_request", "detail": "count too high"}))
        res = _Klien(super_admin).post(HADIAH, _hadiah())
        assert res.status_code == 400
        assert "count too high" in _isi(res)["error"]

    def test_harian_rusak_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {"enabled": "ya"}))
        assert _Klien(super_admin).get(HARIAN).status_code == 502


@pytest.mark.django_db
class TestValidasi:
    @pytest.mark.parametrize(
        "ganti",
        [
            {"gift_id": "bukan-uuid"},
            {"gift_id": 123},
            {"count": 0},
            {"count": 51},
            {"count": True},
            {"count": "3"},
            {"kind": "mythic"},
            {"category": ""},
            {"kind": "wardrobe", "category": "flanges"},
            {"category": "Flanges"},
            {"category": "a" * 65},
            {"category": 5},
            {"message": "x" * 201},
            {"message": 5},
            {"recipients": "all"},
            {"recipients": {"mode": "semua"}},
            {"recipients": {"mode": "org"}},
            {"recipients": {"mode": "org", "levels": ["king"]}},
            {"recipients": {"mode": "org", "division_ids": "abc"}},
            {"recipients": {"mode": "members", "subs": []}},
            {"recipients": {"mode": "members", "subs": [1, 2]}},
            {"recipients": {"mode": "members", "subs": [f"u{i}" for i in range(2001)]}},
        ],
    )
    def test_hadiah_ditolak_sebelum_memanggil_plaza(self, super_admin, plaza, ganti):
        klien = _Klien(super_admin)
        assert klien.post(HADIAH, _hadiah(**ganti)).status_code == 400
        assert klien.post(PRATINJAU, _hadiah(**ganti)).status_code == 400
        assert plaza["calls"] == []

    def test_harian_ditolak_sebelum_memanggil_plaza(self, super_admin, plaza):
        klien = _Klien(super_admin)
        salah = (
            {},
            {"base_tier": "mythic"},
            {"base_tier": "wardrobe"},
            {"base_category": "Flan ges"},
            {"base_category": 3},
            {"enabled": "ya"},
            {"notify": 1},
            {"lain": True},
        )
        for badan in salah:
            assert klien.put(HARIAN, badan).status_code == 400
        assert plaza["calls"] == []

    def test_penerima_org_dan_anggota_dinormalkan(self, super_admin, plaza):
        plaza["replies"] += [
            _Jawaban(200, {"recipients": 1, "total_packs": 3, "sample": []}),
            _Jawaban(200, {"recipients": 1, "total_packs": 3, "sample": []}),
        ]
        klien = _Klien(super_admin)
        org = {"mode": "org", "division_ids": ["d1", "d1"], "levels": ["manager"], "ekstra": 1}
        assert klien.post(PRATINJAU, _hadiah(recipients=org)).status_code == 200
        assert klien.post(PRATINJAU, _hadiah(recipients={"mode": "members", "subs": ["a", "b"]})).status_code == 200
        assert plaza["calls"][0]["json"]["recipients"] == {
            "mode": "org",
            "division_ids": ["d1"],
            "department_ids": [],
            "levels": ["manager"],
        }
        assert plaza["calls"][1]["json"]["recipients"] == {"mode": "members", "subs": ["a", "b"]}


@pytest.mark.django_db
class TestUkuranDanKategori:
    def test_mini_dan_kategori_diteruskan_ke_plaza(self, super_admin, plaza):
        balasan = {"recipients": 1, "total_packs": 2, "category": "flanges", "sample": []}
        plaza["replies"] += [_Jawaban(200, balasan)] * 3
        klien = _Klien(super_admin)
        res = klien.post(PRATINJAU, _hadiah(kind="mini", category="flanges"))
        assert res.status_code == 200
        assert _isi(res)["category"] == "flanges"
        assert plaza["calls"][0]["json"]["kind"] == "mini"
        assert plaza["calls"][0]["json"]["category"] == "flanges"
        # Mixed: null diteruskan apa adanya; tanpa kunci, kunci tidak dikirim.
        assert klien.post(PRATINJAU, _hadiah(category=None)).status_code == 200
        assert plaza["calls"][1]["json"]["category"] is None
        assert klien.post(PRATINJAU, _hadiah()).status_code == 200
        assert "category" not in plaza["calls"][2]["json"]

    def test_hadiah_kategori_dicatat(self, super_admin, plaza):
        badan = _hadiah(kind="mini", category="valves")
        plaza["replies"].append(_Jawaban(201, _kirim_ok(badan, 4, 8)))
        assert _Klien(super_admin).post(HADIAH, badan).status_code == 201
        entri = LogEntry.objects.get(additional_data__kind="plaza_pack_gift")
        assert entri.additional_data["tier"] == "mini"
        assert entri.additional_data["category"] == "valves"

    def test_paket_item_diteruskan_dan_dicatat(self, super_admin, plaza):
        badan = _hadiah(kind="gadget", category=None)
        plaza["replies"].append(_Jawaban(201, _kirim_ok(badan, 2, 6)))
        assert _Klien(super_admin).post(HADIAH, badan).status_code == 201
        assert plaza["calls"][0]["json"]["kind"] == "gadget"
        assert plaza["calls"][0]["json"]["category"] is None
        assert LogEntry.objects.get(additional_data__kind="plaza_pack_gift").additional_data["tier"] == "gadget"

    def test_harian_kategori_dasar_diteruskan(self, super_admin, plaza):
        sesudah = {**HARIAN_PLAZA, "base_tier": "mini", "base_category": "flanges"}
        plaza["replies"] += [_Jawaban(200, HARIAN_PLAZA), _Jawaban(200, sesudah)]
        res = _Klien(super_admin).put(HARIAN, {"base_tier": "mini", "base_category": "flanges"})
        assert res.status_code == 200
        assert _isi(res) == sesudah
        assert plaza["calls"][1]["json"] == {"base_tier": "mini", "base_category": "flanges"}

    def test_harian_plaza_lama_tanpa_kategori_dibaca_sebagai_mixed(self, super_admin, plaza):
        lama = {k: v for k, v in HARIAN_PLAZA.items() if k != "base_category"}
        plaza["replies"].append(_Jawaban(200, lama))
        res = _Klien(super_admin).get(HARIAN)
        assert res.status_code == 200
        assert _isi(res)["base_category"] is None


@pytest.mark.django_db
class TestAudit:
    def test_hadiah_baru_dicatat_sekali(self, super_admin, plaza):
        badan = _hadiah()
        plaza["replies"].append(_Jawaban(201, _kirim_ok(badan, 132, 396)))
        res = _Klien(super_admin).post(HADIAH, badan)

        assert res.status_code == 201
        assert _isi(res) == {
            "gift_id": badan["gift_id"],
            "recipients": 132,
            "total_packs": 396,
            "created": 396,
            "already_sent": False,
        }
        entri = LogEntry.objects.get(additional_data__kind="plaza_pack_gift")
        assert entri.actor_id == super_admin.id
        assert entri.object_repr == "Plaza pack gift"
        assert entri.additional_data["gift_id"] == badan["gift_id"]
        assert entri.additional_data["tier"] == "deluxe"
        assert entri.additional_data["count"] == 3
        assert entri.additional_data["recipients"] == 132
        assert entri.additional_data["total_packs"] == 396
        assert entri.additional_data["audience"] == "all"
        assert entri.additional_data["message"] == "Happy holidays!"
        assert "Bearer" not in json.dumps([entri.changes, entri.changes_text, entri.additional_data])

    def test_hadiah_ulangan_tidak_dicatat_sebagai_kiriman_baru(self, super_admin, plaza):
        badan = _hadiah()
        plaza["replies"].append(_Jawaban(200, {**_kirim_ok(badan, 132, 396), "created": 0, "already_sent": True}))
        res = _Klien(super_admin).post(HADIAH, badan)

        assert res.status_code == 200
        assert _isi(res)["already_sent"] is True
        assert LogEntry.objects.filter(additional_data__kind="plaza_pack_gift").count() == 0

    def test_ubah_harian_dicatat_dengan_sebelum_dan_sesudah(self, super_admin, plaza):
        sesudah = {**HARIAN_PLAZA, "base_tier": "premium", "notify": True}
        plaza["replies"] += [_Jawaban(200, HARIAN_PLAZA), _Jawaban(200, sesudah)]
        res = _Klien(super_admin).put(HARIAN, {"base_tier": "premium", "notify": True})

        assert res.status_code == 200
        assert _isi(res) == sesudah
        assert plaza["calls"][1]["method"] == "PUT"
        assert plaza["calls"][1]["json"] == {"base_tier": "premium", "notify": True}
        entri = LogEntry.objects.get(additional_data__kind="plaza_daily_pack")
        assert entri.actor_id == super_admin.id
        assert entri.object_repr == "Plaza daily pack"
        assert entri.changes == {"base_tier": ["standard", "premium"], "notify": [False, True]}
