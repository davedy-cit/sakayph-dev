// Ride Booking Page
// Step 3.11: Ride Booking Page
//
// Main passenger ride booking page with map, address inputs,
// ride mode selection, fare estimation, and booking confirmation.
//
// Routes: /passenger/book (protected, passenger only)

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, ChevronRight, Clock, Phone, AlertCircle, CheckCircle, Car, ArrowLeft, Share2, Info } from 'lucide-react';
import type { RideMode, Ride, RideCreateRequest } from '../../types';
import { OSMMap, DEFAULT_CENTER, MAP_ICONS } from '../../components/maps/OSMMap';
import { usePlacesAutocomplete, useGeolocation } from '../../hooks';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { rideApi } from '../../services/rideApi';
import { pakyawanApi } from '../../services/pakyawanApi';
import { mapsService, decodePolyline } from '../../services/maps';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { RideModeSelector } from '../../components/Ride/RideModeSelector';
import { FareEstimate } from '../../components/Ride/FareEstimate';
import { Spinner } from '../../components/ui/Spinner';

interface RideBookingPageProps {}

export const RideBookingPage: React.FC<RideBookingPageProps> = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  // Form state
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropoffCoords, setDropoffCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Mode & fare state
  const [modes, setModes] = useState<RideMode[]>([]);
  const [selectedMode, setSelectedMode] = useState<RideMode | null>(null);
  const [estimate, setEstimate] = useState<any>(null);
  const [isEstimating, setIsEstimating] = useState(false);

  // Booking state
  const [isBooking, setIsBooking] = useState(false);
  const [ride, setRide] = useState<Ride | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  // Route polyline (road-following)
  const [routePolyline, setRoutePolyline] = useState<LatLng[] | null>(null);

  // Calculate road-following route when both coords are available
  useEffect(() => {
    let cancelled = false;
    const fetchRoute = async () => {
      if (!pickupCoords || !dropoffCoords) {
        setRoutePolyline(null);
        return;
      }
      try {
        const route = await mapsService.calculateRoute(
          [pickupCoords.lat, pickupCoords.lng],
          [dropoffCoords.lat, dropoffCoords.lng],
          'driving'
        );
        if (!cancelled && route.polyline) {
          setRoutePolyline(decodePolyline(route.polyline));
        } else if (!cancelled) {
          setRoutePolyline([
            [pickupCoords.lat, pickupCoords.lng],
            [dropoffCoords.lat, dropoffCoords.lng],
          ]);
        }
      } catch (error) {
        if (!cancelled) {
          setRoutePolyline([
            [pickupCoords.lat, pickupCoords.lng],
            [dropoffCoords.lat, dropoffCoords.lng],
          ]);
        }
      }
    };
    fetchRoute();
    return () => { cancelled = true; };
  }, [pickupCoords, dropoffCoords]);

  // Pakyawan (share-ride) state
  const [isShared, setIsShared] = useState(false);

  // Autocomplete state
  const { predictions: pickupPredictions, search: searchPickup, clear: clearPickup } = usePlacesAutocomplete();
  const { predictions: dropoffPredictions, search: searchDropoff, clear: clearDropoff } = usePlacesAutocomplete();
  const [showPickupSuggestions, setShowPickupSuggestions] = useState(false);
  const [showDropoffSuggestions, setShowDropoffSuggestions] = useState(false);

  // Geolocation
  const { location: currentLocation, getCurrentLocation } = useGeolocation();

  // Load available modes on mount
  useEffect(() => {
    const loadModes = async () => {
      try {
        const response = await rideApi.getAvailableModes();
        setModes(response);
        if (response.length > 0) {
          setSelectedMode(response[0]);
        }
      } catch (error: any) {
        showToast({
          type: 'error',
          title: 'Failed to load ride modes',
          message: error.response?.data?.error?.message || 'Please try again',
        });
      }
    };
    loadModes();
  }, [showToast]);

  // Set pickup from current location
  const handleUseCurrentLocation = async () => {
    try {
      const coords = await getCurrentLocation();
      setPickupCoords(coords);
      // Reverse geocode to get address
      setPickupAddress(`${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`);
      setShowPickupSuggestions(false);
      estimateFare();
    } catch (error: any) {
      showToast({
        type: 'error',
        title: 'Cannot get current location',
        message: error.message || 'Please enter pickup address manually',
      });
    }
  };

  // Estimate fare when inputs change
  const estimateFare = useCallback(async () => {
    if (!pickupCoords || !dropoffCoords || !selectedMode) return;

    setIsEstimating(true);
    try {
      const response = await rideApi.estimateFare({
        pickup_lat: pickupCoords.lat,
        pickup_lng: pickupCoords.lng,
        dropoff_lat: dropoffCoords.lat,
        dropoff_lng: dropoffCoords.lng,
        mode_code: selectedMode.mode_code,
      });
      setEstimate(response);
    } catch (error: any) {
      console.error('Fare estimate failed:', error);
    } finally {
      setIsEstimating(false);
    }
  }, [pickupCoords, dropoffCoords, selectedMode]);

  // Re-estimate fare when ride mode changes (after pickup/dropoff are set)
  useEffect(() => {
    estimateFare();
  }, [selectedMode, estimateFare]);

  // Auto-set ride type (shared/private) based on selected mode's is_shared flag
  useEffect(() => {
    if (selectedMode) {
      setIsShared(selectedMode.is_shared);
    }
  }, [selectedMode]);

  // Handle booking
  const handleBookRide = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!pickupCoords || !dropoffCoords || !selectedMode) {
      setBookingError('Please complete all fields');
      return;
    }

    setIsBooking(true);
    setBookingError(null);

    try {
      const rideData: RideCreateRequest = {
        pickup_address: pickupAddress,
        pickup_lat: pickupCoords.lat,
        pickup_lng: pickupCoords.lng,
        dropoff_address: dropoffAddress,
        dropoff_lat: dropoffCoords.lat,
        dropoff_lng: dropoffCoords.lng,
        mode_code: selectedMode.mode_code,
        is_trip_chain: false,
        is_shared: isShared,
      };

      const newRide = await rideApi.createRide(rideData);
      setRide(newRide);

      showToast({
        type: 'success',
        title: 'Ride booked!',
        message: `Your ${newRide.mode.mode_name} ride has been requested.`,
      });

      // Navigate to Pakyawan group page for shared rides, otherwise to ride tracking
      if (isShared) {
        // Auto-create Pakyawan group with derived direction and max seats
        const direction = `${pickupAddress} → ${dropoffAddress}`.substring(0, 499);
        const maxSeats = selectedMode?.seat_capacity || 4;
        let group;
        try {
          group = await pakyawanApi.createGroup({
            ride_id: newRide.id,
            direction,
            max_seats: maxSeats,
          });
          showToast({
            type: 'success',
            title: 'Pakyawan group created',
            message: `Share-ride group created with ${maxSeats} max seats.`,
          });
        } catch (groupError: any) {
          showToast({
            type: 'error',
            title: 'Ride booked but group creation failed',
            message: groupError.response?.data?.error || 'You can create a Pakyawan group from the Pakyawan page.',
          });
        }
        navigate(group ? `/passenger/pakyawan/groups/${group.id}` : `/passenger/pakyawan`);
      } else {
        navigate(`/passenger/rides/${newRide.id}`);
      }
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message
        || error.response?.data?.error
        || error.message
        || 'Failed to book ride';
      setBookingError(errorMessage);
      showToast({ type: 'error', title: 'Booking failed', message: errorMessage });
    } finally {
      setIsBooking(false);
    }
  };

  // Handle pickup suggestion select
  const handlePickupSelect = (prediction: any) => {
    setPickupAddress(prediction.formatted_address || prediction.description);
    setPickupCoords({ lat: prediction.lat, lng: prediction.lng });
    setShowPickupSuggestions(false);
    estimateFare();
  };

  // Handle dropoff suggestion select
  const handleDropoffSelect = (prediction: any) => {
    setDropoffAddress(prediction.formatted_address || prediction.description);
    setDropoffCoords({ lat: prediction.lat, lng: prediction.lng });
    setShowDropoffSuggestions(false);
    estimateFare();
  };

  // Center map on midpoint or pickup
  const mapCenter = pickupCoords
    ? [pickupCoords.lat, pickupCoords.lng] as [number, number]
    : currentLocation
      ? [currentLocation.lat, currentLocation.lng]
      : DEFAULT_CENTER;

  const markers = [];
  if (pickupCoords) {
    markers.push({
      position: [pickupCoords.lat, pickupCoords.lng],
      popup: 'Pickup',
      icon: MAP_ICONS.pickup,
    });
  }
  if (dropoffCoords) {
    markers.push({
      position: [dropoffCoords.lat, dropoffCoords.lng],
      popup: 'Dropoff',
      icon: MAP_ICONS.dropoff,
    });
  }

  // Ride booked success state
  if (ride) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="flex items-center gap-4">
                <h1 className="text-xl font-bold text-gray-900">Ride Booked</h1>
              </div>
              <Button onClick={() => navigate('/passenger/book')} variant="ghost" size="sm">
                Book Another Ride
              </Button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="lg:grid lg:grid-cols-2 lg:gap-8">
            {/* Map */}
            <div className="lg:col-span-1 mb-8 lg:mb-0">
              <Card>
                <CardHeader title="Your Ride" />
                <CardContent>
                  <OSMMap
                    center={mapCenter}
                    zoom={15}
                    height="400px"
                    markers={markers}
                    polylines={routePolyline ? [{ positions: routePolyline }] : undefined}
                  />
                </CardContent>
              </Card>
            </div>

            {/* Ride Details */}
            <div className="lg:col-span-1 space-y-6">
              <Card>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">Ride Confirmed</h3>
                      <p className="text-sm text-gray-500">Ride #{ride.id}</p>
                    </div>
                    <Badge variant="success" size="sm">{ride.status}</Badge>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <MapPin className="w-5 h-5 text-sakay-green" />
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
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <Car className="w-5 h-5 text-blue-500" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">Mode</p>
                        <p className="text-sm text-gray-500">{ride.mode.mode_name}</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-medium text-gray-900">Fare Estimate</p>
                    <p className="text-2xl font-bold text-sakay-green">₱{parseFloat(ride.fare_estimate).toFixed(2)}</p>
                  </div>

                  <p className="text-sm text-gray-500">
                    A driver will be matched with your ride shortly. You'll receive a notification when a driver accepts.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isFormValid = !!pickupAddress && !!dropoffAddress && !!pickupCoords && !!dropoffCoords && !!selectedMode;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/passenger/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                Back to Dashboard
              </Button>
              <h1 className="text-xl font-bold text-gray-900">Book a Ride</h1>
            </div>
            {user && (
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600">{user.full_name}</span>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error Alert */}
        {bookingError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium text-red-800 text-sm">Booking Error</p>
              <p className="text-sm text-red-700 mt-0.5">{bookingError}</p>
            </div>
          </div>
        )}

        <div className="lg:grid lg:grid-cols-12 gap-8">
          {/* Map Column - spans 6 columns */}
          <div className="lg:col-span-6 space-y-6">
            <Card>
              <CardContent className="p-0">
                <div className="relative">
                  <OSMMap
                    center={mapCenter}
                    zoom={14}
                    height="500px"
                    markers={markers}
                    interactive={true}
                    polylines={routePolyline ? [{ positions: routePolyline }] : undefined}
                  />
                  {/* Current Location Button */}
                  {!pickupCoords && currentLocation && (
                    <button
                      onClick={handleUseCurrentLocation}
                      className="absolute top-4 right-4 z-10 bg-white p-3 rounded-lg shadow-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                      aria-label="Use current location"
                    >
                      <MapPin className="w-5 h-5 text-sakay-green" />
                    </button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Form Column - spans 6 columns */}
          <div className="lg:col-span-6 space-y-6">
            {/* Pickup & Dropoff Form */}
            <Card>
              <CardHeader title="Trip Details" subtitle="Where are you going?" />
              <CardContent className="space-y-5">
                <form onSubmit={handleBookRide}>
                  {/* Pickup */}
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">Pickup Location</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                      <Input
                        value={pickupAddress}
                        onChange={(e) => {
                          setPickupAddress(e.target.value);
                          setPickupCoords(null);
                          setEstimate(null);
                          searchPickup(e.target.value);
                          setShowPickupSuggestions(e.target.value.length > 0);
                        }}
                        placeholder="Enter pickup address"
                        leftIcon={<MapPin className="w-4 h-4" />}
                      />
                      {showPickupSuggestions && pickupPredictions.length > 0 && (
                        <div className="absolute z-20 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-60 overflow-y-auto">
                          {pickupPredictions.map((pred, idx) => (
                            <button
                              key={idx}
                              onClick={() => handlePickupSelect(pred)}
                              className="w-full text-left px-4 py-2.5 hover:bg-gray-50 transition-colors"
                            >
                              <div className="text-sm text-gray-900">{pred.description}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dropoff */}
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">Dropoff Location</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                      <Input
                        value={dropoffAddress}
                        onChange={(e) => {
                          setDropoffAddress(e.target.value);
                          setDropoffCoords(null);
                          setEstimate(null);
                          searchDropoff(e.target.value);
                          setShowDropoffSuggestions(e.target.value.length > 0);
                        }}
                        placeholder="Enter dropoff address"
                        leftIcon={<MapPin className="w-4 h-4" />}
                      />
                      {showDropoffSuggestions && dropoffPredictions.length > 0 && (
                        <div className="absolute z-20 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-60 overflow-y-auto">
                          {dropoffPredictions.map((pred, idx) => (
                            <button
                              key={idx}
                              onClick={() => handleDropoffSelect(pred)}
                              className="w-full text-left px-4 py-2.5 hover:bg-gray-50 transition-colors"
                            >
                              <div className="text-sm text-gray-900">{pred.description}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Current Location Button for Pickup */}
                  {!pickupCoords && currentLocation && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleUseCurrentLocation}
                      leftIcon={<MapPin className="w-4 h-4" />}
                      className="w-full"
                    >
                      Use Current Location
                    </Button>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* Ride Mode Selector */}
            <Card>
              <CardHeader title="Select Ride Mode" subtitle="Choose your preferred transportation" />
              <CardContent className="p-4">
                <RideModeSelector
                  modes={modes}
                  selectedMode={selectedMode}
                  onModeSelect={setSelectedMode}
                />
              </CardContent>
            </Card>

            {/* Ride Type */}
            <Card>
              <CardHeader title="Ride Type" subtitle="Choose how you want to travel" />
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <Button
                    variant={isShared ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => setIsShared(false)}
                    leftIcon={<Car className="w-4 h-4" />}
                    className="flex-1"
                    disabled={selectedMode?.is_shared}
                  >
                    Private Ride
                  </Button>
                  <Button
                    variant={isShared ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => setIsShared(true)}
                    leftIcon={<Share2 className="w-4 h-4" />}
                    className="flex-1"
                    disabled={selectedMode?.is_shared === false}
                  >
                    Share Ride (Pakyawan)
                  </Button>
                </div>
                {selectedMode && (
                  <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <div className="flex items-start gap-2">
                      <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm text-blue-700 font-medium">
                          {selectedMode.is_shared
                            ? 'Shared Ride Mode'
                            : 'Private Ride Mode'}
                        </p>
                        <p className="text-xs text-blue-600">
                          {selectedMode.is_shared
                            ? 'Only Share Ride (Pakyawan) is available for shared vehicles.'
                            : 'Only Private Ride is available for private vehicles.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                {isShared && (
                  <div className="mt-4 pt-4 border-t border-gray-100 bg-gray-50 p-4 rounded-lg">
                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <span>
                        <strong>Direction:</strong> {pickupAddress} → {dropoffAddress}
                      </span>
                      <span>
                        <strong>Max Seats:</strong> {selectedMode?.seat_capacity || 4}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                      Direction and max seats are automatically set from your trip details and selected ride mode.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Fare Estimate */}
            {pickupCoords && dropoffCoords && selectedMode && (
              <Card>
                <CardHeader title="Fare Estimate" subtitle="Estimated fare for your trip" />
                <CardContent>
                  <FareEstimate
                    estimate={estimate}
                    distance_km={estimate?.distance_km}
                    duration_min={estimate?.duration_min}
                  />
                  {isShared && estimate && selectedMode && (
                    <div className="mt-4 p-3 bg-green-50 rounded-lg border border-green-100">
                      <div className="flex items-start gap-2">
                        <Share2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                        <div className="flex-1">
                          <div className="space-y-3">
                            <div className="flex items-start gap-2">
                              <div className="flex-1">
                                <p className="text-sm text-green-700 font-medium">Per-Passenger Fare (Shared)</p>
                                <p className="text-lg font-bold text-green-600">
                                  ₱{(parseFloat(estimate.total_fare) / (selectedMode.seat_capacity || 4)).toFixed(2)}
                                  per passenger
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-xs text-green-500 font-medium">{selectedMode.seat_capacity} seats</p>
                                <p className="text-xs text-green-500">shared ride</p>
                              </div>
                            </div>
                            <div className="pt-2 border-t border-green-200/50 space-y-2">
                              <div className="flex justify-between text-xs text-green-600">
                                <span>Base Fare per Passenger</span>
                                <span>₱{(parseFloat(estimate.base_fare) / (selectedMode.seat_capacity || 4)).toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between text-xs text-green-600">
                                <span>Distance Fare per Passenger</span>
                                <span>₱{(parseFloat(estimate.distance_fare) / (selectedMode.seat_capacity || 4)).toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between text-xs text-green-600">
                                <span>Booking Fee per Passenger</span>
                                <span>₱{(parseFloat(estimate.booking_fee) / (selectedMode.seat_capacity || 4)).toFixed(2)}</span>
                              </div>
                              {parseFloat(estimate.surge_amount) > 0 && (
                                <div className="flex justify-between text-xs text-green-600">
                                  <span>Surge per Passenger</span>
                                  <span>₱{(parseFloat(estimate.surge_amount) / (selectedMode.seat_capacity || 4)).toFixed(2)}</span>
                                </div>
                              )}
                              <div className="flex justify-between text-xs font-semibold text-green-800 pt-1 border-t border-green-200/50">
                                <span>Total per Passenger</span>
                                <span>₱{(parseFloat(estimate.total_fare) / (selectedMode.seat_capacity || 4)).toFixed(2)}</span>
                              </div>
                            </div>
                            <p className="text-xs text-green-500 mt-2">
                              Total fare ₱{parseFloat(estimate.total_fare).toFixed(2)} ÷ {selectedMode.seat_capacity} seats =
                              ₱{(parseFloat(estimate.total_fare) / (selectedMode.seat_capacity || 4)).toFixed(2)} per passenger
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {isEstimating && (
                    <div className="mt-4 flex justify-center">
                      <Spinner size="sm" />
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Book Button */}
            <Button
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isBooking}
              onClick={(e) => {
                if (!isFormValid) {
                  setBookingError('Please complete pickup, dropoff, and select a ride mode');
                  return;
                }
                handleBookRide(e);
              }}
              disabled={!isFormValid || isBooking}
              type="button"
              leftIcon={<ChevronRight className="w-4 h-4" />}
            >
              Book Ride - ₱{estimate ? parseFloat(estimate.total_fare).toFixed(2) : '0.00'}
            </Button>

            {/* Validation hints */}
            {!isFormValid && !bookingError && (
              <div className="p-3 bg-yellow-50 rounded-lg border border-yellow-100">
                <p className="text-sm text-yellow-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>Please enter pickup and dropoff locations, then select a ride mode.</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default RideBookingPage;
