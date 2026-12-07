from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0007_order_delivery_trip_lifecycle"),
    ]

    operations = [
        migrations.AlterField(
            model_name="order",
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
