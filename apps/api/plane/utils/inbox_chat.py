# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: pesan obrolan di inbox
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Pesan langsung (DM) yang belum dibaca juga tampil di inbox (keputusan user 2026-11-02).

Satu baris per percakapan, BUKAN per pesan: selama barisnya belum dibaca, pesan
berikutnya dari ruang yang sama hanya menaikkan hitungan dan mengganti cuplikan.
Sepuluh balasan cepat tidak boleh jadi sepuluh baris inbox.

Hanya DM. Pesan kanal tidak ditulis ke inbox: satu pesan di kanal 40 orang akan
jadi 40 baris, dan kanal sudah punya lencana sendiri.

Baris ini sengaja TIDAK dihitung di `UnreadNotificationEndpoint`: obrolan sudah
punya lencana, pop-up, dan bunyi sendiri (penjaga.tsx). Ikut dihitung berarti
setiap pesan berbunyi dua kali.

Barisnya ditulis dua menit SESUDAH pesan terkirim (`JEDA_INBOX`), dan hanya kalau
pesannya masih belum dibaca saat itu (permintaan user 2026-12-25). Yang membalas
sambil membuka percakapannya tidak pernah melihat baris inbox. Penundanya tugas
Celery (`bgtasks/inbox_chat_task.py`); sapuan lima menit di berkas yang sama
menutup tugas yang hilang, jadi pesan yang tidak dibaca selalu sampai, sekali.
Email punya jedanya sendiri (chat_notification_task, dihitung dari waktu kirim),
jadi tidak ada yang ditunda dua kali.

Membuka percakapan di mana pun menandai barisnya terbaca (`tandai_chat_terbaca`).
Saklar `inbox_chat` mati = tidak ada baris baru; baris lama tetap.

Semua fungsi menelan galatnya sendiri: kabar inbox tidak boleh menggagalkan
pengiriman pesan.
"""

import logging
from datetime import timedelta

from django.utils import timezone
from django.utils.dateparse import parse_datetime

logger = logging.getLogger("plane.worker")

ENTITY_CHAT = "chat"
SENDER_CHAT = "in_app:chat:dm"
BATAS_CUPLIKAN = 160
# Selama ini pesan punya kesempatan dibaca di percakapannya sebelum masuk inbox.
JEDA_INBOX = timedelta(minutes=2)


def _cuplikan(isi) -> str:
    rapi = " ".join((isi or "").split())
    return rapi if len(rapi) <= BATAS_CUPLIKAN else rapi[: BATAS_CUPLIKAN - 1] + "…"


def belum_dibaca(ruang_id, penerima_id):
    """Pesan teks DM yang belum dibaca penerimanya, terbaru dulu. Kartu kerja punya baris inbox sendiri.

    Dua penanda baca: `dibaca_pada` per pesan, dan `dibaca_sampai` di langganan
    (mode baca lama dan kanal). Salah satunya cukup untuk menganggapnya terbaca.
    """
    from plane.db.models import JenisPesan, Langganan, PesanLangsung

    kueri = PesanLangsung.objects.filter(
        ruang_id=ruang_id, penerima_id=penerima_id, dibaca_pada__isnull=True, jenis=JenisPesan.TEKS
    ).exclude(pengirim_id=penerima_id)
    sampai = Langganan.objects.filter(ruang_id=ruang_id, user_id=penerima_id).values_list(
        "dibaca_sampai", flat=True
    ).first()
    if sampai is not None:
        kueri = kueri.filter(created_at__gt=sampai)
    return kueri.order_by("-created_at")


def jadwalkan_pesan_dm(pesan) -> None:
    """Sesudah pesan DM tersimpan: periksa dua menit lagi apakah perlu masuk inbox.

    Broker yang mati tidak boleh menggagalkan pengiriman; sapuan berkala menutupnya.
    """
    from plane.bgtasks.inbox_chat_task import tulis_inbox_pesan

    if pesan.penerima_id is None or pesan.penerima_id == pesan.pengirim_id:
        return
    try:
        tulis_inbox_pesan.apply_async((str(pesan.id),), countdown=int(JEDA_INBOX.total_seconds()))
    except Exception:  # noqa: BLE001
        logger.exception("Gagal menjadwalkan inbox obrolan untuk pesan %s", pesan.id)


def catat_pesan_dm(pesan) -> bool:
    """Tulis atau perbarui baris inbox penerima untuk percakapan `pesan`. True kalau ada yang ditulis.

    Isinya dihitung dari pesan yang belum dibaca saat ini, bukan ditambah satu,
    jadi aman diulang dan tidak peduli tugas mana yang jalan lebih dulu: tugas
    untuk pesan yang sudah tercakup baris terakhir tidak menulis apa pun.
    """
    from django.db import transaction

    from plane.db.models import Langganan, Notification
    from plane.utils.preferensi_email import boleh

    try:
        penerima_id = pesan.penerima_id
        if penerima_id is None or penerima_id == pesan.pengirim_id or not boleh(penerima_id, "inbox_chat"):
            return False
        from plane.utils.markdown_pesan import teks_dari_markdown  # noqa: PLC0415
        from plane.utils.rujukan_obrolan import samarkan  # noqa: PLC0415

        with transaction.atomic():
            # Dua tugas untuk percakapan yang sama antre di sini: tanpa kunci keduanya
            # tidak menemukan baris terbuka lalu sama-sama menulis satu.
            list(
                Langganan.objects.select_for_update()
                .filter(ruang_id=pesan.ruang_id, user_id=penerima_id)
                .values_list("id", flat=True)
            )
            baris = Notification.objects.filter(
                receiver_id=penerima_id, entity_name=ENTITY_CHAT, entity_identifier=pesan.ruang_id
            )
            terbuka = baris.filter(read_at__isnull=True, archived_at__isnull=True).first()
            # Yang sudah ditandai terbaca di inbox sendiri tidak muncul lagi; pesan sesudahnya ya.
            tertutup = (
                baris.exclude(pk=terbuka.pk if terbuka else None).order_by("-created_at").first()
            )
            belum = belum_dibaca(pesan.ruang_id, penerima_id)
            if tertutup is not None:
                # Sampai pesan mana baris itu bercerita; baris lama belum mencatatnya.
                sampai = parse_datetime(((tertutup.data or {}).get("chat") or {}).get("sampai") or "")
                belum = belum.filter(created_at__gt=sampai or tertutup.created_at)
            terbaru = belum.first()
            if terbaru is None:
                return False
            if terbuka and ((terbuka.data or {}).get("chat") or {}).get("pesan_id") == str(terbaru.id):
                return False

            # KEP-91: #kanal-privat yang tidak diikuti penerima disamarkan.
            teks, _ = samarkan(terbaru.isi, terbaru.muatan, penerima_id)
            data = {
                "chat": {
                    "ruang_id": str(pesan.ruang_id),
                    "pengirim_id": str(terbaru.pengirim_id),
                    "jumlah": belum.count(),
                    "pesan_id": str(terbaru.id),
                    "sampai": terbaru.created_at.isoformat(),
                },
                # Kartu inbox membaca `issue_activity.field` untuk memilih cara merender.
                "issue_activity": {
                    "id": None,
                    "verb": "message",
                    "field": ENTITY_CHAT,
                    "actor": str(terbaru.pengirim_id),
                    "new_value": _cuplikan(teks_dari_markdown(teks)) or "📎",
                    "old_value": "",
                    "new_identifier": None,
                    "old_identifier": None,
                },
            }
            if terbuka:
                # created_at digeser supaya percakapan yang hidup naik ke atas inbox.
                Notification.objects.filter(pk=terbuka.pk).update(
                    data=data, triggered_by_id=terbaru.pengirim_id, created_at=timezone.now(), snoozed_till=None
                )
            else:
                Notification.objects.create(
                    workspace_id=pesan.workspace_id,
                    project=None,
                    sender=SENDER_CHAT,
                    triggered_by_id=terbaru.pengirim_id,
                    receiver_id=penerima_id,
                    entity_identifier=pesan.ruang_id,
                    entity_name=ENTITY_CHAT,
                    title="",
                    data=data,
                )
        # Daftar Pemberitahuan penerima menyegarkan diri; menelan galatnya sendiri.
        from plane.utils.sinyal_data import siarkan_notifikasi  # noqa: PLC0415

        siarkan_notifikasi(pesan.workspace_id, [penerima_id])
        return True
    except Exception:  # noqa: BLE001
        logger.exception("Gagal menulis inbox obrolan untuk pesan %s", getattr(pesan, "id", None))
        return False


def tandai_chat_terbaca(user_id, ruang_id) -> None:
    """Percakapan dibuka = baris inboxnya terbaca."""
    from plane.db.models import Notification

    try:
        Notification.objects.filter(
            receiver_id=user_id, entity_name=ENTITY_CHAT, entity_identifier=ruang_id, read_at__isnull=True
        ).update(read_at=timezone.now())
    except Exception:  # noqa: BLE001
        logger.exception("Gagal menandai inbox obrolan terbaca untuk ruang %s", ruang_id)
