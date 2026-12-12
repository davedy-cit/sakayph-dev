// Passenger Dashboard Page - Feature #7: Passenger Dashboard & Ride Overview
// Central hub for passengers with overview of wallet, rides, payments, pakyawan groups, and safety

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet,
  Clock,
  FileText,
  MapPin,
  Shield,
  Plus,
  AlertCircle,
  Users,
  CreditCard,
  Receipt,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Settings,
  LogOut,
} from 'lucide-react';
import type {
  Wallet as WalletType,
  Payment,
  Receipt as ReceiptType,
  Ride,
  PakyawanGroup,
} from '../../types';
import { paymentApi } from '../../services/paymentApi';
import { rideApi } from '../../services/rideApi';
import { pakyawanApi } from '../../services/pakyawanApi';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal, ConfirmModal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';

export const PassengerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  // State
  const [wallet, setWallet] = useState<WalletType | null>(null);
  const [rides, setRides] = useState<Ride[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [receipts, setReceipts] = useState<ReceiptType[]>([]);
  const [pakyawanGroups, setPakyawanGroups] = useState<PakyawanGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // --- Data Fetching ---

  const fetchWallet = useCallback(async () => {
    try {
      const data = await paymentApi.getWalletBalance();
      setWallet(data);
    } catch (error) {
      // Wallet may not exist yet for new users — silently ignore
      console.debug('Wallet not available:', error);
    }
  }, []);

  const fetchRides = useCallback(async () => {
    try {
      const data = await rideApi.listRides();
      setRides(data.rides || []);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load rides.' });
    }
  }, [showToast]);

  const fetchPayments = useCallback(async () => {
    try {
      const data = await paymentApi.listPayments();
      setPayments(data.results || data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load payments.' });
    }
  }, [showToast]);

  const fetchReceipts = useCallback(async () => {
    try {
      const data = await paymentApi.listReceipts();
      setReceipts(data.results || data);
    } catch (error) {
      console.debug('Receipts not available:', error);
    }
  }, []);

  const fetchPakyawanGroups = useCallback(async () => {
    try {
      const data = await pakyawanApi.listGroups();
      setPakyawanGroups(data || []);
    } catch (error) {
      console.debug('Pakyawan groups not available:', error);
    }
  }, []);

  const loadAllData = useCallback(async () => {
    await Promise.allSettled([
      fetchWallet(),
      fetchRides(),
      fetchPayments(),
      fetchReceipts(),
      fetchPakyawanGroups(),
    ]);
  }, [fetchWallet, fetchRides, fetchPayments, fetchReceipts, fetchPakyawanGroups]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAllData();
    setRefreshing(false);
    setLoading(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  useEffect(() => {
    loadAllData()
      .then(() => setLoading(false))
      .catch(() => setLoading(false));
  }, [loadAllData]);

  // --- Computed Stats ---

  const activeRide = rides.find(
    (r) => r.status === 'requested' || r.status === 'matched' || r.status === 'ongoing'
  );
  const completedRides = rides.filter((r) => r.status === 'completed');
  const cancelledRides = rides.filter((r) => r.status === 'cancelled');
  const pendingPayments = payments.filter((p) => p.status === 'pending' || p.status === 'processing');
  const totalSpent = completedRides.reduce(
    (sum, r) => sum + parseFloat(r.final_fare || r.total_fare || '0'),
    0
  );
  const formingGroups = pakyawanGroups.filter(
    (g) => g.group_status === 'forming'
  );

  // --- Helpers ---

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

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-sakay-green border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  const balance = wallet ? parseFloat(wallet.balance) : 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <MapPin className="w-6 h-6 text-sakay-green" />
              <h1 className="text-xl font-bold text-gray-900">Passenger Dashboard</h1>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/passenger/profile')}
              >
                <Settings className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowLogoutConfirm(true)}
              >
                <LogOut className="w-4 h-4" />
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <div className="bg-gradient-to-r from-sakay-green to-green-700 rounded-2xl p-6 sm:p-8 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold">
          Welcome back, {user?.full_name || 'there'}!
        </h2>
                <p className="text-green-100 mt-1">
                  Manage your rides, wallet, and payments in one place.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <p className="text-3xl font-bold">₱{balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  <p className="text-green-100 text-sm">Wallet Balance</p>
                </div>
                <div className="w-px h-12 bg-green-300 mx-4" />
                <div className="text-center">
                  <p className="text-3xl font-bold">{rides.length}</p>
                  <p className="text-green-100 text-sm">Total Rides</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader
              title="Active Ride"
              subtitle={activeRide ? 'You have a ride in progress' : 'No active ride'}
              action={
                activeRide ? (
                  <Button variant="primary" size="sm" onClick={() => navigate(`/passenger/rides/${activeRide.id}`)}>
                    View Ride
                  </Button>
                ) : null
              }
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {activeRide ? activeRide.status.replace('_', ' ') : 'None'}
                  </p>
                  {activeRide && (
                    <p className="text-xs text-gray-500">
                      ₱{parseFloat(activeRide.fare_estimate || '0').toFixed(2)}
                    </p>
                  )}
                </div>
                <Badge variant={activeRide ? 'primary' : 'gray'} size="sm">
                  {activeRide ? 'Active' : 'Idle'}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Total Spent"
              subtitle="Completed rides this period"
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-gray-900">
                    ₱{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-gray-500">
                    {completedRides.length} trip{completedRides.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <CreditCard className="w-10 h-10 text-sakay-green" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Pending Payments"
              subtitle={pendingPayments.length > 0 ? 'Requires your attention' : 'All clear'}
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-gray-900">{pendingPayments.length}</p>
                  <p className="text-xs text-gray-500">
                    {pendingPayments.length > 0 ? 'Payment(s)' : 'No pending'}
                  </p>
                </div>
                <AlertCircle className={`w-10 h-10 ${pendingPayments.length > 0 ? 'text-yellow-500' : 'text-green-500'}`} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Pakyawan Groups"
              subtitle={formingGroups.length > 0 ? 'Joining or forming' : 'No groups'}
            />
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-gray-900">{formingGroups.length}</p>
                  <p className="text-xs text-gray-500">
                    {formingGroups.length > 0 ? 'Group(s)' : 'None'}
                  </p>
                </div>
                <Users className="w-10 h-10 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <div className="mb-8">
          <Card>
            <CardHeader title="Quick Actions" />
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <Button
                  variant="outline"
                  fullWidth
                  onClick={() => navigate('/passenger/book')}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Book a Ride
                </Button>
                <Button
                  variant="outline"
                  fullWidth
                  onClick={() => navigate('/passenger/wallet')}
                  leftIcon={<Wallet className="w-4 h-4" />}
                >
                  Top Up Wallet
                </Button>
                <Button
                  variant="outline"
                  fullWidth
                  onClick={() => navigate('/passenger/payment/new')}
                  leftIcon={<CreditCard className="w-4 h-4" />}
                >
                  Process Payment
                </Button>
                <Button
                  variant="outline"
                  fullWidth
                  onClick={() => navigate('/passenger/receipts')}
                  leftIcon={<Receipt className="w-4 h-4" />}
                >
                  View Receipts
                </Button>
                <Button
                  variant="outline"
                  fullWidth
                  onClick={() => navigate('/passenger/pakyawan')}
                  leftIcon={<Users className="w-4 h-4" />}
                >
                  Pakyawan Groups
                </Button>
                <Button
                  variant="danger"
                  fullWidth
                  onClick={() => navigate('/safety/alerts')}
                  leftIcon={<Shield className="w-4 h-4" />}
                >
                  SOS Alert
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Rides */}
        <div className="mb-8">
          <Card>
            <CardHeader
              title="Recent Rides"
              subtitle={rides.length > 0 ? `Showing latest ${Math.min(rides.length, 5)} ride(s)` : 'No rides yet'}
              action={
                rides.length > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => navigate('/passenger/book')}>
                    View All Rides
                  </Button>
                ) : null
              }
            />
            <CardContent>
              {rides.length === 0 ? (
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
                        <th className="py-3 px-4 text-sm font-medium text-gray-500">Ride ID</th>
                        <th className="py-3 px-4 text-sm font-medium text-gray-500">Route</th>
                        <th className="py-3 px-4 text-sm font-medium text-gray-500">Status</th>
                        <th className="py-3 px-4 text-sm font-medium text-gray-500 text-right">Fare</th>
                        <th className="py-3 px-4 text-sm font-medium text-gray-500">Date</th>
                        <th className="py-3 px-4 text-sm font-medium text-gray-500">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rides.slice(0, 5).map((ride) => (
                        <tr key={ride.id} className="border-b border-gray-50 hover:bg-gray-50">
                          <td className="py-3 px-4 text-sm font-medium text-gray-900 truncate max-w-[120px]">
                            {ride.id}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-700">
                            <div className="flex items-center gap-2">
                              <MapPin className="w-3 h-3 text-gray-400" />
                              <span className="truncate max-w-[100px]">{ride.pickup_location?.city || '—'}</span>
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <ArrowRight className="w-3 h-3 text-gray-400" />
                              <span className="truncate max-w-[100px]">{ride.dropoff_location?.city || '—'}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-sm">
                            <Badge variant="primary" className={statusColor(ride.status.split('_')[0])}>
                              {ride.status.split('_').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-sm font-medium text-gray-900 text-right">
                            ₱{parseFloat(ride.fare_estimate || '0').toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-500">
                            {formatDate(ride.created_at)}
                          </td>
                          <td className="py-3 px-4 text-sm">
                            {ride.status === 'completed' ? (
                              <Button variant="outline" size="sm" onClick={() => navigate(`/passenger/rides/${ride.id}`)}>
                                View Details
                              </Button>
                            ) : ride.status === 'requested' || ride.status === 'matched' || ride.status === 'ongoing' ? (
                              <Button variant="primary" size="sm" onClick={() => navigate(`/passenger/rides/${ride.id}`)}>
                                Track Ride
                              </Button>
                            ) : (
                              <Button variant="ghost" size="sm" disabled>
                                Completed
                              </Button>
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
        </div>

        {/* Payment & Receipts Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Recent Payments */}
          <Card>
            <CardHeader
              title="Recent Payments"
              subtitle={payments.length > 0 ? `Latest ${Math.min(payments.length, 3)} transaction(s)` : 'No payments yet'}
              action={
                payments.length > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => navigate('/passenger/wallet')}>
                    View All
                  </Button>
                ) : null
              }
            />
            <CardContent>
              {payments.length === 0 ? (
                <div className="text-center py-6 text-gray-500">
                  No payment transactions yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {payments.slice(0, 3).map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
                          <CreditCard className="w-4 h-4 text-gray-500" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {payment.payment_type.replace('_', ' ')}
                          </p>
                          <p className="text-xs text-gray-500">
                            {payment.payment_method} • {formatDate(payment.created_at)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">
                          ₱{parseFloat(payment.amount).toFixed(2)}
                        </p>
                        <Badge
                          variant={
                            payment.status === 'completed'
                              ? 'success'
                              : payment.status === 'failed'
                                ? 'danger'
                                : 'warning'
                          }
                          size="sm"
                        >
                          {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Receipts */}
          <Card>
            <CardHeader
              title="Recent Receipts"
              subtitle={receipts.length > 0 ? `Latest ${Math.min(receipts.length, 3)} receipt(s)` : 'No receipts yet'}
              action={
                receipts.length > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => navigate('/passenger/receipts')}>
                    View All
                  </Button>
                ) : null
              }
            />
            <CardContent>
              {receipts.length === 0 ? (
                <div className="text-center py-6 text-gray-500">
                  No receipts yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {receipts.slice(0, 3).map((receipt) => (
                    <div key={receipt.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                          <Receipt className="w-4 h-4 text-green-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {receipt.receipt_number}
                          </p>
                          <p className="text-xs text-gray-500">
                            {receipt.receipt_type.replace('_', ' ')} • {formatDate(receipt.issued_at)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">
                          ₱{parseFloat(receipt.payment_amount || '0').toFixed(2)}
                        </p>
                        <Badge variant="success" size="sm">
                          Issued
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Pakyawan Groups Summary */}
        {pakyawanGroups.length > 0 && (
          <Card>
            <CardHeader
              title="Pakyawan Share-Ride Groups"
              subtitle={`You have ${pakyawanGroups.length} group(s)`}
              action={
                <Button variant="outline" size="sm" onClick={() => navigate('/passenger/pakyawan')}>
                  Manage Groups
                </Button>
              }
            />
            <CardContent>
              <div className="space-y-3">
                {pakyawanGroups.map((group) => (
                  <div key={group.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <div className="flex items-center gap-3">
                      <Users className="w-4 h-4 text-blue-500" />
                      <div>
                        <p className="text-sm font-medium text-gray-900">{group.direction}</p>
                        <p className="text-xs text-gray-500">
                          {group.matched_seats}/{group.max_seats} seats
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={
                        group.group_status === 'forming'
                          ? 'warning'
                          : group.group_status === 'matched'
                            ? 'info'
                            : group.group_status === 'ongoing'
                              ? 'primary'
                              : group.group_status === 'completed'
                                ? 'success'
                                : 'danger'
                      }
                      size="sm"
                    >
                      {group.group_status.charAt(0).toUpperCase() + group.group_status.slice(1)}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Report Section */}
        <div className="mb-8">
          <Card>
            <CardHeader title="Ride Report & Summary" />
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="bg-gray-50 p-6 rounded-xl">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Trip Statistics</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Total Rides</span>
                      <span className="font-medium">{rides.length}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Completed</span>
                      <span className="font-medium text-green-600">{completedRides.length}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Cancelled</span>
                      <span className="font-medium text-red-600">{cancelledRides.length}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Total Spent</span>
                      <span className="font-medium">
                        ₱{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Active Ride</span>
                      <span className={`font-medium ${activeRide ? 'text-sakay-green' : 'text-gray-500'}`}>
                        {activeRide ? 'Yes' : 'No'}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Pending Payments</span>
                      <span className={`font-medium ${pendingPayments.length > 0 ? 'text-yellow-600' : 'text-green-600'}`}>
                        {pendingPayments.length}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-6 rounded-xl">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Quick Reports</h3>
                  <div className="space-y-3">
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => navigate('/passenger/wallet')}
                      leftIcon={<Wallet className="w-4 h-4" />}
                    >
                      Wallet Statement
                    </Button>
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => navigate('/passenger/receipts')}
                      leftIcon={<Receipt className="w-4 h-4" />}
                    >
                      Receipt History
                    </Button>
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => navigate('/passenger/book')}
                      leftIcon={<Clock className="w-4 h-4" />}
                    >
                      Ride History
                    </Button>
                    {formingGroups.length > 0 && (
                      <Button
                        variant="outline"
                        fullWidth
                        onClick={() => navigate('/passenger/pakyawan')}
                        leftIcon={<Users className="w-4 h-4" />}
                      >
                        Group Ride Summary
                      </Button>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 p-6 rounded-xl">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Support & Safety</h3>
                  <div className="space-y-3">
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => navigate('/safety/alerts')}
                      leftIcon={<AlertCircle className="w-4 h-4" />}
                    >
                      SOS Alert / Emergency
                    </Button>
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => showToast({ type: 'info', title: 'Help center coming soon' })}
                      leftIcon={<Shield className="w-4 h-4" />}
                    >
                      Help Center
                    </Button>
                    <Button
                      variant="outline"
                      fullWidth
                      onClick={() => showToast({ type: 'info', title: 'Profile page coming soon' })}
                      leftIcon={<CheckCircle2 className="w-4 h-4" />}
                    >
                      Account Settings
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Logout Confirm */}
      <ConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleLogout}
        title="Log Out"
        message="Are you sure you want to log out?"
        confirmText="Log Out"
        variant="danger"
      />

    </div>
  );
};

export default PassengerDashboardPage;
