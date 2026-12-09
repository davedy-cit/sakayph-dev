// Fare Share Breakdown Component - Feature #5 Step 5.7
// Displays pakyawan fare split summary: total fare, passenger count, per-passenger share, payment status

import React from 'react';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';

interface FareShareBreakdownProps {
  totalFare: string;
  passengerCount: number;
  sharePerPassenger: string;
  paidCount: number;
  unpaidCount: number;
}

export const FareShareBreakdown: React.FC<FareShareBreakdownProps> = ({
  totalFare,
  passengerCount,
  sharePerPassenger,
  paidCount,
  unpaidCount,
}) => {
  const allPaid = unpaidCount === 0;
  const hasUnpaid = unpaidCount > 0;

  return (
    <Card>
      <CardHeader title="Fare Breakdown" subtitle="Shared ride fare split per passenger" />
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-500 uppercase font-medium">Total Fare</p>
            <p className="text-xl font-semibold text-gray-900">₱{totalFare}</p>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-500 uppercase font-medium">Passengers</p>
            <p className="text-xl font-semibold text-gray-900">{passengerCount}</p>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-500 uppercase font-medium">Share Each</p>
            <p className="text-xl font-semibold text-gray-900">₱{sharePerPassenger}</p>
          </div>
          <div className="p-4 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-500 uppercase font-medium">Payment Status</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-green-600 font-medium">
                ✓ {paidCount} Paid
              </span>
              {hasUnpaid && (
                <span className="text-xs text-yellow-600 font-medium">
                  • {unpaidCount} Unpaid
                </span>
              )}
            </div>
            {allPaid && (
              <Badge variant="success" size="sm" className="mt-2">
                All Paid
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
