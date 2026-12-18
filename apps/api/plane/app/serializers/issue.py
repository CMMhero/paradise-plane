# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.utils import timezone
from django.core.validators import URLValidator
from django.core.exceptions import ValidationError
from django.db import IntegrityError

# Third Party imports
from rest_framework import serializers

# Module imports
from .base import BaseSerializer, DynamicBaseSerializer
from .user import UserLiteSerializer
from .state import StateLiteSerializer
from .project import ProjectLiteSerializer
from .workspace import WorkspaceLiteSerializer
from plane.db.models import (
    User,
    Issue,
    IssueActivity,
    IssueComment,
    ProjectUserProperty,
    IssueAssignee,
    IssueSubscriber,
    IssueLabel,
    Label,
    CycleIssue,
    Cycle,
    Module,
    ModuleIssue,
    IssueLink,
    IssueType,
    IssueWorkLog,
    FileAsset,
    IssueReaction,
    CommentReaction,
    IssueVote,
    IssueRelation,
    State,
    IssueVersion,
    IssueDescriptionVersion,
    ProjectMember,
    EstimatePoint,
)
from plane.utils.content_validator import (
    validate_html_content,
    validate_binary_data,
)


class IssueFlatSerializer(BaseSerializer):
    ## Contain only flat fields

    class Meta:
        model = Issue
        fields = [
            "id",
            "name",
            "description_json",
            "description_html",
            "priority",
            "start_date",
            "target_date",
            "sequence_id",
            "sort_order",
            "is_draft",
            "is_private",
        ]


class IssueProjectLiteSerializer(BaseSerializer):
    project_detail = ProjectLiteSerializer(source="project", read_only=True)

    class Meta:
        model = Issue
        fields = ["id", "project_detail", "name", "sequence_id"]
        read_only_fields = fields


##TODO: Find a better way to write this serializer
## Find a better approach to save manytomany?
class IssueCreateSerializer(BaseSerializer):
    # ids
    state_id = serializers.PrimaryKeyRelatedField(
        source="state", queryset=State.all_state_objects.all(), required=False, allow_null=True
    )
    parent_id = serializers.PrimaryKeyRelatedField(
        source="parent", queryset=Issue.objects.all(), required=False, allow_null=True
    )
    type_id = serializers.PrimaryKeyRelatedField(
        source="type", queryset=IssueType.objects.all(), required=False, allow_null=True
    )
    label_ids = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=Label.objects.all()),
        write_only=True,
        required=False,
    )
    assignee_ids = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=User.objects.all()),
        write_only=True,
        required=False,
    )
    project_id = serializers.UUIDField(source="project.id", read_only=True)
    workspace_id = serializers.UUIDField(source="workspace.id", read_only=True)

    class Meta:
        model = Issue
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "completed_at",
            "completed_by",
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Kebenaran dari database, BUKAN gema request: `initial_data` kosong pada
        # PATCH tanpa assignee (dan pada GET selalu kosong), sehingga gema lama
        # menimpa daftar asli dengan [] dan store frontend mengira tugas ini
        # tidak punya assignee. Relasi sudah tersimpan saat respons dibuat.
        data["assignee_ids"] = [str(a.assignee_id) for a in instance.issue_assignee.all()]
        data["label_ids"] = [str(lb.label_id) for lb in instance.label_issue.all()]
        return data

    def validate(self, attrs):
        allow_triage = self.context.get("allow_triage_state", False)
        state_manager = State.triage_objects if allow_triage else State.objects

        if (
            attrs.get("start_date", None) is not None
            and attrs.get("target_date", None) is not None
            and attrs.get("start_date", None) > attrs.get("target_date", None)
        ):
            raise serializers.ValidationError("Start date cannot exceed target date")

        # Validate description content for security
        if "description_html" in attrs and attrs["description_html"]:
            is_valid, error_msg, sanitized_html = validate_html_content(attrs["description_html"])
            if not is_valid:
                raise serializers.ValidationError({"error": "html content is not valid"})
            # Update the attrs with sanitized HTML if available
            if sanitized_html is not None:
                attrs["description_html"] = sanitized_html

        if "description_binary" in attrs and attrs["description_binary"]:
            is_valid, error_msg = validate_binary_data(attrs["description_binary"])
            if not is_valid:
                raise serializers.ValidationError({"description_binary": "Invalid binary data"})

        # Validate assignees are from project
        if attrs.get("assignee_ids", []):
            attrs["assignee_ids"] = ProjectMember.objects.filter(
                project_id=self.context["project_id"],
                role__gte=15,
                is_active=True,
                member_id__in=attrs["assignee_ids"],
            ).values_list("member_id", flat=True)

        # Gerbang hierarki: "member hanya boleh assign dirinya sendiri".
        #
        # Ditaruh DI SINI, bukan di view, karena serializer ini melayani lima jalur
        # sekaligus: buat & ubah work item, intake (buat dan terima), dan draft yang
        # dijadikan work item. Satu gerbang di satu tempat supaya jalur-jalur itu tidak
        # pernah berbeda pendapat (prinsip #1 Jebakan & Pelajaran).
        #
        # Dua aturan tambahan (keputusan user):
        # 1. AUTO-ASSIGN: SIAPA PUN yang create TANPA assignee langsung jadi
        #    assignee-nya sendiri, termasuk admin workspace dan Super Admin
        #    (keputusan 2026-11-17). Syaratnya hanya satu: ia sah jadi assignee di
        #    project ini (`penerima_otomatis`: anggota dan ditempatkan di
        #    departemennya). Tidak sah = tugas dibuat tanpa auto-assign, tanpa galat.
        # 2. KUNCI: staf tidak bisa mengubah assignee SAMA SEKALI — bahkan miliknya
        #    sendiri. `assignee_ids` di payload update dari staf ditolak, supaya
        #    tugas yang menunggu persetujuan tidak dipindahkan diam-diam.
        #
        # Akar masalah auto-assign yang dulu tidak jalan: aturan 1 tinggal di dalam
        # `_staf`, yang mensyaratkan katup gerbang menyala DAN mengecualikan admin
        # workspace/Super Admin. Mematikan katup di God Mode, atau sekadar menjadi
        # admin workspace, diam-diam mematikan auto-assign. Sekarang auto-assign
        # berdiri sendiri; `_staf` hanya dipakai untuk aturan 2.
        from plane.utils.hierarki import (  # noqa: PLC0415
            aktor_dari_context,
            aturan_staf_berlaku,
            galat_penugasan,
            gerbang_aktif,
            penerima_otomatis,
        )
        from plane.db.models import Project as _ProjectHierarki  # noqa: PLC0415

        _actor = aktor_dari_context(self.context)
        _project = _ProjectHierarki.objects.filter(pk=self.context.get("project_id")).first()
        # Staf di bawah Leader; admin hanya di departemen tempat ia ditempatkan sebagai Staf (P29).
        _staf = (
            _project is not None and gerbang_aktif() and aturan_staf_berlaku(_actor, _project.workspace_id, _project.id)
        )

        if self.instance is None and not attrs.get("assignee_ids") and _project is not None:
            # Create tanpa assignee -> isi pembuatnya sendiri kalau ia sah.
            _diri = penerima_otomatis(_project.id, _actor)
            if _diri is not None:
                attrs["assignee_ids"] = [_diri]

        # Staf boleh MENAMBAH rekan setingkat sedepartemen ke tugas yang sudah ada,
        # tidak boleh melepas siapa pun (keputusan user 2026-10-26).
        self._staf_tambah_rekan = False
        if _staf and self.instance is not None and "assignee_ids" in attrs:
            from plane.utils.hierarki import galat_tambah_rekan  # noqa: PLC0415

            galat_rekan = galat_tambah_rekan(self.context.get("project_id"), self.instance, attrs["assignee_ids"], _actor)  # noqa: E501
            if galat_rekan:
                raise serializers.ValidationError({"assignee_ids": galat_rekan})
            self._staf_tambah_rekan = True

        # Kepemilikan edit (KEP-25): staf hanya boleh mengubah tugas yang
        # di-assign ke dirinya. Ditaruh di validate() — bukan cuma di view —
        # supaya SEMUA jalur tulis (REST, bulk, API token, intake-terima) sepakat.
        # Atasan (supervisor+ atas bawahan, direktur) dan Super Admin lolos;
        # nilai assignee BARU tetap diperiksa `galat_penugasan` di bawah.
        # `akses_ubah_diperiksa`: view PATCH sudah menjalankan pemeriksaan yang
        # sama tepat sebelum serializer dibuat; jalur tulis lain tetap diperiksa di sini.
        if self.instance is not None and not self.context.get("akses_ubah_diperiksa") and gerbang_aktif():
            from plane.utils.hierarki import galat_ubah_tugas  # noqa: PLC0415

            galat_akses = galat_ubah_tugas(
                self.context.get("project_id"),
                self.instance,
                actor=_actor,
                mengubah_assignee="assignee_ids" in attrs,
                # Bidang yang dikunci/dibuka God Mode dinilai dari payload mentah (utils/bidang_tugas.py).
                isi=self.initial_data,
            )
            if galat_akses:
                raise serializers.ValidationError({"detail": galat_akses})

        # Penambahan rekan oleh staf sudah diperiksa `galat_tambah_rekan`; memeriksa
        # SELURUH himpunan lagi akan menolak assignee lama yang ditunjuk atasan.
        # `lama`: assignee yang sudah ada tidak diperiksa ulang penempatannya, jadi
        # tugas lama (mis. ditugaskan ke admin sebelum 17 Nov) tetap bisa diubah.
        galat = (
            None
            if self._staf_tambah_rekan
            else galat_penugasan(
                self.context.get("project_id"),
                attrs.get("assignee_ids"),
                actor=aktor_dari_context(self.context),
                lama=(
                    list(self.instance.issue_assignee.values_list("assignee_id", flat=True))
                    if self.instance is not None and attrs.get("assignee_ids")
                    else ()
                ),
            )
        )
        if galat:
            raise serializers.ValidationError({"assignee_ids": galat})

        # Gerbang selesai (keputusan user 2026-10-26): persetujuan TIDAK diminta
        # saat tugas dibuat. Ia muncul saat assignee staf menggeser progres ke
        # selesai: perpindahan itu ditahan (state dibuang dari perubahan, tugas
        # tetap di status semula) dan pengajuan dibuat di create()/update().
        # Atasan menyelesaikan lewat setujui, bukan lewat serializer ini.
        self._ajukan_selesai = False
        self._state_sebelumnya_id = None
        self._keluar_dari_selesai = False
        if gerbang_aktif() and attrs.get("state") is not None:
            from plane.utils.hierarki import selesai_perlu_persetujuan  # noqa: PLC0415

            if self.instance is not None:
                penerima = attrs.get("assignee_ids")
                if penerima is None:
                    penerima = list(self.instance.issue_assignee.values_list("assignee_id", flat=True))
            else:
                penerima = attrs.get("assignee_ids") or []
            # Tugas yang SUDAH selesai tidak diajukan ulang hanya karena status
            # selesainya ikut terkirim lagi (keputusan user 2026-10-26).
            sudah_selesai = bool(
                self.instance is not None
                and self.instance.state_id
                and getattr(self.instance.state, "group", None) == "completed"
            )
            # Digeser keluar dari selesai selagi menunggu -> pengajuannya gugur.
            # Dihitung SEBELUM `state` mungkin dibuang di bawah.
            self._keluar_dari_selesai = sudah_selesai and getattr(attrs["state"], "group", None) != "completed"
            if selesai_perlu_persetujuan(
                self.context.get("project_id"), _actor, attrs["state"], penerima, sudah_selesai=sudah_selesai
            ):
                # KEP-55 (2 Nov 2026, menggantikan "tetap selesai" 26 Okt): staf
                # tidak bisa memindahkan tugasnya ke selesai. Perpindahannya
                # DITAHAN (state dibuang) dan yang terjadi hanyalah pengajuan
                # persetujuan; selagi menunggu, tugas berada di In Progress
                # (`tahan_di_progres`, bukan Backlog bawaan tugas baru). Atasan yang menyetujui
                # memindahkannya ke selesai; menolak mengembalikannya ke In Progress.
                self._ajukan_selesai = True
                self._state_sebelumnya_id = self.instance.state_id if self.instance is not None else None
                attrs.pop("state")

        # Validate labels are from project
        if attrs.get("label_ids"):
            label_ids = [label.id for label in attrs["label_ids"]]
            attrs["label_ids"] = list(
                Label.objects.filter(
                    project_id=self.context.get("project_id"),
                    id__in=label_ids,
                ).values_list("id", flat=True)
            )

        # Check state is from the project only else raise validation error
        if (
            attrs.get("state")
            and not state_manager.filter(
                project_id=self.context.get("project_id"),
                pk=attrs.get("state").id,
            ).exists()
        ):
            raise serializers.ValidationError("State is not valid please pass a valid state_id")

        # Induk boleh dari project lain yang satu divisi (utils/induk_divisi.py);
        # divisi milik satu workspace, jadi ini juga menolak induk lintas workspace.
        induk = attrs.get("parent")
        if induk:
            from plane.utils.induk_divisi import galat_tautan_induk  # noqa: PLC0415

            galat = galat_tautan_induk(self.context.get("project_id"), induk.project_id, _actor)
            if galat:
                raise serializers.ValidationError({"parent_id": galat})

        if (
            attrs.get("estimate_point")
            and not EstimatePoint.objects.filter(
                project_id=self.context.get("project_id"),
                pk=attrs.get("estimate_point").id,
            ).exists()
        ):
            raise serializers.ValidationError("Estimate point is not valid please pass a valid estimate_point_id")

        return attrs

    def create(self, validated_data):
        assignees = validated_data.pop("assignee_ids", None)
        labels = validated_data.pop("label_ids", None)

        project_id = self.context["project_id"]
        workspace_id = self.context["workspace_id"]
        default_assignee_id = self.context["default_assignee_id"]

        # Create Issue. Tanggal selesai otomatis (KEP-41) ditahan kalau tugas
        # langsung-selesai ini masih menunggu persetujuan atasan.
        issue = Issue(**validated_data, project_id=project_id)
        issue._tahan_tanggal_selesai = getattr(self, "_ajukan_selesai", False)
        from plane.utils.hierarki import aktor_dari_context  # noqa: PLC0415

        issue._completed_by_override = aktor_dari_context(self.context)
        issue.save(force_insert=True)

        # Issue Audit Users
        created_by_id = issue.created_by_id
        updated_by_id = issue.updated_by_id

        if assignees is not None and len(assignees):
            try:
                IssueAssignee.objects.bulk_create(
                    [
                        IssueAssignee(
                            assignee_id=assignee_id,
                            issue=issue,
                            project_id=project_id,
                            workspace_id=workspace_id,
                            created_by_id=created_by_id,
                            updated_by_id=updated_by_id,
                        )
                        for assignee_id in assignees
                    ],
                    batch_size=10,
                )
            except IntegrityError:
                pass
        else:
            # Then assign it to default assignee, if it is a valid assignee.
            # Celah yang ditutup: default ini TIDAK lewat validate(), jadi tanpa
            # pemeriksaan di sini staf bisa mendapat penugasan ke orang lain
            # (default_assignee project) tanpa gerbang. Pemeriksaannya sama —
            # `galat_penugasan(project, [default], actor)` — hanya beda letak.
            # Sejak auto-assign berlaku untuk semua (17 Nov), cabang ini hanya
            # tercapai kalau pembuatnya tidak sah jadi assignee di project ini.
            if (
                default_assignee_id is not None
                and ProjectMember.objects.filter(
                    member_id=default_assignee_id,
                    project_id=project_id,
                    role__gte=15,
                    is_active=True,
                ).exists()
            ):
                from plane.utils.hierarki import aktor_dari_context as _aktor, galat_penugasan as _galat  # noqa: PLC0415

                if not _galat(project_id, [default_assignee_id], actor=_aktor(self.context)):
                    try:
                        IssueAssignee.objects.create(
                            assignee_id=default_assignee_id,
                            issue=issue,
                            project_id=project_id,
                            workspace_id=workspace_id,
                            created_by_id=created_by_id,
                            updated_by_id=updated_by_id,
                        )
                    except IntegrityError:
                        pass

        if labels is not None and len(labels):
            try:
                IssueLabel.objects.bulk_create(
                    [
                        IssueLabel(
                            label_id=label_id,
                            issue=issue,
                            project_id=project_id,
                            workspace_id=workspace_id,
                            created_by_id=created_by_id,
                            updated_by_id=updated_by_id,
                        )
                        for label_id in labels
                    ],
                    batch_size=10,
                )
            except IntegrityError:
                pass

        # Pengajuan hanya kalau staf membuat tugas langsung berstatus selesai.
        # Membuat tugas biasa TIDAK butuh persetujuan.
        if getattr(self, "_ajukan_selesai", False):
            from plane.utils.hierarki import aktor_dari_context, catat_persetujuan  # noqa: PLC0415

            aktor = aktor_dari_context(self.context)
            if catat_persetujuan(issue, actor=aktor) is not None:
                # Tugas yang baru dibuat langsung "selesai" masih di status bawaan (Backlog);
                # selama menunggu atasan ia ditahan di In Progress.
                from plane.app.views.issue.persetujuan import tahan_di_progres  # noqa: PLC0415

                tahan_di_progres(aktor, issue)

        # Assignee anak ikut jadi assignee induknya (KEP-98).
        from plane.utils.hierarki import aktor_dari_context  # noqa: PLC0415
        from plane.utils.naik_assignee import naikkan_assignee  # noqa: PLC0415

        naikkan_assignee(issue.id, aktor_dari_context(self.context))

        return issue

    def update(self, instance, validated_data):
        assignees = validated_data.pop("assignee_ids", None)
        labels = validated_data.pop("label_ids", None)

        # Related models
        project_id = instance.project_id
        workspace_id = instance.workspace_id
        created_by_id = instance.created_by_id
        updated_by_id = instance.updated_by_id

        if assignees is not None:
            IssueAssignee.objects.filter(issue=instance).delete()
            try:
                IssueAssignee.objects.bulk_create(
                    [
                        IssueAssignee(
                            assignee_id=assignee_id,
                            issue=instance,
                            project_id=project_id,
                            workspace_id=workspace_id,
                            created_by_id=created_by_id,
                            updated_by_id=updated_by_id,
                        )
                        for assignee_id in assignees
                    ],
                    batch_size=10,
                    ignore_conflicts=True,
                )
            except IntegrityError:
                pass

        if labels is not None:
            IssueLabel.objects.filter(issue=instance).delete()
            try:
                IssueLabel.objects.bulk_create(
                    [
                        IssueLabel(
                            label_id=label_id,
                            issue=instance,
                            project_id=project_id,
                            workspace_id=workspace_id,
                            created_by_id=created_by_id,
                            updated_by_id=updated_by_id,
                        )
                        for label_id in labels
                    ],
                    batch_size=10,
                    ignore_conflicts=True,
                )
            except IntegrityError:
                pass

        # Time updation occues even when other related models are updated
        instance.updated_at = timezone.now()
        # Selesai yang masih menunggu atasan: tanggal selesai otomatis (KEP-41)
        # baru diisi saat disetujui, bukan sekarang.
        instance._tahan_tanggal_selesai = getattr(self, "_ajukan_selesai", False)
        from plane.utils.hierarki import aktor_dari_context  # noqa: PLC0415

        instance._completed_by_override = aktor_dari_context(self.context)
        tugas = super().update(instance, validated_data)
        # Staf menggeser progres ke selesai: tugas TETAP selesai dan ditandai
        # menunggu persetujuan (idempoten: satu baris menunggu).
        if getattr(self, "_ajukan_selesai", False):
            from plane.utils.hierarki import aktor_dari_context, catat_persetujuan  # noqa: PLC0415

            aktor = aktor_dari_context(self.context)
            if (
                catat_persetujuan(
                    tugas,
                    actor=aktor,
                    state_sebelumnya_id=getattr(self, "_state_sebelumnya_id", None),
                )
                is not None
            ):
                # Menunggu atasan = In Progress, bukan status semula (mis. Backlog).
                from plane.app.views.issue.persetujuan import tahan_di_progres  # noqa: PLC0415

                tahan_di_progres(aktor, tugas, getattr(self, "_state_sebelumnya_id", None))
        elif getattr(self, "_keluar_dari_selesai", False):
            from plane.utils.hierarki import batalkan_pengajuan_menunggu  # noqa: PLC0415

            batalkan_pengajuan_menunggu(tugas.id)
        # Assignee atau induk berubah: assignee anak ikut naik ke induknya (KEP-98).
        from plane.utils.hierarki import aktor_dari_context  # noqa: PLC0415
        from plane.utils.naik_assignee import naikkan_assignee  # noqa: PLC0415

        naikkan_assignee(tugas.id, aktor_dari_context(self.context))
        return tugas


class IssueActivitySerializer(BaseSerializer):
    actor_detail = UserLiteSerializer(read_only=True, source="actor")
    issue_detail = IssueFlatSerializer(read_only=True, source="issue")
    project_detail = ProjectLiteSerializer(read_only=True, source="project")
    workspace_detail = WorkspaceLiteSerializer(read_only=True, source="workspace")
    source_data = serializers.SerializerMethodField()

    def get_source_data(self, obj):
        if hasattr(obj, "issue") and hasattr(obj.issue, "source_data") and obj.issue.source_data:
            return {
                "source": obj.issue.source_data[0].source,
                "source_email": obj.issue.source_data[0].source_email,
                "extra": obj.issue.source_data[0].extra,
            }
        return None

    class Meta:
        model = IssueActivity
        fields = "__all__"


class ProjectUserPropertySerializer(BaseSerializer):
    class Meta:
        model = ProjectUserProperty
        fields = "__all__"
        read_only_fields = ["user", "workspace", "project"]


class LabelSerializer(BaseSerializer):
    class Meta:
        model = Label
        fields = [
            "parent",
            "name",
            "color",
            "id",
            "project_id",
            "workspace_id",
            "sort_order",
        ]
        read_only_fields = ["workspace", "project"]

    def validate_name(self, value):
        project_id = self.context.get("project_id")

        label = Label.objects.filter(project_id=project_id, name__iexact=value)

        if self.instance:
            label = label.exclude(id=self.instance.pk)

        if label.exists():
            raise serializers.ValidationError(detail="LABEL_NAME_ALREADY_EXISTS")

        return value


class LabelLiteSerializer(BaseSerializer):
    class Meta:
        model = Label
        fields = ["id", "name", "color"]


class IssueLabelSerializer(BaseSerializer):
    class Meta:
        model = IssueLabel
        fields = "__all__"
        read_only_fields = ["workspace", "project"]


class IssueRelationSerializer(BaseSerializer):
    id = serializers.UUIDField(source="related_issue.id", read_only=True)
    project_id = serializers.PrimaryKeyRelatedField(source="related_issue.project_id", read_only=True)
    sequence_id = serializers.IntegerField(source="related_issue.sequence_id", read_only=True)
    name = serializers.CharField(source="related_issue.name", read_only=True)
    relation_type = serializers.CharField(read_only=True)
    state_id = serializers.UUIDField(source="related_issue.state.id", read_only=True)
    priority = serializers.CharField(source="related_issue.priority", read_only=True)
    assignee_ids = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=User.objects.all()),
        write_only=True,
        required=False,
    )

    class Meta:
        model = IssueRelation
        fields = [
            "id",
            "project_id",
            "sequence_id",
            "relation_type",
            "name",
            "state_id",
            "priority",
            "assignee_ids",
            "created_by",
            "created_at",
            "updated_at",
            "updated_by",
        ]
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "created_at",
            "updated_by",
            "updated_at",
        ]


class RelatedIssueSerializer(BaseSerializer):
    id = serializers.UUIDField(source="issue.id", read_only=True)
    project_id = serializers.PrimaryKeyRelatedField(source="issue.project_id", read_only=True)
    sequence_id = serializers.IntegerField(source="issue.sequence_id", read_only=True)
    name = serializers.CharField(source="issue.name", read_only=True)
    relation_type = serializers.CharField(read_only=True)
    state_id = serializers.UUIDField(source="issue.state.id", read_only=True)
    priority = serializers.CharField(source="issue.priority", read_only=True)
    assignee_ids = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=User.objects.all()),
        write_only=True,
        required=False,
    )

    class Meta:
        model = IssueRelation
        fields = [
            "id",
            "project_id",
            "sequence_id",
            "relation_type",
            "name",
            "state_id",
            "priority",
            "assignee_ids",
            "created_by",
            "created_at",
            "updated_by",
            "updated_at",
        ]
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "created_at",
            "updated_by",
            "updated_at",
        ]


class IssueAssigneeSerializer(BaseSerializer):
    assignee_details = UserLiteSerializer(read_only=True, source="assignee")

    class Meta:
        model = IssueAssignee
        fields = "__all__"


class CycleBaseSerializer(BaseSerializer):
    class Meta:
        model = Cycle
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        ]


class IssueCycleDetailSerializer(BaseSerializer):
    cycle_detail = CycleBaseSerializer(read_only=True, source="cycle")

    class Meta:
        model = CycleIssue
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        ]


class ModuleBaseSerializer(BaseSerializer):
    class Meta:
        model = Module
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        ]


class IssueModuleDetailSerializer(BaseSerializer):
    module_detail = ModuleBaseSerializer(read_only=True, source="module")

    class Meta:
        model = ModuleIssue
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        ]


class IssueLinkSerializer(BaseSerializer):
    created_by_detail = UserLiteSerializer(read_only=True, source="created_by")

    class Meta:
        model = IssueLink
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "issue",
        ]

    def to_internal_value(self, data):
        # Modify the URL before validation by appending http:// if missing
        url = data.get("url", "")
        if url and not url.startswith(("http://", "https://")):
            data["url"] = "http://" + url

        return super().to_internal_value(data)

    def validate_url(self, value):
        # Use Django's built-in URLValidator for validation
        url_validator = URLValidator()
        try:
            url_validator(value)
        except ValidationError:
            raise serializers.ValidationError({"error": "Invalid URL format."})

        return value

    # Validation if url already exists
    def create(self, validated_data):
        if IssueLink.objects.filter(url=validated_data.get("url"), issue_id=validated_data.get("issue_id")).exists():
            raise serializers.ValidationError({"error": "URL already exists for this Issue"})
        return IssueLink.objects.create(**validated_data)

    def update(self, instance, validated_data):
        if (
            IssueLink.objects.filter(url=validated_data.get("url"), issue_id=instance.issue_id)
            .exclude(pk=instance.id)
            .exists()
        ):
            raise serializers.ValidationError({"error": "URL already exists for this Issue"})

        return super().update(instance, validated_data)


class IssueWorkLogSerializer(BaseSerializer):
    logged_by_detail = UserLiteSerializer(read_only=True, source="logged_by")

    class Meta:
        model = IssueWorkLog
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "issue",
            "logged_by",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        ]

    def validate_duration(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError({"error": "Durasi harus lebih dari 0 menit."})
        # Batas wajar: 24 jam (1440 menit) per satu catatan
        if value > 1440:
            raise serializers.ValidationError({"error": "Durasi satu catatan maksimal 1440 menit (24 jam)."})
        return value


class IssueLinkLiteSerializer(BaseSerializer):
    class Meta:
        model = IssueLink
        fields = [
            "id",
            "issue_id",
            "title",
            "url",
            "metadata",
            "created_by_id",
            "created_at",
        ]
        read_only_fields = fields


class IssueAttachmentSerializer(BaseSerializer):
    asset_url = serializers.CharField(read_only=True)

    class Meta:
        model = FileAsset
        fields = "__all__"
        read_only_fields = [
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "workspace",
            "project",
            "issue",
        ]


class IssueAttachmentLiteSerializer(DynamicBaseSerializer):
    class Meta:
        model = FileAsset
        fields = [
            "id",
            "asset",
            "attributes",
            # "issue_id",
            "created_by",
            "updated_at",
            "updated_by",
            "asset_url",
        ]
        read_only_fields = fields


class IssueReactionSerializer(BaseSerializer):
    actor_detail = UserLiteSerializer(read_only=True, source="actor")

    class Meta:
        model = IssueReaction
        fields = "__all__"
        read_only_fields = ["workspace", "project", "issue", "actor", "deleted_at"]


class IssueReactionLiteSerializer(DynamicBaseSerializer):
    display_name = serializers.CharField(source="actor.display_name", read_only=True)

    class Meta:
        model = IssueReaction
        fields = ["id", "actor", "issue", "reaction", "display_name"]


class CommentReactionSerializer(BaseSerializer):
    display_name = serializers.CharField(source="actor.display_name", read_only=True)

    class Meta:
        model = CommentReaction
        fields = [
            "id",
            "actor",
            "comment",
            "reaction",
            "display_name",
            "deleted_at",
            "workspace",
            "project",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
        ]
        read_only_fields = ["workspace", "project", "comment", "actor", "deleted_at", "created_by", "updated_by"]


class IssueVoteSerializer(BaseSerializer):
    actor_detail = UserLiteSerializer(read_only=True, source="actor")

    class Meta:
        model = IssueVote
        fields = ["issue", "vote", "workspace", "project", "actor", "actor_detail"]
        read_only_fields = fields


class IssueCommentSerializer(BaseSerializer):
    actor_detail = UserLiteSerializer(read_only=True, source="actor")
    issue_detail = IssueFlatSerializer(read_only=True, source="issue")
    project_detail = ProjectLiteSerializer(read_only=True, source="project")
    workspace_detail = WorkspaceLiteSerializer(read_only=True, source="workspace")
    comment_reactions = CommentReactionSerializer(read_only=True, many=True)
    is_member = serializers.BooleanField(read_only=True)

    class Meta:
        model = IssueComment
        fields = "__all__"
        read_only_fields = [
            "workspace",
            "project",
            "issue",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            # Balasan: diisi view lewat `save(parent=...)` setelah dicek (work item
            # sama, akar utas), tidak pernah dari body, dan tidak bisa diubah lagi.
            "parent",
        ]

    def validate(self, attrs):
        if "comment_html" in attrs and attrs["comment_html"]:
            is_valid, error_msg, sanitized_html = validate_html_content(attrs["comment_html"])
            if not is_valid:
                raise serializers.ValidationError({"comment_html": "HTML content is not valid"})
            if sanitized_html is not None:
                attrs["comment_html"] = sanitized_html
        return attrs


class IssueStateFlatSerializer(BaseSerializer):
    state_detail = StateLiteSerializer(read_only=True, source="state")
    project_detail = ProjectLiteSerializer(read_only=True, source="project")

    class Meta:
        model = Issue
        fields = ["id", "sequence_id", "name", "state_detail", "project_detail"]


# Issue Serializer with state details
class IssueStateSerializer(DynamicBaseSerializer):
    label_details = LabelLiteSerializer(read_only=True, source="labels", many=True)
    state_detail = StateLiteSerializer(read_only=True, source="state")
    project_detail = ProjectLiteSerializer(read_only=True, source="project")
    assignee_details = UserLiteSerializer(read_only=True, source="assignees", many=True)
    sub_issues_count = serializers.IntegerField(read_only=True)
    attachment_count = serializers.IntegerField(read_only=True)
    link_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Issue
        fields = "__all__"


class IssueIntakeSerializer(DynamicBaseSerializer):
    label_ids = serializers.ListField(child=serializers.UUIDField(), required=False)

    class Meta:
        model = Issue
        fields = [
            "id",
            "name",
            "priority",
            "sequence_id",
            "project_id",
            "created_at",
            "label_ids",
            "created_by",
        ]
        read_only_fields = fields


class IssueSerializer(DynamicBaseSerializer):
    # ids
    cycle_id = serializers.PrimaryKeyRelatedField(read_only=True)
    type_id = serializers.UUIDField(read_only=True, allow_null=True)
    module_ids = serializers.ListField(child=serializers.UUIDField(), required=False)

    # Many to many
    label_ids = serializers.SerializerMethodField()
    assignee_ids = serializers.SerializerMethodField()

    # Count items
    sub_issues_count = serializers.IntegerField(read_only=True)
    attachment_count = serializers.IntegerField(read_only=True)
    link_count = serializers.IntegerField(read_only=True)

    # Status persetujuan staf (KEP-25/26): menunggu /
    # disetujui / ditolak / null (tak pernah butuh). Read-only, dihitung dari
    # baris PersetujuanPenugasan terbaru — kartu & sidebar membaca ini langsung
    # tanpa request tambahan per baris.
    approval_status = serializers.SerializerMethodField()

    def get_approval_status(self, obj):
        from plane.utils.hierarki import status_persetujuan_tugas  # noqa: PLC0415

        return status_persetujuan_tugas(getattr(obj, "id", None))

    def get_assignee_ids(self, obj):
        # Dibaca dari relasi, bukan dari request: bare ListField membaca atribut
        # `assignee_ids` yang tidak ada di model sehingga selalu None di GET,
        # dan store frontend menimpa daftar asli dengan kosong (pengguna yang
        # jelas-jelas assignee ditolak membuka tugasnya sendiri).
        return [str(a.assignee_id) for a in obj.issue_assignee.all()]

    def get_label_ids(self, obj):
        return [str(lb.label_id) for lb in obj.label_issue.all()]

    class Meta:
        model = Issue
        fields = [
            "id",
            "name",
            "state_id",
            "sort_order",
            "completed_at",
            "estimate_point",
            "priority",
            "start_date",
            "target_date",
            "sequence_id",
            "project_id",
            "parent_id",
            "type_id",
            "cycle_id",
            "module_ids",
            "label_ids",
            "assignee_ids",
            "sub_issues_count",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
            "attachment_count",
            "link_count",
            "is_draft",
            "is_private",
            "archived_at",
            "approval_status",
        ]
        read_only_fields = fields

    def validate(self, data):
        if (
            data.get("state_id")
            and not State.objects.filter(project_id=self.context.get("project_id"), pk=data.get("state_id")).exists()
        ):
            raise serializers.ValidationError("State is not valid please pass a valid state_id")
        return data


class IssueListDetailSerializer(serializers.Serializer):
    def __init__(self, *args, **kwargs):
        # Extract expand parameter and store it as instance variable
        self.expand = kwargs.pop("expand", []) or []
        # Extract fields parameter and store it as instance variable
        self.fields = kwargs.pop("fields", []) or []
        super().__init__(*args, **kwargs)

    def get_module_ids(self, obj):
        return [module.module_id for module in obj.issue_module.all()]

    def get_label_ids(self, obj):
        return [label.label_id for label in obj.label_issue.all()]

    def get_assignee_ids(self, obj):
        return [assignee.assignee_id for assignee in obj.issue_assignee.all()]

    def to_representation(self, instance):
        data = {
            # Basic fields
            "id": instance.id,
            "name": instance.name,
            "state_id": instance.state_id,
            "sort_order": instance.sort_order,
            "completed_at": instance.completed_at,
            "estimate_point": instance.estimate_point_id,
            "priority": instance.priority,
            "start_date": instance.start_date,
            "target_date": instance.target_date,
            "sequence_id": instance.sequence_id,
            "project_id": instance.project_id,
            "parent_id": instance.parent_id,
            "created_at": instance.created_at,
            "updated_at": instance.updated_at,
            "created_by": instance.created_by_id,
            "updated_by": instance.updated_by_id,
            "is_draft": instance.is_draft,
            "is_private": instance.is_private,
            "archived_at": instance.archived_at,
            # Computed fields
            "cycle_id": instance.cycle_id,
            "module_ids": self.get_module_ids(instance),
            "label_ids": self.get_label_ids(instance),
            "assignee_ids": self.get_assignee_ids(instance),
            "sub_issues_count": instance.sub_issues_count,
            "attachment_count": instance.attachment_count,
            "link_count": instance.link_count,
        }

        # Handle expanded fields only when requested - using direct field access
        if self.expand:
            if "issue_relation" in self.expand:
                relations = []
                for relation in instance.issue_relation.all():
                    related_issue = relation.related_issue
                    # If the related issue is deleted, skip it
                    if not related_issue:
                        continue
                    # Add the related issue to the relations list
                    relations.append(
                        {
                            "id": related_issue.id,
                            "project_id": related_issue.project_id,
                            "sequence_id": related_issue.sequence_id,
                            "name": related_issue.name,
                            "relation_type": relation.relation_type,
                            "state_id": related_issue.state_id,
                            "priority": related_issue.priority,
                            "created_by": related_issue.created_by_id,
                            "created_at": related_issue.created_at,
                            "updated_at": related_issue.updated_at,
                            "updated_by": related_issue.updated_by_id,
                        }
                    )
                data["issue_relation"] = relations

            if "issue_related" in self.expand:
                related = []
                for relation in instance.issue_related.all():
                    issue = relation.issue
                    # If the related issue is deleted, skip it
                    if not issue:
                        continue
                    # Add the related issue to the related list
                    related.append(
                        {
                            "id": issue.id,
                            "project_id": issue.project_id,
                            "sequence_id": issue.sequence_id,
                            "name": issue.name,
                            "relation_type": relation.relation_type,
                            "state_id": issue.state_id,
                            "priority": issue.priority,
                            "created_by": issue.created_by_id,
                            "created_at": issue.created_at,
                            "updated_at": issue.updated_at,
                            "updated_by": issue.updated_by_id,
                        }
                    )
                data["issue_related"] = related

        return data


class IssueLiteSerializer(DynamicBaseSerializer):
    class Meta:
        model = Issue
        fields = ["id", "sequence_id", "project_id"]
        read_only_fields = fields


class IssueDetailSerializer(IssueSerializer):
    description_html = serializers.CharField()
    is_subscribed = serializers.BooleanField(read_only=True)
    is_intake = serializers.BooleanField(read_only=True)

    class Meta(IssueSerializer.Meta):
        fields = IssueSerializer.Meta.fields + [
            "description_html",
            "is_subscribed",
            "is_intake",
        ]
        read_only_fields = fields


class IssuePublicSerializer(BaseSerializer):
    project_detail = ProjectLiteSerializer(read_only=True, source="project")
    state_detail = StateLiteSerializer(read_only=True, source="state")
    reactions = IssueReactionSerializer(read_only=True, many=True, source="issue_reactions")
    votes = IssueVoteSerializer(read_only=True, many=True)

    class Meta:
        model = Issue
        fields = [
            "id",
            "name",
            "description_html",
            "sequence_id",
            "state",
            "state_detail",
            "project",
            "project_detail",
            "workspace",
            "priority",
            "target_date",
            "reactions",
            "votes",
        ]
        read_only_fields = fields


class IssueSubscriberSerializer(BaseSerializer):
    class Meta:
        model = IssueSubscriber
        fields = "__all__"
        read_only_fields = ["workspace", "project", "issue"]


class IssueVersionDetailSerializer(BaseSerializer):
    class Meta:
        model = IssueVersion
        fields = [
            "id",
            "workspace",
            "project",
            "issue",
            "parent",
            "state",
            "estimate_point",
            "name",
            "priority",
            "start_date",
            "target_date",
            "assignees",
            "sequence_id",
            "labels",
            "sort_order",
            "completed_at",
            "archived_at",
            "is_draft",
            "external_source",
            "external_id",
            "type",
            "cycle",
            "modules",
            "meta",
            "name",
            "last_saved_at",
            "owned_by",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
        ]
        read_only_fields = ["workspace", "project", "issue"]


class IssueDescriptionVersionDetailSerializer(BaseSerializer):
    class Meta:
        model = IssueDescriptionVersion
        fields = [
            "id",
            "workspace",
            "project",
            "issue",
            "description_binary",
            "description_html",
            "description_stripped",
            "description_json",
            "last_saved_at",
            "owned_by",
            "created_at",
            "updated_at",
            "created_by",
            "updated_by",
        ]
        read_only_fields = ["workspace", "project", "issue"]
