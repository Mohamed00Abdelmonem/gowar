from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orders", "0008_order_payment_method_choices"),
    ]

    operations = [
        migrations.AlterField(
            model_name="order",
            name="delivered_at",
            field=models.DateTimeField(blank=True, db_index=True, null=True),
        ),
    ]
