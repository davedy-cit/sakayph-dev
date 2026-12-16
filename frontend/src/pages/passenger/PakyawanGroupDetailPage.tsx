// Pakyawan Group Detail Page
// Dedicated page for viewing and managing a specific Pakyawan share-ride group.
// Path: /passenger/pakyawan/groups/:groupId

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { pakyawanApi } from '../../services/pakyawanApi';
import { rideApi } from '../../services/rideApi';
import type { PakyawanGroup } from '../../types';
import type { FareShare } from '../../types';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { PakyawanGroupMembers } from '../../components/pakyawan/PakyawanGroupMembers';
import { PakyawanGroupActions } from '../../components/pakyawan/PakyawanGroupActions';
import { useToast } from '../../contexts/ToastContext';

export const PakyawanGroupDetailPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { groupId } = useParams<{ groupId: string }>();

  const [group, setGroup] = useState<PakyawanGroup | null>(null);
  const [ride, setRide] = useState<any>(null);
  const [fareShares, setFareShares] = useState<FareShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [showingTransferOptions, setShowingTransferOptions] = useState(false);

  const loadGroup = useCallback(async () => {
    try {
      const data = await pakyawanApi.getGroup(groupId!);
      setGroup(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load group.');
      showToast({ type: 'error', title: 'Failed to load group details.' });
    }
  }, [groupId, showToast]);

  const loadRide = useCallback(async () => {
    if (!group) return;
    try {
      const response = await rideApi.getRide(group.ride);
      setRide(response.ride || response);
    } catch (err: any) {
      console.warn('Failed to load ride details:', err.response?.data?.error || err.message);
    }
  }, [group]);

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
    await loadGroup();
    await loadRide();
    await loadFareShares();
    setLoading(false);
  }, [loadGroup, loadRide, loadFareShares]);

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
          const rideId = ride?.id;

          if (status === 'matched') {
            console.log(`[PakyawanGroupDetailPage] Ride matched, navigating to tracking`);
            showToast({
              type: 'info',
              title: 'Ride Matched',
              message: 'A driver has accepted your pakyawan group ride.',
            });
            if (rideId) navigate(`/passenger/rides/${rideId}`);
          } else if (status === 'ongoing') {
            console.log(`[PakyawanGroupDetailPage] Ride ongoing, navigating to tracking`);
            showToast({
              type: 'success',
              title: 'Ride Started',
              message: 'Your pakyawan ride is now in progress.',
            });
            if (rideId) navigate(`/passenger/rides/${rideId}`);
          } else if (status === 'completed') {
            console.log(`[PakyawanGroupDetailPage] Ride completed, navigating to payment`);
            showToast({
              type: 'success',
              title: 'Ride Completed',
              message: 'Your pakyawan ride has ended.',
            });
            if (rideId) navigate(`/passenger/payment/${rideId}`);
          } else if (status === 'cancelled') {
            console.log(`[PakyawanGroupDetailPage] Ride cancelled, returning to pakyawan list`);
            showToast({
              type: 'error',
              title: 'Ride Cancelled',
              message: 'Your pakyawan group ride has been cancelled.',
            });
            navigate('/passenger/pakyawan');
          }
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
  const statusLabel = group.group_status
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
          <Badge variant="secondary" size="md">
            You own this group
          </Badge>
        )}
      </div>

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
          </div>
        </CardContent>
        <CardFooter>
          {ride?.id && (
            <Button
              onClick={() => navigate(`/passenger/rides/${ride.id}`)}
              variant="outline"
              size="sm"
            >
              Track Ride
            </Button>
          )}
          <Button
            onClick={loadAll}
            variant="ghost"
            size="sm"
          >
            Refresh
          </Button>
        </CardFooter>
      </Card>

      {/* Members */}
      <PakyawanGroupMembers group={group} fareShares={fareShares} />

      {/* Actions */}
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
    </div>
  );
};
