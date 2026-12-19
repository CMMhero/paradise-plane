# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: jawaban Kata Pipa hanya di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""GET/PUT /api/instances/plaza/kata-pipa-answers/ dengan Plaza yang di-stub.

Yang dijaga: hanya instance admin (401 anonim, 403 member dan admin workspace),
token Plaza 60 detik ber-`role: admin` untuk admin yang bertindak, alamat
internal, batas waktu 5 detik, hanya kata yang diteruskan, dan jejak audit
tanpa kata-katanya.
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
from plane.license.api.views import kata_pipa
from plane.license.api.views.kata_pipa import InstancePlazaKataPipaAnswersEndpoint
from plane.license.models import Instance, InstanceAdmin, InstanceConfiguration
from plane.license.utils.encryption import encrypt_data

URL = "/api/instances/plaza/kata-pipa-answers/"
ISSUER = "https://space.test/auth/oidc"
KATA = sorted(f"{chr(65 + i % 26)}{chr(65 + i // 26)}AAA" for i in range(40))

_kunci = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PEM = _kunci.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
).decode()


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

    monkeypatch.setattr(kata_pipa.requests, "request", palsu)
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
        instance_id=f"uji-kata-{uuid4().hex[:8]}",
        current_version="uji",
        last_checked_at=timezone.now(),
    )
    user = _user("super")
    InstanceAdmin.objects.create(instance=instance, user=user, role=20)
    return user


class _Klien:
    """Memanggil view lewat APIRequestFactory, seperti tes God Mode lain; tanpa aktor = anonim."""

    def __init__(self, aktor=None):
        self.aktor = aktor

    def _panggil(self, metode, badan=None):
        pabrik = getattr(APIRequestFactory(), metode)
        request = pabrik(URL, badan, format="json") if badan is not None else pabrik(URL)
        if self.aktor is not None:
            force_authenticate(request, user=self.aktor)
        res = InstancePlazaKataPipaAnswersEndpoint.as_view()(request)
        res.render()
        return res

    def get(self, url=URL):
        return self._panggil("get")

    def put(self, url, badan, content_type=None):
        return self._panggil("put", badan)


def _masuk(user) -> _Klien:
    return _Klien(user)


def _klaim(panggilan) -> dict:
    token = panggilan["headers"]["Authorization"].removeprefix("Bearer ")
    publik = jwk.JWK.from_pem(
        _kunci.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    )
    return json.loads(jwt.JWT(jwt=token, key=publik, algs=["RS256"]).claims)


@pytest.mark.django_db
class TestAkses:
    def test_url_menuju_endpoint_ini(self):
        assert resolve(URL).func.view_class is InstancePlazaKataPipaAnswersEndpoint

    def test_anonim_401(self, super_admin, plaza):
        assert _Klien().get(URL).status_code == 401
        assert _Klien().put(URL, {"words": KATA}, content_type="application/json").status_code == 401
        assert plaza["calls"] == []

    def test_member_biasa_403(self, super_admin, plaza):
        res = _masuk(_user("member")).get(URL)
        assert res.status_code == 403
        assert plaza["calls"] == []

    def test_admin_workspace_bukan_instance_admin_403(self, super_admin, plaza):
        admin_ws = _user("adminws")
        ws = Workspace.objects.create(name="Paradise", slug=f"p-{uuid4().hex[:6]}", owner=admin_ws)
        WorkspaceMember.objects.create(workspace=ws, member=admin_ws, role=20)
        klien = _masuk(admin_ws)
        assert klien.get(URL).status_code == 403
        assert klien.put(URL, {"words": KATA}, content_type="application/json").status_code == 403
        assert plaza["calls"] == []

    def test_plaza_mati_404(self, super_admin, plaza):
        _setel(PLAZA_ENABLED="0")
        assert _masuk(super_admin).get(URL).status_code == 404
        assert plaza["calls"] == []


@pytest.mark.django_db
class TestPanggilPlaza:
    def test_get_memakai_token_admin_60_detik_ke_alamat_internal(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {"words": KATA, "custom": False, "extra": "jangan"}))
        res = _masuk(super_admin).get(URL)

        assert res.status_code == 200
        assert json.loads(res.content) == {"words": KATA, "custom": False}
        assert res["Cache-Control"] == "no-store"
        (panggilan,) = plaza["calls"]
        assert panggilan["method"] == "GET"
        assert panggilan["url"] == "http://plaza:3000/plaza/api/games/kata-pipa/answers"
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
        plaza["replies"].append(_Jawaban(200, {"words": KATA, "custom": True}))
        assert _masuk(super_admin).get(URL).status_code == 200
        assert plaza["calls"][0]["url"] == "http://plaza-lain:4000/plaza/api/games/kata-pipa/answers"

    def test_plaza_tak_terjangkau_502_tanpa_rahasia(self, super_admin, plaza):
        plaza["replies"].append(requests.ConnectTimeout("plaza:3000 timed out"))
        res = _masuk(super_admin).get(URL)
        assert res.status_code == 502
        pesan = json.loads(res.content)["error"]
        assert "http://plaza:3000/plaza" in pesan
        assert "Bearer" not in pesan and "rahasia" not in pesan

    def test_jawaban_plaza_rusak_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(200, {"words": ["<script>"], "custom": True}))
        assert _masuk(super_admin).get(URL).status_code == 502

    def test_plaza_menolak_token_502(self, super_admin, plaza):
        plaza["replies"].append(_Jawaban(401, {"error": "unauthenticated"}))
        res = _masuk(super_admin).get(URL)
        assert res.status_code == 502
        assert "sign-in" in json.loads(res.content)["error"]


@pytest.mark.django_db
class TestSimpan:
    def test_validasi_sebelum_memanggil_plaza(self, super_admin, plaza):
        klien = _masuk(super_admin)
        assert klien.put(URL, {"words": KATA[:29]}, content_type="application/json").status_code == 400
        assert klien.put(URL, {"words": [*KATA, "TOOLONG"]}, content_type="application/json").status_code == 400
        assert klien.put(URL, {"words": "ABCDE"}, content_type="application/json").status_code == 400
        assert plaza["calls"] == []

    def test_simpan_meneruskan_kata_dan_mencatat_jumlah_saja(self, super_admin, plaza):
        baru = sorted({*KATA[:35], "ZZZZZ"})
        plaza["replies"] += [
            _Jawaban(200, {"words": KATA, "custom": False}),
            _Jawaban(200, {"words": baru, "custom": True}),
        ]
        masukan = [k.lower() for k in baru] + [baru[0]]
        res = _masuk(super_admin).put(URL, {"words": masukan}, content_type="application/json")

        assert res.status_code == 200
        assert json.loads(res.content) == {"words": baru, "custom": True}
        simpan = plaza["calls"][1]
        assert simpan["method"] == "PUT"
        assert simpan["json"] == {"words": baru}
        assert _klaim(simpan)["role"] == "admin"

        entri = LogEntry.objects.get(additional_data__kind="kata_pipa_answers")
        assert entri.actor_id == super_admin.id
        assert entri.object_repr == "Kata Pipa answers"
        assert entri.changes == {"words": [40, 36]}
        teks = json.dumps([entri.changes, entri.changes_text, entri.additional_data])
        assert "ZZZZZ" not in teks and KATA[0] not in teks
