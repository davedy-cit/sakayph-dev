// Pakyawan Group List Component - Feature #5 Step 5.6
// Lists available pakyawan groups that a passenger can join

import React from 'react';
import { PakyawanGroupCard } from './PakyawanGroupCard';
import type { PakyawanGroup } from '../../types';

interface PakyawanGroupListProps {
  groups: PakyawanGroup[];
  onJoin: (groupId: string, rideId: string) => void;
  onSelect?: (group: PakyawanGroup) => void;
  loading?: boolean;
  disabled?: boolean;
}

export const PakyawanGroupList: React.FC<PakyawanGroupListProps> = ({
  groups,
  onJoin,
  onSelect,
  loading = false,
  disabled = false,
}) => {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <span className="text-gray-500">Loading available groups...</span>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
          <span className="text-xl">🚗</span>
        </div>
        <h3 className="text-lg font-medium text-gray-900">No groups available</h3>
        <p className="text-gray-500 mt-1">
          There are no pakyawan groups currently forming. Create a new group to start sharing a ride.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <PakyawanGroupCard
          key={group.id}
          group={group}
          onJoin={onJoin}
          onSelect={onSelect}
          disabled={disabled}
        />
      ))}
    </div>
  );
};
