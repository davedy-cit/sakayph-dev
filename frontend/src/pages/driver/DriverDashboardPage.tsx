// Driver Dashboard Page
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Car, Shield, Wallet, Clock, CreditCard, Users,
  LogOut, Settings, ChevronRight,
  TrendingUp,
  FileText, AlertTriangle, MapPin, Phone, CheckCircle, X, Truck, BarChart3
} from 'lucide-react';
import type { DriverProfile, Vehicle, BadgeData, Ride } from '../../types';
import { driverApi, authApi } from '../../services/api';
import { rideApi } from '../../services/rideApi';
import { driverReportsApi } from '../../services/analyticsApi';
import { VehicleCard } from '../../components/driver/VehicleCard';
import { AccreditationBadge, MiniAccreditationBadge } from '../../components/driver/AccreditationBadge';
import { documentTypeConfig } from '../../components/driver/DocumentUploader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Modal, ConfirmModal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { RideRequestCard } from '../../components/Driver/RideRequestCard';

export const DriverDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(false);
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [badgeData, setBadgeData] = useState<BadgeData | null>(null);
  const [deletingVehicleId, setDeletingVehicleId] = useState<string | null>(null);
  const [settingPrimaryVehicleId, setSettingPrimaryVehicleId] = useState<string | null>(null);

  // Ride Request State
  const [rideRequests, setRideRequests] = useState<Ride[]>([]);
  const [activeRideRequest, setActiveRideRequest] = useState<Ride | null>(null);
  const [showRideRequestModal, setShowRideRequestModal] = useState(false);
  const [pollInterval, setPollInterval] = useState<ReturnType<typeof setInterval> | null>(null);


  // Active ride state
  const [activeRide, setActiveRide] = useState<Ride | null>(null);

  // Today's earnings state
  const [todayEarnings, setTodayEarnings] = useState<string>('0.00');

  // Load profile on mount
  const loadProfile = useCallback(async () => {
    try {
      const response = await driverApi.getProfile();
      setProfile(response);
      setIsOnline(response.is_online);

      // Fetch badge data if accredited
      if (response.accreditation?.accreditation_status === 'verified') {
        try {
          const badge = await driverApi.getBadge();
          setBadgeData(badge);
        } catch (error) {
          console.warn('Could not fetch badge data:', error);
        }
      }
    } catch (error: any) {
      // If driver profile doesn't exist (403), redirect to registration
      if (error.response?.status === 403) {
        showToast({ type: 'info', title: 'Complete your driver registration', message: 'Please complete your driver profile to access the dashboard' });
        navigate('/driver/registration');
      } else {
        showToast({ type: 'error', title: 'Failed to load profile' });
      }
    } finally {
      setIsLoading(false);
    }
  }, [showToast, navigate]);

  // Load active ride if driver has one (MATCHED or ONGOING)
  const loadActiveRide = useCallback(async () => {
    try {
      const response = await rideApi.listActiveRides();
      const rides = response.rides || [];
      setActiveRide(rides.length > 0 ? rides[0] : null);
    } catch (error) {
      // Silently ignore — driver may not have an active ride
      setActiveRide(null);
    }
  }, []);

  // Fetch today's earnings for the earnings preview card
  const fetchTodayEarnings = useCallback(async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const data = await driverReportsApi.getEarningsSummary({
        start_date: today,
        end_date: today,
      });
      setTodayEarnings(data.net_earnings || '0.00');
    } catch (error) {
      // Silently ignore — earnings may not be available yet
      setTodayEarnings('0.00');
    }
  }, []);

  useEffect(() => {
    loadProfile();
    loadActiveRide();
    fetchTodayEarnings();
  }, [loadProfile, loadActiveRide, fetchTodayEarnings]);

  // Poll for ride requests when driver is online
  useEffect(() => {
    if (!isOnline) {
      if (pollInterval) {
        clearInterval(pollInterval);
        setPollInterval(null);
      }
      return;
    }

    const fetchRequests = async () => {
      try {
        const response = await rideApi.listRideRequests();
        let requests = response.requests || [];

        // Filter ride requests to match the driver's primary vehicle type
        const primaryVehicleType = profile?.primary_vehicle?.vehicle_type;
        if (primaryVehicleType) {
          requests = requests.filter(r => r.mode.mode_code === primaryVehicleType);
        }
        setRideRequests(requests);

        // Show the first unhandled request in modal
        if (requests.length > 0 && !activeRideRequest && !showRideRequestModal) {
          setActiveRideRequest(requests[0]);
          setShowRideRequestModal(true);
        }
      } catch (error) {
        // Silently ignore polling errors
      }
    };

    fetchRequests();
    const interval = setInterval(fetchRequests, 5000);
    setPollInterval(interval);

    return () => {
      clearInterval(interval);
      setPollInterval(null);
    };
  }, [isOnline, activeRideRequest, showRideRequestModal]);

  const handleRideAccepted = useCallback((acceptedRide: Ride) => {
    setActiveRideRequest(null);
    setShowRideRequestModal(false);
    setRideRequests(prev => prev.filter(r => r.id !== acceptedRide.id));
    loadProfile();
    showToast({ type: 'success', title: 'Ride Accepted', message: 'You are now matched with a passenger.' });

    if (acceptedRide.is_shared && acceptedRide.pakyawan_group_id) {
      navigate(`/driver/pakyawan/groups/${acceptedRide.pakyawan_group_id}`);
    } else {
      navigate(`/driver/rides/${acceptedRide.id}`);
    }
  }, [showToast, loadProfile, navigate]);

  const handleRideDeclined = useCallback((rideId: string) => {
    setRideRequests(prev => prev.filter(r => r.id !== rideId));
    if (activeRideRequest?.id === rideId) {
      setActiveRideRequest(null);
      setShowRideRequestModal(false);
    }
  }, [activeRideRequest]);

  const handleGoOnline = async () => {
    // Verified, non-expired drivers can go online normally.
    // Not-verified or expired drivers are redirected to accreditation
    // instead of being blocked by a disabled button.
    if (!accreditation || !accreditation.is_verified || accreditation.is_expired) {
      navigate(accreditationAction.path);
      return;
    }

    try {
      await authApi.goOnline();
      setIsOnline(true);
      showToast({ type: 'success', title: 'You are now online' });
      loadProfile();
      loadActiveRide();
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message
        || error.response?.data?.error
        || error.message
        || 'Please try again';

      // Redirect to accreditation application if driver profile is missing or not accredited
      if (error.response?.status === 400 && (
        errorMessage.includes('not found') ||
        errorMessage.includes('accredited') ||
        errorMessage.includes('registration')
      )) {
        showToast({ type: 'info', title: 'Complete your driver registration', message: 'Please complete your driver profile and accreditation application to go online.' });
        navigate('/driver/registration');
      } else {
        showToast({ type: 'error', title: 'Cannot go online', message: errorMessage });
      }
    }
  };

  const handleGoOffline = async () => {
    try {
      await authApi.goOffline();
      setIsOnline(false);
      showToast({ type: 'success', title: 'You are now offline' });
      loadProfile();
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to go offline' });
    }
  };

  const handleSetPrimaryVehicle = async (vehicleId: string) => {
    setSettingPrimaryVehicleId(vehicleId);
    try {
      await driverApi.setPrimaryVehicle(vehicleId);
      showToast({ type: 'success', title: 'Primary vehicle updated' });
      await loadProfile();
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to set primary vehicle' });
    } finally {
      setSettingPrimaryVehicleId(null);
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    setDeletingVehicleId(vehicleId);
    try {
      await driverApi.deleteVehicle(vehicleId);
      showToast({ type: 'success', title: 'Vehicle deleted' });
      await loadProfile();
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to delete vehicle' });
    } finally {
      setDeletingVehicleId(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleDownload = async () => {
    if (!badgeData) return;
    try {
      const blob = await driverApi.downloadBadge();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `sakay-badge-${badgeData.badge_number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast({ type: 'success', title: 'Badge downloaded' });
    } catch (error) {
      showToast({ type: 'error', title: 'Download failed' });
    }
  };

  const handleShare = () => {
    if (!badgeData) return;
    if (navigator.share) {
      navigator.share({
        title: 'My Sakay.ph Accreditation Badge',
        text: `Verify my accreditation: ${badgeData.verification_url}`,
        url: badgeData.verification_url,
      });
    } else {
      navigator.clipboard.writeText(badgeData.verification_url);
      showToast({ type: 'success', title: 'Verification link copied to clipboard' });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600">Please log in to access the dashboard</p>
          <Button onClick={() => navigate('/login')} className="mt-4">Log In</Button>
        </div>
      </div>
    );
  }

  const accreditation = profile.accreditation;
  const vehicles = profile.vehicles;
  const primaryVehicle = profile.primary_vehicle;
  const documents = profile.documents;
  const trainings = profile.trainings;

  // Determines the accreditation call-to-action shown on the dashboard.
  // Returns the button label, target path, and visual variant based on the
  // driver's current accreditation state.
  const getAccreditationAction = () => {
    if (!accreditation) {
      return {
        label: 'Apply for Accreditation',
        path: '/driver/registration',
        variant: 'primary' as const,
        icon: <Shield className="w-5 h-5" />,
      };
    }
    switch (accreditation.accreditation_status) {
      case 'pending':
      case 'document_review':
        return {
          label: 'Check Application Status',
          path: '/driver/accreditation/status',
          variant: 'outline' as const,
          icon: <Shield className="w-5 h-5" />,
        };
      case 'rejected':
        return {
          label: 'Re-apply for Accreditation',
          path: '/driver/registration',
          variant: 'primary' as const,
          icon: <Shield className="w-5 h-5" />,
        };
      case 'verified':
        if (accreditation.is_expired) {
          return {
            label: 'Renew Accreditation',
            path: '/driver/registration',
            variant: 'primary' as const,
            icon: <Shield className="w-5 h-5" />,
          };
        }
        return {
          label: 'View Accreditation Status',
          path: '/driver/accreditation/status',
          variant: 'outline' as const,
          icon: <Shield className="w-5 h-5" />,
        };
      default:
        return {
          label: 'Accreditation Status',
          path: '/driver/accreditation/status',
          variant: 'outline' as const,
          icon: <Shield className="w-5 h-5" />,
        };
    }
  };

  const accreditationAction = getAccreditationAction();

  // Whether the prominent accreditation CTA banner should be shown.
  // Verified, non-expired drivers are unaffected — the banner is not
  // rendered for them.
  const shouldShowAccreditationBanner =
    !accreditation ||
    accreditation.accreditation_status !== 'verified' ||
    accreditation.is_expired;

  const accreditationBannerSubtitle =
    accreditation?.accreditation_status === 'verified' && accreditation.is_expired
      ? 'Your accreditation has expired. Renew to continue accepting rides.'
      : !accreditation
        ? 'Apply for accreditation to start accepting rides.'
        : accreditation.accreditation_status === 'rejected'
          ? 'Your application was rejected. Re-apply to continue.'
          : 'Complete your accreditation to go online.';

  // Stats
  const expiringDocs = documents.filter(d => d.is_expired || (d.expiry_date && new Date(d.expiry_date) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))).length;
  const pendingDocs = documents.filter(d => d.status === 'pending').length;
  const expiringTrainings = trainings.filter(t => t.expires_at && new Date(t.expires_at) < new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)).length;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-gray-900">Driver Dashboard</h1>
              <MiniAccreditationBadge accreditation={accreditation} />
            </div>

            <div className="flex items-center gap-4">
              {/* Online Toggle */}
              <div className="flex items-center gap-3">
                <span className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${isOnline ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                  <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-gray-400'}`} />
                  {isOnline ? 'Online' : 'Offline'}
                </span>
                <Button
                  variant={isOnline ? 'danger' : 'primary'}
                  size="sm"
                  onClick={isOnline ? handleGoOffline : handleGoOnline}
                >
                  {isOnline ? 'Go Offline' : 'Go Online'}
                </Button>
              </div>

              <Button variant="ghost" size="sm" onClick={() => navigate('/driver/profile')}>
                <Settings className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowLogoutConfirm(true)}>
                <LogOut className="w-4 h-4" />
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
                <h2 className="text-2xl sm:text-3xl font-bold">Welcome back, {profile.user_name}!</h2>
                <p className="text-green-100 mt-1">
                  {isOnline
                    ? 'You are online and ready to accept rides'
                    : 'Go online to start accepting rides'}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <p className="text-3xl font-bold">{profile.rating_display}</p>
                  <p className="text-green-100 text-sm">Rating</p>
                </div>
                <div className="w-px h-12 bg-green-300 mx-4" />
                <div className="text-center">
                  <p className="text-3xl font-bold">{profile.total_trips}</p>
                  <p className="text-green-100 text-sm">Total Trips</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Accreditation Call-to-Action Banner */}
        {shouldShowAccreditationBanner && (
          <div className="mb-8">
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader
                title="Accreditation Action Required"
                subtitle={accreditationBannerSubtitle}
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate(accreditationAction.path)}
                  >
                    {accreditationAction.label}
                  </Button>
                }
              />
              <CardContent>
                <p className="text-sm text-amber-800">
                  Tap below to {accreditationAction.path === '/driver/registration'
                    ? 'submit your accreditation application'
                    : 'check your accreditation status'}.
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Vehicles</p>
                <p className="text-2xl font-bold text-gray-900">{vehicles.length}</p>
              </div>
              <Car className="w-10 h-10 text-sakay-green" />
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Documents</p>
                <p className="text-2xl font-bold text-gray-900">{documents.length}</p>
              </div>
              <Badge className="w-10 h-10" variant={pendingDocs > 0 ? 'warning' : 'success'} dot>
                {pendingDocs > 0 ? pendingDocs : '✓'}
              </Badge>
            </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Expiring Soon</p>
                  <p className="text-2xl font-bold text-gray-900">{expiringDocs + expiringTrainings}</p>
                </div>
                <Clock className="w-10 h-10 text-orange-500" />
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Trainings</p>
                  <p className="text-2xl font-bold text-gray-900">{trainings.length}</p>
                </div>
                <TrendingUp className="w-10 h-10 text-blue-500" />
              </div>
            </Card>
          </div>

        {/* Accreditation Badge */}
        <div className="mb-8">
          <AccreditationBadge
            accreditation={accreditation}
            badgeData={badgeData}
            onDownloadClick={handleDownload}
            onShareClick={handleShare}
          />
        </div>

        {/* Alerts */}
        {(expiringDocs > 0 || expiringTrainings > 0 || pendingDocs > 0) && (
          <div className="mb-8 p-4 bg-yellow-50 border border-yellow-200 rounded-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-yellow-800">Action Required</p>
                <ul className="list-disc list-inside text-sm text-yellow-700 mt-1 space-y-1">
                  {expiringDocs > 0 && <li>{expiringDocs} document(s) expiring within 30 days</li>}
                  {pendingDocs > 0 && <li>{pendingDocs} document(s) pending review</li>}
                  {expiringTrainings > 0 && <li>{expiringTrainings} training(s) expiring within 60 days</li>}
                </ul>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate('/driver/documents')}>
                  View Documents
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Vehicles */}
          <div className="lg:col-span-2 space-y-6">
            {/* Vehicles Section */}
            <Card>
              <CardHeader
                title="Your Vehicles"
                subtitle={`${vehicles.length} vehicle${vehicles.length !== 1 ? 's' : ''} registered`}
                action={
                  <Button variant="primary" size="sm" onClick={() => setShowVehicleModal(true)} leftIcon={<ChevronRight className="w-4 h-4" />}>
                    Add Vehicle
                  </Button>
                }
              />
              <CardContent>
                <VehicleList
                  vehicles={vehicles}
                  primaryVehicleId={primaryVehicle?.id}
                  onSetPrimary={handleSetPrimaryVehicle}
                  onDelete={handleDeleteVehicle}
                  isLoading={(id: string) =>
                    id === deletingVehicleId || id === settingPrimaryVehicleId}
                />
              </CardContent>
            </Card>

            {/* Documents Section */}
            <Card>
              <CardHeader
                title="Documents"
                subtitle={`${documents.length} documents • ${pendingDocs} pending`}
                action={
                  <Button variant="secondary" size="sm" onClick={() => navigate('/driver/documents')}>
                    Manage
                  </Button>
                }
              />
              <CardContent>
                {documents.length === 0 ? (
                  <div className="text-center py-8">
                    <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500">No documents uploaded</p>
                    <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate('/driver/documents')}>
                      Upload Documents
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {documents.slice(0, 3).map(doc => (
                      <div key={doc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
                            <FileText className="w-4 h-4 text-gray-500" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900 text-sm">{doc.file_name}</p>
                            <p className="text-xs text-gray-500">
                              {documentTypeConfig[doc.document_type as keyof typeof documentTypeConfig]?.label || doc.document_type.replace('_', ' ')} • {(doc.file_size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                        </div>
                        <StatusBadge status={doc.status} type="document" />
                      </div>
                    ))}
                    {documents.length > 3 && (
                      <Button variant="ghost" size="sm" className="w-full" onClick={() => navigate('/driver/documents')}>
                        View all {documents.length} documents
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Quick Actions & Info */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <Card>
              <CardHeader title="Quick Actions" />
              <CardContent>
                <div className="space-y-3">
                  {(() => {
                    const action = getAccreditationAction();
                    return (
                      <Button
                        variant={action.variant}
                        className="w-full justify-start gap-3"
                        onClick={() => navigate(action.path)}
                      >
                        {action.icon}
                        <span>{action.label}</span>
                      </Button>
                    );
                  })()}
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/documents')}>
                    <FileText className="w-5 h-5" />
                    <span>Manage Documents</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/vehicles')}>
                    <Car className="w-5 h-5" />
                    <span>Vehicle Management</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/trainings')}>
                    <TrendingUp className="w-5 h-5" />
                    <span>Trainings & Certificates</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/franchises')}>
                    <Truck className="w-5 h-5" />
                    <span>Franchise Management</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/pakyawan')}>
                    <Users className="w-5 h-5" />
                    <span>Pakyawan Groups</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/reports')}>
                    <BarChart3 className="w-5 h-5" />
                    <span>Reports</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/wallet')}>
                    <CreditCard className="w-5 h-5" />
                    <span>Driver Wallet</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/ride-history')}>
                    <Clock className="w-5 h-5" />
                    <span>Ride History</span>
                  </Button>
                  <Button variant="outline" className="w-full justify-start gap-3" onClick={() => navigate('/driver/profile')}>
                    <Settings className="w-5 h-5" />
                    <span>Profile Settings</span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* LGU Info */}
            {accreditation && (
              <Card>
                <CardHeader title="Accreditation Info" />
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">LGU</span>
                      <span className="font-medium">{accreditation.lgu_unit_name}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Badge Number</span>
                      <span className="font-medium font-mono">{accreditation.badge_number}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Status</span>
                      <StatusBadge status={accreditation.accreditation_status} type="accreditation" />
                    </div>
                    {accreditation.expires_at && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Expires</span>
                        <span className={`font-medium ${accreditation.is_expired ? 'text-red-600' : ''}`}>
                          {new Date(accreditation.expires_at).toLocaleDateString()}
                          {accreditation.days_until_expiry <= 30 && (
                            <span className="ml-2 text-red-500 text-xs">({accreditation.days_until_expiry} days)</span>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Earnings Preview */}
            <Card>
              <CardHeader
                title="Today's Earnings"
                action={<Button variant="ghost" size="sm">View All</Button>}
              />
              <CardContent>
                <div className="text-center py-4">
                  <p className="text-3xl font-bold text-gray-900">
                    ₱{parseFloat(todayEarnings).toFixed(2)}
                  </p>
                  <p className="text-gray-500 text-sm">Today's earnings</p>
                </div>
              </CardContent>
            </Card>

            {/* Active Ride */}
            {activeRide && (
              <Card>
                <CardHeader title="Active Ride" />
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Ride ID</span>
                      <span className="font-medium font-mono truncate">{activeRide.id}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Status</span>
                      <Badge variant="primary">{activeRide.status.replace('_', ' ')}</Badge>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Passenger</span>
                      <span className="font-medium">{activeRide.passenger_name || 'Passenger'}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Fare</span>
                      <span className="font-medium">₱{parseFloat(activeRide.fare_estimate || '0').toFixed(2)}</span>
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => navigate(`/driver/rides/${activeRide.id}`)}
                  >
                    View Active Ride
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>

      {/* Add Vehicle Modal */}
      <Modal
        isOpen={showVehicleModal}
        onClose={() => { setShowVehicleModal(false); setEditingVehicle(null); }}
        title={editingVehicle ? 'Edit Vehicle' : 'Add Vehicle'}
        size="lg"
      >
        <AddVehicleForm
          vehicle={editingVehicle}
          onSubmit={async (data) => {
            try {
              if (editingVehicle) {
                await driverApi.updateVehicle(editingVehicle.id, data);
                showToast({ type: 'success', title: 'Vehicle updated' });
              } else {
                await driverApi.registerVehicle(data);
                showToast({ type: 'success', title: 'Vehicle registered' });
              }
              setShowVehicleModal(false);
              setEditingVehicle(null);
              loadProfile();
            } catch (error) {
              showToast({ type: 'error', title: editingVehicle ? 'Failed to update' : 'Failed to register' });
            }
          }}
          onClose={() => { setShowVehicleModal(false); setEditingVehicle(null); }}
        />
      </Modal>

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

      {/* Ride Request Modal */}
      {showRideRequestModal && activeRideRequest && (
        <Modal
          isOpen={showRideRequestModal}
          onClose={() => {
            setShowRideRequestModal(false);
            setActiveRideRequest(null);
          }}
          title="New Ride Request"
          size="lg"
          closeOnOverlayClick={false}
          closeOnEscape={false}
        >
          <RideRequestCard
            ride={activeRideRequest}
            onAccepted={handleRideAccepted}
            onDeclined={handleRideDeclined}
          />
        </Modal>
      )}

      {/* Pending Requests Badge in Header */}
      {rideRequests.length > 0 && isOnline && (
        <div className="fixed top-20 right-4 z-50">
          <Badge variant="danger" size="lg" dot>
            {rideRequests.length} New Request{rideRequests.length !== 1 ? 's' : ''}
          </Badge>
        </div>
      )}
    </div>
  );
};

// AddVehicleForm Component
interface AddVehicleFormProps {
  vehicle: Vehicle | null;
  onSubmit: (data: any) => void;
  onClose: () => void;
}

const AddVehicleForm: React.FC<AddVehicleFormProps> = ({ vehicle, onSubmit, onClose }) => {
  const [formData, setFormData] = useState({
    plate_number: '',
    vehicle_type: 'tricycle',
    brand: '',
    model: '',
    color: '',
    year: new Date().getFullYear(),
    seat_capacity: 4,
    or_number: '',
    cr_number: '',
    or_expiry: '',
    cr_expiry: '',
    insurance_expiry: '',
  });

  useEffect(() => {
    if (vehicle) {
      setFormData({
        plate_number: vehicle.plate_number,
        vehicle_type: vehicle.vehicle_type,
        brand: vehicle.brand,
        model: vehicle.model,
        color: vehicle.color,
        year: vehicle.year,
        seat_capacity: vehicle.seat_capacity,
        or_number: vehicle.or_number,
        cr_number: vehicle.cr_number,
        or_expiry: vehicle.or_expiry,
        cr_expiry: vehicle.cr_expiry,
        insurance_expiry: vehicle.insurance_expiry,
      });
    }
  }, [vehicle]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Plate Number *"
          value={formData.plate_number}
          onChange={(e) => setFormData(prev => ({ ...prev, plate_number: e.target.value.toUpperCase() }))}
          required
        />
        <Select
          label="Vehicle Type *"
          value={formData.vehicle_type}
          onChange={(e) => setFormData(prev => ({ ...prev, vehicle_type: e.target.value }))}
          options={[
            { value: 'tricycle', label: 'Tricycle' },
            { value: 'jeepney', label: 'Jeepney' },
            { value: 'uv_express', label: 'UV Express' },
            { value: 'habal_habal', label: 'Habal-habal' },
            { value: 'etrike', label: 'E-Trike' },
            { value: 'car', label: 'Car' },
          ]}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="Brand *"
          value={formData.brand}
          onChange={(e) => setFormData(prev => ({ ...prev, brand: e.target.value }))}
          required
        />
        <Input
          label="Model *"
          value={formData.model}
          onChange={(e) => setFormData(prev => ({ ...prev, model: e.target.value }))}
          required
        />
        <Input
          label="Color *"
          value={formData.color}
          onChange={(e) => setFormData(prev => ({ ...prev, color: e.target.value }))}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Year *"
          type="number"
          value={formData.year}
          onChange={(e) => setFormData(prev => ({ ...prev, year: parseInt(e.target.value) || 0 }))}
          min={1990}
          max={new Date().getFullYear() + 1}
          required
        />
        <Input
          label="Seat Capacity *"
          type="number"
          value={formData.seat_capacity}
          onChange={(e) => setFormData(prev => ({ ...prev, seat_capacity: parseInt(e.target.value) || 0 }))}
          min={1}
          max={30}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="OR Number"
          value={formData.or_number}
          onChange={(e) => setFormData(prev => ({ ...prev, or_number: e.target.value }))}
        />
        <Input
          label="CR Number"
          value={formData.cr_number}
          onChange={(e) => setFormData(prev => ({ ...prev, cr_number: e.target.value }))}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="OR Expiry"
          type="date"
          value={formData.or_expiry}
          onChange={(e) => setFormData(prev => ({ ...prev, or_expiry: e.target.value }))}
        />
        <Input
          label="CR Expiry"
          type="date"
          value={formData.cr_expiry}
          onChange={(e) => setFormData(prev => ({ ...prev, cr_expiry: e.target.value }))}
        />
        <Input
          label="Insurance Expiry"
          type="date"
          value={formData.insurance_expiry}
          onChange={(e) => setFormData(prev => ({ ...prev, insurance_expiry: e.target.value }))}
        />
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary">
          {vehicle ? 'Update Vehicle' : 'Register Vehicle'}
        </Button>
      </div>
    </form>
  );
};

// VehicleList Component (reused from VehicleCard)
const VehicleList: React.FC<{
  vehicles: Vehicle[];
  primaryVehicleId?: string;
  onSetPrimary: (id: string) => void;
  onDelete: (id: string) => void;
  isLoading?: (id: string) => boolean;
}> = ({ vehicles, primaryVehicleId, onSetPrimary, onDelete, isLoading }) => {
  if (vehicles.length === 0) {
    return (
      <div className="text-center py-8">
        <Car className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-1">No Vehicles Registered</h3>
        <p className="text-gray-500 mb-6">Add your first vehicle to get started</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {vehicles.map(vehicle => (
        <VehicleCard
          key={vehicle.id}
          vehicle={vehicle}
          isPrimary={vehicle.id === primaryVehicleId}
          onSetPrimary={onSetPrimary}
          onDelete={onDelete}
          showActions={true}
          isLoading={isLoading ? isLoading(vehicle.id) : false}
        />
      ))}
    </div>
  );
};

