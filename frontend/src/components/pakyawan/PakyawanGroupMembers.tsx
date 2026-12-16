// Pakyawan Group Members Component
// Displays group members with fare share and ownership status

import React from 'react';
import { Badge } from '../ui/Badge';
import { Card, CardContent, CardHeader } from '../ui/Card';
import type { PakyawanGroup } from '../../types';
import type { FareShare } from '../../types';

interface PakyawanGroupMembersProps {
  group: PakyawanGroup;
  fareShares: FareShare[];
}

export const PakyawanGroupMembers: React.FC<PakyawanGroupMembersProps> = ({
  group,
  fareShares,
}) => {
  const ownerId = group.owner?.id ?? null;

  return (
    <Card>
      <CardHeader
        title="Group Members"
        subtitle={`${fareShares.length} of ${group.max_seats} seats filled`}
        action={
          <Badge variant="info" size="sm">
            {group.group_status.charAt(0).toUpperCase() + group.group_status.slice(1)}
          </Badge>
        }
      />
      <CardContent>
        {fareShares.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500">No members yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {fareShares.map((share) => {
              const isOwner = share.passenger === ownerId;
              return (
                <div
                  key={share.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-xs font-medium text-gray-600">
                      {share.passenger_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {share.passenger_name}
                      </p>
                      {isOwner && (
                        <Badge variant="primary" size="sm">
                          Owner
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-900">
                      ₱{share.share_amount}
                    </p>
                    <Badge
                      variant={share.is_paid ? 'success' : 'warning'}
                      size="sm"
                    >
                      {share.is_paid ? 'Paid' : 'Unpaid'}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
