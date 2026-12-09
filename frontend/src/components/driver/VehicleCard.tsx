// Vehicle Card Component
import React from 'react';
import { Car, Settings, Trash2, Star, AlertTriangle } from 'lucide-react';
import type { Vehicle, VehicleType } from '../../types';
import { Badge, StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { ConfirmModal } from '../ui/Modal';

interface VehicleCardProps {
  vehicle: Vehicle;
  isPrimary?: boolean;
  onSetPrimary?: (id: string) => void;
  onEdit?: (vehicle: Vehicle) => void;
  onDelete?: (id: string) => void;
  showActions?: boolean;
  isLoading?: boolean;
}

const vehicleTypeIcons: Record<VehicleType, React.ComponentType<{ className?: string }>> = {
  tricycle: Car,
  jeepney: Car,
  uv_express: Car,
  habal_habal: Car,
  etrike: Car,
  car: Car,
};

const vehicleTypeLabels: Record<VehicleType, string> = {
  tricycle: 'Tricycle',
  jeepney: 'Jeepney',
  uv_express: 'UV Express',
  habal_habal: 'Habal-habal',
  etrike: 'E-Trike',
  car: 'Car',
};

export const VehicleCard: React.FC<VehicleCardProps> = ({
  vehicle,
  isPrimary = false,
  onSetPrimary,
  onEdit,
  onDelete,
  showActions = true,
  isLoading = false,
}) => {
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const Icon = vehicleTypeIcons[vehicle.vehicle_type] || Car;

  const handleDelete = () => {
    if (onDelete) {
      setShowDeleteConfirm(true);
    }
  };

  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete?.(vehicle.id);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="card-hover">
      <ConfirmModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={confirmDelete}
        title="Delete Vehicle"
        message={`Are you sure you want to delete ${vehicle.plate_number}? This action cannot be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={isDeleting}
      />

      <div className="p-4 sm:p-6">
        <div className="flex items-start gap-4">
          {/* Vehicle Image/Icon */}
          <div className="relative flex-shrink-0 w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-gray-100 overflow-hidden">
            {vehicle.vehicle_type === 'tricycle' && (
              <div className="w-full h-full flex items-center justify-center text-sakay-green">
                <Icon className="w-12 h-12" />
              </div>
            )}
          </div>

          {/* Vehicle Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-gray-900">
                    {vehicle.plate_number}
                  </h3>
                  {isPrimary && (
                    <Badge variant="primary" size="sm">
                      <Star className="w-3 h-3 mr-1" />
                      Primary
                    </Badge>
                  )}
                  {!vehicle.is_documents_valid && (
                    <Badge variant="warning" size="sm">
                      <AlertTriangle className="w-3 h-3 mr-1" />
                      Docs Expiring
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-gray-500 mt-0.5">
                  {vehicle.brand} {vehicle.model} • {vehicle.color} • {vehicle.year}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <StatusBadge status={vehicle.status} type="vehicle" />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <Icon className="w-4 h-4" />
                {vehicleTypeLabels[vehicle.vehicle_type]}
              </span>
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                {vehicle.seat_capacity} seats
              </span>
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                OR: {vehicle.or_expiry ? new Date(vehicle.or_expiry).toLocaleDateString() : 'Not set'}
              </span>
              <span className="flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                CR: {vehicle.cr_expiry ? new Date(vehicle.cr_expiry).toLocaleDateString() : 'Not set'}
              </span>
            </div>

            {/* Insurance Expiry */}
            {vehicle.insurance_expiry && (
              <div className="mt-2 text-sm text-gray-600">
                <span className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Insurance: {new Date(vehicle.insurance_expiry).toLocaleDateString()}
                  {new Date(vehicle.insurance_expiry) < new Date() && ' (EXPIRED)'}
                </span>
              </div>
            )}
          </div>

          {/* Actions */}
          {showActions && (
            <div className="mt-4 flex flex-wrap gap-2">
              {!isPrimary && onSetPrimary && (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={isLoading}
                  leftIcon={<Star className="w-4 h-4" />}
                  onClick={() => onSetPrimary?.(vehicle.id)}
                >
                  Set Primary
                </Button>
              )}
              {onEdit && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Settings className="w-4 h-4" />}
                  onClick={() => onEdit?.(vehicle)}
                >
                  Edit
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={isDeleting}
                  leftIcon={<Trash2 className="w-4 h-4" />}
                  onClick={handleDelete}
                >
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Vehicle List with empty state
export const VehicleList: React.FC<{
  vehicles: Vehicle[];
  primaryVehicleId?: string;
  onSetPrimary?: (id: string) => void;
  onEdit?: (vehicle: Vehicle) => void;
  onDelete?: (id: string) => void;
  emptyMessage?: string;
  showActions?: boolean;
  isLoading?: boolean;
}> = ({
  vehicles,
  primaryVehicleId,
  onSetPrimary,
  onEdit,
  onDelete,
  emptyMessage = 'No vehicles registered yet',
  showActions = true,
  isLoading = false,
}) => {
  if (vehicles.length === 0) {
    return (
      <div className="card p-8 text-center">
        <Car className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-1">No Vehicles</h3>
        <p className="text-gray-500 mb-6">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {vehicles.map((vehicle) => (
        <VehicleCard
          key={vehicle.id}
          vehicle={vehicle}
          isPrimary={vehicle.id === primaryVehicleId}
          onSetPrimary={onSetPrimary}
          onEdit={onEdit}
          onDelete={onDelete}
          showActions={showActions}
          isLoading={isLoading}
        />
      ))}
    </div>
  );
};