import React, { useState, useCallback } from 'react';
import { Calendar, MapPin, Image, FileText } from 'lucide-react';
import type { Franchise, Vehicle, LGUUnit } from '../../types';
import { driverApi, lguApi } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { FileUpload } from '../../components/ui/FileUpload';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';

interface FranchiseFormProps {
  isOpen: boolean;
  onClose: () => void;
  franchise?: Franchise | null;
  vehicles: Vehicle[];
  lgus: LGUUnit[];
  onSubmit: (data: Franchise) => void;
  isLoading?: boolean;
}

export const FranchiseForm: React.FC<FranchiseFormProps> = ({
  isOpen,
  onClose,
  franchise,
  vehicles,
  lgus,
  onSubmit,
  isLoading = false,
}) => {
  const { showToast } = useToast();
  const [formData, setFormData] = useState({
    vehicle: franchise?.vehicle || '',
    lgu_unit: franchise?.lgu_unit || '',
    franchise_number: franchise?.franchise_number || '',
    issued_at: franchise?.issued_at || '',
    expires_at: franchise?.expires_at || '',
    route_covered: franchise?.route_covered || '',
    notes: franchise?.notes || '',
    franchise_image: null as File | null,
  });
  const [imageError, setImageError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [primaryVehicles, setPrimaryVehicles] = useState<Vehicle[]>([]);

  React.useEffect(() => {
    // Filter to driver's vehicles (already filtered by parent), prefer primary
    const primaries = vehicles.filter(v => v.is_primary);
    setPrimaryVehicles(primaries.length > 0 ? primaries : vehicles);
  }, [vehicles]);

  const handleInputChange = useCallback(
    (field: string, value: string) => {
      setFormData(prev => ({ ...prev, [field]: value }));
    },
    []
  );

  const handleFileSelect = useCallback(
    (files: File[]) => {
      setImageError(null);
      if (files.length > 0) {
        const file = files[0];
        if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
          setImageError('Only image or PDF files are allowed');
          setFormData(prev => ({ ...prev, franchise_image: null }));
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          setImageError('File must be under 10MB');
          setFormData(prev => ({ ...prev, franchise_image: null }));
          return;
        }
        setFormData(prev => ({ ...prev, franchise_image: file }));
      }
    },
    []
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImageError(null);

    if (!formData.vehicle) {
      showToast({ type: 'error', title: 'Vehicle required', message: 'Please select a vehicle' });
      return;
    }
    if (!formData.lgu_unit) {
      showToast({ type: 'error', title: 'LGU Unit required', message: 'Please select an LGU unit' });
      return;
    }
    if (!formData.franchise_number.trim()) {
      showToast({ type: 'error', title: 'Franchise Number required', message: 'Please enter a franchise number' });
      return;
    }
    if (!formData.issued_at) {
      showToast({ type: 'error', title: 'Issue Date required', message: 'Please select an issue date' });
      return;
    }
    if (!formData.expires_at) {
      showToast({ type: 'error', title: 'Expiry Date required', message: 'Please select an expiry date' });
      return;
    }
    if (new Date(formData.expires_at) <= new Date(formData.issued_at)) {
      showToast({ type: 'error', title: 'Invalid Dates', message: 'Expiry date must be after issue date' });
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        vehicle: formData.vehicle,
        lgu_unit: formData.lgu_unit,
        franchise_number: formData.franchise_number.trim(),
        issued_at: formData.issued_at,
        expires_at: formData.expires_at,
        route_covered: formData.route_covered.trim(),
        notes: formData.notes.trim(),
      };

      if (formData.franchise_image) {
        const formDataBody = new FormData();
        formDataBody.append('vehicle', formData.vehicle);
        formDataBody.append('lgu_unit', formData.lgu_unit);
        formDataBody.append('franchise_number', formData.franchise_number.trim());
        formDataBody.append('issued_at', formData.issued_at);
        formDataBody.append('expires_at', formData.expires_at);
        formDataBody.append('route_covered', formData.route_covered.trim());
        formDataBody.append('notes', formData.notes.trim());
        formDataBody.append('franchise_image', formData.franchise_image);

        const response = await driverApi.createFranchise(formDataBody as any);
        await onSubmit(response);
      } else {
        const response = await driverApi.createFranchise(payload as any);
        await onSubmit(response);
      }

      setSubmitting(false);
      showToast({ type: 'success', title: 'Franchise Registered', message: 'Your franchise has been recorded successfully.' });
      onClose();
    } catch (error: any) {
      setSubmitting(false);
      const errorMessage = error.response?.data?.error?.message
        || error.response?.data?.error
        || error.message
        || 'Failed to register franchise';
      showToast({ type: 'error', title: 'Registration Failed', message: errorMessage });
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={franchise ? 'Edit Franchise' : 'Register Franchise'}
      size="lg"
      description="Register a franchise/permit for your vehicle. Required for public utility vehicle accreditation."
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <Select
            label="Vehicle *"
            value={formData.vehicle}
            onChange={(e) => handleInputChange('vehicle', e.target.value)}
            placeholder="Select vehicle"
            required
            options={primaryVehicles.map(v => ({
              value: v.id,
              label: `${v.plate_number} (${v.brand} ${v.model})`,
            }))}
          />
          <Select
            label="LGU Unit *"
            value={formData.lgu_unit}
            onChange={(e) => handleInputChange('lgu_unit', e.target.value)}
            placeholder="Select LGU unit"
            required
            options={lgus.map(lgu => ({
              value: lgu.id,
              label: `${lgu.name} (${lgu.code})`,
            }))}
          />
        </div>

        <Input
          label="Franchise Number *"
          value={formData.franchise_number}
          onChange={(e) => handleInputChange('franchise_number', e.target.value.toUpperCase())}
          placeholder="e.g. FR-2025-00123"
          leftIcon={<FileText className="w-4 h-4" />}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <Input
            label="Issued At *"
            type="date"
            value={formData.issued_at}
            onChange={(e) => handleInputChange('issued_at', e.target.value)}
            leftIcon={<Calendar className="w-4 h-4" />}
            required
          />
          <Input
            label="Expires At *"
            type="date"
            value={formData.expires_at}
            onChange={(e) => handleInputChange('expires_at', e.target.value)}
            leftIcon={<Calendar className="w-4 h-4" />}
            required
          />
        </div>

        <Input
          label="Route Covered"
          value={formData.route_covered}
          onChange={(e) => handleInputChange('route_covered', e.target.value)}
          placeholder="e.g. Manila - Quezon City via EDSA"
          leftIcon={<MapPin className="w-4 h-4" />}
        />

        <FileUpload
          field="franchise_image"
          label="Franchise Document Image"
          accept="image/*,application/pdf"
          onFileSelect={handleFileSelect}
          preview
        />
        {imageError && (
          <p className="mt-1 text-sm text-red-600 flex items-center gap-1">
            <FileText className="w-4 h-4" /> {imageError}
          </p>
        )}

        <div className="w-full">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Notes
          </label>
          <textarea
            value={formData.notes}
            onChange={(e) => handleInputChange('notes', e.target.value)}
            placeholder="Additional notes about this franchise"
            rows={3}
            className="w-full px-4 py-2.5 rounded-lg border text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-sakay-green focus:border-transparent transition-all duration-200 disabled:bg-gray-100 disabled:cursor-not-allowed"
          />
        </div>

        <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={submitting} disabled={submitting}>
            {franchise ? 'Update Franchise' : 'Register Franchise'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
