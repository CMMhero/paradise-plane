# Kustomisasi Paradise Task Tracker: siapa yang menyelesaikan tugas
#
# `Issue.completed_by` diisi bersama `completed_at` (Issue._sync_completed_at).
# Tugas yang selesai sebelum migrasi ini tetap kosong.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0199_tampilkan_menu_workspace"),
    ]

    operations = [
        migrations.AddField(
            model_name="issue",
            name="completed_by",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="issues_completed",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
