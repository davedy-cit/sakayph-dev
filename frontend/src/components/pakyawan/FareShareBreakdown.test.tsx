// Fare Share Breakdown Component Tests
// Feature #5 Step 5.7: Pakyawan Fare Splitting UI Tests

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FareShareBreakdown } from './FareShareBreakdown';

describe('FareShareBreakdown', () => {
  it('renders total fare, passenger count, share per passenger, and payment status', () => {
    render(
      <FareShareBreakdown
        totalFare="240.00"
        passengerCount={4}
        sharePerPassenger="60.00"
        paidCount={2}
        unpaidCount={2}
      />
    );

    expect(screen.getByText(/₱240\.00/)).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText(/₱60\.00/)).toBeInTheDocument();
    expect(screen.getByText(/2 Paid/)).toBeInTheDocument();
    expect(screen.getByText(/2 Unpaid/)).toBeInTheDocument();
  });

  it('renders breakdown title and subtitle', () => {
    render(
      <FareShareBreakdown
        totalFare="100.00"
        passengerCount={2}
        sharePerPassenger="50.00"
        paidCount={2}
        unpaidCount={0}
      />
    );

    expect(screen.getByText('Fare Breakdown')).toBeInTheDocument();
    expect(screen.getByText('Shared ride fare split per passenger')).toBeInTheDocument();
  });

  it('shows All Paid badge when unpaid count is zero', () => {
    render(
      <FareShareBreakdown
        totalFare="100.00"
        passengerCount={2}
        sharePerPassenger="50.00"
        paidCount={2}
        unpaidCount={0}
      />
    );

    expect(screen.getByText('All Paid')).toBeInTheDocument();
  });

  it('does not show All Paid badge when there are unpaid shares', () => {
    render(
      <FareShareBreakdown
        totalFare="200.00"
        passengerCount={4}
        sharePerPassenger="50.00"
        paidCount={3}
        unpaidCount={1}
      />
    );

    expect(screen.queryByText('All Paid')).not.toBeInTheDocument();
    expect(screen.getByText(/1 Unpaid/)).toBeInTheDocument();
  });
});
