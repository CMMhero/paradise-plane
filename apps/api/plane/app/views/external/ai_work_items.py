# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: AI membuat banyak work item sekaligus
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`POST /workspaces/<slug>/projects/<project_id>/ai-work-items/`: usulan work item dari prompt.

`mode: "fill"` mengisi SATU formulir: tanpa prompt, judul dan deskripsi formulir (`current`)
yang menjadi permintaan, dan jawabannya `{suggestion, model}`. Web hanya memakai usulan itu
untuk bidang yang masih kosong.

Endpoint ini TIDAK membuat apa pun. Ia mengembalikan usulan yang sudah dinormalisasi
(`plane.utils.ai_work_items`); pembuatannya tetap lewat endpoint buat-work-item dan
draft yang ada, supaya gerbang hierarki, persetujuan, dan kepemilikan tidak terlewati.
Pilihan yang dikirim ke Claude sudah disaring sesuai hak pemanggil: penerima tugas
dari `bisa-ditugaskan`, induk dari tugas yang boleh ia lihat.
"""

# Python imports
from datetime import datetime

# Third party imports
import anthropic
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.views.issue.persetujuan import PenggunaBisaDitugaskanEndpoint
from plane.db.models import EstimatePoint, Issue, Label, Module, Project, State, StateGroup, User
from plane.utils.ai_work_items import (
    BATAS_PROMPT,
    SKEMA_KELUARAN,
    SYSTEM_PROMPT,
    SYSTEM_PROMPT_ISI,
    Induk,
    KeluaranTidakSah,
    OpsiProject,
    Pilihan,
    baca_dan_normalisasi,
    nomor_rujukan,
    permintaan_isi,
    saring_formulir,
    susun_pesan_user,
)
from plane.utils.claude import ClaudeBerhenti, konfigurasi_claude, minta_json
from plane.utils.exception_logger import log_exception
from plane.utils.kinerja import _tugas_terlihat
from plane.utils.saklar_instance import modul_aktif
from plane.utils.setelan_instance import zona_kantor

from ..base import BaseAPIView

_MAX_TOKENS = 16000
_MAX_TOKENS_ISI = 4000
_JUMLAH_INDUK = 30
_JUMLAH_PILIHAN = 200


class AIWorkItemsThrottle(UserRateThrottle):
    """Tiap panggilan membayar satu permintaan Claude, jadi jauh lebih ketat dari endpoint biasa."""

    scope = "ai_work_items"
    rate = "10/minute"


def _galat(kode, pesan, kode_http):
    return Response({"code": kode, "error": pesan}, status=kode_http)


def _galat_claude(galat):
    if isinstance(galat, anthropic.AuthenticationError | anthropic.PermissionDeniedError | anthropic.NotFoundError):
        return _galat("llm_auth", "The AI provider rejected the configured key or model.", status.HTTP_502_BAD_GATEWAY)
    if isinstance(galat, anthropic.RateLimitError):
        return _galat(
            "llm_rate_limited", "The AI usage limit is reached. Try again soon.", status.HTTP_429_TOO_MANY_REQUESTS
        )
    return _galat(
        "llm_unavailable", "The AI service could not be reached. Try again later.", status.HTTP_502_BAD_GATEWAY
    )


def _anggota_boleh_ditugaskan(request, slug, project_id) -> tuple[Pilihan, ...]:
    """Orang yang boleh dipilih pemanggil sebagai penerima tugas: isi `bisa-ditugaskan/` apa adanya."""
    balasan = PenggunaBisaDitugaskanEndpoint().get(request, slug, project_id)
    if balasan.status_code != status.HTTP_200_OK:
        return ()
    data = balasan.data
    if "user_ids" in data:
        ids = list(data["user_ids"])
    else:
        ids = [u["id"] for u in data.get("users", [])]
    pengguna = {str(u.id): u for u in User.objects.filter(id__in=ids)}
    return tuple(
        Pilihan(id=i, name=pengguna[i].display_name or pengguna[i].email)
        for i in ids[:_JUMLAH_PILIHAN]
        if i in pengguna
    )


def _sebagai_induk(project, t) -> Induk:
    return Induk(
        id=str(t.id),
        ref=f"{project.identifier}-{t.sequence_id}",
        name=t.name,
        sequence_id=t.sequence_id,
        state_name=t.state.name if t.state else "",
        state_color=t.state.color if t.state else "",
        state_group=t.state.group if t.state else "",
    )


def _induk_kandidat(user, project, teks: str = "") -> tuple[Induk, ...]:
    """Kandidat induk dan target relasi: yang disebut lewat ref di teks (state apa pun), lalu tugas
    terbuka terbaru. Semuanya disaring `_tugas_terlihat`, jadi id yang lolos normalisasi pasti ada
    di project ini dan boleh dilihat pemanggil."""
    dasar = Issue.objects.filter(project=project, is_draft=False, archived_at__isnull=True).select_related("state")
    rujukan = nomor_rujukan(project.identifier, teks)
    disebut = list(_tugas_terlihat(user, dasar.filter(sequence_id__in=rujukan)).distinct()) if rujukan else []
    disebut.sort(key=lambda t: rujukan.index(t.sequence_id))
    terbuka = dasar.exclude(state__group__in=[StateGroup.COMPLETED.value, StateGroup.CANCELLED.value])
    terbaru = _tugas_terlihat(user, terbuka).order_by("-created_at").distinct()[:_JUMLAH_INDUK]
    hasil, sudah = [], set()
    for t in [*disebut, *terbaru]:
        if t.id not in sudah:
            sudah.add(t.id)
            hasil.append(_sebagai_induk(project, t))
    return tuple(hasil)


def kumpulkan_opsi(request, slug, project, teks: str = "") -> OpsiProject:
    aktif = modul_aktif()
    modul = (
        tuple(
            Pilihan(str(m.id), m.name)
            for m in Module.objects.filter(project=project, archived_at__isnull=True).order_by("name")[:_JUMLAH_PILIHAN]
        )
        if project.module_view and aktif.get("modules", True)
        else ()
    )
    estimasi = (
        tuple(
            Pilihan(str(p.id), p.value)
            for p in EstimatePoint.objects.filter(estimate_id=project.estimate_id).order_by("key")[:_JUMLAH_PILIHAN]
        )
        if project.estimate_id and aktif.get("estimates")
        else ()
    )
    states = list(State.objects.filter(project=project).exclude(group=StateGroup.TRIAGE.value).order_by("sequence"))
    bawaan = next((s for s in states if s.default), None)
    return OpsiProject(
        states=tuple(Pilihan(str(s.id), s.name) for s in states),
        default_state_id=str(bawaan.id) if bawaan else None,
        labels=tuple(
            Pilihan(str(label.id), label.name)
            for label in Label.objects.filter(project=project).order_by("name")[:_JUMLAH_PILIHAN]
        ),
        modules=modul,
        members=_anggota_boleh_ditugaskan(request, slug, project.id),
        parents=_induk_kandidat(request.user, project, teks),
        estimate_points=estimasi,
    )


class AIWorkItemsEndpoint(BaseAPIView):
    throttle_classes = [AIWorkItemsThrottle]

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        konfigurasi = konfigurasi_claude()
        if konfigurasi is None:
            return _galat(
                "llm_not_configured",
                "AI is not set up. Ask a Super Admin to add the API key in God Mode.",
                status.HTTP_400_BAD_REQUEST,
            )

        isi = request.data.get("mode") == "fill"
        saat_ini = saring_formulir(request.data.get("current"))
        if isi:
            if not saat_ini.get("name"):
                return _galat("title_required", "Write a title first.", status.HTTP_400_BAD_REQUEST)
            prompt = permintaan_isi(saat_ini)
        else:
            prompt = request.data.get("prompt")
            if not isinstance(prompt, str) or not prompt.strip():
                return _galat("prompt_required", "Write what you want to create.", status.HTTP_400_BAD_REQUEST)
            if len(prompt) > BATAS_PROMPT:
                return _galat(
                    "prompt_too_long",
                    f"The request is longer than {BATAS_PROMPT} characters.",
                    status.HTTP_400_BAD_REQUEST,
                )

        project = Project.objects.get(pk=project_id, workspace__slug=slug)
        opsi = kumpulkan_opsi(request, slug, project, prompt)
        hari_ini = datetime.now(zona_kantor()).date()

        try:
            teks = minta_json(
                konfigurasi,
                system=SYSTEM_PROMPT_ISI if isi else SYSTEM_PROMPT,
                pesan_user=susun_pesan_user(prompt, opsi, hari_ini, saat_ini),
                skema=SKEMA_KELUARAN,
                effort="low" if isi else "medium",
                max_tokens=_MAX_TOKENS_ISI if isi else _MAX_TOKENS,
            )
            # Mode isi: state bawaan bukan usulan; formulir sudah memakainya bila state dibiarkan kosong.
            item, terpotong = baca_dan_normalisasi(teks, opsi, hari_ini, pakai_state_bawaan=not isi)
        except ClaudeBerhenti as galat:
            log_exception(galat, warning=True)
            if galat.alasan == "refusal":
                return _galat("llm_refused", "The AI declined this request.", status.HTTP_422_UNPROCESSABLE_ENTITY)
            return _galat(
                "llm_truncated", "The AI answer was cut off. Try a shorter list.", status.HTTP_422_UNPROCESSABLE_ENTITY
            )
        except KeluaranTidakSah as galat:
            log_exception(galat)
            return _galat("llm_invalid", "The AI answer could not be read. Try again.", status.HTTP_502_BAD_GATEWAY)
        except anthropic.APIError as galat:
            log_exception(galat)
            return _galat_claude(galat)

        if not item:
            return _galat(
                "no_items", "The AI found no work items in this request.", status.HTTP_422_UNPROCESSABLE_ENTITY
            )
        # `parents` memberi web nama (dan state) untuk id induk/relasi yang diusulkan, tanpa kueri tambahan.
        kandidat = [
            {
                "id": p.id,
                "ref": p.ref,
                "name": p.name,
                "sequence_id": p.sequence_id,
                "state_name": p.state_name,
                "state_color": p.state_color,
                "state_group": p.state_group,
            }
            for p in opsi.parents
        ]
        if isi:
            # Judul milik pengguna. Hanya satu item, jadi rujukan ke item lain dalam jawaban tidak berarti.
            usulan = {k: v for k, v in item[0].items() if k not in ("name", "parent_index")}
            usulan["relations"] = [r for r in usulan["relations"] if r["issue_id"]]
            return Response(
                {"suggestion": usulan, "model": konfigurasi.model, "parents": kandidat}, status=status.HTTP_200_OK
            )
        return Response(
            {"items": item, "truncated": terpotong, "model": konfigurasi.model, "parents": kandidat},
            status=status.HTTP_200_OK,
        )
