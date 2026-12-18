// Passenger Ride Tracking Page
//
// Displays the passenger's ride with actions to:
// - Cancel the ride
// - Rate the ride (after completion)
//
// Routes: /passenger/rides/:rideId (protected, passenger only)

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  MapPin, Clock, Phone, User, AlertCircle, CheckCircle,
  X, Car, Star
} from 'lucide-react';
import type { Ride, LatLng } from '../../types';
import { rideApi } from '../../services/rideApi';
import { mapsService, decodePolyline } from '../../services/maps';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { ConfirmModal, Modal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';
import { RideTrackingMap } from '../../components/maps/RideTrackingMap';
import { SOSButton } from '../../components/safety/SOSButton';

interface PassengerRideTrackingPageProps {}

export const PassengerRideTrackingPage: React.FC<PassengerRideTrackingPageProps> = () => {
  const navigate = useNavigate();
  const { rideId } = useParams<{ rideId: string }>();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [ride, setRide] = useState<Ride | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isRating, setIsRating] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [showDriverCancelModal, setShowDriverCancelModal] = useState(false);
  const [rating, setRating] = useState(0);

  // When arriving here after a successful payment, show rating instead of redirecting to payment
  const fromPayment = searchParams.get('from') === 'payment';

  // Map positions
  const [mapDriverPosition, setMapDriverPosition] = useState<LatLng | null>(null);
  const mapPassengerPosition = useMemo<LatLng | null>(() => {
    if (!ride?.pickup_location) return null;
    return [parseFloat(ride.pickup_location.latitude), parseFloat(ride.pickup_location.longitude)];
  }, [ride]);
  const mapDropoffPosition = useMemo<LatLng | null>(() => {
    if (!ride?.dropoff_location) return null;
    return [parseFloat(ride.dropoff_location.latitude), parseFloat(ride.dropoff_location.longitude)];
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
      const response = await rideApi.getRide(rideId);
      setRide(response.ride);

      // Check if ride was cancelled by the driver
      const rideData = response.ride;
      if (
        rideData.status === 'cancelled' &&
        rideData.cancelled_by_name
      ) {
        setShowDriverCancelModal(true);
      }
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to load ride' });
    } finally {
      setIsLoading(false);
    }
  }, [rideId, showToast]);

  useEffect(() => {
    loadRide();

    // WebSocket connection for real-time ride status updates
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = localStorage.getItem('access_token');
    // Connect directly to the backend on port 8000 in development to bypass the
    // Vite dev-server WebSocket proxy, which can be unreliable for WS upgrades.
    // In production both frontend and backend share the same origin, so use
    // window.location.host (relative resolution) so the URL works on any domain.
    const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const wsHost = isDev ? 'localhost:8000' : window.location.host;
    const wsUrl = token
      ? `${protocol}//${wsHost}/ws/ride/${rideId}/?token=${token}`
      : `${protocol}//${wsHost}/ws/ride/${rideId}/`;
    let ws: WebSocket | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 10;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log(`[PassengerRideTrackingPage] WebSocket connected: ride ${rideId}`);
        reconnectAttempts = 0;
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'status_changed') {
            console.log(`[PassengerRideTrackingPage] Status changed: ${data.status}, reloading ride`);
            loadRide();
            // When the driver ends the trip, redirect the passenger to the payment page
            if (data.status === 'completed' && !fromPayment) {
              navigate(`/passenger/payment/${rideId}`);
            }
          }

          if (data.type === 'driver_location') {
            setMapDriverPosition([parseFloat(data.lat), parseFloat(data.lng)]);
          }

          if (data.type === 'sos_triggered') {
            console.warn(`[PassengerRideTrackingPage] SOS alert received: ${data.alert_id}`);
            showToast({ type: 'error', title: 'Emergency Alert', message: 'The driver has triggered an SOS alert.' });
          }
        } catch (err) {
          console.error('[PassengerRideTrackingPage] Failed to parse WebSocket message:', err);
        }
      };

      ws.onclose = () => {
        console.log(`[PassengerRideTrackingPage] WebSocket disconnected: ride ${rideId}`);
        if (isMounted && reconnectAttempts < maxReconnectAttempts) {
          reconnectAttempts++;
          const delay = Math.min(1000 * 2 ** (reconnectAttempts - 1), 30000);
          console.log(`[PassengerRideTrackingPage] Reconnecting in ${delay}ms (attempt ${reconnectAttempts}/${maxReconnectAttempts})`);
          if (reconnectTimeout) clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connect, delay);
        }
      };

      ws.onerror = (err) => {
        console.error('[PassengerRideTrackingPage] WebSocket error:', err);
        if (isMounted && reconnectAttempts < maxReconnectAttempts) {
          reconnectAttempts++;
          const delay = Math.min(1000 * 2 ** (reconnectAttempts - 1), 30000);
          console.log(`[PassengerRideTrackingPage] Reconnecting after error in ${delay}ms (attempt ${reconnectAttempts}/${maxReconnectAttempts})`);
          if (reconnectTimeout) clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, [loadRide, rideId, showToast, fromPayment]);

  // Poll for status updates as fallback when WebSocket is unavailable
  // Only re-renders when status actually changes to avoid defeating animations (e.g. driver marker)
  useEffect(() => {
    if (!ride || ride.status === 'completed' || ride.status === 'cancelled') return;

    const interval = setInterval(async () => {
      try {
        const response = await rideApi.getRide(rideId);
        if (response.ride.status !== ride.status) {
          setRide(response.ride);
        }
      } catch {
        // Silently fail on polling errors to avoid noisy toasts
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [ride, rideId]);

  // Redirect to payment when the ride is already completed (e.g. page refresh after trip end)
  useEffect(() => {
    if (ride && ride.status === 'completed' && !fromPayment) {
      navigate(`/passenger/payment/${ride.id}`);
    }
  }, [ride, navigate, fromPayment]);

  const handleCancelRide = async () => {
    if (!rideId) return;
    setIsCancelling(true);
    try {
      await rideApi.cancelRide(rideId, { reason: 'changed_mind', notes: '' });
      showToast({ type: 'info', title: 'Ride Cancelled', message: 'Your ride has been cancelled.' });
      navigate('/passenger/book');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to cancel ride';
      showToast({ type: 'error', title: 'Cancel Failed', message: errorMessage });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDriverCancelModalClose = () => {
    setShowDriverCancelModal(false);
    navigate('/passenger/book');
  };

  const handleSubmitRating = async () => {
    if (!rideId || rating === 0) return;
    setIsRating(true);
    try {
      await rideApi.rateRide(rideId, { rating, comment: '' });
      showToast({ type: 'success', title: 'Ride Rated', message: 'Thank you for your feedback!' });
      navigate('/passenger/book');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message || 'Failed to rate ride';
      showToast({ type: 'error', title: 'Rating Failed', message: errorMessage });
    } finally {
      setIsRating(false);
      setShowRatingModal(false);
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

  if (!ride || !ride.status) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900">Ride Not Found</h2>
          <p className="text-gray-500">The ride you're looking for could not be found.</p>
          <Button onClick={() => navigate('/passenger/book')} className="mt-4">
            Book a Ride
          </Button>
        </div>
      </div>
    );
  }

  const isCompleted = ride.status === 'completed' && fromPayment;
  const passengerName = ride.passenger_name || 'Passenger';
  const driverName = ride.driver_name || 'Driver';
  const driverPhone = ride.driver_phone || '';
  const fare = parseFloat(ride.fare_estimate || '0');
  const eta = ride.legs?.[0]?.eta_minutes || 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/passenger/book')} leftIcon={<Car className="w-4 h-4" />}>
                Back to Booking
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <span className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${isCompleted ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                <span className={`w-2 h-2 rounded-full ${isCompleted ? 'bg-green-500' : 'bg-gray-400'}`} />
                {ride.status.replace('_', ' ')}
              </span>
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
                    variant={isCompleted ? 'success' : 'info'}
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
                    <p className="text-xs font-medium text-gray-500 uppercase">Fare</p>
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
                    <p className="font-medium text-gray-900">{driverName}</p>
                    <p className="text-sm text-gray-500">
                      {driverPhone ? `Driver • ${driverPhone}` : 'Driver'}
                    </p>
                    {[
                      'matched',
                      'driver_en_route',
                      'ongoing',
                    ].includes(ride.status) && (
                      <p className="text-xs text-green-600 font-medium mt-1">
                        Driver accepted this ride
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Actions */}
          <div className="lg:col-span-1 space-y-6">
            {!isCompleted && (
              <Card>
                <CardHeader title="Cancel Ride" />
                <CardContent>
                  <p className="text-sm text-gray-500 mb-4">
                    Cancel this ride if you no longer need it.
                  </p>
                  <Button
                    variant="outline"
                    size="lg"
                    fullWidth
                    onClick={() => setShowCancelConfirm(true)}
                    isLoading={isCancelling}
                    leftIcon={<X className="w-4 h-4" />}
                    className="bg-red-50 text-red-600 border-red-200 hover:bg-red-100 focus:ring-red-200"
                  >
                    Cancel Ride
                  </Button>
                </CardContent>
              </Card>
            )}

            {isCompleted && (
              <Card>
                <CardHeader title="Rate Your Ride" />
                <CardContent>
                  <p className="text-sm text-gray-500 mb-4">
                    How was your ride with {driverName}?
                  </p>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Button
                        key={star}
                        variant="outline"
                        size="sm"
                        onClick={() => setRating(star)}
                        className={`h-auto w-auto p-2 ${
                          rating >= star ? 'text-sakay-green border-sakay-green bg-sakay-green/10' : 'text-gray-300 border-gray-300 hover:text-sakay-green hover:border-sakay-green'
                        }`}
                      >
                        <Star className="w-5 h-5 fill-current" />
                      </Button>
                    ))}
                    <span className="ml-2 text-sm text-gray-600">{rating} / 5</span>
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={() => setShowRatingModal(true)}
                    isLoading={isRating}
                    disabled={rating === 0}
                  >
                    Submit Rating
                  </Button>
                </CardContent>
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
        message="Are you sure you want to cancel this ride?"
        confirmText="Cancel"
        cancelText="Keep Ride"
        variant="danger"
      />

      {/* Rating Confirm Modal */}
      <ConfirmModal
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        onConfirm={handleSubmitRating}
        title="Submit Rating"
        message={`You're about to rate this ride ${rating} star${rating !== 1 ? 's' : ''}. Continue?`}
        confirmText="Submit"
        cancelText="Edit Rating"
      />

      {/* Driver Cancellation Modal */}
      <Modal
        isOpen={showDriverCancelModal}
        onClose={handleDriverCancelModalClose}
        title="Ride Cancelled by Driver"
        description="Your ride has been cancelled by the driver. You will be redirected to the booking page."
        size="sm"
        showCloseButton={false}
        closeOnOverlayClick={false}
        closeOnEscape={false}
      >
        <div className="flex justify-center pt-4">
          <Button
            variant="primary"
            onClick={handleDriverCancelModalClose}
            className="w-auto"
          >
            OK
          </Button>
        </div>
      </Modal>
    </div>
);
};

export default PassengerRideTrackingPage;
