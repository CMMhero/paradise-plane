# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: cara masuk member di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`/api/instances/members/<pk>/sign-in-methods/`: lihat dan atur ulang cara masuk satu member.

GET  passkey (nama, kapan dipakai), autentikator, sisa kode pemulihan. Tanpa rahasia.
POST {"methods": ["passkey", "totp", "recovery"] | ["all"], "end_sessions": true}
     hapus cara masuk itu (mis. ponsel hilang), batalkan persetujuan QR yang belum
     ditukar, kosongkan hitungan kode salah, audit, dan email ke member.
     `end_sessions` (bawaan true) juga memutus semua sesinya, termasuk di ponsel yang hilang.

`.../sign-in-methods/unlock/` POST hanya mengosongkan hitungan kode salah (kunci
24 jam karena tebakan dari banyak alamat). Cara masuk dan sesi tetap.
"""

from auditlog.models import LogEntry
from rest_framework import status
from rest_framework.response import Response

from plane.authentication.masuk import batas, metode, pemulihan
from plane.bgtasks.metode_masuk_email import beri_tahu
from plane.db.models import Session, User
from plane.license.api.views.base import BaseAPIView
from plane.license.audit_godmode import catat_godmode

_BISA_DIRESET = tuple(m.kunci for m in metode.METODE.values() if m.hapus is not None)


class InstanceMemberSignInMethodsEndpoint(BaseAPIView):
    def get(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if user is None:
            return Response({"error": "Member not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(metode.inventaris(user))

    def post(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if user is None:
            return Response({"error": "Member not found."}, status=status.HTTP_404_NOT_FOUND)
        diminta = request.data.get("methods")
        if not isinstance(diminta, list) or not diminta:
            return Response({"error": "Pick at least one sign-in method."}, status=status.HTTP_400_BAD_REQUEST)
        kunci = list(_BISA_DIRESET) if "all" in diminta else [k for k in _BISA_DIRESET if k in diminta]
        asing = sorted(set(diminta) - {*_BISA_DIRESET, "all"})
        if asing or not kunci:
            return Response(
                {"error": f"Unknown sign-in method: {', '.join(asing) or '(none)'}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sebelum = metode.inventaris(user)
        terhapus = metode.cabut(user, kunci)
        sesi = (
            Session.objects.filter(user_id=str(user.id)).delete()[0]
            if request.data.get("end_sessions", True) is not False
            else 0
        )

        catat_godmode(
            request,
            kind="sign_in_method",
            label=f"Sign-in methods reset: {user.email}",
            action=LogEntry.Action.DELETE,
            object_pk=str(user.id),
            changes={
                "passkeys": [len(sebelum["passkeys"]), 0 if "passkey" in kunci else len(sebelum["passkeys"])],
                "authenticator": [
                    bool(sebelum["authenticator"]),
                    False if "totp" in kunci else bool(sebelum["authenticator"]),
                ],
                "recovery_codes": [
                    (sebelum["recovery_codes"] or {}).get("remaining", 0),
                    pemulihan.sisa(user),
                ],
            },
            detail=f"Removed {', '.join(kunci)} for {user.email}; ended {sesi} session(s)",
            extra={"methods": kunci, "sessions_ended": sesi},
        )
        if any(terhapus.values()):
            beri_tahu(user, "direset", [k for k in kunci if terhapus.get(k)])
        return Response({"removed": terhapus, "sessions_ended": sesi, **metode.inventaris(user)})


class InstanceMemberSignInUnlockEndpoint(BaseAPIView):
    def post(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if user is None:
            return Response({"error": "Member not found."}, status=status.HTTP_404_NOT_FOUND)
        batas.bersihkan(user.email)
        catat_godmode(
            request,
            kind="sign_in_method",
            label=f"Sign-in lockout cleared: {user.email}",
            action=LogEntry.Action.UPDATE,
            object_pk=str(user.id),
            detail=f"Cleared wrong-code counters for {user.email}; methods and sessions kept",
            extra={"unlocked": True},
        )
        return Response({"unlocked": True, **metode.inventaris(user)})
