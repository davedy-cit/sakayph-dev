// Pakyawan Page Tests
// Feature #5 Step 5.6: Pakyawan Group Frontend UI Tests

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PakyawanPage } from './PakyawanPage';
import { ToastProvider } from '../../contexts/ToastContext';
import { MemoryRouter } from 'react-router-dom';
import { pakyawanApi } from '../../services/pakyawanApi';
import type { PakyawanGroup } from '../../types';

vi.mock('../../services/pakyawanApi', () => ({
  pakyawanApi: {
    listGroups: vi.fn(),
    joinGroup: vi.fn(),
    listFareShares: vi.fn(),
  },
}));

const mockListGroups = vi.mocked(pakyawanApi.listGroups);
const mockJoinGroup = vi.mocked(pakyawanApi.joinGroup);
const mockListFareShares = vi.mocked(pakyawanApi.listFareShares);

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
      <MemoryRouter>
        <PakyawanPage />
      </MemoryRouter>
    </ToastProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockListGroups.mockResolvedValue([mockGroup]);
  mockListFareShares.mockResolvedValue([]);
});

describe('PakyawanPage', () => {
  it('renders page title', () => {
    renderPage();

    expect(screen.getByText('Pakyawan Share-Ride')).toBeInTheDocument();
  });

  it('fetches groups on mount', () => {
    renderPage();

    expect(mockListGroups).toHaveBeenCalledTimes(1);
  });

  it('displays available groups', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByText('Manila → Quezon City')).toBeInTheDocument()
    );
  });

  it('calls join group when join button is clicked', async () => {
    mockJoinGroup.mockResolvedValue({
      message: 'Joined pakyawan group.',
      group: mockGroup,
      share_amount: '50.00',
    });
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Join Group' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Join Group' }));

    await waitFor(() => expect(mockJoinGroup).toHaveBeenCalledTimes(1));
    expect(mockJoinGroup).toHaveBeenCalledWith({
      group_id: 'group-123',
      ride_id: 'ride-456',
    });
  });
});
