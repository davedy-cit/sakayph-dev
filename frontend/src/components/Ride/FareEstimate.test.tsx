// FareEstimate Component Tests
// Step 3.17: Frontend Component Tests

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FareEstimate } from './FareEstimate';
import type { FareEstimateResponse } from '../../../types';

const mockEstimate: FareEstimateResponse = {
  distance_km: 5.5,
  duration_min: 15,
  base_fare: '40.00',
  distance_fare: '82.50',
  booking_fee: '10.00',
  surge_multiplier: '1.0',
  surge_amount: '0.00',
  total_fare: '132.50',
  currency: 'PHP',
  mode_code: 'tricycle',
  mode_name: 'Tricycle',
};

describe('FareEstimate', () => {
  it('renders fare breakdown', () => {
    render(<FareEstimate estimate={mockEstimate} />);

    expect(screen.getByText('Fare Estimate')).toBeInTheDocument();
    expect(screen.getByText('₱132.50')).toBeInTheDocument();
    expect(screen.getByText(/Tricycle/)).toBeInTheDocument();
  });

  it('displays individual fare components', () => {
    render(<FareEstimate estimate={mockEstimate} />);

    expect(screen.getByText('Base Fare')).toBeInTheDocument();
    expect(screen.getByText('Distance Fare')).toBeInTheDocument();
    expect(screen.getByText('Booking Fee')).toBeInTheDocument();
    expect(screen.getByText('₱40.00')).toBeInTheDocument();
    expect(screen.getByText('₱82.50')).toBeInTheDocument();
    expect(screen.getByText('₱10.00')).toBeInTheDocument();
  });

  it('displays route info when provided', () => {
    render(
      <FareEstimate
        estimate={mockEstimate}
        distance_km={5.5}
        duration_min={15}
      />
    );

    expect(screen.getByText('5.5 km')).toBeInTheDocument();
    expect(screen.getByText('15 min')).toBeInTheDocument();
  });

  it('shows surge pricing when applicable', () => {
    const surgeEstimate: FareEstimateResponse = {
      ...mockEstimate,
      surge_multiplier: '1.5',
      surge_amount: '66.25',
      total_fare: '198.75',
    };
    render(<FareEstimate estimate={surgeEstimate} />);

    expect(screen.getByText('Surge Pricing')).toBeInTheDocument();
  });

  it('shows empty state when no estimate provided', () => {
    render(<FareEstimate estimate={null} />);

    expect(screen.getByText('Enter pickup and dropoff locations to estimate fare')).toBeInTheDocument();
  });
});
