# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: password bawaan + "Sign in as" di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Yang dijaga:

- ganti password bawaan hanya menyentuh akun yang MASIH memakainya
- akun yang sudah memilih password sendiri tidak tertimpa (meski sama dengan bawaan lama)
- akun baru dari God Mode memakai bawaan saat password dikosongkan
- sesi akun yang berganti ikut berakhir
- token "Sign in as" sekali pakai, sesinya hanya-baca, dan bukan untuk diri sendiri
"""

import pytest
from django.core.cache import cache
from django.test import Client, RequestFactory
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from plane.authentication.views.app.masuk_sebagai import ImpersonateEnterEndpoint
from plane.db.models import User, Workspace
from plane.license.api.views.bawaan_member import InstanceDefaultPasswordEndpoint
from plane.license.api.views.masuk_sebagai import InstanceMemberImpersonateEndpoint, tukar_token
from plane.license.api.views.member import InstanceMemberEndpoint
from plane.license.models import Instance, InstanceAdmin
from plane.middleware.masuk_sebagai import ImpersonationReadOnlyMiddleware
from plane.utils import password_bawaan


@pytest.fixture
def admin(db):
    u = User.objects.create(email="admin@paradise.test", username="admin_paradise_test")
    instance = Instance.objects.create(
        instance_name="uji", instance_id="uji-1", current_version="uji", last_checked_at=timezone.now()
    )
    InstanceAdmin.objects.create(instance=instance, user=u, role=20, is_verified=True)
    return u


@pytest.fixture
def workspace(db, admin):
    return Workspace.objects.create(name="Paradise", slug="paradise", owner=admin)


def _akun(email, password=None):
    u = User(email=email, username=email.split("@")[0])
    if password is None:
        password_bawaan.kenakan(u, password_bawaan.baca()[0])
    else:
        u.set_password(password)
    u.save()
    return u


def _panggil(view, metode, admin, data=None, **kwargs):
    request = getattr(APIRequestFactory(), metode)("/api/instances/x/", data or {}, format="json")
    force_authenticate(request, user=admin)
    return view.as_view()(request, **kwargs)


@pytest.mark.django_db
class TestPasswordBawaan:
    def test_pabrik_dan_hitungan(self, admin):
        bawaan = _akun("a@paradise.test")
        _akun("b@paradise.test", "punyasendiri123")

        res = _panggil(InstanceDefaultPasswordEndpoint, "get", admin)

        assert res.status_code == 200
        assert res.data["password"] == "P@ssw0rd"
        assert res.data["count"] == 1
        assert bawaan.check_password("P@ssw0rd")

    def test_ganti_hanya_menyentuh_yang_masih_bawaan(self, admin):
        masih = _akun("a@paradise.test")
        sendiri = _akun("b@paradise.test", "punyasendiri123")
        # Memilih sendiri password yang kebetulan sama dengan bawaan lama: tidak ikut diganti.
        kebetulan = _akun("c@paradise.test", "P@ssw0rd")
        hash_sendiri = User.objects.get(pk=sendiri.pk).password

        res = _panggil(InstanceDefaultPasswordEndpoint, "patch", admin, {"password": "Baru-Pass-2026"})

        assert res.status_code == 200
        assert res.data["updated"] == 1
        assert User.objects.get(pk=masih.pk).check_password("Baru-Pass-2026")
        assert User.objects.get(pk=sendiri.pk).password == hash_sendiri
        assert User.objects.get(pk=kebetulan.pk).check_password("P@ssw0rd")
        assert password_bawaan.baca()[0] == "Baru-Pass-2026"

    def test_password_pendek_ditolak(self, admin):
        res = _panggil(InstanceDefaultPasswordEndpoint, "patch", admin, {"password": "pendek"})
        assert res.status_code == 400
        assert password_bawaan.baca()[0] == "P@ssw0rd"

    def test_hanya_super_admin(self, db):
        biasa = User.objects.create(email="x@paradise.test", username="x_paradise")
        res = _panggil(InstanceDefaultPasswordEndpoint, "get", biasa)
        assert res.status_code in (401, 403)

    def test_akun_baru_kosong_memakai_bawaan_dan_ikut_berganti(self, admin, workspace):
        password_bawaan.baca()
        _panggil(InstanceDefaultPasswordEndpoint, "patch", admin, {"password": "Baru-Pass-2026"})

        res = _panggil(
            InstanceMemberEndpoint, "post", admin, {"email": "baru@paradise.test", "display_name": "Baru Orang"}
        )

        assert res.status_code == 201
        baru = User.objects.get(email="baru@paradise.test")
        assert baru.check_password("Baru-Pass-2026")

        _panggil(InstanceDefaultPasswordEndpoint, "patch", admin, {"password": "Lagi-Pass-2026"})
        baru.refresh_from_db()
        assert baru.check_password("Lagi-Pass-2026")


@pytest.mark.django_db
class TestMasukSebagai:
    def test_tautan_sekali_pakai(self, admin):
        target = _akun("direktur@paradise.test", "rahasia12345")
        cache.clear()

        res = _panggil(InstanceMemberImpersonateEndpoint, "post", admin, pk=target.pk)

        assert res.status_code == 200
        token = res.data["url"].split("token=")[1]
        isi = tukar_token(token)
        assert isi == {"target": str(target.pk), "admin": str(admin.pk)}
        assert tukar_token(token) is None

    def test_tidak_untuk_diri_sendiri_atau_akun_nonaktif(self, admin):
        mati = _akun("mati@paradise.test", "rahasia12345")
        User.objects.filter(pk=mati.pk).update(is_active=False)

        assert _panggil(InstanceMemberImpersonateEndpoint, "post", admin, pk=admin.pk).status_code == 400
        assert _panggil(InstanceMemberImpersonateEndpoint, "post", admin, pk=mati.pk).status_code == 400

    def test_tukar_token_membuat_sesi_hanya_baca(self, admin):
        target = _akun("direktur@paradise.test", "rahasia12345")
        cache.clear()
        res = _panggil(InstanceMemberImpersonateEndpoint, "post", admin, pk=target.pk)
        token = res.data["url"].split("token=")[1]

        client = Client()
        masuk = client.get("/auth/impersonate/", {"token": token})
        assert masuk.status_code == 302
        me = client.get("/api/users/me/")
        assert me.status_code == 200
        assert me.json()["is_impersonated"] is True
        assert me.json()["email"] == target.email

        # Menulis ditolak, tapi keluar boleh.
        tulis = client.patch("/api/users/me/", {"display_name": "Diubah"}, content_type="application/json")
        assert tulis.status_code == 403
        target.refresh_from_db()
        assert target.display_name != "Diubah"

    def test_token_salah_tidak_membuat_sesi(self, db):
        client = Client()
        res = client.get("/auth/impersonate/", {"token": "ngawur"})
        assert res.status_code == 302
        assert client.get("/api/users/me/").status_code in (401, 403)

    def test_middleware_membiarkan_sesi_biasa(self):
        request = RequestFactory().post("/api/apa-saja/")
        request.session = {}
        res = ImpersonationReadOnlyMiddleware(lambda r: "lanjut")(request)
        assert res == "lanjut"
