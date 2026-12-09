// ReceiptCard Component Tests - Feature #6 Step 6.11

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ReceiptCard } from '../../components/common/ReceiptCard';
import type { Receipt } from '../../types';

const mockReceipt: Receipt = {
  id: 'receipt-123',
  payment: 'payment-456',
  receipt_number: 'RIDE-ABCD1234',
  receipt_type: 'ride_fare',
  payment_amount: '250.00',
  payment_type: 'ride_fare',
  user_name: 'Test User',
  issued_at: '2026-12-08T10:00:00Z',
  download_url: '',
};

const renderCard = (props: Partial<Parameters<typeof ReceiptCard>[0]> = {}) =>
  render(<ReceiptCard receipt={mockReceipt} {...props} />);

describe('ReceiptCard', () => {
  it('renders receipt details', () => {
    renderCard();

    expect(screen.getByText('Receipt')).toBeInTheDocument();
    expect(screen.getByText(/RIDE-ABCD1234/)).toBeInTheDocument();
    expect(screen.getByText(/₱250.00/)).toBeInTheDocument();
    // receipt_type appears in two places (subtitle and payment info)
    expect(screen.getAllByText(/ride fare/i).length).toBeGreaterThan(0);
  });

  it('renders issued date', () => {
    renderCard();

    expect(screen.getByText(/12\/8\/2026/)).toBeInTheDocument();
  });

  it('calls onDownload when Download Receipt button is clicked', () => {
    const onDownload = vi.fn();
    renderCard({ onDownload });

    fireEvent.click(screen.getByRole('button', { name: /Download Receipt/i }));

    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('disables download button when no onDownload handler provided', () => {
    renderCard();

    const button = screen.getByRole('button', { name: /Download Receipt/i });
    expect(button).toBeDisabled();
  });
});
