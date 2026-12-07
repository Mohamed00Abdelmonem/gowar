from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("payments", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="paymenttransaction",
            name="payment_method",
            field=models.CharField(
                choices=[
                    ("cod", "Cash on Delivery"),
                    ("instapay", "InstaPay"),
                    ("vodafone_cash", "Vodafone Cash"),
                ],
                default="cod",
                max_length=24,
            ),
        ),
    ]
