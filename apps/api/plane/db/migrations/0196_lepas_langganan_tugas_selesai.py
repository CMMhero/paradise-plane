# Kustomisasi Paradise Task Tracker: lepas langganan tugas yang sudah selesai/batal
from django.db import migrations


def lepas_langganan(apps, schema_editor):
    IssueSubscriber = apps.get_model("db", "IssueSubscriber")
    IssueSubscriber.objects.filter(issue__state__group__in=("completed", "cancelled")).delete()


class Migration(migrations.Migration):
    dependencies = [("db", "0195_profile_language_default_id")]

    operations = [migrations.RunPython(lepas_langganan, migrations.RunPython.noop)]
