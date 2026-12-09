// Fare Share List Component Tests
// Feature #5 Step 5.7: Pakyawan Fare Splitting UI Tests

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FareShareList } from './FareShareList';
import type { FareShare } from '../../types';

const mockFareShares: FareShare[] = [
  {
    id: 'share-1',
    passenger: 'user-1',
    passenger_name: 'Juan Dela Cruz',
    group: 'group-123',
    passenger_count: 1,
    share_amount: '60.00',
    is_paid: true,
    paid_at: '2026-12-09T10:00:00Z',
  },
  {
    id: 'share-2',
    passenger: 'user-2',
    passenger_name: 'Maria Santos',
    group: 'group-123',
    passenger_count: 2,
    share_amount: '60.00',
    is_paid: false,
    paid_at: null,
  },
  {
    id: 'share-3',
    passenger: 'user-3',
    passenger_name: 'Pedro Reyes',
    group: 'group-123',
    passenger_count: 3,
    share_amount: '60.00',
    is_paid: false,
    paid_at: null,
  },
];

describe('FareShareList', () => {
  it('shows empty state when no fare shares', () => {
    render(<FareShareList fareShares={[]} />);

    expect(screen.getByText('No fare shares yet')).toBeInTheDocument();
    expect(screen.getByText(/Fare shares will appear here/)).toBeInTheDocument();
  });

  it('renders list of fare shares with passenger names', () => {
    render(<FareShareList fareShares={mockFareShares} />);

    expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('Pedro Reyes')).toBeInTheDocument();
  });

  it('renders share amounts for each passenger', () => {
    render(<FareShareList fareShares={mockFareShares} />);

    expect(screen.getAllByText('₱60.00')).toHaveLength(3);
  });

  it('shows payment status badges for paid and unpaid shares', () => {
    render(<FareShareList fareShares={mockFareShares} />);

    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getAllByText('Unpaid')).toHaveLength(2);
  });

  it('shows share number for each passenger', () => {
    render(<FareShareList fareShares={mockFareShares} />);

    expect(screen.getByText('Share #1')).toBeInTheDocument();
    expect(screen.getByText('Share #2')).toBeInTheDocument();
    expect(screen.getByText('Share #3')).toBeInTheDocument();
  });
});
