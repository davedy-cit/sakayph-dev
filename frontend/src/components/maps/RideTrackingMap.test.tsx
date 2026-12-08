// RideTrackingMap Component Tests
// Step 4.11: Frontend Component Tests

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RideTrackingMap } from './RideTrackingMap';

interface FakeWebSocket {
  send: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: Event) => void) | null;
  onerror: ((event: Event) => void) | null;
}

let fakeWS: FakeWebSocket;

beforeEach(() => {
  fakeWS = {
    send: vi.fn(),
    close: vi.fn(),
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
  };
  // jsdom does not implement WebSocket; stub it so the consumer effect can run
  vi.stubGlobal('WebSocket', vi.fn(() => fakeWS));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('connects to the ride WebSocket on mount', () => {
    render(<RideTrackingMap {...defaultProps} />);

    expect(WebSocket).toHaveBeenCalledTimes(1);
    expect(WebSocket).toHaveBeenCalledWith(
      expect.stringContaining(
        '/ws/ride/11111111-1111-1111-1111-111111111111/'
      )
    );
    expect(fakeWS.close).not.toHaveBeenCalled();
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

  it('updates driver position when a driver_location WebSocket message arrives', async () => {
    const { container } = render(
      <RideTrackingMap
        rideId="ride-1"
        driverPosition={null}
        passengerPosition={null}
        dropoffPosition={null}
      />
    );

    expect(container.querySelectorAll('.leaflet-marker')).toHaveLength(0);

    fakeWS.onmessage?.({
      data: JSON.stringify({ type: 'driver_location', lat: 14.6, lng: 121.0, bearing: 45 }),
    } as unknown as MessageEvent);

    await waitFor(() =>
      expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1)
    );
  });

  it('handles sos_triggered WebSocket messages without crashing', () => {
    render(<RideTrackingMap {...defaultProps} />);

    expect(() => {
      fakeWS.onmessage?.({
        data: JSON.stringify({
          type: 'sos_triggered',
          alert_id: 'alert-123',
          lat: 14.6,
          lng: 121.0,
        }),
      } as unknown as MessageEvent);
    }).not.toThrow();
  });

  it('closes the WebSocket on unmount', () => {
    const { unmount } = render(<RideTrackingMap {...defaultProps} />);

    unmount();

    expect(fakeWS.close).toHaveBeenCalledTimes(1);
  });
});
