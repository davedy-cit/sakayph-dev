// Driver Ride Tracking Page
//
// Displays the driver's active ride with actions to:
// - Start the ride (after pickup)
// - End the ride (completion)
// - Cancel the ride
//
// Routes: /driver/rides/:rideId (protected, driver only)

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MapPin, Clock, Phone, User, AlertCircle, CheckCircle,
  X, Play, Flag, Car, Trash2
} from 'lucide-react';
import type { Ride, LatLng } from '../../types';
import { rideApi } from '../../services/rideApi';
import { mapsService, decodePolyline } from '../../services/maps';
import { Button } from '../../components/ui/Button';
import { AccreditationCTA } from '../../components/driver/AccreditationCTA';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { ConfirmModal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';
import { RideTrackingMap } from '../../components/maps/RideTrackingMap';
import { SOSButton } from '../../components/safety/SOSButton';

interface DriverRideTrackingPageProps {}

export const DriverRideTrackingPage: React.FC<DriverRideTrackingPageProps> = () => {
  const navigate = useNavigate();
  const { rideId } = useParams<{ rideId: string }>();
  const { showToast } = useToast();

  const [ride, setRide] = useState<Ride | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  // Map positions
  const [mapDriverPosition, setMapDriverPosition] = useState<LatLng | null>(null);
  const mapPassengerPosition = useMemo<LatLng | null>(() => {
    if (!ride?.pickup_location) return null;
    return [
      parseFloat(ride.pickup_location.latitude),
      parseFloat(ride.pickup_location.longitude),
    ];
  }, [ride]);
  const mapDropoffPosition = useMemo<LatLng | null>(() => {
    if (!ride?.dropoff_location) return null;
    return [
      parseFloat(ride.dropoff_location.latitude),
      parseFloat(ride.dropoff_location.longitude),
    ];
  }, [ride]);
  const [mapRoutePolyline, setMapRoutePolyline] = useState<LatLng[] | null>(null);

  // Calculate road-following route when pickup/dropoff are available
  useEffect(() => {
    let cancelled = false;
    const fetchRoute = async () => {
      if (!mapPassengerPosition || !mapDropoffPosition) {
        setMapRoutePolyline(null);
        return;
      }
      try {
        const route = await mapsService.calculateRoute(
          mapPassengerPosition,
          mapDropoffPosition,
          'driving'
        );
        if (!cancelled && route.polyline) {
          setMapRoutePolyline(decodePolyline(route.polyline));
        } else if (!cancelled) {
          setMapRoutePolyline([mapPassengerPosition, mapDropoffPosition]);
        }
      } catch (error) {
        if (!cancelled) {
          setMapRoutePolyline([mapPassengerPosition, mapDropoffPosition]);
        }
      }
    };
    fetchRoute();
    return () => { cancelled = true; };
  }, [mapPassengerPosition, mapDropoffPosition]);

  // Load ride details
  const loadRide = useCallback(async () => {
    if (!rideId) return;
    try {
      const response = await rideApi.getRideRequest(rideId);
      setRide(response.request);
    } catch (error: any) {
      // Fall back to listActiveRides
      try {
        const response = await rideApi.listActiveRides();
        const active = response.rides.find(r => r.id === rideId);
        setRide(active ?? null);
      } catch (err) {
        showToast({ type: 'error', title: 'Failed to load ride' });
      }
    } finally {
      setIsLoading(false);
    }
  }, [rideId, showToast]);

  useEffect(() => {
    loadRide();

    // WebSocket connection for real-time ride status updates
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const token = localStorage.getItem('access_token');
    const wsUrl = token
      ? `${protocol}//${host}/ws/ride/${rideId}/?token=${token}`
      : `${protocol}//${host}/ws/ride/${rideId}/`;
    const ws = new WebSocket(wsUrl);
    let isMounted = true;

    ws.onopen = () => {
      console.log(`[DriverRideTrackingPage] WebSocket connected: ride ${rideId}`);
    };

    ws.onmessage = (event) => {
      if (!isMounted) return;
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'status_changed') {
          console.log(`[DriverRideTrackingPage] Status changed: ${data.status}, reloading ride`);
          loadRide();
        }

        if (data.type === 'driver_location') {
          setMapDriverPosition([parseFloat(data.lat), parseFloat(data.lng)]);
        }

        if (data.type === 'sos_triggered') {
          console.warn(`[DriverRideTrackingPage] SOS alert received: ${data.alert_id}`);
        }
      } catch (err) {
        console.error('[DriverRideTrackingPage] Failed to parse WebSocket message:', err);
      }
    };

    ws.onclose = () => {
      console.log(`[DriverRideTrackingPage] WebSocket disconnected: ride ${rideId}`);
    };

    ws.onerror = (err) => {
      console.error('[DriverRideTrackingPage] WebSocket error:', err);
    };

    return () => {
      isMounted = false;
      ws.close();
    };
  }, [loadRide, rideId]);

  // Poll for status updates as fallback when WebSocket is unavailable
  // Only re-renders when status actually changes to avoid defeating animations (e.g. driver marker)
  useEffect(() => {
    if (!ride || ride.status === 'completed' || ride.status === 'cancelled') return;

    const interval = setInterval(async () => {
      try {
        const response = await rideApi.getRideRequest(rideId);
        if (response.request.status !== ride.status) {
          setRide(response.request);
        }
      } catch {
        // Silently fail on polling errors to avoid noisy toasts
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [ride, rideId]);

  const handleStartRide = async () => {
    if (!rideId) return;
    setIsStarting(true);
    try {
      await rideApi.startRide(rideId);
      showToast({ type: 'success', title: 'Ride Started', message: 'Trip is now ongoing.' });
      await loadRide();
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to start ride';
      showToast({ type: 'error', title: 'Start Failed', message: errorMessage });
    } finally {
      setIsStarting(false);
    }
  };

  const handleEndRide = async () => {
    if (!rideId) return;
    setIsEnding(true);
    try {
      await rideApi.endRide(rideId);
      showToast({ type: 'success', title: 'Ride Completed', message: 'Trip completed successfully.' });
      await loadRide();
      // Navigate back to dashboard so the welcome card reloads the driver
      // profile with updated rating and total_trips after ride completion.
      navigate('/driver/dashboard');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to end ride';
      showToast({ type: 'error', title: 'End Failed', message: errorMessage });
    } finally {
      setIsEnding(false);
    }
  };

  const handleCancelRide = async () => {
    if (!rideId) return;
    setIsCancelling(true);
    try {
      await rideApi.cancelDriverRide(rideId, { reason: 'driver_cancelled', notes: '' });
      showToast({ type: 'info', title: 'Ride Cancelled', message: 'Ride has been cancelled.' });
      navigate('/driver/dashboard');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to cancel ride';
      showToast({ type: 'error', title: 'Cancel Failed', message: errorMessage });
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading ride...</p>
        </div>
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900">Ride Not Found</h2>
          <p className="text-gray-500">The ride you're looking for could not be found.</p>
          <Button onClick={() => navigate('/driver/dashboard')} className="mt-4">
            Back to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const isMatched = ride.status === 'matched';
  const isOngoing = ride.status === 'ongoing';
  const isCompleted = ride.status === 'completed';
  const passengerName = ride.passenger_name || 'Passenger';
  const fare = parseFloat(ride.fare_estimate || '0');
  const eta = ride.legs?.[0]?.eta_minutes || 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<Car className="w-4 h-4" />}>
                Back to Dashboard
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <span className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${isOngoing ? 'bg-orange-100 text-orange-800' : 'bg-green-100 text-green-800'}`}>
                <span className={`w-2 h-2 rounded-full ${isOngoing ? 'bg-orange-500' : 'bg-green-500'}`} />
                {isMatched ? 'Matched' : isOngoing ? 'Ongoing' : ride.status}
              </span>
              <AccreditationCTA className="ml-2" />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Live Tracking Map */}
        {ride && (
          <Card className="mb-8">
            <CardHeader title="Live Tracking" />
            <CardContent>
              <RideTrackingMap
                rideId={ride.id}
                driverPosition={mapDriverPosition}
                passengerPosition={mapPassengerPosition}
                dropoffPosition={mapDropoffPosition}
                routePolyline={mapRoutePolyline}
                height="400px"
                rideStatus={ride.status}
                etaMinutes={eta}
              />
            </CardContent>
          </Card>
        )}

        <div className="lg:grid lg:grid-cols-2 lg:gap-8">
          {/* Ride Details */}
          <div className="lg:col-span-1 space-y-6">
            <Card>
              <CardHeader title="Ride Details" />
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">Ride #{ride.id}</h3>
                    <p className="text-sm text-gray-500">{ride.mode.mode_name}</p>
                  </div>
                  <Badge
                    variant={isMatched ? 'warning' : isOngoing ? 'primary' : 'secondary'}
                    size="sm"
                  >
                    {ride.status.replace('_', ' ')}
                  </Badge>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <MapPin className="w-5 h-5 text-green-600" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">Pickup</p>
                      <p className="text-sm text-gray-500">{ride.pickup_location.formatted_address}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <MapPin className="w-5 h-5 text-red-500" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">Dropoff</p>
                      <p className="text-sm text-gray-500">{ride.dropoff_location.formatted_address}</p>
                    </div>
                  </div>
                </div>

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

                <div className="flex items-center gap-4 mb-6">
                  <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-500">
                    <User className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{passengerName}</p>
                    <p className="text-sm text-gray-500">Passenger</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Actions */}
          <div className="lg:col-span-1 space-y-6">
            {isMatched && (
              <Card>
                <CardHeader title="Start Ride" />
                <CardContent>
                  <p className="text-sm text-gray-500 mb-4">
                    The passenger is waiting at the pickup location. Tap Start when you've picked them up.
                  </p>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={handleStartRide}
                    isLoading={isStarting}
                    leftIcon={<Play className="w-4 h-4" />}
                  >
                    Start Ride
                  </Button>
                </CardContent>
              </Card>
            )}

            {isOngoing && (
              <Card>
                <CardHeader title="End Ride" />
                <CardContent>
                  <p className="text-sm text-gray-500 mb-4">
                    The trip is ongoing. Tap End when you've dropped off the passenger.
                  </p>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={handleEndRide}
                    isLoading={isEnding}
                    leftIcon={<Flag className="w-4 h-4" />}
                  >
                    End Ride
                  </Button>
                </CardContent>
              </Card>
            )}

            {(isMatched || isOngoing) && (
              <Card>
                <CardHeader title="Cancel Ride" />
                <CardContent>
                  <p className="text-sm text-gray-500 mb-4">
                    Cancel this ride if you cannot complete it.
                  </p>
                  <Button
                    variant="outline"
                    size="lg"
                    fullWidth
                    onClick={() => setShowCancelConfirm(true)}
                    isLoading={isCancelling}
                    leftIcon={<Trash2 className="w-4 h-4" />}
                    className="bg-red-50 text-red-600 border-red-200 hover:bg-red-100 focus:ring-red-200"
                  >
                    Cancel Ride
                  </Button>
                </CardContent>
              </Card>
            )}

            {isCompleted && (
              <Card>
                <CardHeader title="Trip Completed" />
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Passenger</p>
                      <p className="text-lg font-bold text-gray-900">{passengerName}</p>
                    </div>
                    <Badge variant="success" size="sm">
                      Completed
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-100">
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase">Final Fare</p>
                      <p className="text-xl font-bold text-gray-900">₱{fare.toFixed(2)}</p>
                    </div>
                  </div>
                  <p className="text-sm text-gray-500">
                    The passenger will process payment. View your earnings and receipts on the{' '}
                    <span className="font-medium text-sakay-green">Earnings & Payouts</span> page once payment is confirmed.
                  </p>
                </CardContent>
                <CardFooter>
                  <div className="flex gap-3">
                    <Button
                      variant="outline"
                      size="lg"
                      flex={1}
                      onClick={() => navigate('/driver/dashboard')}
                    >
                      Back to Dashboard
                    </Button>
                    <Button
                      variant="primary"
                      size="lg"
                      flex={1}
                      onClick={() => navigate('/driver/earnings')}
                    >
                      View Earnings
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            )}

            {/* SOS Bantay Emergency Button */}
            <Card>
              <CardHeader title="Emergency SOS" />
              <CardContent>
                <p className="text-sm text-gray-500 mb-4">
                  Trigger an emergency alert if you need immediate assistance.
                </p>
                <SOSButton rideId={rideId} showContacts={false} />
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Cancel Confirm Modal */}
      <ConfirmModal
        isOpen={showCancelConfirm}
        onClose={() => setShowCancelConfirm(false)}
        onConfirm={handleCancelRide}
        title="Cancel Ride"
        message="Are you sure you want to cancel this ride? The passenger will be notified."
        confirmText="Cancel"
        cancelText="Keep Ride"
        variant="danger"
      />
    </div>
);
};

export default DriverRideTrackingPage;
