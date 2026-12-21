# Kustomisasi Paradise Task Tracker: id ruang DM untuk telepon meja lobby Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`GET chat/<user_id>/ruang/`: telepon meja lobby butuh ruang DM untuk menelepon.

Yang diuji: DM yang belum pernah berisi pesan tetap mendapat ruang (itulah
alasan endpoint ini ada), panggilan kedua memakai ruang yang sama, tidak ada
yang ditandai terbaca, dan orang di luar workspace ditolak.
"""

from uuid import uuid4

import pytest
from rest_framework.test import APIClient

from plane.db.models import Langganan, PesanLangsung, Ruang, User, Workspace, WorkspaceMember


def _orang(nama):
    return User.objects.create(
        id=uuid4(), username=nama, email=f"{nama}@paradise.test", display_name=nama, is_active=True
    )


@pytest.fixture
def kantor(db):
    aku = _orang("aku-telepon")
    workspace = Workspace.objects.create(id=uuid4(), name="Kantor", slug="kantor-telepon", owner=aku)
    budi = _orang("budi-telepon")
    for satu in (aku, budi):
        WorkspaceMember.objects.create(workspace=workspace, member=satu, role=20)
    return workspace, aku, budi


@pytest.mark.unit
class TestRuangDm:
    @pytest.mark.django_db
    def test_dm_kosong_mendapat_ruang_yang_sama_tiap_kali(self, kantor):
        workspace, aku, budi = kantor
        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/{budi.id}/ruang/"

        pertama = client.get(url)
        kedua = client.get(url)

        assert pertama.status_code == 200
        assert pertama.data["ruang"] == kedua.data["ruang"]
        ruang = Ruang.objects.get(id=pertama.data["ruang"])
        assert ruang.tipe == Ruang.Tipe.DM
        # Kedua pihak berlangganan: tanpa itu token panggilan ditolak 404.
        assert set(Langganan.objects.filter(ruang=ruang).values_list("user_id", flat=True)) == {aku.id, budi.id}
        assert not PesanLangsung.objects.filter(ruang=ruang).exists()

    @pytest.mark.django_db
    def test_orang_di_luar_workspace_ditolak(self, kantor):
        workspace, aku, _ = kantor
        orang_luar = _orang("luar-telepon")
        client = APIClient()
        client.force_authenticate(user=aku)

        res = client.get(f"/api/workspaces/{workspace.slug}/chat/{orang_luar.id}/ruang/")

        assert res.status_code == 404
        assert not Ruang.objects.filter(kunci_dm=Ruang.buat_kunci_dm(aku.id, orang_luar.id)).exists()
