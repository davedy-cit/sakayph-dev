// Fare Estimate Component
// Step 3.13: Fare Estimate Component
//
// Displays fare breakdown for a ride estimate.
// Shows base fare, distance fare, booking fee, surge, and total.

import React from 'react';
import type { FareEstimateResponse } from '../../types';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';

interface FareEstimateProps {
  estimate: FareEstimateResponse | null;
  distance_km?: number;
  duration_min?: number;
  className?: string;
}

export const FareEstimate: React.FC<FareEstimateProps> = ({
  estimate,
  distance_km,
  duration_min,
  className = '',
}) => {
  if (!estimate) {
    return (
      <Card className={className}>
        <CardHeader title="Fare Estimate" subtitle="Select pickup and dropoff to see fare" />
        <CardContent>
          <div className="text-center py-8 text-gray-500 text-sm">
            Enter pickup and dropoff locations to estimate fare
          </div>
        </CardContent>
      </Card>
    );
  }

  const baseFare = parseFloat(estimate.base_fare);
  const distanceFare = parseFloat(estimate.distance_fare);
  const bookingFee = parseFloat(estimate.booking_fee);
  const surgeAmount = parseFloat(estimate.surge_amount);
  const totalFare = parseFloat(estimate.total_fare);

  return (
    <Card className={className}>
      <CardHeader title="Fare Estimate" subtitle={`₱${totalFare.toFixed(2)} total • ${estimate.mode_name}`} />
      <CardContent className="space-y-4">
        {/* Route Info */}
        {distance_km !== undefined && duration_min !== undefined && (
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Distance</span>
              <span className="font-medium text-gray-900 text-sm">{distance_km.toFixed(1)} km</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Duration</span>
              <span className="font-medium text-gray-900 text-sm">{duration_min} min</span>
            </div>
          </div>
        )}

        {/* Fare Breakdown */}
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Base Fare</span>
            <span className="font-medium text-gray-900">₱{baseFare.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Distance Fare</span>
            <span className="font-medium text-gray-900">₱{distanceFare.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Booking Fee</span>
            <span className="font-medium text-gray-900">₱{bookingFee.toFixed(2)}</span>
          </div>
          {surgeAmount > 0 && (
            <div className="flex justify-between text-sm text-orange-600">
              <span className="text-gray-600">Surge Pricing</span>
              <span className="font-medium">+₱{surgeAmount.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Total */}
        <div className="flex items-center justify-between pt-3 border-t border-gray-100">
          <span className="font-semibold text-gray-900">Total Fare</span>
          <span className="text-xl font-bold text-sakay-green">₱{totalFare.toFixed(2)}</span>
        </div>

        {/* Currency badge */}
        <div className="flex justify-end">
          <Badge variant="info" size="sm">{estimate.currency}</Badge>
        </div>
      </CardContent>
    </Card>
  );
};

FareEstimate.displayName = 'FareEstimate';
