# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Rincian yang ditempel ke baris riwayat saat DIBACA, bukan saat ditulis.

Baris `IssueActivity` hanya menyimpan teks lama/baru dan dua id. Yang orang
butuhkan di riwayat lebih dari itu: nama, ukuran, dan tipe lampiran (plus
tautan membukanya kalau berkasnya masih ada), judul tautan, dan judul work item
yang dirujuk induk / sub-work item / relasi.

Kenapa saat dibaca:
- Tanpa migrasi: tabel aktivitas adalah tabel terbesar, dan baris lama ikut
  kaya selama sumbernya (lampiran yang di-soft-delete, tautan) masih ada.
- Hak lihat ikut saat ini: judul work item yang dirujuk hanya muncul kalau
  PEMBACA boleh melihat work item itu (anggota project aktif, bukan tamu
  terbatas, tidak terhalang privat). Judul yang disalin saat ditulis akan
  bocor ke siapa pun yang membuka riwayat.

Hasilnya kunci `rincian` (dict) di tiap baris yang punya rincian; baris lain
tidak disentuh. Klien lama mengabaikan kunci itu.
"""

# Module imports
from plane.db.models import FileAsset, Issue, IssueLink
from plane.db.models.issue import IssueRelationChoices

_RELASI = frozenset(nama for pasangan in IssueRelationChoices._RELATION_PAIRS for nama in pasangan)

# Field yang nilainya kode work item lain.
FIELD_RUJUKAN_TUGAS = frozenset({"parent", "sub_issue"}) | _RELASI


def _str(nilai):
    return str(nilai) if nilai else None


def id_rujukan_tugas(baris):
    """(id lama, id baru) work item yang dirujuk satu baris riwayat.

    Baris relasi menyimpan id lawannya di `old_identifier`, juga saat relasi
    DITAMBAHKAN; mana yang lama/baru dibaca dari nilai teksnya.
    """
    field = baris.get("field")
    lama, baru = _str(baris.get("old_identifier")), _str(baris.get("new_identifier"))
    if field in _RELASI:
        lawan = baru or lama
        lama, baru = (None, lawan) if baris.get("new_value") else (lawan, None)
    # Penghapusan relasi versi lama menulis baris di sisi lawan dengan id work item
    # baris itu sendiri. Id seperti itu bukan rujukan: judulnya judul diri sendiri.
    diri = _str(baris.get("issue"))
    return (None if lama == diri else lama), (None if baru == diri else baru)


def _rincian_tugas(ids, user, slug):
    # Impor di sini: ekspor_tugas menarik openpyxl dan banyak model.
    from plane.utils.ekspor_tugas import saring_boleh_diekspor  # noqa: PLC0415

    if not ids:
        return {}
    # `Issue.objects`, bukan `issue_objects`: induk yang sudah diarsipkan tetap bernama.
    terlihat = saring_boleh_diekspor(Issue.objects.filter(pk__in=ids), user, slug)
    return {
        str(pk): {
            "id": str(pk),
            "nama": nama,
            "project_id": str(project_id),
            "project_identifier": identifier,
            "sequence_id": sequence_id,
        }
        for pk, nama, project_id, identifier, sequence_id in terlihat.values_list(
            "pk", "name", "project_id", "project__identifier", "sequence_id"
        )
    }


def _rincian_lampiran(ids, slug):
    if not ids:
        return {}
    hasil = {}
    for aset in FileAsset.all_objects.filter(pk__in=ids).only(
        "id", "attributes", "size", "is_deleted", "deleted_at", "is_uploaded", "entity_type", "project_id", "issue_id"
    ):
        atribut = aset.attributes or {}
        masih_ada = (
            not aset.is_deleted
            and aset.deleted_at is None
            and aset.is_uploaded
            and aset.entity_type == FileAsset.EntityTypeContext.ISSUE_ATTACHMENT
            and aset.issue_id is not None
        )
        hasil[str(aset.id)] = {
            "nama": atribut.get("name") or "",
            "ukuran": atribut.get("size") or aset.size or None,
            "tipe": atribut.get("type") or "",
            # Alamat yang sama dengan `FileAsset.asset_url`, hanya selama berkasnya masih ada.
            "url": (
                f"/api/assets/v2/workspaces/{slug}/projects/{aset.project_id}"
                f"/issues/{aset.issue_id}/attachments/{aset.id}/"
                if masih_ada
                else None
            ),
        }
    return hasil


def _rincian_tautan(ids):
    if not ids:
        return {}
    baris = IssueLink.all_objects.filter(pk__in=ids).values_list("pk", "title")
    return {str(pk): {"judul": judul or ""} for pk, judul in baris}


def lampirkan_rincian(baris_riwayat, user, slug):
    """Tempel `rincian` ke baris riwayat (list of dict hasil serializer), di tempat.

    Tiga kueri paling banyak, apa pun jumlah barisnya.
    """
    id_tugas, id_lampiran, id_tautan = set(), set(), set()
    for baris in baris_riwayat:
        field = baris.get("field")
        if field in FIELD_RUJUKAN_TUGAS:
            id_tugas.update(i for i in id_rujukan_tugas(baris) if i)
        elif field == "attachment":
            id_lampiran.update(i for i in (_str(baris.get("new_identifier")), _str(baris.get("old_identifier"))) if i)
        elif field == "link":
            id_tautan.update(i for i in (_str(baris.get("new_identifier")), _str(baris.get("old_identifier"))) if i)

    tugas = _rincian_tugas(id_tugas, user, slug)
    lampiran = _rincian_lampiran(id_lampiran, slug)
    tautan = _rincian_tautan(id_tautan)

    for baris in baris_riwayat:
        field = baris.get("field")
        rincian = {}
        if field in FIELD_RUJUKAN_TUGAS:
            lama, baru = id_rujukan_tugas(baris)
            if lama in tugas:
                rincian["tugas_lama"] = tugas[lama]
            if baru in tugas:
                rincian["tugas_baru"] = tugas[baru]
        elif field in ("attachment", "link"):
            sumber = lampiran if field == "attachment" else tautan
            kunci = "lampiran" if field == "attachment" else "tautan"
            ident = _str(baris.get("new_identifier")) or _str(baris.get("old_identifier"))
            if ident in sumber:
                rincian[kunci] = sumber[ident]
        if rincian:
            baris["rincian"] = rincian
    return baris_riwayat
