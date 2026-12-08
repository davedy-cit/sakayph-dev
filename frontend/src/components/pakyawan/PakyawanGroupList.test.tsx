// PakyawanGroupList Component Tests
// Feature #5 Step 5.6: Pakyawan Group Frontend UI Tests

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PakyawanGroupList } from './PakyawanGroupList';
import type { PakyawanGroup } from '../../types';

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

const renderList = (props: {
  groups?: PakyawanGroup[];
  onJoin?: (groupId: string, rideId: string) => void;
  loading?: boolean;
  disabled?: boolean;
} = {}) =>
  render(
    <PakyawanGroupList
      groups={props.groups ?? []}
      onJoin={props.onJoin ?? vi.fn()}
      loading={props.loading ?? false}
      disabled={props.disabled ?? false}
    />
  );

describe('PakyawanGroupList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state when loading is true', () => {
    renderList({ loading: true });

    expect(screen.getByText('Loading available groups...')).toBeInTheDocument();
  });

  it('shows empty state when no groups available', () => {
    renderList({ groups: [] });

    expect(screen.getByText('No groups available')).toBeInTheDocument();
  });

  it('renders group cards for each group', () => {
    renderList({ groups: [mockGroup] });

    expect(screen.getByText('Manila → Quezon City')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('passes disabled prop to group cards', () => {
    renderList({ groups: [mockGroup], disabled: true });

    const button = screen.getByRole('button', { name: 'Joining...' });
    expect(button).toBeDisabled();
  });

  it('calls onJoin when join button is clicked', () => {
    const onJoin = vi.fn();
    renderList({ groups: [mockGroup], onJoin });

    fireEvent.click(screen.getByRole('button', { name: 'Join Group' }));

    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onJoin).toHaveBeenCalledWith('group-123', 'ride-456');
  });
});
