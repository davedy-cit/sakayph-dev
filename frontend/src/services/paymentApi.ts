// Payment & Wallet API Service - Feature #6: Payment & Wallet
//
// Follows the same patterns as rideApi.ts, pakyawanApi.ts, safetyApi.ts.
// All endpoints are under /api/v1/ (baseURL configured in api.ts).

import type {
  Wallet,
  Payment,
  PaymentProcessRequest,
  WalletTopUpRequest,
  Payout,
  PayoutCreateRequest,
  Receipt,
  PaginatedResponse,
  ApiResponse,
} from '../types';
import api from './api';

// ==================== WALLET & PAYMENT API ====================

export const paymentApi = {
  // ----- Wallet -----

  // Get current wallet balance
  getWalletBalance: async (): Promise<Wallet> => {
    const response = await api.get('/payments/wallet/balance/');
    return response.data;
  },

  // Top up wallet balance
  topupWallet: async (data: WalletTopUpRequest): Promise<{
    message: string;
    new_balance: string;
    payment: Payment;
  }> => {
    const response = await api.post('/payments/wallet/topup/', data);
    return response.data;
  },

  // ----- Payments -----

  // List user's payment history
  listPayments: async (): Promise<PaginatedResponse<Payment>> => {
    const response = await api.get('/payments/payments/');
    return response.data;
  },

  // Get payment details
  getPayment: async (paymentId: string): Promise<Payment> => {
    const response = await api.get(`/payments/payments/${paymentId}/`);
    return response.data;
  },

  // Process payment for a completed ride
  processPayment: async (data: PaymentProcessRequest): Promise<{
    message: string;
    payment: Payment;
  }> => {
    const response = await api.post('/payments/payments/process/', data);
    return response.data;
  },

  // ----- Receipts -----

  // List user's receipts
  listReceipts: async (): Promise<PaginatedResponse<Receipt>> => {
    const response = await api.get('/payments/receipts/');
    return response.data;
  },

  // Get receipt details
  getReceipt: async (receiptId: string): Promise<Receipt> => {
    const response = await api.get(`/payments/receipts/${receiptId}/`);
    return response.data;
  },

  // ----- Payouts -----

  // List driver's payout history
  listPayouts: async (): Promise<PaginatedResponse<Payout>> => {
    const response = await api.get('/payments/payouts/');
    return response.data;
  },

  // Request a driver payout
  requestPayout: async (data: PayoutCreateRequest): Promise<{
    message: string;
    payout: Payout;
  }> => {
    const response = await api.post('/payments/payouts/request/', data);
    return response.data;
  },
};

export default paymentApi;
