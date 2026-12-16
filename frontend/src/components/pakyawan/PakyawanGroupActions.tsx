// Pakyawan Group Actions Component
// Action buttons: cancel group (owner), leave group, transfer ownership (owner)

import React from 'react';
import { Button } from '../ui/Button';
import type { PakyawanGroup } from '../../types';

interface PakyawanGroupActionsProps {
  group: PakyawanGroup;
  onLeave: () => void;
  onCancel: () => void;
  onTransferOwnership: (newOwnerId: string) => void;
  isLeaving: boolean;
  isCancelling: boolean;
  isTransferring: boolean;
  transferMembers: { id: string; name: string }[];
}

export const PakyawanGroupActions: React.FC<PakyawanGroupActionsProps> = ({
  group,
  onLeave,
  onCancel,
  onTransferOwnership,
  isLeaving,
  isCancelling,
  isTransferring,
  transferMembers,
}) => {
  const isOwner = group.is_owner === true;
  const hasOthersJoined = group.matched_seats > 1;

  return (
    <div className="space-y-3">
      {isOwner ? (
        <>
          <Button
            variant="danger"
            onClick={onCancel}
            disabled={isCancelling}
            className="w-full"
          >
            {isCancelling ? 'Cancelling...' : 'Cancel Group'}
          </Button>
          {hasOthersJoined ? (
            <Button
              variant="outline"
              onClick={onLeave}
              disabled={isLeaving}
              className="w-full"
            >
              {isLeaving ? 'Transferring...' : 'Leave Group & Transfer Ownership'}
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={onLeave}
              disabled={isLeaving}
              className="w-full"
            >
              {isLeaving ? 'Leaving...' : 'Leave Group (will cancel group)'}
            </Button>
          )}
        </>
      ) : (
        <Button
          variant="outline"
          onClick={onLeave}
          disabled={isLeaving}
          className="w-full"
        >
          {isLeaving ? 'Leaving...' : 'Leave Group'}
        </Button>
      )}

      {transferMembers.length > 0 && (
        <div className="p-4 bg-gray-50 rounded-lg border border-gray-100 space-y-2">
          <p className="text-xs text-gray-500 uppercase font-medium">
            Transfer ownership to
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {transferMembers.map((member) => (
              <Button
                key={member.id}
                variant="ghost"
                size="sm"
                onClick={() => onTransferOwnership(member.id)}
                disabled={isTransferring}
                className="w-full text-left"
              >
                {member.name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
