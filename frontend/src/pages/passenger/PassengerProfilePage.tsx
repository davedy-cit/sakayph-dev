// Passenger Profile Page
import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin, User as UserIcon, LogOut, ChevronLeft,
  Wallet, Clock, Shield
} from 'lucide-react';
import type { User } from '../../types';
import { authApi } from '../../services/api';
import { paymentApi } from '../../services/paymentApi';
import { rideApi } from '../../services/rideApi';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal, ConfirmModal } from '../../components/ui/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

export const PassengerProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { user: authUser, logout } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [wallet, setWallet] = useState<{ balance: string } | null>(null);
  const [rides, setRides] = useState<any[]>([]);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const response = await authApi.getProfile();
      setProfile(response);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load profile' });
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  const loadWallet = useCallback(async () => {
    try {
      const data = await paymentApi.getWalletBalance();
      setWallet(data);
    } catch (error) {
      // Wallet may not exist yet — silently ignore
      console.debug('Wallet not available:', error);
    }
  }, []);

  const loadRides = useCallback(async () => {
    try {
      const data = await rideApi.listRides();
      setRides(data.rides || []);
    } catch (error) {
      console.debug('Rides not available:', error);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    loadWallet();
    loadRides();
  }, [loadProfile, loadWallet, loadRides]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const completedRides = rides.filter((r: any) => r.status === 'completed');
  const cancelledRides = rides.filter((r: any) => r.status === 'cancelled');
  const totalSpent = completedRides.reduce(
    (sum: number, r: any) => sum + parseFloat(r.final_fare || r.total_fare || '0'),
    0
  );
  const balance = wallet ? parseFloat(wallet.balance) : 0;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600">Unable to load profile</p>
          <Button onClick={() => navigate('/passenger/dashboard')} className="mt-4">
            Back to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/passenger/dashboard')}
                leftIcon={<ChevronLeft className="w-4 h-4" />}
              >
                Back to Dashboard
              </Button>
              <UserIcon className="w-6 h-6 text-sakay-green" />
              <h1 className="text-xl font-bold text-gray-900">Passenger Profile</h1>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowLogoutConfirm(true)}
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <Card>
          <CardHeader
            title="Account Overview"
            subtitle={`Welcome back, ${profile.full_name}`}
          />
          <CardContent className="flex items-center justify-between sm:flex-col sm:items-start gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-sakay-green/10 flex items-center justify-center text-sakay-green">
                <UserIcon className="w-8 h-8" />
              </div>
              <div className="flex flex-col">
                <h2 className="text-2xl font-bold text-gray-900">{profile.full_name}</h2>
                <Badge variant={profile.account_status === 'active' ? 'success' : 'warning'} size="sm">
                  {profile.account_status.charAt(0).toUpperCase() + profile.account_status.slice(1)}
                </Badge>
              </div>
            </div>
            <div className="flex items-center gap-4 text-right">
              <div>
                <p className="text-xl font-bold text-gray-900">₱{balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Wallet Balance</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account Information */}
        <Card>
          <CardHeader title="Personal Information" />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Full Name</p>
                <p className="text-gray-900 font-medium">{profile.full_name}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Phone Number</p>
                <p className="text-gray-900 font-medium">{profile.phone}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Email Address</p>
                <p className="text-gray-900 font-medium">{profile.email || 'Not provided'}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Date of Birth</p>
                <p className="text-gray-900 font-medium">
                  {profile.date_of_birth ? new Date(profile.date_of_birth).toLocaleDateString('en-PH') : 'Not provided'}
                </p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Gender</p>
                <p className="text-gray-900 font-medium">{profile.gender || 'Not provided'}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Account Status</p>
                <Badge variant={profile.account_status === 'active' ? 'success' : 'warning'} size="sm">
                  {profile.account_status.charAt(0).toUpperCase() + profile.account_status.slice(1)}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Ride Statistics */}
        <Card>
          <CardHeader title="Ride Statistics" />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="bg-gray-50 p-6 rounded-xl text-center">
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Total Rides</p>
                <p className="text-2xl font-bold text-gray-900">{rides.length}</p>
              </div>
              <div className="bg-green-50 p-6 rounded-xl text-center">
                <p className="text-xs text-green-700 uppercase tracking-wider mb-2">Completed</p>
                <p className="text-2xl font-bold text-green-700">{completedRides.length}</p>
              </div>
              <div className="bg-red-50 p-6 rounded-xl text-center">
                <p className="text-xs text-red-700 uppercase tracking-wider mb-2">Cancelled</p>
                <p className="text-2xl font-bold text-red-700">{cancelledRides.length}</p>
              </div>
              <div className="bg-blue-50 p-6 rounded-xl text-center">
                <p className="text-xs text-blue-700 uppercase tracking-wider mb-2">Total Spent</p>
                <p className="text-2xl font-bold text-blue-700">₱{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Change Password */}
        <Card>
          <CardHeader title="Change Password" />
          <CardContent>
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Update your account password to keep your account secure.
              </p>
              <Button
                variant="outline"
                onClick={() => setShowChangePassword(true)}
                leftIcon={<Shield className="w-4 h-4" />}
              >
                Change Password
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Account Actions */}
        <Card>
          <CardHeader title="Account Actions" />
          <CardContent>
            <div className="space-y-3">
              <Button
                variant="outline"
                fullWidth
                onClick={() => navigate('/passenger/wallet')}
                leftIcon={<Wallet className="w-4 h-4" />}
              >
                Manage Wallet
              </Button>
              <Button
                variant="outline"
                fullWidth
                onClick={() => navigate('/passenger/receipts')}
                leftIcon={<Clock className="w-4 h-4" />}
              >
                View Receipts
              </Button>
              <Button
                variant="outline"
                fullWidth
                onClick={() => navigate('/passenger/book')}
                leftIcon={<MapPin className="w-4 h-4" />}
              >
                Book a Ride
              </Button>
            </div>
          </CardContent>
        </Card>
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

      {/* Change Password Modal */}
      <Modal
        isOpen={showChangePassword}
        onClose={() => setShowChangePassword(false)}
        title="Change Password"
        size="md"
      >
        <div className="p-4">
          <p className="text-sm text-gray-500 mb-4">
            Password change functionality is managed through account settings.
          </p>
          <Button
            variant="outline"
            onClick={() => setShowChangePassword(false)}
          >
            Back to Profile
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default PassengerProfilePage;