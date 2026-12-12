// Driver Profile Page
import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Car, Shield, FileText, LogOut, Star, ChevronLeft, Edit2
} from 'lucide-react';
import type { DriverProfile, Vehicle } from '../../types';
import { driverApi } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Modal, ConfirmModal } from '../../components/ui/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

export const DriverProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showEditVehicleModal, setShowEditVehicleModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  const loadProfile = useCallback(async () => {
    try {
      const response = await driverApi.getProfile();
      setProfile(response);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load profile' });
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSetPrimary = async (vehicleId: string) => {
    try {
      await driverApi.setPrimaryVehicle(vehicleId);
      await loadProfile();
      showToast({ type: 'success', title: 'Primary vehicle updated' });
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to set primary vehicle' });
    }
  };

  const handleEditVehicle = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setShowEditVehicleModal(true);
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    try {
      await driverApi.deleteVehicle(vehicleId);
      await loadProfile();
      showToast({ type: 'success', title: 'Vehicle deleted' });
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to delete vehicle' });
    }
  };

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
          <Button onClick={() => navigate('/driver/dashboard')} className="mt-4">
            Back to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const vehicles = profile.vehicles;
  const primaryVehicle = profile.primary_vehicle;
  const activeVehicles = vehicles.filter(v => v.status === 'active');
  const accreditation = profile.accreditation;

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
                onClick={() => navigate('/driver/dashboard')}
                leftIcon={<ChevronLeft className="w-4 h-4" />}
              >
                Back to Dashboard
              </Button>
              <Shield className="w-6 h-6 text-sakay-green" />
              <h1 className="text-xl font-bold text-gray-900">Driver Profile</h1>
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
        {/* Account Info Section */}
        <Card>
          <CardHeader title="Account Information" />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Full Name</p>
                <p className="text-gray-900 font-medium">{profile.user_name}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Phone Number</p>
                <p className="text-gray-900 font-medium">{profile.user_phone}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Account Status</p>
                <Badge variant={profile.accreditation_status === 'verified' ? 'success' : 'warning'}>{profile.accreditation_status_display}</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Driver Credentials Section */}
        <Card>
          <CardHeader
            title="Driver Credentials"
            subtitle="License, accreditation, and vehicle information"
          />
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* License & Accreditation */}
              <div className="lg:col-span-1 space-y-6">
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">License</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">License Number</span>
                      <span className="font-medium">{profile.license_number || 'Not set'}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Accreditation</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Status</span>
                      <Badge
                        variant={
                          accreditation?.is_verified ? 'success'
                          : accreditation?.accreditation_status === 'pending' ? 'warning'
                          : 'danger'
                        }
                      >
                        {accreditation?.accreditation_status_display || profile.accreditation_status_display}
                      </Badge>
                    </div>
                    {accreditation?.badge_number && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Badge Number</span>
                        <span className="font-medium font-mono">{accreditation.badge_number}</span>
                      </div>
                    )}
                    {accreditation?.expires_at && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Expires</span>
                        <span className="font-medium">
                          {new Date(accreditation.expires_at).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Ratings</h3>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold text-gray-900">{profile.rating_display}</span>
                      <Star className="w-4 h-4 text-yellow-500" />
                      <span className="text-sm text-gray-500">({profile.total_trips} trips)</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Status</span>
                      <Badge variant={profile.is_online ? 'success' : 'gray'}>{profile.is_online ? 'Online' : 'Offline'}</Badge>
                    </div>
                  </div>
                </div>
              </div>

              {/* Vehicles - Primary & Active */}
              <div className="lg:col-span-2 space-y-6">
                <h3 className="text-sm font-semibold text-gray-900">Vehicles</h3>

                {vehicles.length === 0 ? (
                  <div className="p-8 text-center bg-gray-50 rounded-xl border border-gray-100">
                    <Car className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-1">No Vehicles Registered</h3>
                    <p className="text-gray-500 mb-4">Register your first vehicle to start accepting rides.</p>
                    <Button
                      variant="primary"
                      onClick={() => navigate('/driver/registration')}
                    >
                      Register Vehicle
                    </Button>
                  </div>
                ) : (
                  <>
                    {/* Primary Vehicle Card */}
                    <div className="bg-gradient-to-br from-sakay-green to-green-700 rounded-xl p-6 text-white relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-4 opacity-20">
                        <Car className="w-24 h-24" />
                      </div>
                      <div className="relative z-10">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-lg font-semibold">Primary Vehicle</h3>
                          <Badge variant="primary" size="sm">
                            <Star className="w-3 h-3 mr-1" />
                            Primary
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 mb-4">
                          <div className="w-16 h-16 bg-white/20 rounded-xl flex items-center justify-center">
                            <Car className="w-8 h-8" />
                          </div>
                          <div className="flex-1">
                            <p className="text-lg font-bold">{primaryVehicle?.plate_number || 'N/A'}</p>
                            <p className="text-green-100 text-sm">{primaryVehicle?.brand} {primaryVehicle?.model} • {primaryVehicle?.year}</p>
                            <p className="text-green-100 text-sm">{primaryVehicle?.vehicle_type_display}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-green-100/70 text-xs uppercase tracking-wider mb-1">Seats</p>
                            <p className="text-white">{primaryVehicle?.seat_capacity}</p>
                          </div>
                          <div>
                            <p className="text-green-100/70 text-xs uppercase tracking-wider mb-1">Color</p>
                            <p className="text-white">{primaryVehicle?.color}</p>
                          </div>
                          <div>
                            <p className="text-green-100/70 text-xs uppercase tracking-wider mb-1">Status</p>
                            <span className="text-white">{primaryVehicle?.status_display}</span>
                          </div>
                          <div>
                            <p className="text-green-100/70 text-xs uppercase tracking-wider mb-1">Documents</p>
                            <Badge variant={primaryVehicle?.is_documents_valid ? 'success' : 'warning'} size="sm" className="text-xs bg-white/20 border-white/30">
                              {primaryVehicle?.is_documents_valid ? 'Valid' : 'Expiring'}
                            </Badge>
                          </div>
                        </div>
                        {primaryVehicle?.or_expiry || primaryVehicle?.cr_expiry || primaryVehicle?.insurance_expiry ? (
                          <div className="mt-4 pt-4 border-t border-white/20 grid grid-cols-3 gap-4 text-xs">
                            {primaryVehicle.or_expiry && (
                              <div>
                                <p className="text-green-100/70 uppercase tracking-wider">OR Expiry</p>
                                <p className="text-white">{new Date(primaryVehicle.or_expiry).toLocaleDateString()}</p>
                              </div>
                            )}
                            {primaryVehicle.cr_expiry && (
                              <div>
                                <p className="text-green-100/70 uppercase tracking-wider">CR Expiry</p>
                                <p className="text-white">{new Date(primaryVehicle.cr_expiry).toLocaleDateString()}</p>
                              </div>
                            )}
                            {primaryVehicle.insurance_expiry && (
                              <div>
                                <p className="text-green-100/70 uppercase tracking-wider">Insurance Expiry</p>
                                <p className="text-white">{new Date(primaryVehicle.insurance_expiry).toLocaleDateString()}</p>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* Active Vehicles */}
                    {activeVehicles.length > 0 && (
                      <>
                        <h3 className="text-sm font-semibold text-gray-900">Active Vehicles</h3>
                        <div className="space-y-3">
                          {activeVehicles.map(vehicle => (
                            <Card
                              key={vehicle.id}
                              className="border-gray-100"
                            >
                              <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                                      <Car className="w-5 h-5 text-gray-500" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="font-medium text-gray-900 truncate">{vehicle.plate_number}</p>
                                      <p className="text-sm text-gray-500">{vehicle.brand} {vehicle.model} • {vehicle.year}</p>
                                      <div className="flex items-center gap-2 mt-1">
                                        <Badge variant="success" size="sm">
                                          Active
                                        </Badge>
                                        {vehicle.id === primaryVehicle?.id && (
                                          <Badge variant="primary" size="sm">
                                            <Star className="w-3 h-3 mr-1" />
                                            Primary
                                          </Badge>
                                        )}
                                        <StatusBadge status={vehicle.status} type="vehicle" size="sm" />
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleEditVehicle(vehicle)}
                                        leftIcon={<Edit2 className="w-3 h-3" />}
                                      >
                                        Edit
                                      </Button>
                                      {vehicle.id !== primaryVehicle?.id && (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          onClick={() => handleSetPrimary(vehicle.id)}
                                          leftIcon={<Star className="w-3 h-3" />}
                                        >
                                          Set Primary
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-4 text-xs">
                                  <div>
                                    <p className="text-gray-400 uppercase tracking-wider">OR Expiry</p>
                                    <p className="text-gray-600">{vehicle.or_expiry ? new Date(vehicle.or_expiry).toLocaleDateString() : 'Not set'}</p>
                                  </div>
                                  <div>
                                    <p className="text-gray-400 uppercase tracking-wider">CR Expiry</p>
                                    <p className="text-gray-600">{vehicle.cr_expiry ? new Date(vehicle.cr_expiry).toLocaleDateString() : 'Not set'}</p>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </>
                    )}

                    {/* All Vehicles List (if more than primary + active) */}
                    {vehicles.length > (activeVehicles.length + (primaryVehicle ? 1 : 0)) && (
                      <>
                        <h3 className="text-sm font-semibold text-gray-900">Other Vehicles</h3>
                        <div className="space-y-3">
                          {vehicles.filter(v => v.status !== 'active' && v.id !== primaryVehicle?.id).map(vehicle => (
                            <Card
                              key={vehicle.id}
                              className="border-gray-100"
                            >
                              <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                                      <Car className="w-5 h-5 text-gray-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="font-medium text-gray-900 truncate">{vehicle.plate_number}</p>
                                      <p className="text-sm text-gray-500">{vehicle.brand} {vehicle.model} • {vehicle.year}</p>
                                      <div className="flex items-center gap-2 mt-1">
                                        <StatusBadge status={vehicle.status} type="vehicle" size="sm" />
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleEditVehicle(vehicle)}
                                        leftIcon={<Edit2 className="w-3 h-3" />}
                                      >
                                        Edit
                                      </Button>
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => handleSetPrimary(vehicle.id)}
                                        leftIcon={<Star className="w-3 h-3" />}
                                      >
                                        Set Primary
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Payout Settings Section */}
        <Card>
          <CardHeader title="Payout Settings" />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Payout Method</p>
                <p className="text-gray-900 font-medium">{profile.payout_method.replace('_', ' ')}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Payout Account</p>
                <p className="text-gray-900 font-medium truncate">{profile.payout_account || 'Not set'}</p>
              </div>
              <div className="space-y-3">
                <p className="text-sm text-gray-500">Account Name</p>
                <p className="text-gray-900 font-medium">{profile.payout_name || 'Not set'}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Documents & Trainings Section */}
        <Card>
          <CardHeader title="Documents & Trainings" />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-gray-900">Documents ({profile.documents.length})</h4>
                {profile.documents.length === 0 ? (
                  <p className="text-sm text-gray-500">No documents uploaded.</p>
                ) : (
                  <div className="space-y-2">
                    {profile.documents.map(doc => (
                      <div key={doc.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                        <div className="flex items-center gap-2">
                          <FileText className="w-3 h-3 text-gray-400" />
                          <span className="text-sm text-gray-700 truncate">{doc.file_name}</span>
                        </div>
                        <StatusBadge status={doc.status} type="document" size="sm" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-gray-900">Trainings ({profile.trainings.length})</h4>
                {profile.trainings.length === 0 ? (
                  <p className="text-sm text-gray-500">No training certificates.</p>
                ) : (
                  <div className="space-y-2">
                    {profile.trainings.map(t => (
                      <div key={t.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                        <div className="flex items-center gap-2">
                          <CertificateIcon className="w-3 h-3 text-blue-500" />
                          <span className="text-sm text-gray-700 truncate">{t.training_type_display}</span>
                        </div>
                        <Badge variant={t.is_valid ? 'success' : 'danger'} size="sm">
                          {t.is_valid ? 'Valid' : 'Expired'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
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

      {/* Edit Vehicle Modal */}
      <Modal
        isOpen={showEditVehicleModal}
        onClose={() => { setShowEditVehicleModal(false); setEditingVehicle(null); }}
        title={editingVehicle ? 'Edit Vehicle' : 'Add Vehicle'}
        size="lg"
      >
        <div className="p-4">
          <p className="text-sm text-gray-500 mb-4">
            Vehicle editing is managed on the Vehicle Management page.
          </p>
          <Button
            variant="outline"
            onClick={() => { setShowEditVehicleModal(false); navigate('/driver/vehicles'); }}
          >
            Go to Vehicle Management
          </Button>
        </div>
      </Modal>
    </div>
  );
};

// Fallback certificate icon (lucide doesn't have Certificate by default in all versions)
const CertificateIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

export default DriverProfilePage;