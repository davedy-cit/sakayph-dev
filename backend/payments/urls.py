"""
URLs for payments app - Wallet, Payment, Payout, Receipt (Feature #6).
"""
from django.urls import path
from payments.views import (
    WalletViewSet,
    PaymentViewSet,
    ReceiptViewSet,
    PayoutViewSet,
)

urlpatterns = [
    # Wallet endpoints
    path('wallet/balance/', WalletViewSet.as_view({'get': 'balance'}), name='wallet-balance'),
    path('wallet/topup/', WalletViewSet.as_view({'post': 'topup'}), name='wallet-topup'),

    # Payment endpoints
    path('payments/', PaymentViewSet.as_view({'get': 'list'}), name='payment-list'),
    path('payments/<uuid:pk>/', PaymentViewSet.as_view({'get': 'retrieve'}), name='payment-detail'),
    path('payments/process/', PaymentViewSet.as_view({'post': 'process'}), name='payment-process'),

    # Receipt endpoints
    path('receipts/', ReceiptViewSet.as_view({'get': 'list'}), name='receipt-list'),
    path('receipts/<uuid:pk>/', ReceiptViewSet.as_view({'get': 'retrieve'}), name='receipt-detail'),

    # Payout endpoints
    path('payouts/', PayoutViewSet.as_view({'get': 'list'}), name='payout-list'),
    path('payouts/request/', PayoutViewSet.as_view({'post': 'request_payout'}), name='payout-request'),
]
