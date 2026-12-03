# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: Claude sebagai satu-satunya penyedia AI
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu sumber untuk konfigurasi dan klien Claude.

Kunci dan model diisi Super Admin di God Mode (Integrations > AI): `LLM_API_KEY`
(kunci Anthropic, terenkripsi) dan `LLM_MODEL`. Dipakai laporan progres dan asisten
AI di editor. Penyedia lain (OpenAI, Gemini) sudah dibuang: produksi belum pernah
mengisi kunci, jadi tidak ada yang perlu dipertahankan.
"""

# Python imports
import os
from dataclasses import dataclass

# Third party imports
import anthropic

# Module imports
from plane.license.utils.instance_value import get_configuration_value

MODEL_BAWAAN = "claude-opus-5-5"

# Model yang menerima `fallbacks` sisi server: kalau model utama menolak karena
# kebijakan, API menjalankan ulang permintaan yang sama di model cadangan dalam
# panggilan yang sama. Model lain akan menolak parameter itu dengan 400.
_MODEL_DENGAN_FALLBACK = frozenset(
    {"claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"}
)
_BETA_FALLBACK = "server-side-fallback-2026-07-01"


@dataclass(frozen=True)
class KonfigurasiClaude:
    api_key: str
    model: str


class ClaudeBerhenti(Exception):
    """Claude berhenti sebelum jawabannya utuh (`refusal`, `max_tokens`, ...)."""

    def __init__(self, alasan: str):
        super().__init__(alasan)
        self.alasan = alasan


def konfigurasi_claude() -> KonfigurasiClaude | None:
    """Kunci dan model dari God Mode, atau None kalau kuncinya belum diisi."""
    api_key, model = get_configuration_value(
        [
            {"key": "LLM_API_KEY", "default": os.environ.get("LLM_API_KEY")},
            {"key": "LLM_MODEL", "default": os.environ.get("LLM_MODEL", MODEL_BAWAAN)},
        ]
    )
    if not api_key:
        return None
    return KonfigurasiClaude(api_key=api_key, model=(model or "").strip() or MODEL_BAWAAN)


def klien(konfigurasi: KonfigurasiClaude) -> anthropic.Anthropic:
    return anthropic.Anthropic(api_key=konfigurasi.api_key)


def teks_jawaban(pesan) -> str:
    """Gabungan blok teks. Blok `thinking` dan `fallback` dilewati."""
    return "".join(blok.text for blok in pesan.content if blok.type == "text")


def minta_json(
    konfigurasi: KonfigurasiClaude,
    *,
    system: str,
    pesan_user: str,
    skema: dict,
    effort: str,
    max_tokens: int,
) -> str:
    """Satu permintaan keluaran terstruktur, di-stream, dan teks JSON-nya.

    Melempar `ClaudeBerhenti` kalau jawabannya tidak utuh; galat API dibiarkan naik
    supaya pemanggil yang memetakannya ke pesan untuk manusia.
    """
    argumen = {
        "model": konfigurasi.model,
        "max_tokens": max_tokens,
        "system": [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": pesan_user}],
        "output_config": {"effort": effort, "format": {"type": "json_schema", "schema": skema}},
    }
    claude = klien(konfigurasi)
    if konfigurasi.model in _MODEL_DENGAN_FALLBACK:
        with claude.beta.messages.stream(**argumen, betas=[_BETA_FALLBACK], fallbacks="default") as aliran:
            pesan = aliran.get_final_message()
    else:
        with claude.messages.stream(**argumen) as aliran:
            pesan = aliran.get_final_message()
    if pesan.stop_reason not in ("end_turn", "stop_sequence"):
        raise ClaudeBerhenti(pesan.stop_reason or "unknown")
    return teks_jawaban(pesan)
