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
  const [loading, setLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pakyawanApi.listGroups();
      setGroups(data);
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
  }, [fetchGroups]);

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
          loading={loading}
          disabled={false}
        />
      </div>

      {/* Fare Sharing Breakdown */}
      <div className="flex flex-col lg:flex-row gap-8">
        <Card className="flex-1">
          <CardHeader title="Fare Sharing" subtitle="Split fare among group passengers" />
          <CardContent>
            <FareShareBreakdown
              totalFare="240.00"
              passengerCount={fareShares.length || 4}
              sharePerPassenger={
                fareShares.length > 0
                  ? fareShares.reduce((sum, s) => sum + parseFloat(s.share_amount), 0).toFixed(2)
                  : '60.00'
              }
              paidCount={fareShares.filter((s) => s.is_paid).length}
              unpaidCount={fareShares.filter((s) => !s.is_paid).length}
            />
            {fareShares.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">Passenger Shares</h3>
                <FareShareList fareShares={fareShares} />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
