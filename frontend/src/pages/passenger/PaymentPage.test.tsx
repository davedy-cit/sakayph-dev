// Payment Page Tests - Feature #6 Step 6.11

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PaymentPage } from '../../pages/passenger/PaymentPage';
import { paymentApi } from '../../services/paymentApi';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from '../../contexts/ToastContext';

vi.mock('../../services/paymentApi', () => ({
  paymentApi: {
    processPayment: vi.fn(),
  },
}));

const mockProcessPayment = vi.mocked(paymentApi.processPayment);

const renderPage = (rideId: string = 'ride-123') =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[`/passenger/payment/${rideId}`]}>
        <Routes>
          <Route path="/passenger/payment/:rideId" element={<PaymentPage />} />
          <Route path="/passenger/rides/:rideId" element={<div /> } />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockProcessPayment.mockResolvedValue({
    message: 'Payment processed successfully.',
    payment: {
      id: 'payment-123',
      user: 'user-456',
      ride: 'ride-123',
      payment_type: 'ride_fare',
      payment_method: 'wallet',
      amount: '250.00',
      currency: 'PHP',
      status: 'completed',
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    },
  });
});

describe('PaymentPage', () => {
  it('renders page title', () => {
    renderPage();

    expect(screen.getByText('Process Payment')).toBeInTheDocument();
  });

  it('renders payment method selector', () => {
    renderPage();

    expect(screen.getByRole('button', { name: /Wallet Balance/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /GCash/ })).toBeInTheDocument();
  });

  it('processes payment when Pay Now is clicked', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Pay Now/i }));

    await waitFor(() => expect(mockProcessPayment).toHaveBeenCalledTimes(1));
    expect(mockProcessPayment).toHaveBeenCalledWith({
      ride_id: 'ride-123',
      payment_method: 'wallet',
    });
  });

  it('shows error when payment fails', async () => {
    mockProcessPayment.mockRejectedValueOnce({
      response: { data: { error: 'Insufficient wallet balance.' } },
    });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Pay Now/i }));

    await waitFor(() =>
      expect(screen.getAllByText(/Insufficient wallet balance/i).length).toBeGreaterThan(0)
    );
  });

  it('selects GCash payment method', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /GCash/ }));
    fireEvent.click(screen.getByRole('button', { name: /Pay Now/i }));

    await waitFor(() => expect(mockProcessPayment).toHaveBeenCalledTimes(1));
    expect(mockProcessPayment).toHaveBeenCalledWith({
      ride_id: 'ride-123',
      payment_method: 'gcash',
    });
  });
});
