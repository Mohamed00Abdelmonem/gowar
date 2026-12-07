from django.urls import path
from .views import PublicPaymentMethodsView

urlpatterns = [
    path("methods/", PublicPaymentMethodsView.as_view(), name="payment-methods"),
]
