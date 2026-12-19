// Driver Pakyawan Group Tracking Page
// Dedicated page for drivers to live-track a Pakyawan share-ride group.
// Path: /driver/pakyawan/groups/:groupId
//
// Mirrors PakyawanGroupDetailPage (passenger side) but with driver-specific
// actions: Ask to Start, Force Start, Start Ride, End Ride, Decline Group.
// Does NOT include payment/rating (driver doesn't pay or rate themselves).

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Star } from 'lucide-react';
import { pakyawanApi } from '../../services/pakyawanApi';
import { rideApi } from '../../services/rideApi';
import { mapsService, decodePolyline } from '../../services/maps';
import type { PakyawanGroup } from '../../types';
import type { FareShare } from '../../types';
import type { StartVote } from '../../types';
import type { LatLng, Ride } from '../../types';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { PakyawanGroupMembers } from '../../components/pakyawan/PakyawanGroupMembers';
import { PakyawanStartVoteTimer } from '../../components/pakyawan/PakyawanStartVoteTimer';
import { RideTrackingMap } from '../../components/maps/RideTrackingMap';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';

export const DriverPakyawanTrackingPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { groupId } = useParams<{ groupId: string }>();

  const [group, setGroup] = useState<PakyawanGroup | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [fareShares, setFareShares] = useState<FareShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMatching, setIsMatching] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [startVote, setStartVote] = useState<StartVote | null>(null);
  const [mapDriverPosition, setMapDriverPosition] = useState<LatLng | null>(null);
  const [mapRoutePolyline, setMapRoutePolyline] = useState<LatLng[] | null>(null);
  const { user } = useAuth();

  const loadGroup = useCallback(async (): Promise<PakyawanGroup | null> => {
    try {
      const data = await pakyawanApi.getGroup(groupId!);
      setGroup(data);
      // Refresh startVote from group data so the UI reflects the latest vote
      // status (open / completed / force_started / expired) even when the
      // WebSocket start_vote_updated event was missed or only triggered a reload.
      setStartVote(data.start_vote || null);
      return data;
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load group.');
      showToast({ type: 'error', title: 'Failed to load group details.' });
      return null;
    }
  }, [groupId, showToast]);

  const loadRide = useCallback(async (rideId: string) => {
    try {
      const response = await rideApi.getDriverRide(rideId);
      setRide(response.ride || response);
    } catch (err: any) {
      console.warn('Failed to load ride details:', err.response?.data?.error || err.message);
    }
  }, []);

  const loadFareShares = useCallback(async () => {
    if (!groupId) return;
    try {
      const data = await pakyawanApi.listFareShares(groupId);
      setFareShares(data);
    } catch (err: any) {
      setFareShares([]);
    }
  }, [groupId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const groupData = await loadGroup();
      if (groupData) {
        await loadRide(groupData.ride);
      }
      await loadFareShares();
    } finally {
      setLoading(false);
    }
  }, [loadGroup, loadRide, loadFareShares]);

  const loadAllRef = useRef(loadAll);
  useEffect(() => {
    loadAllRef.current = loadAll;
  }, [loadAll]);

  useEffect(() => {
    if (groupId) {
      loadAllRef.current();
    }
  }, [groupId]);

  // Real-time WebSocket (driver is a ride participant — consumer allows driver)
  useEffect(() => {
    if (!groupId || !ride?.id) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const token = localStorage.getItem('access_token');
    const wsUrl = token
      ? `${protocol}//${host}/ws/ride/${ride.id}/?token=${token}`
      : `${protocol}//${host}/ws/ride/${ride.id}/`;

    const ws = new WebSocket(wsUrl);
    let isMounted = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const wsInstance = new WebSocket(wsUrl);

      wsInstance.onopen = () => {
        console.log(`[DriverPakyawanTrackingPage] WebSocket connected: ride ${ride.id}`);
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
      };

      wsInstance.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const data = JSON.parse(event.data);

          if (
            data.type === 'pakyawan.passenger_joined' ||
            data.type === 'pakyawan.passenger_left' ||
            data.type === 'pakyawan.group_cancelled'
          ) {
            console.log(`[DriverPakyawanTrackingPage] Pakyawan event: ${data.type}, refreshing`);
            loadAllRef.current();
          }

          if (data.type === 'status_changed') {
            const status = data.status;

            if (status === 'matched') {
              setDeclined(false);
              showToast({
                type: 'info',
                title: 'Ride Matched',
                message: 'A driver has accepted your pakyawan group ride.',
              });
              loadAllRef.current();
            } else if (status === 'ongoing') {
              showToast({
                type: 'success',
                title: 'Ride Started',
                message: 'Your pakyawan ride is now in progress.',
              });
              setDeclined(false);
              loadAllRef.current();
            } else if (status === 'completed') {
              showToast({
                type: 'success',
                title: 'Ride Completed',
                message: 'Your pakyawan group ride has ended.',
              });
              loadAllRef.current();
            } else if (status === 'cancelled') {
              showToast({
                type: 'error',
                title: 'Ride Cancelled',
                message: 'Your pakyawan group ride has been cancelled.',
              });
              navigate(`/driver/pakyawan`);
            }
          }

          if (data.type === 'ride_declined') {
            console.log('[DriverPakyawanTrackingPage] Driver declined group ride');
            setDeclined(true);
            showToast({
              type: 'error',
              title: 'Group Declined',
              message: 'The driver declined this pakyawan group. Group returned to forming.',
            });
          }

          if (data.type === 'driver_location') {
            setMapDriverPosition([parseFloat(data.lat), parseFloat(data.lng)]);
          }

          if (data.type === 'fare_share_paid') {
            console.log(`[DriverPakyawanTrackingPage] Fare share paid: ${data.passenger_id}`);
            loadAllRef.current();
          }

          if (data.type === 'start_vote_opened') {
            console.log('[DriverPakyawanTrackingPage] Start vote opened:', data.start_vote_id);
            setStartVote({
              id: data.start_vote_id,
              group: groupId!,
              status: 'open',
              status_display: 'Open',
              timer_seconds: data.timer_seconds,
              extensions_used: 0,
              max_extensions: 3,
              expires_at: data.expires_at,
              created_at: data.timestamp,
              updated_at: data.timestamp,
            });
            showToast({
              type: 'info',
              title: 'Start vote opened',
              message: 'You opened a start vote. Waiting for members to respond.',
            });
          }

          if (data.type === 'start_vote_updated') {
            console.log('[DriverPakyawanTrackingPage] Start vote updated:', data.start_vote_id);
            loadAllRef.current();
            showToast({
              type: 'info',
              title: 'Vote updated',
              message: `${data.passenger_name || 'A member'} voted to ${data.choice}.`,
            });
          }
        } catch (err) {
          // Ignore parse errors
        }
      };

      wsInstance.onclose = () => {
        console.log('[DriverPakyawanTrackingPage] WebSocket disconnected');
        // Auto-reconnect after 3 seconds unless we're unmounting
        if (isMounted && !reconnectTimer) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };

      return () => {
        isMounted = false;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        wsInstance.close();
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      ws.close();
    };
  }, [groupId, ride?.id, navigate]);

  // Map positions derived from ride locations
  const mapPassengerPosition = useMemo<LatLng | null>(() => {
    if (!ride?.pickup_location) return null;
    return [parseFloat(ride.pickup_location.latitude), parseFloat(ride.pickup_location.longitude)];
  }, [ride]);

  const mapDropoffPosition = useMemo<LatLng | null>(() => {
    if (!ride?.dropoff_location) return null;
    return [parseFloat(ride.dropoff_location.latitude), parseFloat(ride.dropoff_location.longitude)];
  }, [ride]);

  // Multiple passenger positions from ride legs (each Pakyawan group member's pickup)
  const mapPassengerPositions = useMemo<LatLng[] | null>(() => {
    if (!ride?.legs || ride.legs.length === 0) return null;
    return ride.legs
      .map((leg) => [
        parseFloat(leg.origin_location.latitude),
        parseFloat(leg.origin_location.longitude),
      ])
      .filter((pos): pos is LatLng => Boolean(pos[0] && pos[1]));
  }, [ride]);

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

  const paidCount = fareShares.filter((s) => s.is_paid).length;
  const totalCount = fareShares.length;
  const isOwner = group?.is_owner === true;

  const handleAskStart = async () => {
    if (!group) return;
    setIsStarting(true);
    try {
      const response = await pakyawanApi.askStartGroup(groupId!, { timer_seconds: 60 });
      setStartVote(response.start_vote);
      showToast({
        type: 'info',
        title: 'Start vote opened',
        message: 'Asking group members to confirm starting the ride.',
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to start vote',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsStarting(false);
    }
  };

  const handleForceStart = async () => {
    if (!group) return;
    setIsStarting(true);
    try {
      const response = await pakyawanApi.forceStartGroup(groupId!);
      setStartVote(response.start_vote);
      showToast({
        type: 'success',
        title: 'Ride force-started',
        message: 'The ride has been force-started by the driver.',
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to force start',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsStarting(false);
    }
  };

  const handleStartRide = async () => {
    if (!group) return;
    setIsStarting(true);
    try {
      const response = await pakyawanApi.startGroup(groupId!);
      showToast({
        type: 'success',
        title: 'Ride started',
        message: 'The pakyawan group ride is now ongoing.',
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to start ride',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsStarting(false);
    }
  };

  const handleEndRide = async () => {
    if (!group) return;
    if (!confirm('Are you sure you want to end this pakyawan group ride? Passengers will then pay their fare shares.')) return;
    setIsEnding(true);
    try {
      await pakyawanApi.completeGroup(groupId!);
      showToast({
        type: 'success',
        title: 'Ride completed',
        message: 'The pakyawan group ride has ended. Passengers can now pay their fare shares.',
      });
      // Navigate to ride-history so the driver can view the completed ride and its receipt
      navigate('/driver/ride-history');
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to end ride',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsEnding(false);
    }
  };

  const handleDecline = async () => {
    if (!group) return;
    if (!confirm('Are you sure you want to decline this pakyawan group? The group will return to forming and other drivers can match.')) return;
    setIsDeclining(true);
    try {
      await pakyawanApi.declineGroup(groupId!);
      showToast({
        type: 'success',
        title: 'Group declined',
        message: 'You declined this pakyawan group. It has returned to forming.',
      });
      navigate(`/driver/pakyawan`);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to decline',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsDeclining(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="text-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-sakay-green mx-auto mb-3" />
          <p className="text-gray-500">Loading group details...</p>
        </div>
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-gray-500">{error || 'Group not found.'}</p>
            <Button onClick={() => navigate('/driver/pakyawan')} variant="primary">
              Back to Pakyawan
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const statusLabel = group.group_status === 'matched'
    ? (ride?.driver ? 'Matching' : 'Closed')
    : group.group_status
        .split('_')
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(' ');
  const availableSeats = group.max_seats - group.matched_seats;

  // Declined state banner
  if (declined) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/driver/pakyawan')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Pakyawan
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Pakyawan Group</h1>
            <p className="text-gray-600 mt-1">Share-ride group • {group.direction}</p>
          </div>
          <Badge variant="gray" size="md">{statusLabel}</Badge>
        </div>

        <Card className="border-red-200 bg-red-50">
          <CardHeader
            title="Group Declined"
            subtitle="The driver declined this pakyawan group ride."
          />
          <CardContent className="space-y-3">
            <p className="text-sm text-gray-600">
              The driver declined this group. The group has returned to {statusLabel} and is still
              available for other drivers to accept.
            </p>
            <Button onClick={loadAll} variant="outline" size="sm">
              Refresh Group
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/driver/pakyawan')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
          Back to Pakyawan
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pakyawan Group</h1>
          <p className="text-gray-600 mt-1">
            Share-ride group • {group.direction}
          </p>
        </div>
        <Badge
          variant={
            group.group_status === 'forming'
              ? 'info'
              : group.group_status === 'matched'
                ? 'success'
                : group.group_status === 'ongoing'
                  ? 'warning'
                  : 'gray'
          }
          size="md"
        >
          {statusLabel}
        </Badge>
        <Badge variant="info" size="md">You are the driver</Badge>
      </div>

      {/* Ride Details */}
      <Card>
        <CardHeader title="Ride Details" subtitle="Shared jeepney ride" />
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Pickup</p>
              <p className="text-sm font-medium text-gray-900">
                {ride?.pickup_location?.formatted_address || '—'}
              </p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Dropoff</p>
              <p className="text-sm font-medium text-gray-900">
                {ride?.dropoff_location?.formatted_address || '—'}
              </p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Mode</p>
              <p className="text-sm font-medium text-gray-900">
                {ride?.mode?.mode_name || 'Jeepney'}
              </p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Direction</p>
              <p className="text-sm font-medium text-gray-900 truncate">
                {group.direction}
              </p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Seats</p>
              <p className="text-sm font-medium text-gray-900">
                {group.matched_seats} / {group.max_seats}
              </p>
              <p className="text-xs text-gray-500 mt-1">{availableSeats} available</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Estimated Fare</p>
              <p className="text-sm font-medium text-gray-900">
                ₱{ride?.fare_estimate || '—'}
              </p>
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={loadAll} variant="ghost" size="sm">
            Refresh
          </Button>
        </CardFooter>
      </Card>

      {/* Waiting for driver state (matched / driver_en_route, no live position yet) */}
      {ride &&
        ['matched', 'driver_en_route'].includes(ride.status) &&
        !mapDriverPosition && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader
            title="Waiting for Driver"
            subtitle="You have accepted this group and are heading to the pickup."
          />
          <CardContent className="flex items-center gap-3">
            <span className="w-4 h-4 border-4 border-amber-300 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-amber-800">
              Driver is on the way to pickup.
            </span>
          </CardContent>
        </Card>
      )}

      {/* Live tracking map (matched / driver_en_route / ongoing) */}
      {ride && ['matched', 'driver_en_route', 'ongoing'].includes(ride.status) && (
        <Card>
          <CardHeader title="Live Tracking" subtitle="Real-time driver location" />
          <CardContent>
            <RideTrackingMap
              rideId={ride.id}
              driverPosition={mapDriverPosition}
              passengerPosition={mapPassengerPosition}
              passengerPositions={mapPassengerPositions}
              dropoffPosition={mapDropoffPosition}
              routePolyline={mapRoutePolyline}
              height="400px"
              rideStatus={ride.status}
              etaMinutes={ride.legs?.[0]?.eta_minutes}
            />
          </CardContent>
        </Card>
      )}

      {/* Fare share payment status */}
      <Card>
        <CardHeader title="Fare Share Status" subtitle="Per-passenger payment tracking" />
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Payment collected</span>
              <span className="text-sm font-semibold text-sakay-green">
                {paidCount} / {totalCount}
              </span>
            </div>
            <div className="grid gap-2">
              {fareShares.map((fs) => (
                <div key={fs.id} className="flex items-center justify-between p-2 bg-gray-50 rounded border border-gray-100">
                  <span className="text-sm text-gray-700">{fs.passenger_name}</span>
                  <span className={`text-xs font-medium px-2 py-1 rounded ${
                    fs.is_paid ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {fs.is_paid ? 'Paid' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Fare Breakdown (ongoing or completed rides only) */}
      {ride && ['ongoing', 'completed'].includes(ride.status) && fareShares.length > 0 && (
        <Card>
          <CardHeader
            title="Fare Breakdown"
            subtitle="Itemized shared fare components per passenger"
          />
          <CardContent className="space-y-4">
            {/* Ride-level total */}
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium mb-3">
                Ride Total Fare
              </p>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Total fare</span>
                <span className="text-sm font-semibold text-gray-900">
                  ₱{parseFloat(ride.total_fare || ride.fare_estimate || '0').toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-sm font-medium text-gray-700">Members</span>
                <span className="text-sm font-semibold text-gray-900">
                  {fareShares.length} / {group.matched_seats}
                </span>
              </div>
            </div>

            {/* Per-passenger breakdown */}
            <div className="space-y-2">
              {fareShares.map((fs) => (
                <div key={fs.id} className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">
                      {fs.passenger_name}
                    </span>
                    <span className={`text-xs font-medium px-2 py-1 rounded ${
                      fs.is_paid ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {fs.is_paid ? 'Paid' : 'Pending'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <p className="text-gray-500 uppercase font-medium text-[10px]">Base</p>
                      <p className="font-mono text-gray-900">
                        ₱{parseFloat(fs.base_fare_share || '0').toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 uppercase font-medium text-[10px]">Distance</p>
                      <p className="font-mono text-gray-900">
                        ₱{parseFloat(fs.distance_fare_share || '0').toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 uppercase font-medium text-[10px]">Booking Fee</p>
                      <p className="font-mono text-gray-900">
                        ₱{parseFloat(fs.booking_fee_amount || '0').toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    {parseFloat(fs.surge_amount || '0') > 0 && (
                      <div>
                        <p className="text-amber-600 uppercase font-medium text-[10px]">Surge</p>
                        <p className="font-mono text-amber-700">
                          ₱{parseFloat(fs.surge_amount || '0').toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="border-t pt-2 flex items-center justify-between text-sm font-semibold mt-2">
                    <span className="text-gray-900">Total Share</span>
                    <span className="font-mono text-gray-900">
                      ₱{parseFloat(fs.share_amount || '0').toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Members */}
      <PakyawanGroupMembers group={group} fareShares={fareShares} />

      {/* Start Vote */}
      {group && ride && !['completed', 'cancelled', 'ongoing'].includes(ride.status) && (
        <Card>
          <CardHeader title="Start Vote" subtitle="Timer-based ride start confirmation" />
          <CardContent>
            {/* Driver: Ask to Start (only when matched, no active vote)} */}
            {group.group_status === 'matched' && !startVote && (
              <div className="mb-4">
                <Button
                  onClick={handleAskStart}
                  variant="primary"
                  size="sm"
                  disabled={isStarting}
                >
                  {isStarting ? 'Opening vote...' : 'Ask to Start'}
                </Button>
                <Button
                  onClick={handleForceStart}
                  variant="outline"
                  size="sm"
                  disabled={isStarting}
                  className="ml-2"
                >
                  {isStarting ? 'Starting...' : 'Force Start'}
                </Button>
                <p className="text-xs text-gray-500 mt-1">
                  Request all group members to confirm starting the ride. You can also force-start at any time.
                </p>
              </div>
            )}

            {/* Active vote: timer + status */}
            {startVote && startVote.status === 'open' && (
              <div className="space-y-4">
                <PakyawanStartVoteTimer
                  startVote={startVote}
                  onVote={() => {}} // Driver doesn't vote; members vote on their own pages
                  isVoting={isStarting}
                  showVoteButtons={false} // Driver sees timer only; passengers vote on their own pages
                />
                <p className="text-xs text-gray-500">
                  Waiting for members to accept or decline. You can force-start at any time.
                </p>
                <Button
                  onClick={handleForceStart}
                  variant="outline"
                  size="sm"
                  disabled={isStarting}
                >
                  {isStarting ? 'Force starting...' : 'Force Start Now'}
                </Button>
              </div>
            )}

            {/* Vote result */}
            {startVote &&
              (startVote.status === 'completed' ||
                startVote.status === 'force_started' ||
                startVote.status === 'expired') && (
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                <p className="text-sm font-medium text-gray-900 mb-1">
                  Vote {startVote.status.replace('_', ' ')}
                </p>
                {startVote.status === 'force_started' && (
                  <p className="text-xs text-green-700">The ride was force-started.</p>
                )}
                {startVote.status === 'expired' && (
                  <p className="text-xs text-amber-700">The start vote expired. No action was taken.</p>
                )}
                {startVote.status === 'completed' && (
                  <Button
                    onClick={handleStartRide}
                    variant="primary"
                    size="sm"
                    disabled={isStarting}
                  >
                    {isStarting ? 'Starting...' : 'Start Ride Now'}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Driver Actions */}
      <Card>
        <CardHeader title="Driver Actions" subtitle="Manage the pakyawan group ride" />
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {group.group_status === 'matched' && !declined && (
              <>
                <Button
                  onClick={handleStartRide}
                  variant="primary"
                  size="sm"
                  disabled={isStarting || !!startVote}
                  disabled={isStarting || (startVote && startVote.status === 'open')}
                >
                  {isStarting ? 'Starting...' : 'Start Ride'}
                </Button>
                <Button
                  onClick={handleDecline}
                  variant="outline"
                  size="sm"
                  disabled={isDeclining}
                >
                  {isDeclining ? 'Declining...' : 'Decline Group'}
                </Button>
              </>
            )}
            {ride && ride.status === 'ongoing' && !declined && (
              <Button
                onClick={handleEndRide}
                variant="primary"
                size="sm"
                disabled={isEnding}
                className="col-span-full"
              >
                {isEnding ? 'Ending...' : 'End Ride'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
