// Pakyawan Page - Feature #5 Step 5.6
// Main Pakyawan share-ride page for passengers with create group form and available groups list

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { pakyawanApi } from '../../services/pakyawanApi';
import type { PakyawanGroup } from '../../types';
import { PakyawanGroupList } from '../../components/pakyawan/PakyawanGroupList';
import { FareShareBreakdown } from '../../components/pakyawan/FareShareBreakdown';
import { FareShareList } from '../../components/pakyawan/FareShareList';
import type { FareShare } from '../../types';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const PakyawanPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [groups, setGroups] = useState<PakyawanGroup[]>([]);
  const [fareShares, setFareShares] = useState<FareShare[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<PakyawanGroup | null>(null);
  const [loading, setLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pakyawanApi.listGroups();
      setGroups(data);
      setCreateError(null);
      // Auto-select first available group if none selected
      if (!selectedGroup && data.length > 0) {
        setSelectedGroup(data[0]);
        await fetchFareShares(data[0].id);
      }
    } catch (error) {
      setCreateError('Failed to load available groups.');
      showToast({ type: 'error', title: 'Failed to load available groups.' });
    } finally {
      setLoading(false);
    }
  }, [showToast, selectedGroup]);

  const fetchFareShares = useCallback(async (groupId: string) => {
    try {
      const data = await pakyawanApi.listFareShares(groupId);
      setFareShares(data);
    } catch (error) {
      setFareShares([]);
      showToast({ type: 'error', title: 'Failed to load fare shares.' });
    }
  }, [showToast]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const handleSelectGroup = async (group: PakyawanGroup) => {
    setSelectedGroup(group);
    await fetchFareShares(group.id);
  };

  const handleJoinGroup = async (groupId: string, rideId: string) => {
    try {
      const result = await pakyawanApi.joinGroup({ group_id: groupId, ride_id: rideId });
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, matched_seats: g.matched_seats + 1 }
            : g
        )
      );
      showToast({ type: 'success', title: `Joined group! Your fare share: ₱${result.share_amount}` });
      // Refresh groups and fare shares
      await fetchGroups();
    } catch (error: any) {
      showToast({ type: 'error', title: error.response?.data?.error || 'Failed to join group.' });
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

      {/* Fare Sharing Breakdown */}
      {selectedGroup ? (
        <div className="flex flex-col lg:flex-row gap-8">
          <Card className="flex-1">
            <CardHeader title="Fare Sharing" subtitle={`Split fare among ${selectedGroup.matched_seats} passenger(s) in "${selectedGroup.direction}"`} />
            <CardContent>
              {fareShares.length > 0 ? (
                <>
                  <FareShareBreakdown
                    totalFare={
                      fareShares.reduce((sum, s) => sum + parseFloat(s.share_amount), 0).toFixed(2)
                    }
                    passengerCount={fareShares.length}
                    sharePerPassenger={
                      fareShares.length > 0
                        ? (
                          fareShares.reduce((sum, s) => sum + parseFloat(s.share_amount), 0) /
                          fareShares.length
                        ).toFixed(2)
                        : '0.00'
                    }
                    paidCount={fareShares.filter((s) => s.is_paid).length}
                    unpaidCount={fareShares.filter((s) => !s.is_paid).length}
                  />
                  <div className="mt-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-3">Passenger Shares</h3>
                    <FareShareList fareShares={fareShares} />
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                    <span className="text-xl">💳</span>
                  </div>
                  <h3 className="text-lg font-medium text-gray-900">No fare shares yet</h3>
                  <p className="text-gray-500 mt-1">
                    Fare shares will appear here once passengers join this pakyawan group.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-8">
          <Card className="flex-1">
            <CardHeader title="Fare Sharing" subtitle="Split fare among group passengers" />
            <CardContent>
              <div className="text-center py-8">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <span className="text-xl">👥</span>
                </div>
                <h3 className="text-lg font-medium text-gray-900">No group selected</h3>
                <p className="text-gray-500 mt-1">
                  Select a pakyawan group from the list above to view its fare sharing breakdown.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
