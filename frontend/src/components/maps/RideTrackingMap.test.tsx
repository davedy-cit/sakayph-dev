// RideTrackingMap Component Tests
// Step 4.11: Frontend Component Tests

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RideTrackingMap } from './RideTrackingMap';

const defaultProps = {
  rideId: '11111111-1111-1111-1111-111111111111',
  driverPosition: [14.5995, 120.9842] as [number, number],
  passengerPosition: [14.6000, 120.9900] as [number, number],
  dropoffPosition: [14.6200, 121.0100] as [number, number],
  routePolyline: [[14.6000, 120.9900], [14.6200, 121.0100]] as [number, number][],
  height: '400px',
};

describe('RideTrackingMap', () => {
  it('renders the Leaflet map container and live tracking indicator', () => {
    const { container } = render(<RideTrackingMap {...defaultProps} />);

    expect(container.querySelector('.leaflet-container')).toBeInTheDocument();
    expect(screen.getByText('Live tracking')).toBeInTheDocument();
  });

  it('renders driver, pickup, and dropoff markers when positions are provided', () => {
    const { container } = render(<RideTrackingMap {...defaultProps} />);

    expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(3);
  });

  it('renders without markers when no positions are provided', () => {
    const { container } = render(
      <RideTrackingMap
        rideId="ride-1"
        driverPosition={null}
        passengerPosition={null}
        dropoffPosition={null}
      />
    );

    expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(0);
    expect(container.querySelector('.leaflet-container')).toBeInTheDocument();
  });

  it('renders driver marker when driverPosition prop is provided', () => {
    const { container } = render(
      <RideTrackingMap
        rideId="ride-1"
        driverPosition={[14.6, 121.0]}
        passengerPosition={null}
        dropoffPosition={null}
      />
    );

    expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
  });
});
