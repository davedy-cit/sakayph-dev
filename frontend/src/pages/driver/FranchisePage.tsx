import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Truck, ShieldAlert, Clock, Edit2, Trash2, Image as ImageIcon, ArrowLeft } from 'lucide-react';
import type { Franchise, Vehicle, LGUUnit } from '../../types';
import { driverApi, lguApi } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';
import { FranchiseForm } from '../../components/driver/FranchiseForm';

export const FranchisePage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [franchises, setFranchises] = useState<Franchise[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [lgus, setLgus] = useState<LGUUnit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingFranchise, setEditingFranchise] = useState<Franchise | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadFranchises = useCallback(async () => {
    try {
      const response = await driverApi.listFranchises();
      setFranchises(response.results || []);
    } catch (error) {
      console.warn('Failed to load franchises:', error);
      showToast({ type: 'error', title: 'Failed to load franchises' });
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  const loadVehicles = useCallback(async () => {
    try {
      const profile = await driverApi.getProfile();
      setVehicles(profile.vehicles || []);
    } catch (error) {
      console.warn('Failed to load vehicles:', error);
    }
  }, []);

  const loadLgus = useCallback(async () => {
    try {
      const response = await lguApi.listLGUs();
      setLgus(response.results || []);
    } catch (error) {
      console.warn('Failed to load LGUs:', error);
      setLgus([]);
    }
  }, []);

  useEffect(() => {
    loadFranchises();
    loadVehicles();
    loadLgus();
  }, [loadFranchises, loadVehicles, loadLgus]);

  const handleCreate = async (data: Franchise) => {
    try {
      setFranchises(prev => [...prev, data]);
      showToast({ type: 'success', title: 'Franchise Registered', message: 'Your franchise has been recorded.' });
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message
        || error.response?.data?.error
        || error.message
        || 'Failed to register franchise';
      showToast({ type: 'error', title: 'Registration Failed', message: errorMessage });
    }
  };

  const handleUpdate = async (data: Franchise) => {
    try {
      const response = await driverApi.updateFranchise(data.id, data);
      setFranchises(prev => prev.map(f => (f.id === response.id ? response : f)));
      setEditingFranchise(null);
      showToast({ type: 'success', title: 'Franchise Updated', message: 'Your franchise has been updated.' });
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message
        || error.response?.data?.error
        || error.message
        || 'Failed to update franchise';
      showToast({ type: 'error', title: 'Update Failed', message: errorMessage });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading franchises...</p>
        </div>
      </div>
    );
  }

  const publicVehicleTypes = ['tricycle', 'jeepney', 'uv_express', 'habal_habal', 'etrike'];
  const hasPublicVehicle = vehicles.some(v => publicVehicleTypes.includes(v.vehicle_type));
  const activeFranchises = franchises.filter(f => f.is_active);
  const expiredFranchises = franchises.filter(f => f.is_expired);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/driver/dashboard')}
                leftIcon={<ArrowLeft className="w-4 h-4" />}
              >
                Back to Dashboard
              </Button>
              <h1 className="text-xl font-bold text-gray-900">Franchise Management</h1>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => { setEditingFranchise(null); setShowForm(true); }}
              leftIcon={<Plus className="w-4 h-4" />}
              disabled={vehicles.length === 0}
            >
              Register Franchise
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Empty State */}
        {franchises.length === 0 && (
          <div className="mb-8">
            <Card className="text-center py-12">
              <CardContent>
                <Truck className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No Franchises Registered</h3>
                <p className="text-gray-500 mb-6">
                  Register a franchise/permit for your vehicle to proceed with accreditation.
                </p>
                {vehicles.length === 0 ? (
                  <>
                    <p className="text-sm text-gray-500 mb-6">
                      You need to register a vehicle first. Go to Vehicle Management.
                    </p>
                    <Button variant="outline" onClick={() => navigate('/driver/vehicles')}>
                      Go to Vehicle Management
                    </Button>
                  </>
                ) : (
                  <Button variant="primary" onClick={() => setShowForm(true)} leftIcon={<Plus className="w-4 h-4" />}>
                    Register Your First Franchise
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Stats Cards */}
        {franchises.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            <Card className="p-4">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Total Franchises</p>
                    <p className="text-2xl font-bold text-gray-900">{franchises.length}</p>
                  </div>
                  <Truck className="w-10 h-10 text-sakay-green" />
                </div>
              </CardContent>
            </Card>
            <Card className="p-4">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Active</p>
                    <p className="text-2xl font-bold text-green-600">{activeFranchises.length}</p>
                  </div>
                  <ShieldAlert className="w-10 h-10 text-green-500" />
                </div>
              </CardContent>
            </Card>
            <Card className="p-4">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Expired</p>
                    <p className="text-2xl font-bold text-red-600">{expiredFranchises.length}</p>
                  </div>
                  <Clock className="w-10 h-10 text-red-500" />
                </div>
              </CardContent>
            </Card>
            <Card className="p-4">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Expiring Soon</p>
                    <p className="text-2xl font-bold text-orange-500">
                      {franchises.filter(f => f.days_until_expiry > 0 && f.days_until_expiry <= 30).length}
                    </p>
                  </div>
                  <Clock className="w-10 h-10 text-orange-500" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Warning for Public Vehicle Types */}
        {hasPublicVehicle && activeFranchises.length === 0 && (
          <div className="mb-8 p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-amber-800">Franchise Required for Accreditation</p>
                <p className="text-sm text-amber-700 mt-1">
                  Your vehicle type requires an active franchise before accreditation can be approved.
                  Please register a franchise to proceed.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Franchise List */}
        {franchises.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {franchises.map(franchise => (
              <Card key={franchise.id} className="hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-gray-900">{franchise.franchise_number}</h3>
                      <p className="text-sm text-gray-500">{franchise.vehicle_plate}</p>
                    </div>
                    <StatusBadge status={franchise.status} type="franchise" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <ImageIcon className="w-4 h-4" />
                    <span>{franchise.lgu_unit_name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-gray-400 uppercase">Issued</p>
                      <p className="text-sm font-medium">{new Date(franchise.issued_at).toLocaleDateString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase">Expires</p>
                      <p className={`text-sm font-medium ${franchise.is_expired ? 'text-red-600' : 'text-gray-900'}`}>
                        {new Date(franchise.expires_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {franchise.days_until_expiry > 0 && franchise.days_until_expiry <= 30 && (
                    <div className="px-2 py-1 bg-amber-50 text-amber-800 text-xs rounded border border-amber-100">
                      ⚠ Expires in {franchise.days_until_expiry} day{franchise.days_until_expiry !== 1 ? 's' : ''}
                    </div>
                  )}
                  {franchise.route_covered && (
                    <div className="pt-2 border-t border-gray-50">
                      <p className="text-xs text-gray-400 uppercase mb-1">Route Covered</p>
                      <p className="text-sm text-gray-700">{franchise.route_covered}</p>
                    </div>
                  )}
                  {franchise.franchise_image_url && (
                    <div className="mt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(franchise.franchise_image_url, '_blank')}
                        leftIcon={<ImageIcon className="w-4 h-4" />}
                      >
                        View Document
                      </Button>
                    </div>
                  )}
                  {franchise.notes && (
                    <div className="pt-2 border-t border-gray-50">
                      <p className="text-xs text-gray-400 uppercase mb-1">Notes</p>
                      <p className="text-sm text-gray-600 italic">{franchise.notes}</p>
                    </div>
                  )}
                </CardContent>
                <CardFooter className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setEditingFranchise(franchise); setShowForm(true); }}
                    disabled={deletingId === franchise.id}
                    leftIcon={<Edit2 className="w-4 h-4" />}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      if (window.confirm('Are you sure you want to delete this franchise?')) {
                        setDeletingId(franchise.id);
                        try {
                          await driverApi.deleteFranchise(franchise.id);
                          setFranchises(prev => prev.filter(f => f.id !== franchise.id));
                          showToast({ type: 'success', title: 'Deleted', message: 'Franchise has been deleted.' });
                        } catch (error: any) {
                          const errorMessage = error.response?.data?.error?.message
                            || error.response?.data?.error
                            || error.message
                            || 'Failed to delete franchise';
                          showToast({ type: 'error', title: 'Delete Failed', message: errorMessage });
                        } finally {
                          setDeletingId(null);
                        }
                      }
                    }}
                    disabled={deletingId === franchise.id}
                    leftIcon={<Trash2 className="w-4 h-4" />}
                  >
                    Delete
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Franchise Form Modal */}
      <FranchiseForm
        isOpen={showForm}
        onClose={() => { setShowForm(false); setEditingFranchise(null); }}
        franchise={editingFranchise}
        vehicles={vehicles}
        lgus={lgus}
        onSubmit={editingFranchise ? handleUpdate : handleCreate}
        isLoading={isLoading}
      />
    </div>
  );
};
