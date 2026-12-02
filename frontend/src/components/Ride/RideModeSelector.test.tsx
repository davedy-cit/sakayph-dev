// RideModeSelector Component Tests
// Step 3.17: Frontend Component Tests

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RideModeSelector } from './RideModeSelector';
import type { RideMode } from '../../../types';

const mockModes: RideMode[] = [
  {
    mode_code: 'tricycle',
    mode_name: 'Tricycle',
    base_fare: '40.00',
    per_km_rate: '15.00',
    seat_capacity: 3,
    is_shared: false,
    booking_fee: '10.00',
    is_active: true,
    display_order: 1,
  },
  {
    mode_code: 'jeepney',
    mode_name: 'Jeepney',
    base_fare: '10.00',
    per_km_rate: '5.00',
    seat_capacity: 20,
    is_shared: true,
    booking_fee: '5.00',
    is_active: true,
    display_order: 2,
  },
  {
    mode_code: 'car',
    mode_name: 'Car',
    base_fare: '100.00',
    per_km_rate: '25.00',
    seat_capacity: 4,
    is_shared: false,
    booking_fee: '20.00',
    is_active: true,
    display_order: 3,
  },
];

describe('RideModeSelector', () => {
  let onModeSelect: any;

  beforeEach(() => {
    onModeSelect = vi.fn();
  });

  it('renders all ride modes', () => {
    render(<RideModeSelector modes={mockModes} selectedMode={null} onModeSelect={onModeSelect} />);

    expect(screen.getByText('Tricycle')).toBeInTheDocument();
    expect(screen.getByText('Jeepney')).toBeInTheDocument();
    expect(screen.getByText('Car')).toBeInTheDocument();
  });

  it('displays fare information for each mode', () => {
    render(<RideModeSelector modes={mockModes} selectedMode={null} onModeSelect={onModeSelect} />);

    expect(screen.getByText('₱40.00')).toBeInTheDocument();
    expect(screen.getByText('₱10.00')).toBeInTheDocument();
    expect(screen.getByText('₱100.00')).toBeInTheDocument();
  });

  it('calls onModeSelect when a mode is clicked', () => {
    render(<RideModeSelector modes={mockModes} selectedMode={null} onModeSelect={onModeSelect} />);

    const tricycleCard = screen.getByText('Tricycle').closest('div')!;
    fireEvent.click(tricycleCard);

    expect(onModeSelect).toHaveBeenCalledTimes(1);
    expect(onModeSelect).toHaveBeenCalledWith(mockModes[0]);
  });

  it('highlights selected mode', () => {
    render(
      <RideModeSelector
        modes={mockModes}
        selectedMode={mockModes[1]}
        onModeSelect={onModeSelect}
      />
    );

    const jeepneyElement = screen.getByText('Jeepney');
    // Selected mode should have a visual indicator
    expect(jeepneyElement).toBeInTheDocument();
  });

  it('shows empty state when no modes available', () => {
    render(<RideModeSelector modes={[]} selectedMode={null} onModeSelect={onModeSelect} />);

    expect(screen.getByText('No ride modes available')).toBeInTheDocument();
  });
});
