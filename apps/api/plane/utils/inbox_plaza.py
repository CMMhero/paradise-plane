# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: pengingat Plaza di inbox
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Pengingat "4 bungkus belum dibuka" dari Paradise Plaza (2.48).

Plaza yang memutuskan kapan (jam kantor, hari kerja orangnya, berhenti sesudah
beberapa kali diabaikan) dan memanggil `POST users/<sub>/pack-reminder/`. Space
menjaga dua hal di sisinya: saklar `inbox_plaza`, dan paling banyak satu baris per
orang dalam tujuh hari walau Plaza memanggil berkali-kali. Baris lama yang belum
dibaca diganti, jadi inbox tidak pernah memuat dua.
"""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

ENTITY_PLAZA = "plaza"
SENDER_PLAZA = "in_app:plaza:packs"
JEDA = timedelta(days=7)


def ingatkan_bungkus(user, workspace, jumlah: int) -> str | None:
    """Tulis satu baris inbox. None = terkirim, selain itu alasannya: "off" atau "recent"."""
    from plane.db.models import Notification, User
    from plane.utils.preferensi_email import boleh
    from plane.utils.sinyal_data import siarkan_notifikasi

    if not boleh(user.id, "inbox_plaza"):
        return "off"
    with transaction.atomic():
        # Dua panggilan bersamaan antre di baris orangnya, jadi yang kedua melihat baris yang pertama.
        User.objects.select_for_update().get(pk=user.pk)
        punya = Notification.objects.filter(receiver_id=user.id, entity_name=ENTITY_PLAZA)
        if punya.filter(created_at__gt=timezone.now() - JEDA).exists():
            return "recent"
        punya.filter(read_at__isnull=True).delete()
        Notification.objects.create(
            workspace=workspace,
            project=None,
            sender=SENDER_PLAZA,
            triggered_by=None,
            receiver_id=user.id,
            entity_identifier=user.id,
            entity_name=ENTITY_PLAZA,
            title="",
            data={
                # Kartu inbox membaca `issue_activity.field` untuk memilih cara merender.
                "issue_activity": {
                    "id": None,
                    "verb": "packs",
                    "field": ENTITY_PLAZA,
                    "actor": None,
                    "new_value": str(jumlah),
                    "old_value": "",
                    "new_identifier": None,
                    "old_identifier": None,
                },
            },
        )
    siarkan_notifikasi(workspace.id, [user.id])
    return None
