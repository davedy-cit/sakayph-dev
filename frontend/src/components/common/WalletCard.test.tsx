// WalletCard Component Tests - Feature #6 Step 6.11

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WalletCard } from '../../components/common/WalletCard';
import type { Wallet } from '../../types';

const mockWallet: Wallet = {
  id: 'wallet-123',
  user: 'user-456',
  user_name: 'Test User',
  user_phone: '+639171234567',
  wallet_type: 'passenger',
  balance: '1000.00',
  currency: 'PHP',
  is_active: true,
  last_transaction_at: '2026-12-08T10:00:00Z',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

const renderCard = (props: Partial<Parameters<typeof WalletCard>[0]> = {}) =>
  render(<WalletCard wallet={mockWallet} {...props} />);

describe('WalletCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders wallet balance', () => {
    renderCard();

    expect(screen.getByText('Passenger Wallet')).toBeInTheDocument();
    expect(screen.getByText(/₱1,000.00/)).toBeInTheDocument();
  });

  it('renders driver earnings label for driver wallet', () => {
    renderCard({ wallet: { ...mockWallet, wallet_type: 'driver' } });

    expect(screen.getByText('Driver Earnings')).toBeInTheDocument();
  });

  it('shows inactive status when wallet is inactive', () => {
    renderCard({ wallet: { ...mockWallet, is_active: false } });

    expect(screen.getByText(/inactive/i)).toBeInTheDocument();
  });

  it('calls onTopUp when Top Up button is clicked', () => {
    const onTopUp = vi.fn();
    renderCard({ onTopUp });

    fireEvent.click(screen.getByRole('button', { name: 'Top Up Wallet' }));

    expect(onTopUp).toHaveBeenCalledTimes(1);
  });

  it('calls onPayoutRequest when Request Payout button is clicked', () => {
    const onPayoutRequest = vi.fn();
    renderCard({
      wallet: { ...mockWallet, wallet_type: 'driver' },
      onPayoutRequest,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Request Payout' }));

    expect(onPayoutRequest).toHaveBeenCalledTimes(1);
  });

  it('does not render top-up button for driver wallet', () => {
    renderCard({ wallet: { ...mockWallet, wallet_type: 'driver' } });

    expect(screen.queryByRole('button', { name: 'Top Up Wallet' })).not.toBeInTheDocument();
  });

  it('does not render payout button for passenger wallet', () => {
    renderCard({ wallet: { ...mockWallet, wallet_type: 'passenger' } });

    expect(screen.queryByRole('button', { name: 'Request Payout' })).not.toBeInTheDocument();
  });
});
