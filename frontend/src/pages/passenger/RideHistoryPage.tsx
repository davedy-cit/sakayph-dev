// Ride History Page - Feature #9: Ratings, History & Admin
// Passenger ride history with ratings

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Truck,
  Star,
  CreditCard,
  AlertTriangle,
  Activity,
  ArrowRight,
  ChevronRight,
} from 'lucide-react';
import type { Ride } from '../../types';
import { rideApi } from '../../services/rideApi';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../contexts/ToastContext';

const STATUS_LABELS: Record<string, string> = {
  requested: 'Requested',
  matched: 'Matched',
  driver_en_route: 'Driver En Route',
  ongoing: 'Ongoing',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_COLORS: Record<string, string> = {
  requested: 'bg-blue-100 text-blue-700',
  matched: 'bg-blue-100 text-blue-700',
  driver_en_route: 'bg-purple-100 text-purple-700',
  ongoing: 'bg-orange-100 text-orange-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

export const RideHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [rides, setRides] = useState<Ride[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchRides = useCallback(async () => {
    try {
      const response = await rideApi.listRides();
      const rideList = response.rides || [];
      setRides(rideList);
      setCount(rideList.length);
    } catch (error: any) {
      showToast('error', 'Failed to load ride history', error?.response?.data?.detail || error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchRides();
  }, [fetchRides]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchRides();
  };

  const handleRateRide = (ride: Ride) => {
    navigate(`/passenger/rides/${ride.id}/rate`);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ride History</h1>
          <p className="text-gray-600 mt-1">{count} ride{count !== 1 ? 's' : ''} found</p>
        </div>
        <Button onClick={handleRefresh} disabled={refreshing}>
          <Clock className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Ride List */}
      <Card>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Activity className="w-8 h-8 animate-spin text-sakay-green" />
            </div>
          ) : rides.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400">
              <Clock className="w-12 h-12 mb-3" />
              <p>No ride history found.</p>
              <Button onClick={() => navigate('/passenger/book')} variant="outline">
                Book your first ride
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {rides.map((ride) => (
                <div
                  key={ride.id}
                  className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-100 hover:border-gray-200 transition-colors"
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="flex items-center gap-2">
                      <Truck className="w-5 h-5 text-gray-400" />
                      <span className="text-sm font-medium text-gray-600">{ride.mode_name}</span>
                    </div>
                    <div className="text-sm text-gray-500">
                      {ride.pickup_city} → {ride.dropoff_city}
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <Badge className={STATUS_COLORS[ride.status]}>
                        {STATUS_LABELS[ride.status] || ride.status}
                      </Badge>
                      {ride.status === 'completed' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRateRide(ride)}
                        >
                          <Star className="w-3 h-3 mr-1" /> Rate Ride
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-gray-900">
                      {ride.final_fare ? `₱${parseFloat(ride.final_fare).toFixed(2)}` : `₱${parseFloat(ride.fare_estimate).toFixed(2)}`}
                    </div>
                    <div className="text-xs text-gray-500">
                      {formatDate(ride.request_time)} • {formatTime(ride.request_time)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
        <CardFooter>
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">
              Showing {rides.length} of {count} rides
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/passenger/book')}
              disabled={loading}
            >
              Book New Ride
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

RideHistoryPage.displayName = 'RideHistoryPage';
