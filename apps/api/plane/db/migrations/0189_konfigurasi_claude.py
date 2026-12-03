# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: AI God Mode jadi Claude saja
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.db import migrations

MODEL_BAWAAN = "claude-opus-5-5"


def ke_claude(apps, schema_editor):
    """`configure_instance` hanya membuat baris yang belum ada, jadi nilai lama
    (`gpt-4o-mini`) tidak akan pernah berganti sendiri tanpa migrasi ini."""
    InstanceConfiguration = apps.get_model("license", "InstanceConfiguration")
    (
        InstanceConfiguration.objects.filter(key="LLM_MODEL")
        .exclude(value__startswith="claude-")
        .update(value=MODEL_BAWAAN)
    )
    InstanceConfiguration.objects.filter(key__in=["LLM_PROVIDER", "GPT_ENGINE"]).delete()


class Migration(migrations.Migration):
    """Data saja. Tidak bisa dibalik secara berarti (penyedia lain sudah dibuang dari kode)."""

    dependencies = [
        ("db", "0188_laporan_progres"),
        ("license", "0006_instance_is_current_version_deprecated"),
    ]

    operations = [migrations.RunPython(ke_claude, migrations.RunPython.noop)]
