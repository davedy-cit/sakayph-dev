// Passenger Reports Page - Feature #7 Step 7.5
// Reports & Analytics page for passengers with ride statistics, spending breakdown, and ratings

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  FileText,
  CreditCard,
  Users,
  Receipt,
  TrendingUp,
  PieChart,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { Bar, Line, Doughnut, Pie } from 'react-chartjs-2';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
  Legend,
  Chart as ChartJS,
} from 'chart.js';
import 'chartjs-adapter-date-fns';
import type {
  PassengerReportSummary,
  PassengerReportHistoryItem,
  PassengerSpendingBreakdown,
} from '../../types';
import { passengerReportsApi } from '../../services/analyticsApi';
import { paymentApi } from '../../services/paymentApi';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

export const PassengerReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  // State
  const [summary, setSummary] = useState<PassengerReportSummary | null>(null);
  const [history, setHistory] = useState<PassengerReportHistoryItem[]>([]);
  const [spending, setSpending] = useState<PassengerSpendingBreakdown | null>(null);
  const [walletBalance, setWalletBalance] = useState<string>('0.00');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // --- Data Fetching ---

  const fetchSummary = useCallback(async () => {
    try {
      const params: { startDate?: string; endDate?: string } = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const data = await passengerReportsApi.getSummary(params);
      setSummary(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load report summary.' });
    }
  }, [showToast, startDate, endDate]);

  const fetchHistory = useCallback(async () => {
    try {
      const params: { startDate?: string; endDate?: string } = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const data = await passengerReportsApi.getHistory(params);
      setHistory(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load ride history.' });
    }
  }, [showToast, startDate, endDate]);

  const fetchSpending = useCallback(async () => {
    try {
      const params: { startDate?: string; endDate?: string } = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const data = await passengerReportsApi.getSpending(params);
      setSpending(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load spending breakdown.' });
    }
  }, [showToast, startDate, endDate]);

  const fetchWallet = useCallback(async () => {
    try {
      const data = await paymentApi.getWalletBalance();
      setWalletBalance(data.balance);
    } catch (error) {
      // Wallet may not exist yet
      setWalletBalance('0.00');
    }
  }, []);

  const loadAllData = useCallback(async () => {
    await Promise.allSettled([
      fetchSummary(),
      fetchHistory(),
      fetchSpending(),
      fetchWallet(),
    ]);
  }, [fetchSummary, fetchHistory, fetchSpending, fetchWallet]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAllData();
    setRefreshing(false);
  };

  useEffect(() => {
    loadAllData()
      .then(() => setLoading(false))
      .catch(() => setLoading(false));
  }, [loadAllData]);

  // --- Computed values ---

  const completedRides = summary?.completed_rides || 0;
  const totalRides = summary?.total_rides || 0;
  const cancelledRides = summary?.cancelled_rides || 0;
  const totalSpent = parseFloat(summary?.total_spent || '0');
  const averageFare = parseFloat(summary?.average_fare || '0');

  // Status colors
  const statusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700';
      case 'ongoing': return 'bg-blue-100 text-blue-700';
      case 'matched': return 'bg-yellow-100 text-yellow-700';
      case 'requested': return 'bg-indigo-100 text-indigo-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-600';
    }
  };

  const formatCurrency = (value: string) => {
    return parseFloat(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-sakay-green border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-600">Loading reports...</p>
        </div>
      </div>
    );
  }

  // Chart data
  const statusChartData = {
    labels: (summary?.rides_by_status || []).map((s) => s.status_label) || [],
    datasets: [
      {
        label: 'Rides by Status',
        data: (summary?.rides_by_status || []).map((s) => s.count) || [],
        backgroundColor: [
          '#3b82f6', // blue - requested
          '#10b981', // green - completed
          '#ef4444', // red - cancelled
          '#f59e0b', // yellow - matched
          '#6366f1', // indigo - driver_en_route
          '#8b5cf6', // purple - ongoing
        ],
        borderWidth: 0,
        borderRadius: 6,
      },
    ],
  };

  const modeChartData = {
    labels: (summary?.rides_by_mode || []).map((m) => m.mode_name) || [],
    datasets: [
      {
        label: 'Rides by Mode',
        data: (summary?.rides_by_mode || []).map((m) => m.count) || [],
        backgroundColor: [
          '#3b82f6',
          '#10b981',
          '#f59e0b',
          '#ef4444',
          '#8b5cf6',
          '#ec4899',
        ],
        borderWidth: 0,
        borderRadius: 6,
      },
    ],
  };

  const ratingsGivenChartData = {
    labels: (summary?.ratings_given || []).map((r) => `${r.score}★`) || [],
    datasets: [
      {
        label: 'Ratings Given',
        data: (summary?.ratings_given || []).map((r) => r.count) || [],
        backgroundColor: '#10b981',
        borderWidth: 0,
        borderRadius: 6,
      },
    ],
  };

  const spendingChartData = {
    labels: (spending?.by_payment_method || []).map((m) => m.method_label) || [],
    datasets: [
      {
        label: 'Spending by Payment Method',
        data: (spending?.by_payment_method || []).map((m) => parseFloat(m.total)) || [],
        backgroundColor: [
          '#3b82f6',
          '#10b981',
          '#f59e0b',
          '#ef4444',
          '#8b5cf6',
        ],
        borderWidth: 0,
        borderRadius: 6,
      },
    ],
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <BarChart3 className="w-6 h-6 text-sakay-green" />
              <h1 className="text-xl font-bold text-gray-900">Passenger Reports</h1>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/passenger/dashboard')}
              >
                Back to Dashboard
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                isLoading={refreshing}
                leftIcon={<RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />}
              >
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Date Range Filter */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-6">
        <div className="bg-white border border-gray-100 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500">Filter by date:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-sakay-green focus:border-transparent outline-none"
              />
              <span className="text-xs text-gray-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-sakay-green focus:border-transparent outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                isLoading={refreshing}
              >
                Apply Filter
              </Button>
              {(startDate || endDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                    handleRefresh();
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
            <div className="text-sm text-gray-500">
              {startDate || endDate
                ? `Showing: ${startDate || 'start'} → ${endDate || 'end'}`
                : 'Showing: All time'}
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <div className="bg-gradient-to-r from-sakay-green to-green-700 rounded-2xl p-6 sm:p-8 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold">
                  Ride Reports & Analytics
                </h2>
                <p className="text-green-100 mt-1">
                  Your complete ride history, spending breakdown, and rating insights.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <p className="text-3xl font-bold">{totalRides}</p>
                  <p className="text-green-100 text-sm">Total Rides</p>
                </div>
                <div className="w-px h-12 bg-green-300 mx-4" />
                <div className="text-center">
                  <p className="text-3xl font-bold">₱{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  <p className="text-green-100 text-sm">Total Spent</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader
              title="Total Rides"
              subtitle="All booked rides"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">{totalRides}</p>
                  <p className="text-xs text-gray-500">
                    {completedRides} completed • {cancelledRides} cancelled
                  </p>
                </div>
                <Clock className="w-10 h-10 text-sakay-green" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Completed Rides"
              subtitle="Successfully finished trips"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-green-600">{completedRides}</p>
                  <p className="text-xs text-gray-500">
                    {totalRides > 0 ? Math.round((completedRides / totalRides) * 100) : 0}% completion rate
                  </p>
                </div>
                <CheckCircle2 className="w-10 h-10 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Total Spent"
              subtitle="On completed rides"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">
                    ₱{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-gray-500">
                    Avg: ₱{averageFare.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <CreditCard className="w-10 h-10 text-sakay-green" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Wallet Balance"
              subtitle="Available for rides"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">
                    ₱{parseFloat(walletBalance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-gray-500">
                    Top up to book more rides
                  </p>
                </div>
                <Users className="w-10 h-10 text-sakay-green" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Ride Status Distribution */}
          <Card>
            <CardHeader title="Rides by Status" />
            <CardContent>
              <div className="h-64 w-full">
                {(summary?.rides_by_status || []).length > 0 ? (
                  <Doughnut
                    data={statusChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { position: 'bottom', labels: { font: { size: 12 } } },
                        title: { display: false },
                      },
                      cutout: '70%',
                    }}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                    No data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Rides by Mode */}
          <Card>
            <CardHeader title="Rides by Mode" />
            <CardContent>
              <div className="h-64 w-full">
                {(summary?.rides_by_mode || []).length > 0 ? (
                  <Pie
                    data={modeChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { position: 'bottom', labels: { font: { size: 12 } } },
                        title: { display: false },
                      },
                    }}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                    No data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Ratings & Spending Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Ratings Given */}
          <Card>
            <CardHeader title="Ratings Given (to Drivers)" />
            <CardContent>
              <div className="h-64 w-full">
                {(summary?.ratings_given || []).some((r) => r.count > 0) ? (
                  <Bar
                    data={ratingsGivenChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { display: false },
                        title: { display: false },
                      },
                      scales: {
                        y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 11 } } },
                        x: { ticks: { font: { size: 11 } } },
                      },
                    }}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                    No ratings given yet
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Spending by Payment Method */}
          <Card>
            <CardHeader title="Spending by Payment Method" />
            <CardContent>
              <div className="h-64 w-full">
                {(spending?.by_payment_method || []).some((m) => parseFloat(m.total) > 0) ? (
                  <Bar
                    data={spendingChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { display: false },
                        title: { display: false },
                      },
                      scales: {
                        y: { beginAtZero: true, ticks: { font: { size: 11 } } },
                        x: { ticks: { font: { size: 11 } } },
                      },
                    }}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                    No spending data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Summary Statistics */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Card>
            <CardHeader title="Ride Status Breakdown" />
            <CardContent>
              <div className="space-y-3">
                {(summary?.rides_by_status || []).map((s) => (
                  <div key={s.status} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <Badge variant={s.status === 'completed' ? 'success' : s.status === 'cancelled' ? 'danger' : 'primary'} size="sm">
                        {s.status_label}
                      </Badge>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">{s.count}</p>
                      <p className="text-xs text-gray-500">
                        {totalRides > 0 ? Math.round((s.count / totalRides) * 100) : 0}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Rating Distribution" />
            <CardContent>
              <div className="space-y-3">
                {[...(summary?.ratings_given || []).map((r) => ({ ...r, __source: 'given' as const })),
                  ...(summary?.ratings_received || []).map((r) => ({ ...r, __source: 'received' as const }))].map((r) => (
                  <div key={`${r.__source}-${r.score}-${r.label}`} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-medium">{r.label}</span>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">{r.count}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Spending Breakdown */}
        {spending && (
          <Card>
            <CardHeader title="Spending Breakdown" />
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {spending.by_payment_method.map((m) => (
                  <div key={m.method} className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                    <div className="flex justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700 capitalize">
                        {m.method_label}
                      </span>
                      <span className="text-sm font-bold text-gray-900">
                        ₱{formatCurrency(m.total)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 bg-gray-200 rounded-full flex-1">
                        <div
                          className="h-full bg-sakay-green rounded-full"
                          style={{
                            width: `${
                              spending.by_payment_method.length > 0
                                ? Math.min(
                                    (parseFloat(m.total) /
                                      Math.max(
                                        ...spending.by_payment_method.map(
                                          (pm) => parseFloat(pm.total)
                                        ),
                                        1
                                      )
                                    ) *
                                    100,
                                    100
                                  )
                                : 0
                            }%`
                          }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">{m.count} ride{m.count !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recent Ride History */}
        <Card>
          <CardHeader
            title="Recent Ride History"
            subtitle={history.length > 0 ? `Showing latest ${Math.min(history.length, 10)} ride(s)` : 'No rides yet'}
            action={
              history.length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => navigate('/passenger/history')}>
                  View All History
                </Button>
              ) : null
            }
          />
          <CardContent>
            {history.length === 0 ? (
              <div className="text-center py-8">
                <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-gray-900 mb-1">No rides yet</h3>
                <p className="text-gray-500 mb-6">Book your first ride to get started</p>
                <Button variant="primary" size="sm" onClick={() => navigate('/passenger/book')}>
                  Book a Ride
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100">
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Route</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Status</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500 text-right">Fare</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Mode</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Date</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.slice(0, 10).map((ride) => (
                      <tr key={ride.id} className="border-b border-gray-50 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm text-gray-700 truncate max-w-[150px]">
                          {ride.pickup} → {ride.dropoff}
                        </td>
                        <td className="py-3 px-4 text-sm">
                          <Badge variant="primary" className={statusColor(ride.status)}>
                            {ride.status_display}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-sm font-medium text-gray-900 text-right">
                          ₱{formatCurrency(ride.fare)}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-700 capitalize">
                          {ride.mode}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-500">
                          {formatDate(ride.request_time)}
                        </td>
                        <td className="py-3 px-4 text-sm">
                          {ride.passenger_rated ? (
                            <span className="text-green-600 font-medium">
                              ★ {ride.passenger_rating_score}
                            </span>
                          ) : ride.driver_rated ? (
                            <span className="text-blue-600 font-medium">
                              Rated by driver: {ride.driver_rating_score}
                            </span>
                          ) : (
                            <span className="text-gray-400 text-sm">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default PassengerReportsPage;
