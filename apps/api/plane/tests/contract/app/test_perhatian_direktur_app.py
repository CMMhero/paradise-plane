# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: Needs attention direktur hanya tugas buatan manager
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Kelompok `team_overdue` di Needs attention untuk direktur.

Direktur (jangkauan seluruh organisasi) hanya melihat tugas terlambat yang ia buat
sendiri atau yang dikerjakan manager ke atas. Tugas buatan manager untuk staf atau
supervisor dilewati. Jenjang minimum penerimanya diatur di God Mode
(ATTENTION_ORG_MIN_CREATOR_LEVEL, bawaan 30; supervisor ke bawah tidak pernah dihitung).
Supervisor dan manager tidak terpengaruh: mereka melihat seluruh timnya.
"""

from datetime import timedelta

import pytest

from plane.db.models import TINGKAT_DIREKTUR, TINGKAT_MANAGER, TINGKAT_SUPERVISOR
from plane.db.penempatan import setel_penempatan
from plane.license.models import InstanceConfiguration
from plane.tests.contract.app.test_perhatian_app import (  # noqa: F401 (fixture org)
    URL,
    Issue,
    IssueAssignee,
    _klien,
    _kunci,
    _user,
    org,
)
from plane.utils import aturan
from plane.utils.aturan.area_visibilitas import ATTENTION_ORG_MIN_CREATOR_LEVEL
from plane.utils.setelan_instance import hari_ini_kantor

pytestmark = pytest.mark.contract


def _atur(kunci, nilai):
    InstanceConfiguration.objects.update_or_create(
        key=kunci, defaults={"value": aturan.ke_teks(aturan.REGISTRI[kunci], nilai), "category": "PARADISE"}
    )


def _tugas(org, nama, pembuat, penerima):
    """Tugas terlambat milik `penerima`, dibuat oleh `pembuat`."""
    issue = Issue(
        name=nama,
        workspace=org.ws,
        project=org.p1,
        state=org.s["unstarted"],
        target_date=hari_ini_kantor() - timedelta(days=3),
    )
    issue.save(created_by_id=pembuat.id)
    IssueAssignee.objects.create(issue=issue, assignee=penerima, project=org.p1, workspace=org.ws)
    return issue


@pytest.fixture
def dunia(org):
    org.spv = _user("spv", org.ws)
    setel_penempatan(org.ws, org.spv, TINGKAT_SUPERVISOR, [org.dept.id], [])
    org.dir = _user("dir", org.ws)
    setel_penempatan(org.ws, org.dir, TINGKAT_DIREKTUR, [], [])
    _tugas(org, "Manager ke staf", org.manager, org.staf)
    _tugas(org, "Supervisor ke staf", org.spv, org.staf)
    _tugas(org, "Manager ke supervisor", org.manager, org.spv)
    _tugas(org, "Direktur ke staf", org.dir, org.staf)
    _tugas(org, "Staf ke manager", org.rekan, org.manager)
    return org


def _nama_tim(user, org):
    data = _klien(user).get(URL.format(slug=org.ws.slug)).json()
    grup = _kunci(data).get("team_overdue")
    return sorted(i["name"] for i in grup["items"]) if grup else []


@pytest.mark.django_db
class TestPerhatianDirektur:
    def test_bawaan_buatan_sendiri_atau_dikerjakan_manager(self, dunia):
        assert aturan.get_int(ATTENTION_ORG_MIN_CREATOR_LEVEL) == TINGKAT_MANAGER
        assert _nama_tim(dunia.dir, dunia) == ["Direktur ke staf", "Staf ke manager"]

    def test_buatan_manager_untuk_staf_tidak_muncul(self, dunia):
        assert "Manager ke staf" not in _nama_tim(dunia.dir, dunia)

    def test_jenjang_supervisor_tidak_melonggarkan_penerima(self, dunia):
        _atur(ATTENTION_ORG_MIN_CREATOR_LEVEL, TINGKAT_SUPERVISOR)
        assert "Manager ke supervisor" not in _nama_tim(dunia.dir, dunia)

    def test_jumlah_kelompok_ikut_tersaring(self, dunia):
        data = _klien(dunia.dir).get(URL.format(slug=dunia.ws.slug)).json()
        assert _kunci(data)["team_overdue"]["count"] == 2

    def test_manager_tetap_melihat_seluruh_timnya(self, dunia):
        # Manager bukan jangkauan seluruh organisasi: aturan direktur tidak menyentuhnya.
        nama = _nama_tim(dunia.manager, dunia)
        assert {"Manager ke staf", "Supervisor ke staf", "Direktur ke staf"} <= set(nama)


@pytest.mark.django_db
class TestDaftarPersetujuanSekretaris:
    """Sekretaris hanya melihat pengajuan atas tugas yang ia buat sendiri (home dan halaman Persetujuan)."""

    def test_hanya_pengajuan_tugas_buatan_sendiri(self, org):
        from plane.db.models import TINGKAT_SEKRETARIS  # noqa: PLC0415
        from plane.db.models import PersetujuanPenugasan  # noqa: PLC0415
        from plane.utils.antrean_persetujuan import susun_antrean  # noqa: PLC0415

        sek = _user("sek", org.ws)
        setel_penempatan(org.ws, sek, TINGKAT_SUPERVISOR, [], [])
        setel_penempatan(org.ws, sek, TINGKAT_SEKRETARIS, [], [])
        milik = _tugas(org, "Buatan sekretaris", sek, org.staf)
        lain = _tugas(org, "Buatan manager", org.manager, org.staf)
        for tugas in (milik, lain):
            PersetujuanPenugasan.objects.create(
                issue=tugas, project=org.p1, workspace=org.ws, pemohon=org.staf, penerima=sek, status="menunggu"
            )
        nomor = {i["tugas"]["id"] for i in susun_antrean(sek, org.ws.slug)["hasil"]}
        assert str(milik.id) in nomor
        assert str(lain.id) not in nomor


@pytest.mark.django_db
class TestProfilTugasDibuat:
    def _stats(self, org, target):
        url = f"/api/workspaces/{org.ws.slug}/user-stats/{target.id}/"
        return _klien(org.manager).get(url).json()

    def test_staf_tanpa_rincian_tugas_dibuat(self, org):
        assert self._stats(org, org.staf)["created_state_distribution"] is None

    def test_jenjang_di_atas_staf_dapat_rincian(self, org):
        _tugas(org, "Buatan manager", org.manager, org.staf)
        rincian = self._stats(org, org.manager)["created_state_distribution"]
        assert rincian == [{"state_group": "unstarted", "state_count": 1}]


@pytest.mark.django_db
def test_daftar_departemen_sidebar_membawa_is_favorite(org):
    from plane.db.models import UserFavorite  # noqa: PLC0415

    UserFavorite.objects.create(
        user=org.manager,
        workspace=org.ws,
        project=org.p1,
        entity_type="project",
        entity_identifier=org.p1.id,
    )
    data = _klien(org.manager).get(f"/api/workspaces/{org.ws.slug}/projects/").json()
    baris = {p["id"]: p for p in data}
    assert baris[str(org.p1.id)]["is_favorite"] is True
