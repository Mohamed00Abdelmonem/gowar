from abc import ABC, abstractmethod
from django.utils import timezone
from .models import PaymentMethodChoices, PaymentStatusChoices, PaymentTransaction


class BasePaymentProvider(ABC):
    provider_name: str

    @abstractmethod
    def initialize_transaction(self, order, payment_reference: str = "") -> PaymentTransaction:
        raise NotImplementedError

    @abstractmethod
    def mark_collected(self, order) -> PaymentTransaction | None:
        raise NotImplementedError


class CashOnDeliveryProvider(BasePaymentProvider):
    provider_name = "cash_on_delivery"

    def initialize_transaction(self, order, payment_reference: str = "") -> PaymentTransaction:
        return PaymentTransaction.objects.create(
            order=order,
            payment_method=PaymentMethodChoices.COD,
            status=PaymentStatusChoices.PENDING,
            amount=order.total_amount,
            currency="EGP",
            provider_name=self.provider_name,
            provider_reference=(payment_reference or "").strip(),
        )

    def mark_collected(self, order) -> PaymentTransaction | None:
        tx = order.payment_transactions.select_for_update().first()
        if tx and tx.status == PaymentStatusChoices.PENDING:
            tx.status = PaymentStatusChoices.PAID
            tx.paid_at = timezone.now()
            tx.save(update_fields=["status", "paid_at", "updated_at"])
        return tx


class ManualWalletTransferProvider(BasePaymentProvider):
    def __init__(self, payment_method: str, provider_name: str):
        self.payment_method = payment_method
        self.provider_name = provider_name

    def initialize_transaction(self, order, payment_reference: str = "") -> PaymentTransaction:
        return PaymentTransaction.objects.create(
            order=order,
            payment_method=self.payment_method,
            status=PaymentStatusChoices.PENDING,
            amount=order.total_amount,
            currency="EGP",
            provider_name=self.provider_name,
            provider_reference=(payment_reference or "").strip(),
        )

    def mark_collected(self, order) -> PaymentTransaction | None:
        tx = order.payment_transactions.select_for_update().first()
        if tx and tx.status == PaymentStatusChoices.PENDING:
            tx.status = PaymentStatusChoices.PAID
            tx.paid_at = timezone.now()
            tx.save(update_fields=["status", "paid_at", "updated_at"])
        return tx


def get_payment_provider(payment_method: str) -> BasePaymentProvider:
    if payment_method == PaymentMethodChoices.COD:
        return CashOnDeliveryProvider()
    if payment_method == PaymentMethodChoices.INSTAPAY:
        return ManualWalletTransferProvider(
            payment_method=PaymentMethodChoices.INSTAPAY,
            provider_name="instapay",
        )
    if payment_method == PaymentMethodChoices.VODAFONE_CASH:
        return ManualWalletTransferProvider(
            payment_method=PaymentMethodChoices.VODAFONE_CASH,
            provider_name="vodafone_cash",
        )
    raise ValueError(
        f"Payment method '{payment_method}' is not configured."
    )
