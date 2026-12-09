// Fare Share List Component - Feature #5 Step 5.7
// Lists fare shares with passenger names, share amounts, and payment status

import React from 'react';
import type { FareShare } from '../../types';
import { Badge } from '../ui/Badge';

interface FareShareListProps {
  fareShares: FareShare[];
}

export const FareShareList: React.FC<FareShareListProps> = ({
  fareShares,
}) => {
  if (fareShares.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
          <span className="text-xl">💳</span>
        </div>
        <h3 className="text-lg font-medium text-gray-900">No fare shares yet</h3>
        <p className="text-gray-500 mt-1">
          Fare shares will appear here once passengers join a pakyawan group.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {fareShares.map((share) => (
        <div
          key={share.id}
          className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-sm font-medium">
              {share.passenger_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">{share.passenger_name}</p>
              <p className="text-xs text-gray-500">Share #{share.passenger_count}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-gray-900">₱{share.share_amount}</span>
            <Badge variant={share.is_paid ? 'success' : 'warning'} size="sm">
              {share.is_paid ? 'Paid' : 'Unpaid'}
            </Badge>
          </div>
        </div>
      ))}
    </div>
  );
};
