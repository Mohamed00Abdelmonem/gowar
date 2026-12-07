from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("platform_settings", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="platformsettings",
            name="instapay_address",
            field=models.CharField(blank=True, default="", max_length=120),
        ),
        migrations.AddField(
            model_name="platformsettings",
            name="vodafone_cash_number",
            field=models.CharField(blank=True, default="", max_length=32),
        ),
    ]
