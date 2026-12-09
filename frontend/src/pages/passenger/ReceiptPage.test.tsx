// Receipt Page Tests - Feature #6 Step 6.11

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ReceiptPage } from '../../pages/passenger/ReceiptPage';
import { paymentApi } from '../../services/paymentApi';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../../contexts/ToastContext';
import type { Receipt } from '../../types';

vi.mock('../../services/paymentApi', () => ({
  paymentApi: {
    listReceipts: vi.fn(),
  },
}));

const mockListReceipts = vi.mocked(paymentApi.listReceipts);

const mockReceipts: Receipt[] = [
  {
    id: 'receipt-1',
    payment: 'payment-1',
    receipt_number: 'RIDE-ABCD1234',
    receipt_type: 'ride_fare',
    payment_amount: '250.00',
    payment_type: 'ride_fare',
    user_name: 'Test User',
    issued_at: '2026-12-08T10:00:00Z',
    download_url: '',
  },
  {
    id: 'receipt-2',
    payment: 'payment-2',
    receipt_number: 'TOPUP-WXYZ5678',
    receipt_type: 'wallet_topup',
    payment_amount: '500.00',
    payment_type: 'wallet_topup',
    user_name: 'Test User',
    issued_at: '2026-12-07T10:00:00Z',
    download_url: '',
  },
];

const renderPage = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <ReceiptPage />
      </MemoryRouter>
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockListReceipts.mockResolvedValue({
    count: mockReceipts.length,
    next: null,
    previous: null,
    results: mockReceipts,
  });
});

describe('ReceiptPage', () => {
  it('renders page title', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Receipts')).toBeInTheDocument()
    );
  });

  it('fetches receipts on mount', async () => {
    renderPage();

    await waitFor(() => expect(mockListReceipts).toHaveBeenCalledTimes(1));
  });

  it('displays receipts', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/RIDE-ABCD1234/)).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.getByText(/TOPUP-WXYZ5678/)).toBeInTheDocument()
    );
  });

  it('displays receipt amounts', async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText(/₱250.00/)).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText(/₱500.00/)).toBeInTheDocument());
  });

  it('shows empty state when no receipts', async () => {
    mockListReceipts.mockResolvedValueOnce({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/No receipts found/i)).toBeInTheDocument()
    );
  });

  it('calls download when Download Receipt button is clicked', async () => {
    const onDownload = vi.fn();
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Download Receipt/i }).length).toBeGreaterThan(0)
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Download Receipt/i })[0]);

    await waitFor(() =>
      expect(screen.getByText(/Downloading receipt/i)).toBeInTheDocument()
    );
  });
});
