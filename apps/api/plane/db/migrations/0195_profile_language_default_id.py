from django.db import migrations, models


class Migration(migrations.Migration):
    """Bahasa bawaan akun baru: Indonesia. Hanya mengubah bawaan; baris lama tidak disentuh."""

    dependencies = [
        ("db", "0194_aplikasi_pm_asset"),
    ]

    operations = [
        migrations.AlterField(
            model_name="profile",
            name="language",
            field=models.CharField(default="id", max_length=255),
        ),
    ]
