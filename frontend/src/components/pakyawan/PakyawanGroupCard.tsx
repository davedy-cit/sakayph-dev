// Pakyawan Group Card Component - Feature #5 Step 5.6
// Displays pakyawan group info with available seats and join button

import React from 'react';
import { Card, CardHeader, CardContent, CardFooter } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import type { PakyawanGroup } from '../../types';

export interface PakyawanGroupCardProps {
  group: PakyawanGroup;
  onJoin: (groupId: string, rideId: string) => void;
  onSelect?: (group: PakyawanGroup) => void;
  disabled?: boolean;
}

export const PakyawanGroupCard: React.FC<PakyawanGroupCardProps> = ({
  group,
  onJoin,
  onSelect,
  disabled = false,
}) => {
  const availableSeats = group.max_seats - group.matched_seats;
  const hasSeats = availableSeats > 0 && group.group_status === 'forming';
  const statusLabel = group.group_status
    .split('_')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');

  return (
    <Card hover={!disabled} onClick={() => onSelect && onSelect(group)}>
      <CardHeader
        title={group.direction}
        subtitle={`Pakyawan Group • ${availableSeats} seat${availableSeats !== 1 ? 's' : ''} available`}
        action={
          <Badge
            variant={
              group.group_status === 'forming'
                ? 'info'
                : group.group_status === 'matched'
                  ? 'success'
                  : group.group_status === 'ongoing'
                    ? 'warning'
                    : 'gray'
            }
            size="sm"
          >
            {statusLabel}
          </Badge>
        }
      />
      <CardContent>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-xs text-gray-500 uppercase font-medium">Max Seats</p>
            <p className="text-lg font-semibold">{group.max_seats}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase font-medium">Matched Seats</p>
            <p className="text-lg font-semibold">{group.matched_seats}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-600 mb-4">
          <span className="font-medium">Created:</span>
          <span>{new Date(group.created_at).toLocaleDateString()}</span>
        </div>
      </CardContent>
      <CardFooter>
        <Button
          onClick={(e) => {
            e.stopPropagation();
            onJoin(group.id, group.ride);
          }}
          disabled={disabled || !hasSeats}
          className="w-full"
        >
          {disabled ? 'Joining...' : hasSeats ? 'Join Group' : 'Group Full'}
        </Button>
      </CardFooter>
    </Card>
  );
};
