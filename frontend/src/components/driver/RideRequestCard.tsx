// Ride Request Card Component
// Step 3.15: Driver Ride Request UI
//
// Displays an incoming ride request to the driver with accept/decline buttons.
// Includes a 15-second countdown timeout for accepting the request.

import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Clock, Phone, User, AlertCircle, CheckCircle, X } from 'lucide-react';
import type { Ride } from '../../types';
import { rideApi } from '../../services/rideApi';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { ConfirmModal } from '../ui/Modal';
import { useToast } from '../../contexts/ToastContext';

interface RideRequestCardProps {
  ride: Ride;
  onAccepted?: (ride: Ride) => void;
  onDeclined?: (rideId: string) => void;
  className?: string;
}

const REQUEST_TIMEOUT_SECONDS = 15;

export const RideRequestCard: React.FC<RideRequestCardProps> = ({
  ride,
  onAccepted,
  onDeclined,
  className = '',
}) => {
  const { showToast } = useToast();
  const [countdown, setCountdown] = useState(REQUEST_TIMEOUT_SECONDS);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);
  const [timeoutReached, setTimeoutReached] = useState(false);

  // Countdown timer
  useEffect(() => {
    if (countdown > 0 && !timeoutReached) {
      const timer = setTimeout(() => {
        setCountdown(prev => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown, timeoutReached]);

  // Handle timeout
  useEffect(() => {
    if (countdown === 0 && !timeoutReached) {
      setTimeoutReached(true);
      showToast({
        type: 'warning',
        title: 'Ride request expired',
        message: `Request for ride #${ride.id} has timed out.`,
      });
      onDeclined?.(ride.id);
    }
  }, [countdown, timeoutReached, showToast, onDeclined, ride.id]);

  const handleAccept = async () => {
    if (timeoutReached || isAccepting) return;
    setIsAccepting(true);

    try {
      // Get driver's primary vehicle
      // The backend accept endpoint requires driver_id and vehicle_id
      // We'll use the ride's mode to find an appropriate vehicle
      // For now, the backend will use driver's primary vehicle if vehicle_id not provided
      const response = await rideApi.acceptRideRequest(ride.id, {
        driver_id: '', // Will be set by backend from request.user
        vehicle_id: '', // Will use primary vehicle if not provided
      });

      setTimeoutReached(true);
      onAccepted?.(response.ride);
      showToast({
        type: 'success',
        title: 'Ride Accepted',
        message: `You accepted ride #${ride.id}.`,
      });
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to accept ride';
      showToast({ type: 'error', title: 'Accept Failed', message: errorMessage });
    } finally {
      setIsAccepting(false);
    }
  };

  const handleDecline = async () => {
    setShowDeclineConfirm(false);
    setIsDeclining(true);

    try {
      await rideApi.declineRideRequest(ride.id);
      setTimeoutReached(true);
      onDeclined?.(ride.id);
      showToast({
        type: 'info',
        title: 'Ride Declined',
        message: `You declined ride #${ride.id}.`,
      });
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to decline ride';
      showToast({ type: 'error', title: 'Decline Failed', message: errorMessage });
    } finally {
      setIsDeclining(false);
    }
  };

  const passengerName = ride.passenger_name || 'Passenger';
  const fare = parseFloat(ride.fare_estimate || '0');
  const eta = ride.legs?.[0]?.eta_minutes || 0;

  return (
    <div className={`${className} animate-slideUp`}>
      {/* Decline Confirm Modal */}
      <ConfirmModal
        isOpen={showDeclineConfirm}
        onClose={() => setShowDeclineConfirm(false)}
        onConfirm={handleDecline}
        title="Decline Ride Request"
        message="Are you sure you want to decline this ride request? It will be offered to another driver."
        confirmText="Decline"
        cancelText="Keep Request"
        variant="danger"
      />

      <Card className="border-2 border-sakay-green bg-sakay-green/5 shadow-lg">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-900">New Ride Request</h3>
              <p className="text-sm text-gray-500">Ride #{ride.id} • {ride.mode.mode_name}</p>
            </div>
            <Badge variant="warning" size="lg">
              {countdown}s
            </Badge>
          </div>

          {/* Passenger Info */}
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-500">
              <User className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <p className="font-medium text-gray-900">{passengerName}</p>
              <p className="text-xs text-gray-500">Passenger</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Rating</p>
              <p className="font-bold text-gray-900">5.0</p>
            </div>
          </div>

          {/* Route */}
          <div className="space-y-3 mb-6">
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-green-500" />
              <MapPin className="w-4 h-4 text-green-600" />
              <div className="flex-1">
                <p className="text-xs font-medium text-gray-500 uppercase">Pickup</p>
                <p className="text-sm font-medium text-gray-900">{ride.pickup_location.formatted_address}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
              <div className="w-2 h-2 rounded-full bg-red-500" />
              <MapPin className="w-4 h-4 text-red-600" />
              <div className="flex-1">
                <p className="text-xs font-medium text-gray-500 uppercase">Dropoff</p>
                <p className="text-sm font-medium text-gray-900">{ride.dropoff_location.formatted_address}</p>
              </div>
            </div>
          </div>

          {/* Fare & ETA */}
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="flex-1">
              <p className="text-xs font-medium text-gray-500 uppercase">Estimated Fare</p>
              <p className="text-xl font-bold text-gray-900">₱{fare.toFixed(2)}</p>
            </div>
            <div className="flex-1">
              <p className="text-xs font-medium text-gray-500 uppercase">ETA</p>
              <p className="text-xl font-bold text-gray-900">{eta} min</p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              size="lg"
              onClick={() => setShowDeclineConfirm(true)}
              isLoading={isDeclining}
              disabled={timeoutReached || isDeclining}
              leftIcon={<X className="w-4 h-4" />}
              className="bg-red-50 text-red-600 border-red-200 hover:bg-red-100 focus:ring-red-200"
            >
              Decline
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={handleAccept}
              isLoading={isAccepting}
              disabled={timeoutReached || isAccepting}
              leftIcon={<CheckCircle className="w-4 h-4" />}
            >
              Accept
            </Button>
          </div>

          {/* Timeout Warning */}
          {countdown <= 5 && countdown > 0 && !timeoutReached && (
            <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
              <Clock className="w-4 h-4 text-orange-600 mr-2" />
              <span className="text-xs text-orange-700 font-medium">
                Request expires in {countdown} second{countdown !== 1 ? 's' : ''}
              </span>
            </div>
          )}

          {timeoutReached && (
            <div className="mt-4 p-3 bg-gray-100 border border-gray-200 rounded-lg">
              <AlertCircle className="w-4 h-4 text-gray-500 mr-2" />
              <span className="text-xs text-gray-600 font-medium">Request has expired</span>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

RideRequestCard.displayName = 'RideRequestCard';
