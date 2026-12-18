# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
from smtplib import (
    SMTPAuthenticationError,
    SMTPConnectError,
    SMTPRecipientsRefused,
    SMTPSenderRefused,
    SMTPServerDisconnected,
)

# Django imports
from django.core.mail import BadHeaderError, get_connection
from django.db.models import Q, Case, When, Value

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from .base import BaseAPIView
from plane.license.audit_godmode import catat_godmode
from plane.license.api.permissions import InstanceAdminPermission
from plane.license.models import InstanceConfiguration
from plane.license.api.serializers import InstanceConfigurationSerializer
from plane.license.utils.encryption import encrypt_data
from plane.utils.cache import cache_response, invalidate_cache
from plane.license.utils.instance_value import get_email_configuration
from plane.utils.instance_config_variables import instance_config_variables
from plane.utils.setelan_instance import SENSITIF, NilaiTidakSah, dikenal, normalkan
from plane.utils.bawaan_member import KUNCI as BAWAAN_MEMBER_KUNCI
from plane.utils.bawaan_project import KUNCI as BAWAAN_PROJECT_KUNCI

_KUNCI_DIKENAL = {item["key"]: item for item in instance_config_variables}


class InstanceConfigurationEndpoint(BaseAPIView):
    permission_classes = [InstanceAdminPermission]

    @cache_response(60 * 60 * 2, user=False)
    def get(self, request):
        instance_configurations = InstanceConfiguration.objects.all()
        serializer = InstanceConfigurationSerializer(instance_configurations, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @invalidate_cache(path="/api/instances/configurations/", user=False)
    @invalidate_cache(path="/api/instances/", user=False)
    def patch(self, request):
        # Bawaan member baru punya endpoint sendiri yang memeriksa isinya; lewat
        # sini JSON sembarang akan tersimpan tanpa dicek (KEP-44).
        if BAWAAN_MEMBER_KUNCI in request.data:
            return Response(
                {"error": f"{BAWAAN_MEMBER_KUNCI} is changed via /api/instances/members/defaults/."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if BAWAAN_PROJECT_KUNCI in request.data:
            return Response(
                {"error": f"{BAWAAN_PROJECT_KUNCI} is changed via /api/instances/projects/defaults/."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Aturan sensitif (KEP-83) hanya lewat /api/instances/settings/, yang
        # meminta frasa konfirmasi dan mencatat jejak audit. Lewat sini keduanya
        # bisa dilewati diam-diam.
        sensitif = sorted(k for k in request.data.keys() if k in SENSITIF)
        if sensitif:
            return Response(
                {
                    "error": f"These settings are changed via /api/instances/settings/: {', '.join(sensitif)}",
                    "keys": sensitif,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Aturan registri (plane/utils/aturan) hanya lewat /api/instances/rules/:
        # di sini validator, frasa konfirmasi, dan audit per aturan terlewati.
        from plane.utils.aturan import REGISTRI

        aturan = sorted(k for k in request.data.keys() if k in REGISTRI)
        if aturan:
            return Response(
                {"error": f"These rules are changed via /api/instances/rules/: {', '.join(aturan)}", "keys": aturan},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Setelan Paradise divalidasi dengan validator registri yang sama
        # (plane/utils/setelan_instance.py): saklar hanya "0"/"1" (typo diam-diam
        # mematikan fitur), angka dalam rentangnya (retensi 0 hari = seluruh
        # riwayat terhapus), jam/hari/zona dalam bentuknya. Semua atau tidak sama sekali.
        paradise, galat = {}, {}
        for kunci in request.data.keys():
            if not dikenal(kunci):
                continue
            try:
                paradise[kunci] = normalkan(kunci, request.data[kunci])
            except NilaiTidakSah as e:
                galat[kunci] = str(e)
        if galat:
            rincian = ", ".join(f"{k} ({pesan})" for k, pesan in galat.items())
            return Response(
                {"error": f"Invalid value: {rincian}", "errors": galat},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Paradise: RP ID dan origin passkey diperiksa berpasangan. Pasangan yang salah
        # (alamat IP, http, domain lain) membuat semua passkey gagal dipakai.
        from plane.authentication.masuk.pihak import PASSKEY_ORIGIN, PASSKEY_RP_ID, PihakTidakSah, lengkapi

        if PASSKEY_RP_ID in request.data or PASSKEY_ORIGIN in request.data:
            baris = InstanceConfiguration.objects.filter(key__in=[PASSKEY_RP_ID, PASSKEY_ORIGIN])
            sekarang = dict(baris.values_list("key", "value"))
            rp_id = str(request.data.get(PASSKEY_RP_ID, sekarang.get(PASSKEY_RP_ID, "")) or "").strip()
            origin = str(request.data.get(PASSKEY_ORIGIN, sekarang.get(PASSKEY_ORIGIN, "")) or "").strip()
            if rp_id or origin:
                try:
                    lengkapi(rp_id, origin)
                except PihakTidakSah as e:
                    return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        # Kunci yang dikenal tapi barisnya belum ada (instance lama yang belum
        # menjalankan `configure_instance` sesudah kunci itu ditambahkan) dibuat
        # dulu. Tanpa ini PATCH membalas 200 tanpa menulis apa pun.
        yang_ada = set(InstanceConfiguration.objects.filter(key__in=request.data.keys()).values_list("key", flat=True))
        for kunci in request.data.keys():
            item = _KUNCI_DIKENAL.get(kunci)
            if item and kunci not in yang_ada:
                InstanceConfiguration.objects.get_or_create(
                    key=kunci,
                    defaults={"category": item["category"], "is_encrypted": item.get("is_encrypted", False)},
                )

        configurations = InstanceConfiguration.objects.filter(key__in=request.data.keys())
        lama_nilai = {c.key: c.value for c in configurations}

        bulk_configurations = []
        for configuration in configurations:
            raw_value = request.data.get(configuration.key, configuration.value)
            value = paradise.get(configuration.key, "" if raw_value is None else str(raw_value).strip())
            if configuration.is_encrypted:
                configuration.value = encrypt_data(value)
            else:
                configuration.value = value
            bulk_configurations.append(configuration)

        InstanceConfiguration.objects.bulk_update(bulk_configurations, ["value"], batch_size=100)
        for configuration in bulk_configurations:
            tersembunyi = configuration.is_encrypted
            catat_godmode(
                request,
                kind="instance_config",
                label=f"Instance configuration: {configuration.key}",
                object_pk=str(configuration.pk),
                changes={
                    "value": [
                        "[hidden]" if tersembunyi else lama_nilai.get(configuration.key, ""),
                        "[hidden]" if tersembunyi else configuration.value,
                    ]
                },
                extra={"key": configuration.key, "sensitive": tersembunyi},
            )

        serializer = InstanceConfigurationSerializer(configurations, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class DisableEmailFeatureEndpoint(BaseAPIView):
    permission_classes = [InstanceAdminPermission]

    @invalidate_cache(path="/api/instances/", user=False)
    def delete(self, request):
        try:
            InstanceConfiguration.objects.filter(
                Q(
                    key__in=[
                        "EMAIL_HOST",
                        "EMAIL_HOST_USER",
                        "EMAIL_HOST_PASSWORD",
                        "ENABLE_SMTP",
                        "EMAIL_PORT",
                        "EMAIL_FROM",
                    ]
                )
            ).update(value=Case(When(key="ENABLE_SMTP", then=Value("0")), default=Value("")))
            catat_godmode(
                request,
                kind="email_config",
                label="Email configuration: disabled",
                changes={"ENABLE_SMTP": ["", "0"]},
                detail="Email feature disabled, SMTP settings cleared",
            )
            return Response(status=status.HTTP_200_OK)
        except Exception:
            return Response(
                {"error": "Failed to disable email configuration"},
                status=status.HTTP_400_BAD_REQUEST,
            )


class EmailCredentialCheckEndpoint(BaseAPIView):
    def post(self, request):
        receiver_email = request.data.get("receiver_email", False)
        if not receiver_email:
            return Response(
                {"error": "Receiver email is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        (
            EMAIL_HOST,
            EMAIL_HOST_USER,
            EMAIL_HOST_PASSWORD,
            EMAIL_PORT,
            EMAIL_USE_TLS,
            EMAIL_USE_SSL,
            EMAIL_FROM,
        ) = get_email_configuration()

        # Configure all the connections
        connection = get_connection(
            host=EMAIL_HOST,
            port=int(EMAIL_PORT),
            username=EMAIL_HOST_USER,
            password=EMAIL_HOST_PASSWORD,
            use_tls=EMAIL_USE_TLS == "1",
            use_ssl=EMAIL_USE_SSL == "1",
        )
        # Prepare email details
        subject = "Test email from Paradise Task Tracker"
        message = "This is a test email sent from Paradise Task Tracker God Mode. Your SMTP settings work."
        # Send the email
        try:
            # Tata letak bersama (logo CID, header, footer): email uji harus
            # memperlihatkan rupa email sungguhan, bukan teks polos.
            from plane.utils.email_merek import buat_pesan, render_email
            from plane.utils.email_teks import teks

            t = teks("uji", "en")
            html, _ = render_email(
                "emails/test_email.html",
                {"t": t, "judul": subject, "pratajuk": message, "email_penerima": receiver_email},
                "en",
            )
            msg = buat_pesan(
                ke=receiver_email, subjek=subject, html=html, teks=message, koneksi=connection, dari=EMAIL_FROM
            )
            msg.send(fail_silently=False)
            return Response({"message": "Email successfully sent."}, status=status.HTTP_200_OK)
        except BadHeaderError:
            return Response({"error": "Invalid email header."}, status=status.HTTP_400_BAD_REQUEST)
        except SMTPAuthenticationError:
            return Response(
                {"error": "Invalid credentials provided"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except SMTPConnectError:
            return Response(
                {"error": "Could not connect with the SMTP server."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except SMTPSenderRefused:
            return Response(
                {"error": "From address is invalid."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except SMTPServerDisconnected:
            return Response(
                {"error": "SMTP server disconnected unexpectedly."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except SMTPRecipientsRefused:
            return Response(
                {"error": "All recipient addresses were refused."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except TimeoutError:
            return Response(
                {"error": "Timeout error while trying to connect to the SMTP server."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except ConnectionError:
            return Response(
                {"error": "Network connection error. Please check your internet connection."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            return Response(
                {"error": "Could not send email. Please check your configuration"},
                status=status.HTTP_400_BAD_REQUEST,
            )
