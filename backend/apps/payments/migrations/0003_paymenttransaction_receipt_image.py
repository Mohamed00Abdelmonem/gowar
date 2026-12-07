from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("payments", "0002_add_instapay_vodafone_cash"),
    ]

    operations = [
        migrations.AddField(
            model_name="paymenttransaction",
            name="receipt_image",
            field=models.ImageField(
                blank=True, null=True, upload_to="payments/receipts/"
            ),
        ),
    ]
