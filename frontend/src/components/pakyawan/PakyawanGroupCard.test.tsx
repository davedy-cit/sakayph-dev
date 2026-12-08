// PakyawanGroupCard Component Tests
// Feature #5 Step 5.6: Pakyawan Group Frontend UI Tests

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PakyawanGroupCard, type PakyawanGroupCardProps } from './PakyawanGroupCard';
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

const renderCard = (props?: Partial<PakyawanGroupCardProps>) =>
  render(<PakyawanGroupCard group={mockGroup} onJoin={vi.fn()} {...props} />);

describe('PakyawanGroupCard', () => {
  it('renders group direction and available seats', () => {
    renderCard();

    expect(screen.getByText('Manila → Quezon City')).toBeInTheDocument();
    expect(screen.getByText(/3 seats available/)).toBeInTheDocument();
  });

  it('renders max seats and matched seats', () => {
    renderCard();

    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('renders group status badge', () => {
    renderCard();

    expect(screen.getByText('Forming')).toBeInTheDocument();
  });

  it('renders join group button when seats available', () => {
    renderCard();

    expect(screen.getByRole('button', { name: 'Join Group' })).toBeInTheDocument();
  });

  it('calls onJoin when join button is clicked', () => {
    const onJoin = vi.fn();
    renderCard({ onJoin });

    fireEvent.click(screen.getByRole('button', { name: 'Join Group' }));

    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onJoin).toHaveBeenCalledWith('group-123', 'ride-456');
  });

  it('disables join button when group is full', () => {
    const fullGroup: PakyawanGroup = { ...mockGroup, matched_seats: 4, max_seats: 4 };
    renderCard({ group: fullGroup });

    const button = screen.getByRole('button', { name: 'Group Full' });
    expect(button).toBeDisabled();
  });

  it('disables join button when group is not forming', () => {
    const matchedGroup: PakyawanGroup = { ...mockGroup, group_status: 'matched' };
    renderCard({ group: matchedGroup });

    const button = screen.getByRole('button', { name: 'Group Full' });
    expect(button).toBeDisabled();
  });

  it('shows disabled state when disabled prop is true', () => {
    renderCard({ disabled: true });

    const button = screen.getByRole('button', { name: 'Joining...' });
    expect(button).toBeDisabled();
  });

  it('shows disabled state when disabled and seats available', () => {
    renderCard({ disabled: true });

    // When disabled, button shows "Joining..." regardless of seat availability
    const button = screen.getByRole('button', { name: 'Joining...' });
    expect(button).toBeDisabled();
  });
});
