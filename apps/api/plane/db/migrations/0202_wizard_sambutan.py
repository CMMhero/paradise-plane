# Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
#
# Tanpa perubahan skema. Profil baru mendapat `onboarding_step["wizard_step"] =
# "profile"` dari `get_default_onboarding`. Profil yang sudah ada tapi belum
# onboarded (dibuat God Mode atau undangan, belum pernah masuk) juga diberi
# kunci itu, supaya mereka melihat wizard saat pertama masuk. Akun yang sudah
# onboarded tidak disentuh: mereka tidak dipaksa melewati wizard.
#
# Bernomor 0202, sesudah 0201_masuk_tanpa_sandi.
from django.db import migrations


def tandai_belum_onboarded(apps, schema_editor):
    Profile = apps.get_model("db", "Profile")
    ubah = []
    for profil in Profile.objects.filter(is_onboarded=False).only("id", "onboarding_step").iterator():
        langkah = profil.onboarding_step if isinstance(profil.onboarding_step, dict) else {}
        if "wizard_step" in langkah:
            continue
        profil.onboarding_step = {**langkah, "wizard_step": "profile"}
        ubah.append(profil)
    Profile.objects.bulk_update(ubah, ["onboarding_step"], batch_size=500)


class Migration(migrations.Migration):
    dependencies = [
        ("db", "0201_masuk_tanpa_sandi"),
    ]

    operations = [
        migrations.RunPython(tandai_belum_onboarded, migrations.RunPython.noop),
    ]
