// SOSButton Component Tests
// Step 4.11: Frontend Component Tests

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../../contexts/ToastContext';
import { SOSButton } from './SOSButton';

vi.mock('../../services/safetyApi', () => ({
  safetyApi: {
    triggerSOS: vi.fn(),
    resolveSOSAlert: vi.fn(),
    listTrustedContacts: vi.fn(),
  },
}));

import { safetyApi } from '../../services/safetyApi';

const mockTriggerSOS = vi.mocked(safetyApi.triggerSOS);
const mockResolveSOSAlert = vi.mocked(safetyApi.resolveSOSAlert);
const mockListTrustedContacts = vi.mocked(safetyApi.listTrustedContacts);

const alertId = '11111111-1111-1111-1111-111111111111';

beforeEach(() => {
  vi.clearAllMocks();
  mockTriggerSOS.mockResolvedValue({
    message: 'SOS alert triggered.',
    alert_id: alertId,
    status: 'active',
    created_at: new Date().toISOString(),
  });
  mockResolveSOSAlert.mockResolvedValue({
    message: 'SOS alert resolved.',
    alert_id: alertId,
    status: 'resolved',
  });
  mockListTrustedContacts.mockResolvedValue({ trusted_contacts: [] });
});

const renderButton = (props: Parameters<typeof SOSButton>[0] = {}) =>
  render(
    <ToastProvider>
      <SOSButton {...props} />
    </ToastProvider>
  );

describe('SOSButton', () => {
  it('renders the SOS emergency trigger button', () => {
    renderButton();

    expect(
      screen.getByRole('button', { name: 'SOS - Emergency' })
    ).toBeInTheDocument();
  });

  it('opens the confirmation dialog when the SOS button is clicked', () => {
    renderButton();

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));

    expect(
      screen.getByRole('dialog', { name: 'Trigger SOS Alert' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Yes, Trigger SOS' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Cancel' })
    ).toBeInTheDocument();
  });

  it('dismisses the dialog on Cancel without triggering SOS', () => {
    renderButton();

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mockTriggerSOS).not.toHaveBeenCalled();
  });

  it('triggers the SOS alert with ride ID and coordinates on confirm', async () => {
    renderButton({
      rideId: 'ride-1',
      latitude: 14.5995,
      longitude: 120.9842,
    });

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Trigger SOS' }));

    await waitFor(() => expect(mockTriggerSOS).toHaveBeenCalledTimes(1));
    expect(mockTriggerSOS).toHaveBeenCalledWith({
      latitude: 14.5995,
      longitude: 120.9842,
      ride_id: 'ride-1',
    });
  });

  it('shows the active SOS alert card after triggering', async () => {
    renderButton({
      rideId: 'ride-1',
      latitude: 14.5995,
      longitude: 120.9842,
    });

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Trigger SOS' }));

    await waitFor(() =>
      expect(screen.getByText('SOS Alert Active')).toBeInTheDocument()
    );
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText(alertId)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Resolve Alert' })
    ).toBeInTheDocument();
  });

  it('resolves the SOS alert when Resolve Alert is clicked', async () => {
    renderButton({
      rideId: 'ride-1',
      latitude: 14.5995,
      longitude: 120.9842,
    });

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Trigger SOS' }));
    await waitFor(() =>
      expect(screen.getByText('SOS Alert Active')).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Resolve Alert' }));

    await waitFor(() => expect(mockResolveSOSAlert).toHaveBeenCalledWith(alertId));
    await waitFor(() =>
      expect(screen.queryByText('SOS Alert Active')).toBeNull()
    );
  });

  it('uses browser geolocation when coordinates are not provided', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 14.6, longitude: 121.0 } } as Position)
    );
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      writable: true,
      configurable: true,
    });

    renderButton({ rideId: 'ride-1' });

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Trigger SOS' }));

    await waitFor(() => expect(mockTriggerSOS).toHaveBeenCalledTimes(1));
    expect(mockTriggerSOS).toHaveBeenCalledWith({
      latitude: 14.6,
      longitude: 121.0,
      ride_id: 'ride-1',
    });
  });

  it('shows an error toast when SOS trigger fails', async () => {
    mockTriggerSOS.mockRejectedValue(new Error('Network error'));

    renderButton({
      rideId: 'ride-1',
      latitude: 14.5995,
      longitude: 120.9842,
    });

    fireEvent.click(screen.getByRole('button', { name: 'SOS - Emergency' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Trigger SOS' }));

    await waitFor(() =>
      expect(screen.getByText('SOS Trigger Failed')).toBeInTheDocument()
    );
  });

  it('hides the trusted contacts list when showContacts is false', () => {
    renderButton({ showContacts: false });

    expect(screen.queryByText('Trusted Contacts')).toBeNull();
  });

  it('shows the trusted contacts empty state when showContacts is true', () => {
    renderButton({ showContacts: true });

    expect(
      screen.getByText('No trusted contacts added yet.')
    ).toBeInTheDocument();
  });
});
