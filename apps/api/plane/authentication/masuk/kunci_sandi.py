# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: passkey (WebAuthn)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Passkey: kredensial WebAuthn yang bisa ditemukan, verifikasi pengguna wajib.

Inilah "sidik jari", "wajah", dan "PIN" itu: Windows Hello, Touch ID, Face ID,
sidik jari Android, atau kunci keamanan. PIN perangkat tidak pernah meninggalkan
perangkatnya; server hanya menerima tanda tangan. Masuk dari komputer memakai
passkey di ponsel (alur "pakai ponsel" bawaan peramban) ikut jalan dengan
sendirinya karena kredensialnya bisa ditemukan tanpa email.
"""

import json

from django.db import IntegrityError, transaction
from django.utils import timezone
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import bytes_to_base64url
from webauthn.helpers.cose import COSEAlgorithmIdentifier
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AttestationConveyancePreference,
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from plane.authentication.masuk import tantangan
from plane.authentication.masuk.pihak import Pihak
from plane.db.models import KunciSandi

NAMA_RP = "Space Paradise Perkasa"
BATAS_WAKTU_MS = 5 * 60 * 1000
_ALGORITMA = [
    COSEAlgorithmIdentifier.ECDSA_SHA_256,
    COSEAlgorithmIdentifier.EDDSA,
    COSEAlgorithmIdentifier.RSASSA_PKCS1_v1_5_SHA_256,
]
_TRANSPORT = {t.value for t in AuthenticatorTransport}

# AAGUID pengelola passkey yang paling sering dipakai -> nama bawaan yang dikenali orang.
_NAMA_AAGUID = {
    "fbfc3007-154e-4ecc-8c0b-6e020557d7bd": "iCloud Keychain",
    "dd4ec289-e01d-41c9-bb89-70fa845d4bf2": "iCloud Keychain",
    "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4": "Google Password Manager",
    "adce0002-35bc-c60a-648b-0b25f1f05503": "Chrome on Mac",
    "08987058-cadc-4b81-b6e1-30de50dcbe96": "Windows Hello",
    "9ddd1817-af5a-4672-a2b9-3e3dd95000a9": "Windows Hello",
    "6028b017-b1d4-4c02-b4b3-afcdafc96bb2": "Windows Hello",
    "53414d53-554e-4700-0000-000000000000": "Samsung Pass",
    "bada5566-a7aa-401f-bd96-45619a55120d": "1Password",
    "d548826e-79b4-db40-a3d8-11116f7e8349": "Bitwarden",
    "531126d6-e717-415c-9320-3d9aa6981239": "Dashlane",
    "cb69481e-8ff7-4039-93ec-0a2729a154a8": "YubiKey 5",
    "ee882879-721c-4913-9775-3dfcce97072a": "YubiKey 5",
}


class GagalKunciSandi(Exception):
    """Verifikasi passkey gagal: tantangan basi atau dipakai, tanda tangan salah, origin lain."""


class TidakDikenal(GagalKunciSandi):
    """Passkey ini tidak (lagi) terdaftar di Space. Web memberi tahu perangkatnya lewat Signal API."""


def _deskriptor(kunci: KunciSandi) -> PublicKeyCredentialDescriptor:
    transports = [AuthenticatorTransport(t) for t in kunci.transports or [] if t in _TRANSPORT]
    return PublicKeyCredentialDescriptor(id=base64url_to_bytes(kunci.credential_id), transports=transports or None)


def nama_bawaan(aaguid: str, user_agent: str) -> str:
    if aaguid in _NAMA_AAGUID:
        return _NAMA_AAGUID[aaguid]
    from plane.authentication.masuk.perangkat import ringkas  # noqa: PLC0415

    return ringkas(user_agent)[:64] or "Passkey"


def opsi_daftar(user, pihak: Pihak) -> dict:
    nama = (user.display_name or user.email).strip()
    opsi = generate_registration_options(
        rp_id=pihak.rp_id,
        rp_name=NAMA_RP,
        user_id=user.id.bytes,
        user_name=user.email,
        user_display_name=nama,
        challenge=tantangan.buat(tantangan.DAFTAR, user_id=str(user.id)),
        timeout=BATAS_WAKTU_MS,
        attestation=AttestationConveyancePreference.NONE,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=[_deskriptor(k) for k in KunciSandi.objects.filter(user=user)],
        supported_pub_key_algs=_ALGORITMA,
    )
    return json.loads(options_to_json(opsi))


def daftar(user, pihak: Pihak, credential, user_agent: str) -> tuple[KunciSandi, bool]:
    """(passkey, baru). Mengulang permintaan untuk passkey yang sudah tersimpan mengembalikan yang lama."""
    if not isinstance(credential, dict):
        raise GagalKunciSandi
    sudah = KunciSandi.objects.filter(user=user, credential_id=str(credential.get("id", ""))).first()
    if sudah is not None:
        return sudah, False
    isi = tantangan.pakai(tantangan.dari_kredensial(credential), tantangan.DAFTAR)
    if isi is None or isi.get("user_id") != str(user.id):
        raise GagalKunciSandi
    try:
        hasil = verify_registration_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(tantangan.dari_kredensial(credential)),
            expected_rp_id=pihak.rp_id,
            expected_origin=pihak.origin,
            require_user_verification=True,
            supported_pub_key_algs=_ALGORITMA,
        )
    except (WebAuthnException, ValueError, TypeError, KeyError) as e:
        raise GagalKunciSandi from e
    transports = credential.get("response", {}).get("transports") or []
    try:
        with transaction.atomic():
            kunci = KunciSandi.objects.create(
                user=user,
                credential_id=bytes_to_base64url(hasil.credential_id),
                public_key=hasil.credential_public_key,
                sign_count=hasil.sign_count,
                transports=[t for t in transports if t in _TRANSPORT] if isinstance(transports, list) else [],
                aaguid=hasil.aaguid or "",
                tersinkron=hasil.credential_backed_up,
                nama=nama_bawaan(hasil.aaguid or "", user_agent),
            )
    except IntegrityError as e:
        # credential_id unik di seluruh instance: dipakai akun lain tidak pernah sah.
        raise GagalKunciSandi from e
    return kunci, True


def opsi_masuk(pihak: Pihak, tujuan: str = tantangan.MASUK, user=None, **data) -> dict:
    """Opsi navigator.credentials.get(). Tanpa `user`: passkey mana pun (bisa ditemukan).
    Dengan `user`: hanya passkey orang itu, untuk konfirmasi."""
    if user is not None:
        data["user_id"] = str(user.id)
    opsi = generate_authentication_options(
        rp_id=pihak.rp_id,
        challenge=tantangan.buat(tujuan, **data),
        timeout=BATAS_WAKTU_MS,
        allow_credentials=[_deskriptor(k) for k in KunciSandi.objects.filter(user=user)] if user else [],
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    return json.loads(options_to_json(opsi))


def periksa(
    pihak: Pihak, credential, tujuan: str = tantangan.MASUK, user=None, origins: list[str] | None = None
) -> tuple[KunciSandi, dict]:
    """Verifikasi assertion. (passkey, data tantangan). Untuk konfirmasi, passkey harus milik `user`.
    `origins`: origin lain yang juga diterima (God Mode di origin sendiri, `pihak.asal_god_mode`)."""
    if not isinstance(credential, dict):
        raise GagalKunciSandi
    teks_tantangan = tantangan.dari_kredensial(credential)
    isi = tantangan.pakai(teks_tantangan, tujuan)
    if isi is None or (user is not None and isi.get("user_id") != str(user.id)):
        raise GagalKunciSandi
    kunci = KunciSandi.objects.select_related("user").filter(credential_id=str(credential.get("id", ""))).first()
    if kunci is None or (user is not None and kunci.user_id != user.id):
        raise TidakDikenal
    try:
        user_handle = credential.get("response", {}).get("userHandle")
        if user_handle and base64url_to_bytes(user_handle) != kunci.user.id.bytes:
            raise GagalKunciSandi
        hasil = verify_authentication_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(teks_tantangan),
            expected_rp_id=pihak.rp_id,
            expected_origin=origins or pihak.origin,
            credential_public_key=bytes(kunci.public_key),
            credential_current_sign_count=kunci.sign_count,
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, TypeError, KeyError) as e:
        raise GagalKunciSandi from e
    # Hitungan tanda tangan naik atomik: assertion lama yang diputar ulang kalah.
    diperbarui = KunciSandi.objects.filter(pk=kunci.pk, sign_count=kunci.sign_count).update(
        sign_count=hasil.new_sign_count, tersinkron=hasil.credential_backed_up, terakhir_dipakai=timezone.now()
    )
    if diperbarui != 1:
        raise GagalKunciSandi
    return kunci, isi
