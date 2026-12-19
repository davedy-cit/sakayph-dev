// Driver Reports Page - Feature #7 Step 7.5
// Reports & Analytics page for drivers with earnings, trip statistics, and ratings

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  Wallet,
  CreditCard,
  Users,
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
  DriverEarningsSummary,
  DriverEarningsHistory,
} from '../../types';
import {
  driverReportsApi,
  ratingApi,
} from '../../services/analyticsApi';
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

export const DriverReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  // State
  const [summary, setSummary] = useState<DriverEarningsSummary | null>(null);
  const [history, setHistory] = useState<DriverEarningsHistory[]>([]);
  const [walletBalance, setWalletBalance] = useState<string>('0.00');
  const [payouts, setPayouts] = useState<any[]>([]);
  const [ratings, setRatings] = useState<any[]>([]);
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
      const data = await driverReportsApi.getEarningsSummary(params);
      setSummary(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load earnings summary.' });
    }
  }, [showToast, startDate, endDate]);

  const fetchHistory = useCallback(async () => {
    try {
      const params: { startDate?: string; endDate?: string } = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const data = await driverReportsApi.getEarningsHistory(params);
      setHistory(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load earnings history.' });
    }
  }, [showToast, startDate, endDate]);

  const fetchWallet = useCallback(async () => {
    try {
      const data = await paymentApi.getWalletBalance();
      setWalletBalance(data.balance);
    } catch (error) {
      setWalletBalance('0.00');
    }
  }, []);

  const fetchPayouts = useCallback(async () => {
    try {
      const data = await paymentApi.listPayouts();
      setPayouts(data.results || data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load payout history.' });
    }
  }, [showToast]);

  const fetchRatings = useCallback(async () => {
    try {
      const data = await ratingApi.getReceivedRatings();
      setRatings(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load ratings.' });
    }
  }, [showToast]);

  const loadAllData = useCallback(async () => {
    await Promise.allSettled([
      fetchSummary(),
      fetchHistory(),
      fetchWallet(),
      fetchPayouts(),
      fetchRatings(),
    ]);
  }, [fetchSummary, fetchHistory, fetchWallet, fetchPayouts, fetchRatings]);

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

  const totalTrips = summary?.total_trips || 0;
  const completedTrips = summary?.completed_trips || 0;
  const cancelledTrips = summary?.cancelled_trips || 0;
  const grossEarnings = parseFloat(summary?.gross_earnings || '0');
  const netEarnings = parseFloat(summary?.net_earnings || '0');
  const averageFare = parseFloat(summary?.average_fare || '0');
  const averageRating = parseFloat(summary?.average_rating || '0');
  const surgeEarnings = parseFloat(summary?.surge_earnings || '0');
  const tips = parseFloat(summary?.tips || '0');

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

  const formatCurrency = (value: string | number) => {
    return parseFloat(value as string).toLocaleString(undefined, {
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
  const earningsChartData = {
    labels: history.map((h) => formatDate(h.date)) || [],
    datasets: [
      {
        label: 'Daily Earnings',
        data: history.map((h) => parseFloat(h.net_earnings)) || [],
        backgroundColor: '#10b981',
        borderColor: '#10b981',
        borderWidth: 2,
        borderRadius: 6,
        fill: false,
        tension: 0.4,
      },
    ],
  };

  const tripStatusChartData = {
    labels: ['Completed', 'Cancelled', 'Requested'],
    datasets: [
      {
        label: 'Trips by Status',
        data: [completedTrips, cancelledTrips, Math.max(0, totalTrips - completedTrips - cancelledTrips)],
        backgroundColor: ['#10b981', '#ef4444', '#3b82f6'],
        borderWidth: 0,
        borderRadius: 6,
      },
    ],
  };

  const ratingsChartData = {
    labels: ['5★', '4★', '3★', '2★', '1★'],
    datasets: [
      {
        label: 'Ratings Received',
        data: [
          ratings.filter((r: any) => r.score === 5).length,
          ratings.filter((r: any) => r.score === 4).length,
          ratings.filter((r: any) => r.score === 3).length,
          ratings.filter((r: any) => r.score === 2).length,
          ratings.filter((r: any) => r.score === 1).length,
        ],
        backgroundColor: ['#10b981', '#84cc16', '#f59e0b', '#ef4444', '#dc2626'],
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
              <h1 className="text-xl font-bold text-gray-900">Driver Reports</h1>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/driver/dashboard')}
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
                  Driver Reports & Analytics
                </h2>
                <p className="text-green-100 mt-1">
                  Your earnings, trip statistics, and rating insights.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <p className="text-3xl font-bold">{totalTrips}</p>
                  <p className="text-green-100 text-sm">Total Trips</p>
                </div>
                <div className="w-px h-12 bg-green-300 mx-4" />
                <div className="text-center">
                  <p className="text-3xl font-bold">₱{netEarnings.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  <p className="text-green-100 text-sm">Net Earnings</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader
              title="Total Trips"
              subtitle="All trips you've driven"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">{totalTrips}</p>
                  <p className="text-xs text-gray-500">
                    {completedTrips} completed • {cancelledTrips} cancelled
                  </p>
                </div>
                <Clock className="w-10 h-10 text-sakay-green" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Gross Earnings"
              subtitle="Before platform fee"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">
                    ₱{formatCurrency(grossEarnings)}
                  </p>
                  <p className="text-xs text-gray-500">
                    Platform fee: ₱{formatCurrency(grossEarnings - netEarnings)}
                  </p>
                </div>
                <Wallet className="w-10 h-10 text-sakay-green" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Net Earnings"
              subtitle="After platform fee"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-green-600">
                    ₱{formatCurrency(netEarnings)}
                  </p>
                  <p className="text-xs text-gray-500">
                    Avg: ₱{averageFare.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <CreditCard className="w-10 h-10 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Average Rating"
              subtitle="From passenger reviews"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">
                    {averageRating.toFixed(1)}
                  </p>
                  <p className="text-xs text-gray-500">
                    {ratings.length} rating{ratings.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <CheckCircle2 className="w-10 h-10 text-yellow-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Earnings Over Time */}
          <Card>
            <CardHeader title="Earnings Over Time" />
            <CardContent>
              <div className="h-64 w-full">
                {history.length > 0 ? (
                  <Line
                    data={earningsChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { display: false },
                        title: { display: false },
                      },
                      scales: {
                        y: {
                          beginAtZero: true,
                          ticks: {
                            callback: (value: any) => '₱' + value,
                            font: { size: 11 },
                          },
                        },
                        x: { ticks: { font: { size: 11 } } },
                      },
                    }}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                    No earnings data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Trip Status Distribution */}
          <Card>
            <CardHeader title="Trips by Status" />
            <CardContent>
              <div className="h-64 w-full">
                {totalTrips > 0 ? (
                  <Doughnut
                    data={tripStatusChartData}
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
                    No trip data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Ratings Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Card>
            <CardHeader title="Ratings Received" />
            <CardContent>
              <div className="h-64 w-full">
                {ratings.length > 0 ? (
                  <Bar
                    data={ratingsChartData}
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
                    No ratings received yet
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Earnings Breakdown */}
          <Card>
            <CardHeader title="Earnings Breakdown" />
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Gross Earnings</p>
                    <p className="text-xs text-gray-500">Total before fees</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900">₱{formatCurrency(grossEarnings)}</p>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Platform Fee</p>
                    <p className="text-xs text-gray-500">20% of gross</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900">
                    -₱{formatCurrency(grossEarnings - netEarnings)}
                  </p>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Surge Earnings</p>
                    <p className="text-xs text-gray-500">From surge pricing</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900">₱{formatCurrency(surgeEarnings)}</p>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Tips</p>
                    <p className="text-xs text-gray-500">From passengers</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900">₱{formatCurrency(tips)}</p>
                </div>
                <div className="flex items-center justify-between p-3 bg-green-50 border border-green-100 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-green-800">Net Earnings</p>
                    <p className="text-xs text-green-600">Your take-home pay</p>
                  </div>
                  <p className="text-sm font-bold text-green-800">
                    ₱{formatCurrency(netEarnings)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Payouts */}
        <Card>
          <CardHeader
            title="Recent Payouts"
            subtitle={payouts.length > 0 ? `Latest ${Math.min(payouts.length, 5)} payout(s)` : 'No payouts yet'}
            action={
              payouts.length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => navigate('/driver/wallet')}>
                  View All
                </Button>
              ) : null
            }
          />
          <CardContent>
            {payouts.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No payout history yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100">
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Date</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500 text-right">Amount</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Method</th>
                      <th className="py-3 px-4 text-sm font-medium text-gray-500">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.slice(0, 5).map((payout) => (
                      <tr key={payout.id} className="border-b border-gray-50 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm text-gray-700">
                          {formatDate(payout.created_at)}
                        </td>
                        <td className="py-3 px-4 text-sm font-medium text-gray-900 text-right">
                          ₱{formatCurrency(payout.amount)}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-700 capitalize">
                          {payout.payout_method}
                        </td>
                        <td className="py-3 px-4 text-sm">
                          <Badge
                            variant={
                              payout.status === 'completed'
                                ? 'success'
                                : payout.status === 'failed'
                                  ? 'danger'
                                  : 'warning'
                            }
                            size="sm"
                          >
                            {payout.status.charAt(0).toUpperCase() + payout.status.slice(1)}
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
      </main>
    </div>
  );
};

export default DriverReportsPage;
