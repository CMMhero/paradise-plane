# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: siapa yang boleh masuk
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from plane.db.models import adalah_akun_terhapus


def akun_boleh_masuk(user) -> bool:
    """Akun aktif yang tidak dihapus. Masuk tidak pernah mengaktifkan akun; hanya God Mode."""
    return bool(user.is_active) and not adalah_akun_terhapus(user.email)
