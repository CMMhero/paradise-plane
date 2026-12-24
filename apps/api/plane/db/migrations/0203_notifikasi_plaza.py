# Kustomisasi Paradise Task Tracker: saklar inbox untuk pengingat dari Plaza
#
# Aditif: kolom boolean dengan bawaan hidup. Direktur tidak menerimanya karena
# barisnya di tabel bawaan jabatan mati (plane/utils/preferensi_email.py).
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0202_wizard_sambutan"),
    ]

    operations = [
        migrations.AddField(
            model_name="usernotificationpreference",
            name="inbox_plaza",
            field=models.BooleanField(default=True),
        ),
    ]
