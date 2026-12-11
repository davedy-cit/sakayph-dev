// Admin Dashboard Page - Feature #9: Ratings, History & Admin
// Admin dashboard with system metrics, driver performance, surge summary, pending accreditations

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  User,
  Clock,
  Truck,
  Zap,
  AlertCircle,
  CheckCircle2,
  Activity,
  LayoutDashboard,
  PieChart,
} from 'lucide-react';
import type { SystemMetrics, DriverPerformance, SurgePeriodSummary, PendingAccreditation } from '../../types';
import { adminApi } from '../../services/analyticsApi';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../contexts/ToastContext';

const formatCurrency = (value: string) => {
  return `₱${parseFloat(value).toFixed(2)}`;
};

export const AdminDashboardPage: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [driverPerformance, setDriverPerformance] = useState<DriverPerformance[]>([]);
  const [surgeSummary, setSurgeSummary] = useState<SurgePeriodSummary[]>([]);
  const [pendingAccreditations, setPendingAccreditations] = useState<PendingAccreditation[]>([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const fetchDashboardData = useCallback(async () => {
    try {
      const [metricsData, driverData, surgeData, pendingData] = await Promise.all([
        adminApi.getSystemMetrics(),
        adminApi.getDriverPerformance(),
        adminApi.getSurgeSummary(),
        adminApi.getPendingAccreditations(),
      ]);

      setMetrics(metricsData);
      setDriverPerformance(driverData);
      setSurgeSummary(surgeData);
      setPendingAccreditations(pendingData);
    } catch (error: any) {
      showToast('error', 'Failed to load dashboard data', error?.response?.data?.detail || error.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <Activity className="w-10 h-10 animate-spin text-sakay-green mb-4" />
        <p className="text-gray-600">Loading admin dashboard...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <p className="text-gray-600 mt-1">
          Platform overview, driver performance, surge pricing, and pending accreditations.
        </p>
      </div>

      {/* System Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader
            title={String(metrics?.total_users ?? 0)}
            subtitle="Total Users"
            action={<Users className="w-6 h-6 text-sakay-green" />}
            className="flex flex-row items-center justify-between"
          />
          <CardFooter>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Drivers: {metrics?.total_drivers ?? 0}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                Passengers: {metrics?.total_passengers ?? 0}
              </Badge>
            </div>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader
            title={String(metrics?.total_rides ?? 0)}
            subtitle="Total Rides"
            action={<Clock className="w-6 h-6 text-sakay-green" />}
            className="flex flex-row items-center justify-between"
          />
          <CardFooter>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Completed: {metrics?.completed_rides ?? 0}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                Cancelled: {metrics?.cancelled_rides ?? 0}
              </Badge>
            </div>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader
            title={formatCurrency(metrics?.total_revenue ?? '0')}
            subtitle="Total Revenue"
            action={<Truck className="w-6 h-6 text-sakay-green" />}
            className="flex flex-row items-center justify-between"
          />
          <CardFooter>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Platform Fee: {formatCurrency(metrics?.platform_fee_revenue ?? '0')}
              </Badge>
            </div>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader
            title={String(metrics?.active_surge_periods ?? 0)}
            subtitle="Active Surge Periods"
            action={<Zap className="w-6 h-6 text-sakay-green" />}
            className="flex flex-row items-center justify-between"
          />
          <CardFooter>
            <Badge variant={metrics?.active_surge_periods! > 0 ? 'default' : 'secondary'} className="text-xs">
              {metrics?.active_surge_periods! > 0 ? 'Active' : 'None'}
            </Badge>
          </CardFooter>
        </Card>
      </div>

      {/* Driver Performance */}
      <Card>
        <CardHeader
          title="Driver Performance"
          action={<PieChart className="w-5 h-5 text-gray-400" />}
        />
        <CardContent>
          {driverPerformance.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <User className="w-8 h-8 mb-2" />
              <p>No driver data available.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Driver</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Trips</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Avg Rating</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Earnings</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Accreditation</th>
                  </tr>
                </thead>
                <tbody>
                  {driverPerformance.map((driver) => (
                    <tr key={driver.driver_id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm font-medium text-gray-900">{driver.driver_name}</td>
                      <td className="py-3 px-4 text-sm">{driver.total_trips}</td>
                      <td className="py-3 px-4 text-sm">{driver.average_rating}</td>
                      <td className="py-3 px-4 text-sm">{formatCurrency(driver.total_earnings)}</td>
                      <td className="py-3 px-4 text-sm">
                        <Badge
                          className={
                            driver.accreditation_status === 'verified'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-yellow-100 text-yellow-700'
                          }
                        >
                          {driver.accreditation_status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Surge Summary */}
        <Card>
          <CardHeader
            title="Surge Summary by Type"
            action={<Activity className="w-5 h-5 text-gray-400" />}
          />
          <CardContent>
            {surgeSummary.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <Zap className="w-8 h-8 mb-2" />
                <p>No surge data available.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {surgeSummary.map((summary) => (
                  <div key={summary.surge_type} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{summary.surge_type}</div>
                      <div className="text-xs text-gray-500">{summary.active_count} active</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-gray-900">{summary.average_multiplier}x</div>
                      <div className="text-xs text-gray-500">{summary.total_affected_rides} rides</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pending Accreditations */}
        <Card>
          <CardHeader
            title="Pending Accreditations"
            action={<AlertCircle className="w-5 h-5 text-orange-500" />}
          />
          <CardContent>
            {pendingAccreditations.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <CheckCircle2 className="w-8 h-8 mb-2" />
                <p>No pending accreditations.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingAccreditations.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{acc.driver_name}</div>
                      <div className="text-xs text-gray-500">{acc.lgu_code || 'No LGU'} • Badge: {acc.badge_number}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-gray-500">{new Date(acc.submitted_at).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

AdminDashboardPage.displayName = 'AdminDashboardPage';
