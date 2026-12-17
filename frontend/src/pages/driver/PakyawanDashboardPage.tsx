// Pakyawan Dashboard Page - Feature #5 Step 5.6
// Driver view of available pakyawan groups to match with

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { pakyawanApi } from '../../services/pakyawanApi';
import type { PakyawanGroup } from '../../types';
import { PakyawanGroupList } from '../../components/pakyawan/PakyawanGroupList';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const PakyawanDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [groups, setGroups] = useState<PakyawanGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [matching, setMatching] = useState<string | null>(null);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pakyawanApi.listGroups();
      setGroups(data.filter((g) => g.group_status === 'forming'));
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load available groups.' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const handleMatchDriver = async (groupId: string) => {
    setMatching(groupId);
    try {
      await pakyawanApi.matchDriver(groupId);
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, group_status: 'matched' } : g
        )
      );
      showToast({ type: 'success', title: 'Driver matched to pakyawan group.' });
      navigate(`/driver/pakyawan/groups/${groupId}`);
    } catch (error: any) {
      showToast({ type: 'error', title: error.response?.data?.error || 'Failed to match driver.' });
    } finally {
      setMatching(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Pakyawan Groups</h1>
            <p className="text-gray-600 mt-1">
              Available share-ride groups you can match with as a driver.
            </p>
          </div>
        </div>
        <Button onClick={fetchGroups} variant="outline" size="sm" disabled={loading}>
          Refresh
        </Button>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-8">
          <span className="text-gray-500">Loading groups...</span>
        </div>
      )}

      {!loading && groups.length === 0 && (
        <div className="text-center py-12">
          <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
            <span className="text-xl">🚙</span>
          </div>
          <h3 className="text-lg font-medium text-gray-900">No groups available</h3>
          <p className="text-gray-500 mt-1">
            There are no pakyawan groups currently forming that need a driver.
          </p>
        </div>
      )}

      {!loading && groups.length > 0 && (
        <Card>
          <CardHeader
            title="Available Groups"
            subtitle={`Found ${groups.length} group(s) seeking a driver`}
          />
          <CardContent>
            <PakyawanGroupList
              groups={groups}
              onJoin={(groupId, _rideId) => handleMatchDriver(groupId)}
              loading={false}
              disabled={false}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
};
