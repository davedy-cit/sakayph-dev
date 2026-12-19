// Pakyawan Group Detail Page
// Dedicated page for viewing and managing a specific Pakyawan share-ride group.
// Path: /passenger/pakyawan/groups/:groupId

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Star } from 'lucide-react';
import { pakyawanApi } from '../../services/pakyawanApi';
import { rideApi } from '../../services/rideApi';
import { ratingApi } from '../../services/analyticsApi';
import { mapsService, decodePolyline } from '../../services/maps';
import type { PakyawanGroup } from '../../types';
import type { FareShare } from '../../types';
import type { Rating } from '../../types';
import type { StartVote } from '../../types';
import type { LatLng, Ride } from '../../types';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { PakyawanGroupMembers } from '../../components/pakyawan/PakyawanGroupMembers';
import { PakyawanGroupActions } from '../../components/pakyawan/PakyawanGroupActions';
import { PakyawanStartVoteTimer } from '../../components/pakyawan/PakyawanStartVoteTimer';
import { FareSharePayButton } from '../../components/pakyawan/FareSharePayButton';
import { RideTrackingMap } from '../../components/maps/RideTrackingMap';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';

export const PakyawanGroupDetailPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { groupId } = useParams<{ groupId: string }>();

  const [group, setGroup] = useState<PakyawanGroup | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [fareShares, setFareShares] = useState<FareShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [showingTransferOptions, setShowingTransferOptions] = useState(false);
  const [startVote, setStartVote] = useState<StartVote | null>(null);
  const [isVoting, setIsVoting] = useState(false);
  const [mapDriverPosition, setMapDriverPosition] = useState<LatLng | null>(null);
  const [mapRoutePolyline, setMapRoutePolyline] = useState<LatLng[] | null>(null);
  const [declined, setDeclined] = useState(false);
  const [rating, setRating] = useState(0);
  const [isRatingSubmitted, setIsRatingSubmitted] = useState(false);
  const [myVoteChoice, setMyVoteChoice] = useState<'accept' | 'decline'>();
  const [myFareShare, setMyFareShare] = useState<FareShare | null>(null);
  const { user } = useAuth();

  const loadGroup = useCallback(async (): Promise<PakyawanGroup | null> => {
    try {
      const data = await pakyawanApi.getGroup(groupId!);
      setGroup(data);
      // Initialize/refresh startVote from group data so the UI reflects the
      // latest vote status (open / completed / force_started / expired) even
      // when the WebSocket start_vote_updated event was missed or only
      // triggered a reload.
      if (data.start_vote) {
        setStartVote(data.start_vote);
      }
      return data;
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load group.');
      showToast({ type: 'error', title: 'Failed to load group details.' });
      return null;
    }
  }, [groupId, showToast]);

  const loadRide = useCallback(async (rideId: string) => {
    try {
      const response = await rideApi.getRide(rideId);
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
      setMyFareShare(data.find((s: FareShare) => s.passenger === user?.id) || null);
    } catch (err: any) {
      setFareShares([]);
    }
  }, [groupId]);

  const restoreMyRating = useCallback(async (rideId: string) => {
    if (!rideId) return;
    try {
      const myRatings = await ratingApi.getMyRatings();
      const rideRating = myRatings.find(
        (r: Rating) => r.ride_id === rideId && r.rating_type === 'driver'
      );
      if (rideRating) {
        setRating(rideRating.score);
        setIsRatingSubmitted(true);
      }
    } catch (err) {
      console.warn('Failed to restore my rating:', err.message);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const groupData = await loadGroup();
      if (groupData) {
        await loadRide(groupData.ride);
        await restoreMyRating(groupData.ride);
      }
      await loadFareShares();
    } finally {
      setLoading(false);
    }
  }, [loadGroup, loadRide, loadFareShares, restoreMyRating]);

  // Ref to keep latest loadAll for WebSocket/mount callbacks without triggering effect re-runs
  const loadAllRef = useRef(loadAll);
  useEffect(() => {
    loadAllRef.current = loadAll;
  }, [loadAll]);

  useEffect(() => {
    if (groupId) {
      loadAllRef.current();
    }
  }, [groupId]);

  // Real-time monitoring: WebSocket only (no polling to prevent over-refresh)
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

    ws.onopen = () => {
      console.log(`[PakyawanGroupDetailPage] WebSocket connected: ride ${ride.id}`);
    };

    ws.onmessage = (event) => {
      if (!isMounted) return;
      try {
        const data = JSON.parse(event.data);

        if (
          data.type === 'pakyawan.passenger_joined' ||
          data.type === 'pakyawan.passenger_left' ||
          data.type === 'pakyawan.group_cancelled'
        ) {
          console.log(`[PakyawanGroupDetailPage] Pakyawan event: ${data.type}, refreshing`);
          loadAllRef.current();
        }

        if (data.type === 'status_changed') {
          const status = data.status;

          if (status === 'matched') {
            console.log(`[PakyawanGroupDetailPage] Ride matched, staying on group page`);
            showToast({
              type: 'info',
              title: 'Ride Matched',
              message: 'A driver has accepted your pakyawan group ride.',
            });
            setDeclined(false);
            loadAllRef.current();
          } else if (status === 'ongoing') {
            console.log(`[PakyawanGroupDetailPage] Ride ongoing, staying on group page`);
            showToast({
              type: 'success',
              title: 'Ride Started',
              message: 'Your pakyawan ride is now in progress.',
            });
            setDeclined(false);
            loadAllRef.current();
          } else if (status === 'completed') {
            console.log(`[PakyawanGroupDetailPage] Ride completed, staying on group page`);
            showToast({
              type: 'success',
              title: 'Ride Completed',
              message: 'Your pakyawan ride has ended.',
            });
            loadAllRef.current();
          } else if (status === 'cancelled') {
            console.log(`[PakyawanGroupDetailPage] Ride cancelled, staying on group page`);
            showToast({
              type: 'error',
              title: 'Ride Cancelled',
              message: 'Your pakyawan group ride has been cancelled.',
            });
            loadAllRef.current();
          }
        }

        if (data.type === 'ride_declined') {
          console.log(`[PakyawanGroupDetailPage] Driver declined group ride`);
          setDeclined(true);
          showToast({
            type: 'error',
            title: 'Driver Declined',
            message: 'The driver declined your pakyawan group. The group is back to forming.',
          });
        }

        if (data.type === 'driver_location') {
          setMapDriverPosition([parseFloat(data.lat), parseFloat(data.lng)]);
        }

        if (data.type === 'fare_share_paid') {
          console.log(`[PakyawanGroupDetailPage] Fare share paid: ${data.passenger_id}`);
          loadAllRef.current();
        }

        if (data.type === 'start_vote_opened') {
          console.log(`[PakyawanGroupDetailPage] Start vote opened: ${data.start_vote_id}`);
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
            message: 'The driver is asking to start the ride. Please vote.',
          });
        }

        if (data.type === 'start_vote_updated') {
          console.log(`[PakyawanGroupDetailPage] Start vote updated: ${data.start_vote_id}`);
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

    ws.onclose = () => {
      console.log(`[PakyawanGroupDetailPage] WebSocket disconnected`);
    };

    return () => {
      isMounted = false;
      ws.close();
    };
  }, [groupId, ride?.id]);

  // Map positions derived from ride locations
  const mapPassengerPosition = useMemo<LatLng | null>(() => {
    if (!ride?.pickup_location) return null;
    return [parseFloat(ride.pickup_location.latitude), parseFloat(ride.pickup_location.longitude)];
  }, [ride]);

  const mapDropoffPosition = useMemo<LatLng | null>(() => {
    if (!ride?.dropoff_location) return null;
    return [parseFloat(ride.dropoff_location.latitude), parseFloat(ride.dropoff_location.longitude)];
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

  const handleLeave = async () => {
    if (!group) return;
    const isOwner = group.is_owner === true;
    const hasOthersJoined = group.matched_seats > 1;

    // Owner leaving with others joined: show transfer options first
    if (isOwner && hasOthersJoined) {
      setShowingTransferOptions(true);
      return;
    }

    const message = isOwner
      ? 'Are you sure you want to leave this group? The group will be cancelled as no members remain.'
      : 'Are you sure you want to leave this pakyawan group?';
    if (!confirm(message)) return;

    setIsLeaving(true);
    try {
      await pakyawanApi.leaveGroup(groupId!);
      showToast({ type: 'success', title: 'Left group' });
      navigate('/passenger/pakyawan');
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to leave group',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsLeaving(false);
    }
  };

  const handleCancel = async () => {
    if (!group) return;
    if (
      !confirm(
        'Are you sure you want to cancel this pakyawan group? This will cancel the underlying ride and cannot be undone.'
      )
    )
      return;

    setIsCancelling(true);
    try {
      await pakyawanApi.cancelGroup(groupId!);
      showToast({ type: 'success', title: 'Group cancelled' });
      navigate('/passenger/pakyawan');
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to cancel group',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleTransferOwnership = async (newOwnerId: string) => {
    setIsTransferring(true);
    try {
      // Step 1: Transfer ownership to the selected member
      await pakyawanApi.transferOwnership(groupId!, { new_owner_id: newOwnerId });
      showToast({ type: 'success', title: 'Ownership transferred' });

      // Step 2: Owner leaves (ownership already transferred, so backend
      // just removes the fare share and decrements matched_seats)
      await pakyawanApi.leaveGroup(groupId!);

      setShowingTransferOptions(false);
      navigate('/passenger/pakyawan');
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to transfer ownership',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsTransferring(false);
    }
  };

  const handleAskStart = async () => {
    if (!group) return;
    setIsVoting(true);
    try {
      const response = await pakyawanApi.askStartGroup(groupId!, {
        timer_seconds: 60,
      });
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
      setIsVoting(false);
    }
  };

  const handleVoteStart = async (choice: 'accept' | 'decline') => {
    if (!group) return;
    setIsVoting(true);
    try {
      const response = await pakyawanApi.voteStartGroup(groupId!, {
        choice,
      });
      setStartVote(response.start_vote);
      setMyVoteChoice(choice);
      showToast({
        type: 'success',
        title: 'Vote recorded',
        message: `You voted to ${choice === 'accept' ? 'accept' : 'decline'} starting the ride.`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to vote',
        message: err.response?.data?.error || 'Unknown error',
      });
    } finally {
      setIsVoting(false);
    }
  };

  const handleSubmitRating = async () => {
    if (!ride?.id || rating === 0) return;
    setIsVoting(true);
    try {
      await ratingApi.rateRide({
        ride_id: ride.id,
        rating_type: 'driver',
        rating,
        comment: '',
      });
      showToast({ type: 'success', title: 'Rating submitted', message: 'Thank you for rating your ride!' });
      setIsRatingSubmitted(true);
      setIsVoting(false);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to submit rating',
        message: err.response?.data?.error || 'Unknown error',
      });
      setIsVoting(false);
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
            <Button onClick={() => navigate('/passenger/pakyawan')} variant="primary">
              Back to Pakyawan
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isOwner = group.is_owner === true;
  const availableSeats = group.max_seats - group.matched_seats;
  const statusLabel = group.group_status === 'matched'
    ? (ride?.driver ? 'Matching' : 'Closed')
    : group.group_status
        .split('_')
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(' ');

  // Transfer member options (exclude current owner)
  const transferMembers = fareShares
    .filter((s) => s.passenger !== group.owner?.id)
    .map((s) => ({ id: s.passenger, name: s.passenger_name }));

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/passenger/pakyawan')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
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
        {isOwner && (
          <Badge variant="info" size="md">
            You own this group
          </Badge>
        )}
      </div>

      {/* Declined state banner */}
      {declined && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader
            title="No Driver Accepted"
            subtitle="The driver declined this pakyawan group ride."
          />
          <CardContent className="space-y-3">
            <p className="text-sm text-gray-600">
              The driver declined your group. The group has returned to {statusLabel} and is still
              available for other drivers to accept. You can continue waiting or cancel the group.
            </p>
            <Button
              onClick={loadAll}
              variant="outline"
              size="sm"
            >
              Refresh Group
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Ride Details */}
      <Card>
        <CardHeader title="Ride Details" subtitle="Your shared jeepney ride" />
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
              <p className="text-xs text-gray-500 mt-1">
                {availableSeats} available
              </p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500 uppercase font-medium">Estimated Fare</p>
              <p className="text-sm font-medium text-gray-900">
                ₱{ride?.fare_estimate || '—'}
              </p>
            </div>
            {ride.status === 'matched' && ride.driver_name && (
              <div className="bg-green-50 p-4 rounded-lg border border-green-100">
                <p className="text-xs text-green-600 uppercase font-medium">
                  Driver Accepted
                </p>
                <p className="text-sm font-medium text-gray-900">
                  {ride.driver_name}
                </p>
                {ride.driver_phone && (
                  <p className="text-xs text-gray-500 mt-1">
                    📞 {ride.driver_phone}
                  </p>
                )}
              </div>
            )}
            {ride.status === 'matched' && ride.driver_license_number && (
              <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                <p className="text-xs text-blue-600 uppercase font-medium">
                  Driver License
                </p>
                <p className="text-sm font-medium text-gray-900 break-all">
                  {ride.driver_license_number}
                </p>
              </div>
            )}
            {ride.status === 'matched' && ride.driver_badge_number && (
              <div className="bg-indigo-50 p-4 rounded-lg border border-indigo-100">
                <p className="text-xs text-indigo-600 uppercase font-medium">
                  Accreditation Badge
                </p>
                <p className="text-sm font-medium text-gray-900 break-all">
                  {ride.driver_badge_number}
                </p>
              </div>
            )}
            {ride.status === 'matched' && ride.driver_franchise_number && (
              <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
                <p className="text-xs text-purple-600 uppercase font-medium">
                  Franchise Number
                </p>
                <p className="text-sm font-medium text-gray-900 break-all">
                  {ride.driver_franchise_number}
                </p>
              </div>
            )}
          </div>
        </CardContent>
        <CardFooter>
          <Button
            onClick={loadAll}
            variant="ghost"
            size="sm"
          >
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
            subtitle="The driver has accepted your group and is heading to your pickup."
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
              dropoffPosition={mapDropoffPosition}
              routePolyline={mapRoutePolyline}
              height="400px"
              rideStatus={ride.status}
              etaMinutes={ride.legs?.[0]?.eta_minutes}
            />
          </CardContent>
        </Card>
      )}

      {/* Fare Breakdown (matched/ongoing/completed rides only) */}
      {ride && ['matched', 'ongoing', 'completed'].includes(ride.status) && fareShares.length > 0 && (
        <Card>
          <CardHeader
            title="Fare Breakdown"
            subtitle="Itemized shared fare components"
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
                <span className="text-sm font-medium text-gray-700">Per-passenger share</span>
                <span className="text-sm font-semibold text-sakay-green">
                  ₱{parseFloat(myFareShare?.share_amount || '0').toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>

            {/* My fare share breakdown */}
            <div className="bg-white p-4 rounded-lg border border-gray-100 shadow-sm">
              <p className="text-xs text-gray-500 uppercase font-medium mb-3">
                My Fare Share ({myFareShare?.passenger_name || 'You'})
              </p>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Base fare share</span>
                  <span className="font-mono text-gray-900">
                    ₱{parseFloat(myFareShare?.base_fare_share || '0').toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Distance fare share</span>
                  <span className="font-mono text-gray-900">
                    ₱{parseFloat(myFareShare?.distance_fare_share || '0').toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Booking fee</span>
                  <span className="font-mono text-gray-900">
                    ₱{parseFloat(myFareShare?.booking_fee_amount || '0').toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                {parseFloat(myFareShare?.surge_amount || '0') > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Surge amount</span>
                    <span className="font-mono text-amber-700">
                      ₱{parseFloat(myFareShare?.surge_amount || '0').toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}
                <div className="border-t pt-2 flex items-center justify-between text-sm font-semibold">
                  <span className="text-gray-900">Total share</span>
                  <span className="font-mono text-gray-900">
                    ₱{parseFloat(myFareShare?.share_amount || '0').toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-3">
                {myFareShare?.is_paid
                  ? 'Status: Paid'
                  : 'Status: Pending — pay your share to complete the ride.'}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payment → Rating → Receipt flow (completed rides only) */}
      {ride && ride.status === 'completed' && (
        <Card>
          <CardHeader
            title="Complete Your Ride"
            subtitle="Pay your fare share, rate the driver, and get your receipt"
          />
          <CardContent className="space-y-4">
            {/* My fare share payment */}
            {!myFareShare?.is_paid && myFareShare && (
              <FareSharePayButton
                fareShare={myFareShare}
                onPaid={() => loadAllRef.current()}
              />
            )}

            {/* Rate driver form (after payment, before rating) */}
            {myFareShare?.is_paid && (
              <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">
                  Rate Your Driver
                </h3>
                {rating === 0 && !isRatingSubmitted && (
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Button
                        key={star}
                        variant="outline"
                        size="sm"
                        aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
                        onClick={() => setRating(star)}
                        className={`h-auto w-auto p-2 ${
                          rating >= star
                            ? 'text-sakay-green border-sakay-green bg-sakay-green/10'
                            : 'text-gray-300 border-gray-300 hover:text-sakay-green hover:border-sakay-green'
                        }`}
                      >
                        <Star className="w-5 h-5 fill-current" />
                      </Button>
                    ))}
                    <span className="ml-2 text-sm text-gray-600">{rating} / 5</span>
                  </div>
                )}
                {rating > 0 && !isRatingSubmitted && (
                  <Button
                    onClick={handleSubmitRating}
                    disabled={isVoting}
                    variant="primary"
                    size="sm"
                    className="mt-3"
                  >
                    {isVoting ? 'Submitting...' : 'Submit Rating'}
                  </Button>
                )}
              </div>
            )}

            {/* Receipt after rating */}
            {isRatingSubmitted && (
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <h3 className="text-sm font-semibold text-green-800 mb-2">
                  Thank you for rating!
                </h3>
                <p className="text-sm text-green-700 mb-3">
                  Your receipt is available in the Receipts section of your
                  dashboard.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/passenger/receipts')}
                >
                  View Receipts
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Members */}
      <PakyawanGroupMembers group={group} fareShares={fareShares} />

      {/* Start Vote */}
      {group && ride && !['completed', 'cancelled', 'ongoing'].includes(ride.status) && (
        <Card>
          <CardHeader
            title="Start Vote"
            subtitle="Timer-based ride start confirmation"
          />
          <CardContent>
            {/* Driver: Ask to Start */}
            {group.group_status === 'matched' &&
              ride?.driver?.id === user?.id && !startVote && (
              <div className="mb-4">
                <Button
                  onClick={handleAskStart}
                  variant="primary"
                  size="sm"
                  disabled={isVoting}
                >
                  {isVoting ? 'Opening vote...' : 'Ask to Start'}
                </Button>
                <p className="text-xs text-gray-500 mt-1">
                  Request all group members to confirm starting the ride.
                </p>
              </div>
            )}

            {/* Active vote: timer + vote buttons */}
            {startVote && startVote.status === 'open' && (
              <div className="space-y-4">
                <PakyawanStartVoteTimer
                  startVote={startVote}
                  onVote={handleVoteStart}
                  isVoting={isVoting}
                  myVoteChoice={myVoteChoice}
                />
                <p className="text-xs text-gray-500">
                  Vote to confirm starting the ride. The driver may also
                  force-start at any time.
                </p>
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
                  <p className="text-xs text-green-700">
                    The driver force-started the ride.
                  </p>
                )}
                {startVote.status === 'expired' && (
                  <p className="text-xs text-amber-700">
                    The start vote expired. No action was taken.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      {ride && !['completed', 'cancelled', 'ongoing'].includes(ride.status) && (
        <Card>
          <CardHeader title="Group Actions" subtitle="Manage your pakyawan group" />
          <CardContent>
            <PakyawanGroupActions
              group={group}
              onLeave={handleLeave}
              onCancel={handleCancel}
              onTransferOwnership={handleTransferOwnership}
              isLeaving={isLeaving}
              isCancelling={isCancelling}
              isTransferring={isTransferring}
              transferMembers={
                showingTransferOptions && isOwner ? transferMembers : []
              }
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
};
