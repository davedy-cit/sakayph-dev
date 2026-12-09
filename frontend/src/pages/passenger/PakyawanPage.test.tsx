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
    createGroup: vi.fn(),
    joinGroup: vi.fn(),
  },
}));

const mockListGroups = vi.mocked(pakyawanApi.listGroups);
const mockCreateGroup = vi.mocked(pakyawanApi.createGroup);
const mockJoinGroup = vi.mocked(pakyawanApi.joinGroup);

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
});

describe('PakyawanPage', () => {
  it('renders page title', () => {
    renderPage();

    expect(screen.getByText('Pakyawan Share-Ride')).toBeInTheDocument();
  });

  it('renders create group form', () => {
    renderPage();

    expect(screen.getByPlaceholderText(/Enter ride ID/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/e\.g\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Group' })).toBeInTheDocument();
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

  it('creates a group when form is submitted', async () => {
    mockCreateGroup.mockResolvedValue({ ...mockGroup, id: 'group-789' });
    renderPage();

    await waitFor(() =>
      expect(screen.getByPlaceholderText(/Enter ride ID/i)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByPlaceholderText(/Enter ride ID/i), {
      target: { value: 'ride-456' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\./i), {
      target: { value: 'Manila → Quezon City' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Group' }));

    await waitFor(() => expect(mockCreateGroup).toHaveBeenCalledTimes(1));
    expect(mockCreateGroup).toHaveBeenCalledWith({
      ride_id: 'ride-456',
      direction: 'Manila → Quezon City',
      max_seats: 4,
    });
  });

  it('shows error message when create group fails', async () => {
    mockCreateGroup.mockRejectedValue(new Error('Failed to create group.'));
    renderPage();

    await waitFor(() =>
      expect(screen.getByPlaceholderText(/Enter ride ID/i)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByPlaceholderText(/Enter ride ID/i), {
      target: { value: 'ride-456' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\./i), {
      target: { value: 'Manila → Quezon City' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Group' }));

    await screen.findAllByText('Failed to create group.');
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
