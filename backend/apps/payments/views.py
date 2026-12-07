from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.platform_settings.models import PlatformSettings
from .models import PaymentMethodChoices


class PublicPaymentMethodsView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        settings_obj = PlatformSettings.get_solo()
        return Response(
            {
                "methods": [
                    {
                        "code": PaymentMethodChoices.COD,
                        "label_ar": "كاش عند الاستلام",
                        "label_en": "Cash on Delivery",
                        "account": "",
                    },
                    {
                        "code": PaymentMethodChoices.INSTAPAY,
                        "label_ar": "إنستاباي",
                        "label_en": "InstaPay",
                        "account": (settings_obj.instapay_address or "").strip(),
                    },
                    {
                        "code": PaymentMethodChoices.VODAFONE_CASH,
                        "label_ar": "فودافون كاش",
                        "label_en": "Vodafone Cash",
                        "account": (settings_obj.vodafone_cash_number or "").strip(),
                    },
                ]
            }
        )
