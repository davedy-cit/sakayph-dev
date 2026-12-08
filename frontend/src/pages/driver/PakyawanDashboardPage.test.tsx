// Pakyawan Dashboard Page Tests
// Feature #5 Step 5.6: Pakyawan Group Frontend UI Tests

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PakyawanDashboardPage } from './PakyawanDashboardPage';
import { ToastProvider } from '../../contexts/ToastContext';
import { pakyawanApi } from '../../services/pakyawanApi';
import type { PakyawanGroup } from '../../types';

vi.mock('../../services/pakyawanApi', () => ({
  pakyawanApi: {
    listGroups: vi.fn(),
    matchDriver: vi.fn(),
  },
}));

const mockListGroups = vi.mocked(pakyawanApi.listGroups);
const mockMatchDriver = vi.mocked(pakyawanApi.matchDriver);

const mockGroup: PakyawanGroup = {
  id: 'group-123',
  ride: 'ride-456',
  direction: 'Manila → Quezon City',
  max_seats: 4,
  matched_seats: 1,
  group_status: 'forming',
  group_status_display: 'Forming',
  created_at: '2026-12-08T10:00:00Z',
  updated_at: '2026-12-08T10:00:00Z',
};

const renderPage = () =>
  render(
    <ToastProvider>
      <PakyawanDashboardPage />
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockListGroups.mockResolvedValue([mockGroup]);
});

describe('PakyawanDashboardPage', () => {
  it('renders page title', () => {
    renderPage();

    expect(screen.getByText('Pakyawan Groups')).toBeInTheDocument();
  });

  it('fetches groups on mount', () => {
    renderPage();

    expect(mockListGroups).toHaveBeenCalledTimes(1);
  });

  it('shows empty state when no groups available', async () => {
    mockListGroups.mockResolvedValue([]);
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('No groups available')).toBeInTheDocument()
    );
  });

  it('displays available groups', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Manila → Quezon City')).toBeInTheDocument()
    );
  });

  it('calls match driver when join button is clicked', async () => {
    mockMatchDriver.mockResolvedValue({
      message: 'Driver matched to pakyawan group.',
      group: mockGroup,
    });
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Group' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Join Group' }));

    await waitFor(() => expect(mockMatchDriver).toHaveBeenCalledTimes(1));
    expect(mockMatchDriver).toHaveBeenCalledWith('group-123');
  });

  it('shows error when match driver fails', async () => {
    mockMatchDriver.mockRejectedValue(new Error('Failed to match driver.'));
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Group' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Join Group' }));

    await screen.findAllByText('Failed to match driver.');
  });
});
