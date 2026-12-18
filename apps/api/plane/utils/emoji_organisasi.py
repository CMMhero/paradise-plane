# Kustomisasi Paradise Task Tracker: emoji otomatis untuk divisi dan departemen
"""Pilih emoji dari nama/kode unit organisasi.

Tabel kata kunci terurut (`REGISTRI`): entri pertama yang cocok menang, jadi
entri yang lebih spesifik ditaruh di atas. Pencocokan per kata utuh (huruf
besar/kecil diabaikan), bukan substring, supaya "IT" tidak cocok dengan
"Digital". Hanya emoji satu titik kode (tanpa VS16/ZWJ) supaya kode logo
project (`{"emoji": {"value": "<desimal>"}}`) tetap satu angka.
Deterministik dan gratis: tidak ada panggilan AI.
"""

import re

EMOJI_BAWAAN = "🏢"

REGISTRI: tuple[tuple[tuple[str, ...], str], ...] = (
    (("hrga", "hrd", "hr", "sdm", "personalia", "personnel", "recruitment", "rekrutmen"), "👥"),
    (("pajak", "tax", "perpajakan"), "🧾"),
    (("finance", "finansial", "keuangan", "accounting", "akuntansi", "akunting", "treasury", "kas", "fin"), "💰"),
    (("audit", "auditor", "compliance"), "🔍"),
    (("legal", "hukum", "perizinan", "kontrak"), "📜"),
    (("hse", "k3", "safety", "keselamatan", "lingkungan"), "🦺"),
    (("qa", "qc", "quality", "mutu", "kualitas", "inspeksi", "inspection"), "✅"),
    (("rnd", "r&d", "research", "riset", "penelitian", "pengembangan"), "🔬"),
    (("it", "ti", "teknologi", "technology", "sistem", "system", "sistim", "software", "digital"), "💻"),
    (("marketing", "pemasaran", "promosi", "brand", "mkt"), "📣"),
    (("sales", "penjualan", "jual", "bisnis", "business"), "💼"),
    (("export", "ekspor", "import", "impor", "bea", "customs", "kepabeanan"), "🌏"),
    (("purchasing", "pembelian", "procurement", "pengadaan", "buyer"), "🛒"),
    (("logistik", "logistics", "ekspedisi", "delivery", "pengiriman", "distribusi", "distribution", "shipping"), "🚚"),
    (("gudang", "warehouse", "stock", "stok", "inventory", "persediaan"), "📦"),
    (("maintenance", "perawatan", "pemeliharaan", "mtc", "workshop", "bengkel"), "🔧"),
    (("produksi", "production", "plant", "pabrik", "factory", "manufaktur", "manufacturing", "fabrikasi"), "🏭"),
    (("piping", "pipa", "pipe", "fitting", "flange", "valve"), "🔩"),
    (("engineering", "teknik", "engineer", "rekayasa", "desain", "design"), "📐"),
    (("project", "proyek", "pmo"), "📋"),
    (("customer", "pelanggan", "cs", "service", "layanan", "helpdesk"), "🎧"),
    (("secretary", "sekretaris", "sekretariat", "corporate"), "📁"),
    (("management", "manajemen", "direksi", "direktur", "director", "executive", "eksekutif", "bod"), "👔"),
    (("ga", "umum", "general", "affairs", "admin", "administrasi", "administration", "office", "kantor"), "📇"),
)

_KATA = re.compile(r"[a-z0-9&]+")


def _kata(teks: str) -> set[str]:
    return set(_KATA.findall((teks or "").lower()))


def pilih_emoji(nama: str, kode: str = "") -> str:
    """Emoji paling cocok untuk unit bernama `nama` berkode `kode`; 🏢 kalau tak ada yang cocok.

    Nama dicari lebih dulu daripada kode: kode pendek ("GA", "IT") ambigu, sedangkan
    nama biasanya lengkap. Kode hanya jadi cadangan.
    """
    for teks in (nama, kode):
        kata = _kata(teks)
        if not kata:
            continue
        for kunci, emoji in REGISTRI:
            if kata.intersection(kunci):
                return emoji
    return EMOJI_BAWAAN


def logo_props_emoji(nama: str, kode: str = "") -> dict:
    """`logo_props` project berlogo emoji pilihan `pilih_emoji` (nilai = titik kode desimal)."""
    emoji = pilih_emoji(nama, kode)
    return {"in_use": "emoji", "emoji": {"value": "-".join(str(ord(c)) for c in emoji)}}
