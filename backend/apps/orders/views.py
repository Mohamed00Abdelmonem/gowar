from datetime import date, timedelta

from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User, UserRole
from apps.catalog.serializers import validate_uploaded_product_image
from apps.common.permissions import IsCustomer, IsDelivery, IsMerchant
from apps.payments.services import get_payment_provider
from .models import Order, OrderStatusChoices
from .serializers import (
    AssignDeliveryInputSerializer,
    CreateOrderInputSerializer,
    DeliveryCancelTripInputSerializer,
    DeliveryTransitionInputSerializer,
    OrderSerializer,
    OrderTransitionInputSerializer,
)
from .services import (
    accept_delivery_trip,
    arrive_delivery_trip,
    assign_order_to_delivery,
    cancel_delivery_trip,
    create_order_from_cart,
    transition_order_status,
)


class CustomerOrderListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsCustomer]
    serializer_class = OrderSerializer

    def get_throttles(self):
        self.throttle_scope = "checkout" if self.request.method == "POST" else "user"
        return super().get_throttles()

    def get_queryset(self):
        return (
            Order.objects.select_related("store", "customer", "assigned_delivery_person")
            .prefetch_related("items", "status_history", "payment_transactions")
            .filter(customer=self.request.user)
        )

    def create(self, request, *args, **kwargs):
        serializer = CreateOrderInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            order = create_order_from_cart(
                customer=request.user,
                address_id=data.get("address_id"),
                delivery_address=data.get("delivery_address"),
                payment_method=data["payment_method"],
                payment_reference=data.get("payment_reference", ""),
                customer_notes=data.get("customer_notes", ""),
                idempotency_key=data.get("idempotency_key") or None,
            )
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class CustomerOrderDetailView(generics.RetrieveAPIView):
    permission_classes = [IsCustomer]
    serializer_class = OrderSerializer

    def get_queryset(self):
        return (
            Order.objects.select_related("store", "customer", "assigned_delivery_person")
            .prefetch_related("items", "status_history", "payment_transactions")
            .filter(customer=self.request.user)
        )


class CustomerOrderPaymentReceiptView(APIView):
    permission_classes = [IsCustomer]
    parser_classes = [MultiPartParser, FormParser]
    throttle_scope = "checkout"

    def post(self, request, pk):
        file_obj = request.FILES.get("receipt_image")
        if not file_obj:
            return Response(
                {"detail": "Please attach a transfer receipt image."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_uploaded_product_image(file_obj)
        except (DjangoValidationError, DRFValidationError) as exc:
            detail = getattr(exc, "message", None) or getattr(exc, "detail", str(exc))
            return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            order = Order.objects.select_for_update().filter(pk=pk, customer=request.user).first()
            if not order:
                return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
            tx = order.payment_transactions.select_for_update().first()
            if not tx:
                tx = get_payment_provider(order.payment_method).initialize_transaction(order)
            tx.receipt_image = file_obj
            tx.save(update_fields=["receipt_image", "updated_at"])

        order.refresh_from_db()
        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


class CustomerOrderCancelView(APIView):
    permission_classes = [IsCustomer]
    throttle_scope = "checkout"

    def post(self, request, pk):
        order = Order.objects.filter(pk=pk, customer=request.user).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            updated = transition_order_status(
                order_id=order.id,
                target_status="cancelled",
                actor=request.user,
                note=request.data.get("reason", "Cancelled by customer"),
            )
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(updated).data)


class MerchantOrderListView(generics.ListAPIView):
    permission_classes = [IsMerchant]
    serializer_class = OrderSerializer
    filterset_fields = ["order_status", "payment_status"]
    search_fields = ["order_number", "customer__first_name", "customer__phone_number"]

    def get_queryset(self):
        profile = getattr(self.request.user, "merchant_profile", None)
        if not profile:
            return Order.objects.none()
        return (
            Order.objects.select_related("store", "customer", "assigned_delivery_person")
            .prefetch_related("items", "status_history", "payment_transactions")
            .filter(store__merchant=profile)
        )


class MerchantOrderDetailView(generics.RetrieveAPIView):
    permission_classes = [IsMerchant]
    serializer_class = OrderSerializer

    def get_queryset(self):
        profile = getattr(self.request.user, "merchant_profile", None)
        if not profile:
            return Order.objects.none()
        return (
            Order.objects.select_related("store", "customer", "assigned_delivery_person")
            .prefetch_related("items", "status_history", "payment_transactions")
            .filter(store__merchant=profile)
        )


class MerchantOrderTransitionView(APIView):
    permission_classes = [IsMerchant]

    def post(self, request, pk):
        profile = getattr(request.user, "merchant_profile", None)
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        if not profile or order.store.merchant_id != profile.id:
            return Response(
                {"detail": "You do not have permission to update this order."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = OrderTransitionInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = transition_order_status(
                order_id=order.id,
                target_status=serializer.validated_data["status"],
                actor=request.user,
                note=serializer.validated_data.get("note", ""),
                reject_reason=serializer.validated_data.get("reject_reason", ""),
            )
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)

        return Response(OrderSerializer(updated).data)


class MerchantDeliveryDriversListView(APIView):
    permission_classes = [IsMerchant]

    def get(self, request):
        from apps.delivery.services import build_merchant_drivers_snapshot

        profile = getattr(request.user, "merchant_profile", None)
        if not profile:
            return Response([], status=status.HTTP_200_OK)

        snapshot = build_merchant_drivers_snapshot(profile)
        active_drivers = [
            {
                "id": d["user_id"],
                "profile_id": d["id"],
                "full_name": d["full_name"],
                "phone_number": d["phone_number"],
                "email": d["email"],
                "operational_status": d["operational_status"],
                "active_orders_count": d["active_orders_count"],
                "last_seen_at": d["last_seen_at"],
            }
            for d in snapshot
            if d["is_active"] and not d["is_archived"]
        ]
        return Response(active_drivers)


class MerchantAssignDeliveryView(APIView):
    permission_classes = [IsMerchant]

    def post(self, request, pk):
        from apps.delivery.models import DeliveryDriverProfile

        profile = getattr(request.user, "merchant_profile", None)
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        if not profile or order.store.merchant_id != profile.id:
            return Response(
                {"detail": "You do not have permission to assign this order."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = AssignDeliveryInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        delivery_user = User.objects.filter(
            pk=serializer.validated_data["delivery_user_id"],
            role=UserRole.DELIVERY,
            is_active=True,
        ).first()
        if not delivery_user:
            return Response(
                {"detail": "Active delivery personnel account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        driver_profile = DeliveryDriverProfile.objects.filter(
            user=delivery_user,
            merchant=profile,
            is_active=True,
            is_archived=False,
        ).first()
        if not driver_profile:
            return Response(
                {"detail": "Delivery person does not belong to your merchant team or is inactive."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            updated = assign_order_to_delivery(
                order_id=order.id,
                delivery_user=delivery_user,
                actor=request.user,
            )
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)

        return Response(OrderSerializer(updated).data)


class DeliverySummaryView(APIView):
    permission_classes = [IsDelivery]

    def get(self, request):
        from apps.delivery.services import touch_driver_activity

        touch_driver_activity(request.user)
        base_qs = Order.objects.filter(assigned_delivery_person=request.user)
        return Response(
            {
                "new_assigned": base_qs.filter(
                    order_status__in=[
                        OrderStatusChoices.PENDING,
                        OrderStatusChoices.ACCEPTED,
                        OrderStatusChoices.PREPARING,
                        OrderStatusChoices.READY_FOR_DELIVERY,
                    ]
                ).count(),
                "ready_for_delivery": base_qs.filter(
                    order_status=OrderStatusChoices.READY_FOR_DELIVERY
                ).count(),
                "out_for_delivery": base_qs.filter(
                    order_status=OrderStatusChoices.OUT_FOR_DELIVERY
                ).count(),
                "delivered": base_qs.filter(
                    order_status=OrderStatusChoices.DELIVERED
                ).count(),
            }
        )


class DeliveryOrderListView(generics.ListAPIView):
    permission_classes = [IsDelivery]
    serializer_class = OrderSerializer
    filterset_fields = ["order_status"]
    search_fields = ["order_number", "customer__first_name", "customer__phone_number", "store__name"]

    def get_queryset(self):
        qs = (
            Order.objects.select_related("store", "customer", "assigned_delivery_person", "delivered_by")
            .prefetch_related("items", "status_history", "payment_transactions")
            .filter(assigned_delivery_person=self.request.user)
        )
        date_filter = self.request.query_params.get("date")
        if date_filter == "today":
            today = timezone.localdate()
            qs = qs.filter(created_at__date=today)
        elif date_filter == "week":
            week_ago = timezone.localdate() - timedelta(days=7)
            qs = qs.filter(created_at__date__gte=week_ago)
        elif date_filter:
            try:
                parsed_date = date.fromisoformat(date_filter)
                qs = qs.filter(created_at__date=parsed_date)
            except ValueError:
                pass
        return qs


class DeliveryOrderDetailView(generics.RetrieveAPIView):
    permission_classes = [IsDelivery]
    serializer_class = OrderSerializer

    def get_queryset(self):
        return (
            Order.objects.select_related("store", "customer", "assigned_delivery_person", "delivered_by")
            .prefetch_related("items", "status_history", "payment_transactions")
            .filter(assigned_delivery_person=self.request.user)
        )


class DeliveryOrderTransitionView(APIView):
    permission_classes = [IsDelivery]

    def post(self, request, pk):
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        if order.assigned_delivery_person_id != request.user.id:
            return Response(
                {"detail": "You do not have permission to access this order."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = DeliveryTransitionInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = transition_order_status(
                order_id=order.id,
                target_status=serializer.validated_data["status"],
                actor=request.user,
                note=serializer.validated_data.get("note", ""),
            )
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)

        return Response(OrderSerializer(updated).data)


class DeliveryAcceptTripView(APIView):
    permission_classes = [IsDelivery]

    def post(self, request, pk):
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            updated = accept_delivery_trip(order_id=order.id, actor=request.user)
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(updated).data)


class DeliveryCancelTripView(APIView):
    permission_classes = [IsDelivery]

    def post(self, request, pk):
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = DeliveryCancelTripInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = cancel_delivery_trip(
                order_id=order.id,
                actor=request.user,
                reason=serializer.validated_data.get("reason", ""),
            )
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(updated).data)


class DeliveryArriveView(APIView):
    permission_classes = [IsDelivery]

    def post(self, request, pk):
        order = Order.objects.filter(pk=pk).first()
        if not order:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            updated = arrive_delivery_trip(order_id=order.id, actor=request.user)
        except PermissionDenied as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"detail": exc.message}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(updated).data)
