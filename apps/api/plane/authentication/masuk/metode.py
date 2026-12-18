# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: registri cara masuk tanpa kata sandi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu registri untuk setiap cara masuk baru: kunci -> saklar God Mode -> fungsi.

Endpoint masuk, pengaturan akun, God Mode, dan konfigurasi instance membaca
dari sini, jadi menambah cara masuk berarti menambah satu baris `Metode`, bukan
cabang di setiap view.

- `saklar`: kunci InstanceConfiguration ("1"/"0", bawaan "1"). None = ikut
  cara masuk kuat: kode pemulihan hanya berguna kalau passkey atau autentikator hidup.
- `kuat`: dihitung sebagai cara masuk kuat (memicu kode pemulihan).
- `periksa_kode`: hanya cara berbasis kode yang diketik (email + kode).
- `membuktikan`: masuk dengan cara ini membuktikan pemiliknya sendiri, jadi sesinya
  dihitung "baru terverifikasi". QR tidak: yang membuktikan adalah ponselnya, dan
  komputer yang ditukar harus konfirmasi ulang sebelum mengubah cara masuk.
"""

from collections.abc import Callable
from dataclasses import dataclass

from plane.authentication.masuk import autentikator, batas, pemulihan, qr
from plane.authentication.masuk.pihak import baca as baca_pihak
from plane.db.models import KunciSandi
from plane.license.utils.instance_value import get_configuration_value


@dataclass(frozen=True)
class Metode:
    kunci: str
    medium: str
    saklar: str | None
    kuat: bool
    nama: dict[str, str]
    membuktikan: bool = True
    hapus: Callable | None = None
    periksa_kode: Callable | None = None
    normalkan_kode: Callable | None = None


def _hapus_kunci_sandi(user) -> int:
    return KunciSandi.objects.filter(user=user).delete()[0]


KUNCI_SANDI = Metode(
    kunci="passkey",
    medium="passkey",
    saklar="ENABLE_PASSKEY_LOGIN",
    kuat=True,
    nama={"en": "passkey", "id": "passkey"},
    hapus=_hapus_kunci_sandi,
)
AUTENTIKATOR = Metode(
    kunci="totp",
    medium="totp",
    saklar="ENABLE_TOTP_LOGIN",
    kuat=True,
    nama={"en": "authenticator app", "id": "aplikasi autentikator"},
    hapus=autentikator.hapus,
    periksa_kode=autentikator.periksa,
    normalkan_kode=autentikator.normalkan,
)
PEMULIHAN = Metode(
    kunci="recovery",
    medium="recovery-code",
    saklar=None,
    kuat=False,
    nama={"en": "recovery codes", "id": "kode pemulihan"},
    hapus=pemulihan.hapus,
    periksa_kode=pemulihan.pakai,
    normalkan_kode=pemulihan.normalkan,
)
QR = Metode(
    kunci="qr",
    medium="qr",
    saklar="ENABLE_QR_LOGIN",
    kuat=False,
    nama={"en": "QR code from your phone", "id": "kode QR dari ponsel"},
    membuktikan=False,
)

METODE: dict[str, Metode] = {m.kunci: m for m in (KUNCI_SANDI, AUTENTIKATOR, PEMULIHAN, QR)}
SAKLAR = tuple(m.saklar for m in METODE.values() if m.saklar)


def _saklar() -> dict[str, bool]:
    nilai = get_configuration_value([{"key": kunci, "default": "1"} for kunci in SAKLAR])
    return {kunci: str(v).strip() == "1" for kunci, v in zip(SAKLAR, nilai)}


def status() -> dict:
    """Saklar efektif setiap cara masuk plus pihak passkey. Satu baca konfigurasi."""
    saklar = _saklar()
    pihak, alasan = baca_pihak()
    hidup = {m.kunci: saklar[m.saklar] for m in METODE.values() if m.saklar}
    hidup[KUNCI_SANDI.kunci] = hidup[KUNCI_SANDI.kunci] and pihak is not None
    hidup[PEMULIHAN.kunci] = any(hidup[m.kunci] for m in METODE.values() if m.kuat)
    return {
        "aktif": hidup,
        "pihak": pihak,
        "alasan_pihak": alasan,
        "saklar_passkey": saklar[KUNCI_SANDI.saklar],
    }


def aktif(metode: Metode) -> bool:
    return status()["aktif"][metode.kunci]


def untuk_web() -> dict:
    """Bagian `paradise_sign_in` di /api/instances/: layar masuk menyembunyikan cara yang mati."""
    s = status()
    return {
        **{f"{kunci}_enabled": hidup for kunci, hidup in s["aktif"].items()},
        "passkey_rp_id": s["pihak"].rp_id if s["pihak"] else "",
        "passkey_origin": s["pihak"].origin if s["pihak"] else "",
        "passkey_problem": s["alasan_pihak"] if s["saklar_passkey"] else "",
    }


def inventaris(user) -> dict:
    """Cara masuk yang dimiliki satu orang, tanpa rahasia apa pun. Untuk pengaturan dan God Mode."""
    kunci = list(KunciSandi.objects.filter(user=user).order_by("created_at"))
    otp = autentikator.aktif(user)
    sisa = pemulihan.sisa(user)
    dibuat_pemulihan = user.kode_pemulihan.order_by("created_at").values_list("created_at", flat=True).first()
    return {
        "passkeys": [
            {
                "id": str(k.id),
                "name": k.nama,
                "created_at": k.created_at.isoformat(),
                "last_used_at": k.terakhir_dipakai.isoformat() if k.terakhir_dipakai else None,
                "synced": k.tersinkron,
            }
            for k in kunci
        ],
        "authenticator": (
            {
                "created_at": otp.aktif_sejak.isoformat(),
                "last_used_at": otp.terakhir_dipakai.isoformat() if otp.terakhir_dipakai else None,
            }
            if otp
            else None
        ),
        "recovery_codes": (
            {"remaining": sisa, "created_at": dibuat_pemulihan.isoformat()} if dibuat_pemulihan else None
        ),
    }


def punya_cara_kuat(user) -> bool:
    return KunciSandi.objects.filter(user=user).exists() or autentikator.aktif(user) is not None


def pemulihan_berlaku(user) -> bool:
    """Kode pemulihan menggantikan passkey dan autentikator milik orang itu sendiri, jadi
    hanya berlaku selama ia punya salah satunya yang juga masih dinyalakan di God Mode.
    Passkey mati dan orangnya hanya punya passkey: kodenya ikut mati."""
    if user is None:
        return False
    hidup = status()["aktif"]
    return (hidup[KUNCI_SANDI.kunci] and KunciSandi.objects.filter(user=user).exists()) or (
        hidup[AUTENTIKATOR.kunci] and autentikator.aktif(user) is not None
    )


def cabut(user, kunci: list[str]) -> dict[str, int]:
    """Hapus cara masuk `kunci` milik `user` (jumlah baris per cara).

    Kode pemulihan tanpa cara kuat ikut dibuang, persetujuan QR yang belum
    ditukar dibatalkan, dan hitungan kode salah untuk emailnya dikosongkan.
    Dipakai reset God Mode, menonaktifkan, dan menghapus akun.
    """
    terhapus = {k: METODE[k].hapus(user) for k in kunci}
    if not punya_cara_kuat(user):
        terhapus[PEMULIHAN.kunci] = terhapus.get(PEMULIHAN.kunci, 0) + pemulihan.hapus(user)
    qr.batalkan_persetujuan(user)
    batas.bersihkan(user.email)
    return terhapus


def cabut_semua(user) -> dict[str, int]:
    return cabut(user, [m.kunci for m in METODE.values() if m.hapus is not None])
