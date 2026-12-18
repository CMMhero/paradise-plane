# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: emoji otomatis divisi/departemen
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tes kontrak: divisi dan departemen baru dari God Mode langsung berikon emoji."""

import importlib
from uuid import uuid4

import pytest
from django.apps import apps as django_apps
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIRequestFactory, force_authenticate

from plane.db.models import DepartemenProject, Divisi, Project, User, WorkspaceMember
from plane.license.api.views.organisasi import InstanceDepartemenEndpoint, InstanceDivisiEndpoint
from plane.license.models import Instance, InstanceAdmin
from plane.utils.emoji_organisasi import logo_props_emoji

migrasi = importlib.import_module("plane.db.migrations.0198_divisi_emoji")


def _god(view, aktor, data, metode="post", **kwargs):
    request = getattr(APIRequestFactory(), metode)("/api/instances/organisasi/", data, format="json")
    force_authenticate(request, user=aktor)
    return view.as_view()(request, **kwargs)


@pytest.fixture
def super_admin(db, workspace):
    instance = Instance.objects.create(
        instance_name="uji",
        instance_id=f"uji-emoji-{uuid4().hex[:8]}",
        current_version="uji",
        last_checked_at=timezone.now(),
    )
    unik = uuid4().hex[:8]
    user = User.objects.create(email=f"su-{unik}@plane.so", username=f"su_{unik}", first_name="Su", last_name="Uji")
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=20)
    InstanceAdmin.objects.create(instance=instance, user=user, role=20)
    return user


@pytest.mark.contract
@pytest.mark.django_db
class TestEmojiOrganisasi:
    def test_divisi_baru_dapat_emoji_dari_nama(self, workspace, super_admin):
        r = _god(InstanceDivisiEndpoint, super_admin, {"kode": "fin", "nama": "Keuangan"})
        assert r.status_code == status.HTTP_201_CREATED, r.data
        assert r.data["divisi"][0]["emoji"] == "💰"
        assert Divisi.objects.get(kode="FIN").emoji == "💰"

    def test_emoji_pilihan_admin_dihormati(self, workspace, super_admin):
        r = _god(InstanceDivisiEndpoint, super_admin, {"kode": "fin", "nama": "Keuangan", "emoji": "🦄"})
        assert r.status_code == status.HTTP_201_CREATED, r.data
        assert Divisi.objects.get(kode="FIN").emoji == "🦄"

    def test_emoji_terlalu_panjang_ditolak(self, workspace, super_admin):
        r = _god(InstanceDivisiEndpoint, super_admin, {"kode": "fin", "nama": "Keuangan", "emoji": "x" * 17})
        assert r.status_code == status.HTTP_400_BAD_REQUEST

    def test_departemen_baru_dapat_logo_emoji_di_project(self, workspace, super_admin):
        r = _god(InstanceDivisiEndpoint, super_admin, {"kode": "ops", "nama": "Operasional"})
        div_id = r.data["divisi"][0]["id"]
        r = _god(InstanceDepartemenEndpoint, super_admin, {"divisi_id": div_id, "kode": "GDG", "nama": "Gudang"})
        assert r.status_code == status.HTTP_201_CREATED, r.data
        project = DepartemenProject.objects.get(departemen__kode="GDG").project
        assert project.logo_props == logo_props_emoji("Gudang", "GDG")
        assert project.logo_props["emoji"]["value"] == str(ord("📦"))

    def test_project_adopsi_tanpa_logo_diberi_emoji_dan_logo_lama_utuh(self, workspace, super_admin):
        r = _god(InstanceDivisiEndpoint, super_admin, {"kode": "ops", "nama": "Operasional"})
        div_id = r.data["divisi"][0]["id"]
        polos = Project.objects.create(name="Gudang lama", identifier="GDG", workspace=workspace)
        bersolek = Project.objects.create(
            name="Pajak lama",
            identifier="TAX",
            workspace=workspace,
            logo_props={"in_use": "emoji", "emoji": {"value": "127775"}},
        )
        for kode, nama in (("GDG", "Gudang"), ("TAX", "Pajak")):
            r = _god(InstanceDepartemenEndpoint, super_admin, {"divisi_id": div_id, "kode": kode, "nama": nama})
            assert r.status_code == status.HTTP_201_CREATED, r.data
        polos.refresh_from_db()
        bersolek.refresh_from_db()
        assert polos.logo_props == logo_props_emoji("Gudang", "GDG")
        assert bersolek.logo_props == {"in_use": "emoji", "emoji": {"value": "127775"}}

    def test_migrasi_mengisi_data_lama_dan_idempoten(self, workspace, super_admin):
        r = _god(InstanceDivisiEndpoint, super_admin, {"kode": "fin", "nama": "Keuangan"})
        div_id = r.data["divisi"][0]["id"]
        _god(InstanceDepartemenEndpoint, super_admin, {"divisi_id": div_id, "kode": "TAX", "nama": "Pajak"})
        Divisi.objects.filter(kode="FIN").update(emoji="")
        Project.objects.filter(identifier="TAX").update(logo_props={})

        migrasi.isi_emoji(django_apps, None)
        divisi = Divisi.objects.get(kode="FIN")
        project = Project.objects.get(identifier="TAX")
        assert divisi.emoji == "💰"
        assert project.logo_props == logo_props_emoji("Pajak", "TAX")

        Divisi.objects.filter(pk=divisi.pk).update(emoji="🦄")
        Project.objects.filter(pk=project.pk).update(logo_props={"in_use": "emoji", "emoji": {"value": "1"}})
        migrasi.isi_emoji(django_apps, None)
        assert Divisi.objects.get(pk=divisi.pk).emoji == "🦄"
        assert Project.objects.get(pk=project.pk).logo_props == {"in_use": "emoji", "emoji": {"value": "1"}}
