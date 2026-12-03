# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Menggabungkan pengelompokan Claude dengan tugas sumbernya. Murni: tanpa Django.

Claude hanya mengusulkan kelompok, judul baris, dan detail. Semua yang bisa dihitung
dihitung di sini dari data sumber, bukan dipercaya dari Claude: tanggal baris, periode
dan status kelompok, jumlah item. Jaminannya: setiap tugas sumber muncul tepat sekali.
Rujukan yang dikarang Claude dibuang, rujukan ganda hanya dihitung pada kemunculan
pertamanya, dan tugas yang dilewatkan Claude masuk ke kelompok "Lainnya".
"""

# Python imports
import json
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class ItemSumber:
    id: str
    project_id: str
    ref: str
    name: str
    # Hari kantor pekerjaan terakhir orang itu pada tugas ini, di dalam rentang.
    tanggal: date
    selesai: bool


@dataclass(frozen=True)
class BarisAI:
    title: str
    detail: str
    refs: tuple[str, ...]


@dataclass(frozen=True)
class GrupAI:
    name: str
    description: str
    rows: tuple[BarisAI, ...]


@dataclass(frozen=True)
class HariTimeline:
    tanggal: date
    hari: str
    project: str
    aktivitas: str
    jumlah: int


class KeluaranTidakSah(ValueError):
    """Teks dari Claude bukan JSON berbentuk skema laporan."""


SKEMA_KELUARAN = {
    "type": "object",
    "additionalProperties": False,
    "required": ["groups"],
    "properties": {
        "groups": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["name", "description", "rows"],
                "properties": {
                    "name": {"type": "string"},
                    "description": {"type": "string"},
                    "rows": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "additionalProperties": False,
                            "required": ["title", "detail", "refs"],
                            "properties": {
                                "title": {"type": "string"},
                                "detail": {"type": "string"},
                                "refs": {"type": "array", "items": {"type": "string"}},
                            },
                        },
                    },
                },
            },
        }
    },
}

_LAINNYA = {
    "id": ("Lainnya", "Pekerjaan yang tidak masuk kelompok mana pun."),
    "en": ("Other", "Work that did not fit any group."),
}
_NAMA_HARI = {
    "id": ("Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"),
    "en": ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"),
}

STATUS_SELESAI = "done"
STATUS_BERJALAN = "in_progress"


def _teks(nilai, jalur):
    if not isinstance(nilai, str):
        raise KeluaranTidakSah(f"{jalur} must be a string")
    return nilai.strip()


def _daftar(nilai, jalur):
    if not isinstance(nilai, list):
        raise KeluaranTidakSah(f"{jalur} must be a list")
    return nilai


def _objek(nilai, jalur):
    if not isinstance(nilai, dict):
        raise KeluaranTidakSah(f"{jalur} must be an object")
    return nilai


def baca_keluaran(teks: str) -> tuple[GrupAI, ...]:
    """Teks JSON dari Claude -> data bertipe. Satu-satunya tempat bentuknya diperiksa."""
    try:
        akar = _objek(json.loads(teks), "response")
    except json.JSONDecodeError as galat:
        raise KeluaranTidakSah(f"response is not JSON: {galat}") from galat
    grup = []
    for i, g in enumerate(_daftar(akar.get("groups"), "groups")):
        g = _objek(g, f"groups[{i}]")
        baris = []
        for j, b in enumerate(_daftar(g.get("rows"), f"groups[{i}].rows")):
            jalur = f"groups[{i}].rows[{j}]"
            b = _objek(b, jalur)
            refs = tuple(_teks(r, f"{jalur}.refs") for r in _daftar(b.get("refs"), f"{jalur}.refs"))
            baris.append(
                BarisAI(_teks(b.get("title"), f"{jalur}.title"), _teks(b.get("detail"), f"{jalur}.detail"), refs)
            )
        grup.append(
            GrupAI(
                _teks(g.get("name"), f"groups[{i}].name"),
                _teks(g.get("description"), f"groups[{i}].description"),
                tuple(baris),
            )
        )
    return tuple(grup)


def _baris(title, detail, items):
    return {
        "date": max(item.tanggal for item in items).isoformat(),
        "title": title,
        "detail": detail,
        "items": [{"id": i.id, "project_id": i.project_id, "ref": i.ref, "name": i.name} for i in items],
    }


def _grup(name, description, baris, selesai_per_id):
    baris = sorted(baris, key=lambda b: b["date"])
    ids = [item["id"] for b in baris for item in b["items"]]
    return {
        "name": name,
        "description": description,
        "status": STATUS_SELESAI if all(selesai_per_id[i] for i in ids) else STATUS_BERJALAN,
        "period_start": baris[0]["date"],
        "period_end": baris[-1]["date"],
        "item_count": len(ids),
        "rows": baris,
    }


def susun_laporan(items: list[ItemSumber], keluaran: tuple[GrupAI, ...], bahasa: str) -> dict:
    """`{"groups": [...], "item_count": n}` dengan bentuk persis respons API."""
    per_ref = {item.ref: item for item in items}
    terpakai = set()
    hasil = []  # (name, description, [baris])
    for grup in keluaran:
        baris = []
        for b in grup.rows:
            milik = []
            for ref in b.refs:
                if ref in per_ref and ref not in terpakai:
                    terpakai.add(ref)
                    milik.append(per_ref[ref])
            if milik:
                baris.append(_baris(b.title or milik[0].name, b.detail, milik))
        if baris:
            hasil.append((grup.name, grup.description, baris))

    sisa = [item for item in items if item.ref not in terpakai]
    if sisa:
        nama, deskripsi = _LAINNYA[bahasa]
        baris_sisa = [_baris(item.name, "", [item]) for item in sisa]
        sama = next((g for g in hasil if g[0].casefold() == nama.casefold()), None)
        if sama:
            sama[2].extend(baris_sisa)
        else:
            hasil.append((nama, deskripsi, baris_sisa))

    selesai_per_id = {item.id: item.selesai for item in items}
    return {
        "groups": [_grup(nama, deskripsi, baris, selesai_per_id) for nama, deskripsi, baris in hasil],
        "item_count": len(items),
    }


def susun_timeline(groups: list[dict], bahasa: str) -> list[HariTimeline]:
    """Satu baris per tanggal: kelompok yang disentuh hari itu dan judul barisnya."""
    per_tanggal = {}
    for grup in groups:
        for baris in grup["rows"]:
            per_tanggal.setdefault(baris["date"], []).append((grup["name"], baris["title"]))
    hasil = []
    for iso in sorted(per_tanggal):
        isi = per_tanggal[iso]
        hari = date.fromisoformat(iso)
        hasil.append(
            HariTimeline(
                tanggal=hari,
                hari=_NAMA_HARI[bahasa][hari.weekday()],
                project=", ".join(dict.fromkeys(nama for nama, _ in isi)),
                aktivitas=" ".join(f"{judul.rstrip('.')}." for _, judul in isi),
                jumlah=len(isi),
            )
        )
    return hasil
