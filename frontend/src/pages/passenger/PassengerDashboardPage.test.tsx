// Passenger Dashboard Page Tests - Feature #7: Passenger Dashboard & Ride Overview

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PassengerDashboardPage } from '../../pages/passenger/PassengerDashboardPage';
import { paymentApi } from '../../services/paymentApi';
import { rideApi } from '../../services/rideApi';
import { pakyawanApi } from '../../services/pakyawanApi';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../../contexts/ToastContext';
import type { Wallet, Payment, Receipt, Ride, PakyawanGroup } from '../../types';

vi.mock('../../services/paymentApi', () => ({
  paymentApi: {
    getWalletBalance: vi.fn(),
    listPayments: vi.fn(),
    listReceipts: vi.fn(),
  },
}));
vi.mock('../../services/rideApi', () => ({
  rideApi: {
    listRides: vi.fn(),
  },
}));
vi.mock('../../services/pakyawanApi', () => ({
  pakyawanApi: {
    listGroups: vi.fn(),
  },
}));

const mockGetWalletBalance = vi.mocked(paymentApi.getWalletBalance);
const mockListPayments = vi.mocked(paymentApi.listPayments);
const mockListReceipts = vi.mocked(paymentApi.listReceipts);
const mockListRides = vi.mocked(rideApi.listRides);
const mockListGroups = vi.mocked(pakyawanApi.listGroups);

const mockWallet: Wallet = {
  id: 'wallet-1',
  user: 'user-1',
  user_name: 'Test User',
  user_phone: '09123456789',
  wallet_type: 'passenger',
  balance: '1500.00',
  currency: 'PHP',
  is_active: true,
  last_transaction_at: '2026-12-08T10:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const mockRides: Ride[] = [
  {
    id: 'ride-1',
    passenger: 'user-1',
    passenger_name: 'Test User',
    driver_name: 'Juan Dela Cruz',
    vehicle: 'vehicle-1',
    mode: {
      mode_code: 'tricycle',
      mode_name: 'Tricycle',
      base_fare: '50.00',
      per_km_rate: '10.00',
      seat_capacity: 4,
      is_shared: false,
      booking_fee: '0.00',
      is_active: true,
      display_order: 1,
    },
    pickup_location: {
      id: 'loc-1',
      street: '123 Main St',
      barangay: 'Poblacion',
      city: 'Makati',
      province: 'Metro Manila',
      landmark: 'Near Bank',
      latitude: 14.5547,
      longitude: 121.0244,
      formatted_address: '123 Main St, Poblacion, Makati',
    },
    dropoff_location: {
      id: 'loc-2',
      street: '456 Ayala Ave',
      barangay: 'Ayala',
      city: 'Makati',
      province: 'Metro Manila',
      landmark: 'Mall',
      latitude: 14.5570,
      longitude: 121.0260,
      formatted_address: '456 Ayala Ave, Ayala, Makati',
    },
    status: 'completed',
    is_trip_chain: false,
    leg_count: 1,
    fare_estimate: '150.00',
    final_fare: '150.00',
    total_fare: '150.00',
    request_time: '2026-12-08T09:00:00Z',
    matched_at: '2026-12-08T09:05:00Z',
    started_at: '2026-12-08T09:10:00Z',
    ended_at: '2026-12-08T09:30:00Z',
    cancellation_reason: '',
    cancellation_fee: '0.00',
    refund_amount: '0.00',
    passenger_notes: '',
    driver_notes: '',
    legs: [],
    created_at: '2026-12-08T09:00:00Z',
    updated_at: '2026-12-08T09:30:00Z',
  },
  {
    id: 'ride-2',
    passenger: 'user-1',
    passenger_name: 'Test User',
    driver_name: 'Maria Santos',
    vehicle: 'vehicle-2',
    mode: {
      mode_code: 'jeepney',
      mode_name: 'Jeepney',
      base_fare: '12.00',
      per_km_rate: '2.00',
      seat_capacity: 16,
      is_shared: true,
      booking_fee: '0.00',
      is_active: true,
      display_order: 2,
    },
    pickup_location: {
      id: 'loc-3',
      street: '789 Quezon Ave',
      barangay: 'Cubao',
      city: 'Quezon City',
      province: 'Metro Manila',
      landmark: 'Araneta',
      latitude: 14.6218,
      longitude: 121.0424,
      formatted_address: '789 Quezon Ave, Cubao, Quezon City',
    },
    dropoff_location: {
      id: 'loc-4',
      street: '321 EDSA',
      barangay: 'Ortigas',
      city: 'Pasig',
      province: 'Metro Manila',
      landmark: 'Shangri-La',
      latitude: 14.5803,
      longitude: 121.0630,
      formatted_address: '321 EDSA, Ortigas, Pasig',
    },
    status: 'ongoing',
    is_trip_chain: false,
    leg_count: 1,
    fare_estimate: '85.00',
    final_fare: undefined,
    total_fare: '85.00',
    request_time: '2026-12-08T10:00:00Z',
    matched_at: '2026-12-08T10:05:00Z',
    started_at: '2026-12-08T10:10:00Z',
    ended_at: undefined,
    cancellation_reason: '',
    cancellation_fee: '0.00',
    refund_amount: '0.00',
    passenger_notes: '',
    driver_notes: '',
    legs: [],
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
  },
];

const mockPayments: Payment[] = [
  {
    id: 'payment-1',
    user: 'user-1',
    user_name: 'Test User',
    ride_id: 'ride-1',
    payment_type: 'ride_fare',
    payment_method: 'gcash',
    amount: '150.00',
    currency: 'PHP',
    status: 'completed',
    external_reference: 'GCASH-REF-123',
    processed_at: '2026-12-08T09:30:00Z',
    created_at: '2026-12-08T09:30:00Z',
    updated_at: '2026-12-08T09:30:00Z',
  },
  {
    id: 'payment-2',
    user: 'user-1',
    user_name: 'Test User',
    payment_type: 'wallet_topup',
    payment_method: 'maya',
    amount: '500.00',
    currency: 'PHP',
    status: 'completed',
    external_reference: 'MAYA-REF-456',
    processed_at: '2026-12-08T08:00:00Z',
    created_at: '2026-12-08T08:00:00Z',
    updated_at: '2026-12-08T08:00:00Z',
  },
];

const mockReceipts: Receipt[] = [
  {
    id: 'receipt-1',
    payment: 'payment-1',
    receipt_number: 'RIDE-ABCD1234',
    receipt_type: 'ride_fare',
    payment_amount: '150.00',
    payment_type: 'ride_fare',
    user_name: 'Test User',
    issued_at: '2026-12-08T09:30:00Z',
    download_url: 'https://example.com/receipt-1.pdf',
  },
];

const mockPakyawanGroups: PakyawanGroup[] = [
  {
    id: 'group-1',
    ride: 'ride-1',
    direction: 'Makati to Quezon City',
    max_seats: 4,
    matched_seats: 2,
    group_status: 'forming',
    group_status_display: 'Forming',
    created_at: '2026-12-08T09:00:00Z',
    updated_at: '2026-12-08T09:00:00Z',
  },
];

const renderPage = () =>
  render(
    <ToastProvider>
      <MemoryRouter>
        <PassengerDashboardPage />
      </MemoryRouter>
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockGetWalletBalance.mockResolvedValue(mockWallet);
  mockListRides.mockResolvedValue({ rides: mockRides });
  mockListPayments.mockResolvedValue({
    count: mockPayments.length,
    next: null,
    previous: null,
    results: mockPayments,
  });
  mockListReceipts.mockResolvedValue({
    count: mockReceipts.length,
    next: null,
    previous: null,
    results: mockReceipts,
  });
  mockListGroups.mockResolvedValue(mockPakyawanGroups);
});

describe('PassengerDashboardPage', () => {
  it('renders page title', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Passenger Dashboard')).toBeInTheDocument()
    );
  });

  it('displays welcome message', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Welcome back!')).toBeInTheDocument()
    );
  });

  it('displays wallet balance', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText(/₱1,500.00/)).toBeInTheDocument()
    );
  });

  it('displays total rides count', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/Total Rides/).length).toBeGreaterThan(0)
    );
  });

  it('fetches wallet balance on mount', async () => {
    renderPage();

    await waitFor(() => expect(mockGetWalletBalance).toHaveBeenCalledTimes(1));
  });

  it('fetches rides on mount', async () => {
    renderPage();

    await waitFor(() => expect(mockListRides).toHaveBeenCalledTimes(1));
  });

  it('fetches payments on mount', async () => {
    renderPage();

    await waitFor(() => expect(mockListPayments).toHaveBeenCalledTimes(1));
  });

  it('fetches receipts on mount', async () => {
    renderPage();

    await waitFor(() => expect(mockListReceipts).toHaveBeenCalledTimes(1));
  });

  it('fetches pakyawan groups on mount', async () => {
    renderPage();

    await waitFor(() => expect(mockListGroups).toHaveBeenCalledTimes(1));
  });

  it('displays recent rides', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/ride-1/).length).toBeGreaterThan(0)
    );
    await waitFor(() =>
      expect(screen.getAllByText(/ride-2/).length).toBeGreaterThan(0)
    );
  });

  it('displays ride status badge', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/Completed/).length).toBeGreaterThan(0)
    );
  });

  it('displays pending payments count', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/Pending Payments/).length).toBeGreaterThan(0)
    );
  });

  it('displays pakyawan groups section when groups exist', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/Pakyawan Share-Ride Groups/).length).toBeGreaterThan(0)
    );
  });

  it('has quick action buttons', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Book a Ride/i }).length).toBeGreaterThan(0)
    );
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Top Up Wallet/i }).length).toBeGreaterThan(0)
    );
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /View Receipts/i }).length).toBeGreaterThan(0)
    );
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Pakyawan Groups/i }).length).toBeGreaterThan(0)
    );
  });

  it('navigates to booking page when Book a Ride is clicked', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Book a Ride/i }).length).toBeGreaterThan(0)
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Book a Ride/i })[0]);
    // Navigation is handled by react-router; we just verify no crash
  });

  it('shows empty state when no rides', async () => {
    mockListRides.mockResolvedValue({ rides: [] });

    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/No rides yet/i).length).toBeGreaterThan(0)
    );
  });

  it('shows empty state when no receipts', async () => {
    mockListReceipts.mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });

    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/No receipts yet/i).length).toBeGreaterThan(0)
    );
  });

  it('handles wallet fetch failure gracefully', async () => {
    mockGetWalletBalance.mockRejectedValue(new Error('Wallet not found'));

    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Passenger Dashboard')).toBeInTheDocument()
    );
  });

  it('refreshes data when Refresh button is clicked', async () => {
    renderPage();

    await waitFor(() =>
      expect(mockListRides).toHaveBeenCalledTimes(1)
    );

    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() =>
      expect(mockListRides).toHaveBeenCalledTimes(2)
    );
  });

  it('displays total spent from completed rides', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getAllByText(/Total Spent/).length).toBeGreaterThan(0)
    );
  });
});
