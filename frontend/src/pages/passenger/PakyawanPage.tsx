// Pakyawan Page - Feature #5 Step 5.6
// Main Pakyawan share-ride page for passengers with create group form and available groups list

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { pakyawanApi } from '../../services/pakyawanApi';
import type { PakyawanGroup } from '../../types';
import { PakyawanGroupList } from '../../components/pakyawan/PakyawanGroupList';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../contexts/ToastContext';

// Poll every 30 seconds to check for newly created groups from other passengers
const GROUP_LIST_POLL_INTERVAL = 30000;

export const PakyawanPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [groups, setGroups] = useState<PakyawanGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pakyawanApi.listGroups();
      // Filter out groups the current user created or already joined (is_owner)
      // and groups no longer accepting members (ongoing/completed/cancelled groups removed)
      const availableGroups = data.filter(
        (g) =>
          g.is_owner !== true &&
          (g.group_status === 'forming' || g.group_status === 'matched')
      );
      setGroups(availableGroups);
      setCreateError(null);
    } catch (error) {
      setCreateError('Failed to load available groups.');
      showToast({ type: 'error', title: 'Failed to load available groups.' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchGroups();

    // Live monitoring: poll for newly created groups from other passengers
    pollIntervalRef.current = setInterval(fetchGroups, GROUP_LIST_POLL_INTERVAL);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [fetchGroups]);

  const handleSelectGroup = (group: PakyawanGroup) => {
    navigate(`/passenger/pakyawan/groups/${group.id}`);
  };

  const handleJoinGroup = async (groupId: string) => {
    try {
      const group = groups.find((g) => g.id === groupId);
      if (group?.group_status !== 'forming' && group?.group_status !== 'matched') {
        showToast({ type: 'error', title: 'Group is closed to new members.' });
        return;
      }
      const result = await pakyawanApi.joinGroup({ group_id: groupId });
      // Update the joined group's matched_seats from the API response
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, matched_seats: result.group?.matched_seats ?? g.matched_seats + 1 }
            : g
        )
      );
      showToast({ type: 'success', title: `Joined group! Your fare share: ₱${result.share_amount}` });
      // Redirect to the group detail page so the passenger can track the ride
      navigate(`/passenger/pakyawan/groups/${groupId}`);
    } catch (error: any) {
      showToast({ type: 'error', title: error.response?.data?.error?.message || 'Failed to join group.' });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/passenger/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Pakyawan Share-Ride</h1>
            <p className="text-gray-600 mt-1">
              Share a ride with other passengers heading the same direction and split the fare.
            </p>
          </div>
        </div>
        <Button onClick={() => navigate('/passenger/book')} variant="primary">
          Book a New Ride
        </Button>
      </div>

      {/* Available Groups */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900">Available Groups</h2>
          <Button onClick={fetchGroups} variant="outline" size="sm" disabled={loading}>
            Refresh
          </Button>
        </div>
        <PakyawanGroupList
          groups={groups}
          onJoin={handleJoinGroup}
          onSelect={handleSelectGroup}
          loading={loading}
          disabled={false}
        />
      </div>
    </div>
  );
};
