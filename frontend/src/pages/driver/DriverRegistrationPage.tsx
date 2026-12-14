// Driver Registration Page - Multi-step Form
import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { REGISTRATION_STEPS, type RegistrationStep, type DriverRegistrationFormData, type VehicleRegistrationData, type LGUUnit } from '../../types';
import { driverApi, lguApi } from '../../services/api';
import { Stepper, VerticalStepper } from '../../components/ui/Stepper';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { FileUpload } from '../../components/ui/FileUpload';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';
import { useMediaQuery } from '../../hooks';
import { useAuth } from '../../contexts/AuthContext';

const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

const VEHICLE_TYPE_OPTIONS = [
  { value: 'tricycle', label: 'Tricycle' },
  { value: 'jeepney', label: 'Jeepney' },
  { value: 'uv_express', label: 'UV Express' },
  { value: 'habal_habal', label: 'Habal-habal' },
  { value: 'etrike', label: 'E-Trike' },
  { value: 'car', label: 'Car' },
];

// Typical seat capacity per vehicle type (Philippines)
const DEFAULT_SEAT_CAPACITY: Record<string, number> = {
  tricycle: 4,
  jeepney: 20,
  uv_express: 18,
  habal_habal: 2,
  etrike: 6,
  car: 5,
};

export const DriverRegistrationPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user, userLoaded } = useAuth();
  const isMobile = useMediaQuery('(max-width: 768px)');

  const [currentStep, setCurrentStep] = useState<RegistrationStep>(1);
  const [completedSteps, setCompletedSteps] = useState<RegistrationStep[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lgus, setLgus] = useState<LGUUnit[]>([]);
  const [loadingLgus, setLoadingLgus] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [seatCapacityManuallySet, setSeatCapacityManuallySet] = useState(false);

  const [formData, setFormData] = useState<DriverRegistrationFormData>({
    // Step 1: Personal
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    email: user?.email || '',
    date_of_birth: '',
    gender: '',
    // Step 2: License
    license_number: '',
    license_image_front: null,
    license_image_back: null,
    selfie_image: null,
    // Step 3: Vehicle
    vehicle: {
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
      or_image: null,
      cr_image: null,
      insurance_image: null,
    },
    // Step 4: Documents
    franchise_image: null,
    medical_image: null,
    police_clearance_image: null,
    training_image: null,
    // Step 5: LGU
    lgu_code: '',
    // Step 6: Review
    terms_accepted: false,
  });

  // Pre-fill Personal Information from the registered user profile when it loads
  // asynchronously. Only fills fields that are still empty so user edits are not
  // overwritten. Runs when userLoaded becomes true and user is available.
  useEffect(() => {
    if (userLoaded && user) {
      setFormData(prev => ({
        ...prev,
        full_name: prev.full_name || user.full_name || '',
        phone: prev.phone || user.phone || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user, userLoaded]);

  // Fallback LGU data for development (when backend endpoint is not accessible)
  const fallbackLGUs: LGUUnit[] = [
    { id: '1', code: 'MNL', name: 'City of Manila', lgu_type: 'city', lgu_type_display: 'City', province: 'Metro Manila', region: 'NCR', contact_email: 'lgu@manila.gov.ph', contact_phone: '+632-527-8888', address: 'Manila City Hall, Padre Burgos Ave, Ermita, Manila', is_active: true, created_at: '', updated_at: '' },
    { id: '2', code: 'QC', name: 'Quezon City', lgu_type: 'city', lgu_type_display: 'City', province: 'Metro Manila', region: 'NCR', contact_email: 'lgu@quezoncity.gov.ph', contact_phone: '+632-988-4242', address: 'Quezon City Hall, Elliptical Rd, Diliman, Quezon City', is_active: true, created_at: '', updated_at: '' },
    { id: '3', code: 'MKT', name: 'City of Makati', lgu_type: 'city', lgu_type_display: 'City', province: 'Metro Manila', region: 'NCR', contact_email: 'lgu@makati.gov.ph', contact_phone: '+632-889-0000', address: 'Makati City Hall, J.P. Rizal Ave, Makati', is_active: true, created_at: '', updated_at: '' },
    { id: '4', code: 'PSG', name: 'City of Pasig', lgu_type: 'city', lgu_type_display: 'City', province: 'Metro Manila', region: 'NCR', contact_email: 'lgu@pasig.gov.ph', contact_phone: '+632-643-1111', address: 'Pasig City Hall, Caruncho Ave, Pasig', is_active: true, created_at: '', updated_at: '' },
    { id: '5', code: 'TAG', name: 'City of Taguig', lgu_type: 'city', lgu_type_display: 'City', province: 'Metro Manila', region: 'NCR', contact_email: 'lgu@taguig.gov.ph', contact_phone: '+632-838-1111', address: 'Taguig City Hall, Cayetano Blvd, Taguig', is_active: true, created_at: '', updated_at: '' },
    { id: '6', code: 'CEB', name: 'Cebu City', lgu_type: 'city', lgu_type_display: 'City', province: 'Cebu', region: 'Region VII', contact_email: 'lgu@cebucity.gov.ph', contact_phone: '+6332-255-5555', address: 'Cebu City Hall, Osmena Blvd, Cebu City', is_active: true, created_at: '', updated_at: '' },
    { id: '7', code: 'DVO', name: 'Davao City', lgu_type: 'city', lgu_type_display: 'City', province: 'Davao del Sur', region: 'Region XI', contact_email: 'lgu@davaocity.gov.ph', contact_phone: '+6382-222-3333', address: 'Davao City Hall, San Pedro St, Davao City', is_active: true, created_at: '', updated_at: '' },
    { id: '8', code: 'BCD', name: 'Bacolod City', lgu_type: 'city', lgu_type_display: 'City', province: 'Negros Occidental', region: 'Region VI', contact_email: 'lgu@bacolod.gov.ph', contact_phone: '+6334-433-4444', address: 'Bacolod City Hall, Araneta St, Bacolod', is_active: true, created_at: '', updated_at: '' },
  ];

  // Load LGUs on mount
  React.useEffect(() => {
    const fetchLGUs = async () => {
      setLoadingLgus(true);
      try {
        const response = await lguApi.listLGUs();
        setLgus(response.results || []);
      } catch (error: any) {
        // If API fails (404, 403, etc.), use fallback LGUs for development
        if (error.response?.status === 404 || error.response?.status === 403) {
          console.warn('LGU API not accessible, using fallback LGUs');
          setLgus(fallbackLGUs);
          showToast({ type: 'info', title: 'Using demo LGU list', message: 'Backend LGU endpoint not available, using sample data' });
        } else {
          showToast({ type: 'error', title: 'Failed to load LGUs' });
        }
      } finally {
        setLoadingLgus(false);
      }
    };
    fetchLGUs();
  }, [showToast]);

  const updateField = useCallback((field: keyof DriverRegistrationFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  }, []);

  const updateVehicleField = useCallback((field: keyof VehicleRegistrationData, value: any) => {
    setFormData(prev => ({
      ...prev,
      vehicle: { ...prev.vehicle, [field]: value }
    }));
  }, []);

  const updateFileField = useCallback((field: keyof DriverRegistrationFormData, file: File | null) => {
    setFormData(prev => ({ ...prev, [field]: file }));
  }, []);

  const updateVehicleFileField = useCallback((field: keyof VehicleRegistrationData, file: File | null) => {
    setFormData(prev => ({
      ...prev,
      vehicle: { ...prev.vehicle, [field]: file }
    }));
  }, []);

  // Validation functions
  const validateStep = useCallback((step: RegistrationStep): boolean => {
    switch (step) {
      case 1:
        if (!formData.full_name.trim()) return false;
        if (!formData.phone.trim()) return false;
        if (!formData.email.trim()) return false;
        if (!formData.date_of_birth) return false;
        if (!formData.gender) return false;
        return true;
      case 2:
        if (!formData.license_number.trim()) return false;
        if (!formData.license_image_front) return false;
        if (!formData.license_image_back) return false;
        if (!formData.selfie_image) return false;
        return true;
      case 3:
        if (!formData.vehicle.plate_number.trim()) return false;
        if (!formData.vehicle.vehicle_type) return false;
        if (!formData.vehicle.brand.trim()) return false;
        if (!formData.vehicle.model.trim()) return false;
        if (!formData.vehicle.color.trim()) return false;
        if (!formData.vehicle.year) return false;
        if (!formData.vehicle.seat_capacity) return false;
        return true;
      case 4:
        // Optional documents
        return true;
      case 5:
        if (!formData.lgu_code) return false;
        return true;
      case 6:
        if (!formData.terms_accepted) return false;
        return true;
      default:
        return false;
    }
  }, [formData]);

  const canProceed = validateStep(currentStep);

  const handleNext = async () => {
    if (!canProceed) {
      showToast({ type: 'warning', title: 'Please fill all required fields' });
      return;
    }

    if (currentStep === 6) {
      await handleSubmit();
      return;
    }

    const nextStep = (currentStep + 1) as RegistrationStep;
    setCompletedSteps(prev => [...prev, currentStep]);
    setCurrentStep(nextStep);
  };

  const handleBack = () => {
    if (currentStep === 1) {
      navigate('/driver/dashboard');
      return;
    }
    const prevStep = (currentStep - 1) as RegistrationStep;
    setCompletedSteps(prev => prev.filter(s => s !== currentStep));
    setCurrentStep(prevStep);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      // Step 1: Register user (if not already registered)
      // This would typically be done after OTP verification

      // Step 2: Register vehicle
      await driverApi.registerVehicle(formData.vehicle);
      showToast({ type: 'success', title: 'Vehicle registered successfully' });

      // Step 3: Upload documents
      // (Document uploads would happen here)

      // Step 4: Submit accreditation application with all documents
      const documents = [
        ...(formData.license_image_front ? [{ document_type: 'license', file: formData.license_image_front }] : []),
        ...(formData.license_image_back ? [{ document_type: 'license', file: formData.license_image_back }] : []),
        ...(formData.selfie_image ? [{ document_type: 'license', file: formData.selfie_image }] : []),
        ...(formData.vehicle.or_image ? [{ document_type: 'vehicle_inspection', file: formData.vehicle.or_image }] : []),
        ...(formData.vehicle.cr_image ? [{ document_type: 'franchise', file: formData.vehicle.cr_image }] : []),
        ...(formData.vehicle.insurance_image ? [{ document_type: 'vehicle_inspection', file: formData.vehicle.insurance_image }] : []),
        ...(formData.franchise_image ? [{ document_type: 'franchise', file: formData.franchise_image }] : []),
        ...(formData.medical_image ? [{ document_type: 'medical', file: formData.medical_image }] : []),
        ...(formData.police_clearance_image ? [{ document_type: 'police_clearance', file: formData.police_clearance_image }] : []),
        ...(formData.training_image ? [{ document_type: 'training', file: formData.training_image }] : []),
      ];

      await driverApi.submitAccreditationApplication({
        lgu_code: formData.lgu_code,
        documents,
      });

      showToast({
        type: 'success',
        title: 'Application Submitted!',
        message: 'Your accreditation application has been submitted for review.'
      });

      navigate('/driver/accreditation/status');
    } catch (error: any) {
      // Backend returns error as {code, message, details} object - extract message string
      const errorMessage = error.response?.data?.error?.message
        || error.response?.data?.error
        || error.message
        || 'Please try again';
      showToast({
        type: 'error',
        title: 'Submission Failed',
        message: errorMessage
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900">Personal Information</h3>
            <p className="text-gray-500">Enter your personal details as they appear on your ID</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name *"
                value={formData.full_name}
                onChange={(e) => updateField('full_name', e.target.value)}
                placeholder="Juan Dela Cruz"
                required
              />
              <Input
                label="Phone Number *"
                type="tel"
                value={formData.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="+63 9XX XXX XXXX"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Email Address *"
                type="email"
                value={formData.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="juan@example.com"
                required
              />
              <Select
                label="Gender *"
                value={formData.gender}
                onChange={(e) => updateField('gender', e.target.value)}
                options={GENDER_OPTIONS}
                placeholder="Select gender"
                required
              />
            </div>

            <Input
              label="Date of Birth *"
              type="date"
              value={formData.date_of_birth}
              onChange={(e) => updateField('date_of_birth', e.target.value)}
              max={new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
              required
            />
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900">Driver License</h3>
            <p className="text-gray-500">Upload clear photos of your driver license and a selfie</p>

            <Input
              label="License Number *"
              value={formData.license_number}
              onChange={(e) => updateField('license_number', e.target.value.toUpperCase())}
              placeholder="N01-XX-XXXXXX"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FileUpload
                field="license_image_front"
                label="License Front *"
                accept="image/*"
                onFileSelect={(files) => updateFileField('license_image_front', files[0] || null)}
                required
              />
              <FileUpload
                field="license_image_back"
                label="License Back *"
                accept="image/*"
                onFileSelect={(files) => updateFileField('license_image_back', files[0] || null)}
                required
              />
            </div>

            <FileUpload
              field="selfie_image"
              label="Selfie with License *"
              accept="image/*"
              onFileSelect={(files) => updateFileField('selfie_image', files[0] || null)}
              required
            />
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900">Vehicle Registration</h3>
            <p className="text-gray-500">Register your primary vehicle</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Plate Number *"
                value={formData.vehicle.plate_number}
                onChange={(e) => updateVehicleField('plate_number', e.target.value.toUpperCase())}
                placeholder="ABC-1234"
                required
              />
              <Select
                label="Vehicle Type *"
                value={formData.vehicle.vehicle_type}
                onChange={(e) => {
                  const type = e.target.value;
                  updateVehicleField('vehicle_type', type);
                  const defaultCapacity = DEFAULT_SEAT_CAPACITY[type];
                  if (defaultCapacity) {
                    updateVehicleField('seat_capacity', defaultCapacity);
                  }
                  setSeatCapacityManuallySet(false);
                }}
                options={VEHICLE_TYPE_OPTIONS}
                placeholder="Select vehicle type"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Brand *"
                value={formData.vehicle.brand}
                onChange={(e) => updateVehicleField('brand', e.target.value)}
                placeholder="Honda"
                required
              />
              <Input
                label="Model *"
                value={formData.vehicle.model}
                onChange={(e) => updateVehicleField('model', e.target.value)}
                placeholder="TMX"
                required
              />
              <Input
                label="Color *"
                value={formData.vehicle.color}
                onChange={(e) => updateVehicleField('color', e.target.value)}
                placeholder="Red"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Year *"
                type="number"
                value={formData.vehicle.year}
                onChange={(e) => updateVehicleField('year', parseInt(e.target.value) || 0)}
                min={1990}
                max={new Date().getFullYear() + 1}
                required
              />
              <Input
                label="Seat Capacity *"
                type="number"
                value={formData.vehicle.seat_capacity}
                onChange={(e) => {
                  setSeatCapacityManuallySet(true);
                  updateVehicleField('seat_capacity', parseInt(e.target.value) || 0);
                }}
                min={1}
                max={30}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="OR Number"
                value={formData.vehicle.or_number}
                onChange={(e) => updateVehicleField('or_number', e.target.value)}
                placeholder="OR123456"
              />
              <Input
                label="CR Number"
                value={formData.vehicle.cr_number}
                onChange={(e) => updateVehicleField('cr_number', e.target.value)}
                placeholder="CR789012"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="OR Expiry"
                type="date"
                value={formData.vehicle.or_expiry}
                onChange={(e) => updateVehicleField('or_expiry', e.target.value)}
              />
              <Input
                label="CR Expiry"
                type="date"
                value={formData.vehicle.cr_expiry}
                onChange={(e) => updateVehicleField('cr_expiry', e.target.value)}
              />
              <Input
                label="Insurance Expiry"
                type="date"
                value={formData.vehicle.insurance_expiry}
                onChange={(e) => updateVehicleField('insurance_expiry', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FileUpload
                field="or_image"
                label="OR / Vehicle Document"
                accept="image/*,application/pdf"
                onFileSelect={(files) => updateVehicleFileField('or_image', files[0] || null)}
              />
              <FileUpload
                field="cr_image"
                label="Franchise / CR Document"
                accept="image/*,application/pdf"
                onFileSelect={(files) => updateVehicleFileField('cr_image', files[0] || null)}
              />
              <FileUpload
                field="insurance_image"
                label="Insurance / Vehicle Document"
                accept="image/*,application/pdf"
                onFileSelect={(files) => updateVehicleFileField('insurance_image', files[0] || null)}
              />
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900">Additional Documents</h3>
            <p className="text-gray-500">Upload any additional required documents (optional but recommended)</p>

            <FileUpload
              field="franchise_image"
              label="Franchise Document"
              accept="image/*,application/pdf"
              onFileSelect={(files) => updateFileField('franchise_image', files[0] || null)}
            />
            <FileUpload
              field="medical_image"
              label="Medical Certificate"
              accept="image/*,application/pdf"
              onFileSelect={(files) => updateFileField('medical_image', files[0] || null)}
            />
            <FileUpload
              field="police_clearance_image"
              label="Police Clearance"
              accept="image/*,application/pdf"
              onFileSelect={(files) => updateFileField('police_clearance_image', files[0] || null)}
            />
            <FileUpload
              field="training_image"
              label="Training Certificate"
              accept="image/*,application/pdf"
              onFileSelect={(files) => updateFileField('training_image', files[0] || null)}
            />
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900">Select LGU for Accreditation</h3>
            <p className="text-gray-500">Choose the LGU where you'll primarily operate</p>

            {loadingLgus ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-8 h-8 animate-spin text-sakay-green" />
              </div>
            ) : (
              <Select
                label="LGU *"
                value={formData.lgu_code}
                onChange={(e) => updateField('lgu_code', e.target.value)}
                options={lgus.map(lgu => ({ value: lgu.code, label: `${lgu.name} (${lgu.code})` }))}
                placeholder="Select LGU"
                required
              />
            )}

            {lgus.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-60 overflow-y-auto">
                {lgus.map(lgu => (
                  <button
                    key={lgu.code}
                    type="button"
                    onClick={() => updateField('lgu_code', lgu.code)}
                    className={`p-4 border-2 rounded-xl text-left transition-all ${
                      formData.lgu_code === lgu.code
                        ? 'border-sakay-green bg-green-50'
                        : 'border-gray-200 hover:border-sakay-green'
                    }`}
                  >
                    <p className="font-medium text-gray-900">{lgu.name}</p>
                    <p className="text-sm text-gray-500">{lgu.code} • {lgu.province}, {lgu.region}</p>
                    <p className="text-xs text-gray-400 capitalize">{lgu.lgu_type}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      case 6:
        return (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900">Review & Submit</h3>
            <p className="text-gray-500">Please review your application before submitting</p>

            <Card className="p-4">
              <h4 className="font-medium text-gray-900 mb-3">Personal Information</h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <dt className="text-gray-500">Full Name</dt>
                <dd className="font-medium">{formData.full_name}</dd>
                <dt className="text-gray-500">Phone</dt>
                <dd className="font-medium">{formData.phone}</dd>
                <dt className="text-gray-500">Email</dt>
                <dd className="font-medium">{formData.email}</dd>
                <dt className="text-gray-500">Date of Birth</dt>
                <dd className="font-medium">{formData.date_of_birth}</dd>
                <dt className="text-gray-500">Gender</dt>
                <dd className="font-medium capitalize">{formData.gender.replace('_', ' ')}</dd>
                <dt className="text-gray-500">License Number</dt>
                <dd className="font-medium">{formData.license_number}</dd>
              </dl>
            </Card>

            <Card className="p-4">
              <h4 className="font-medium text-gray-900 mb-3">Vehicle Information</h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <dt className="text-gray-500">Plate Number</dt>
                <dd className="font-medium">{formData.vehicle.plate_number}</dd>
                <dt className="text-gray-500">Type</dt>
                <dd className="font-medium capitalize">{formData.vehicle.vehicle_type.replace('_', ' ')}</dd>
                <dt className="text-gray-500">Brand/Model</dt>
                <dd className="font-medium">{formData.vehicle.brand} {formData.vehicle.model}</dd>
                <dt className="text-gray-500">Color/Year</dt>
                <dd className="font-medium">{formData.vehicle.color} / {formData.vehicle.year}</dd>
                <dt className="text-gray-500">Seat Capacity</dt>
                <dd className="font-medium">{formData.vehicle.seat_capacity}</dd>
              </dl>
            </Card>

            <Card className="p-4">
              <h4 className="font-medium text-gray-900 mb-3">LGU Selection</h4>
              <p className="text-sm text-gray-600">
                {lgus.find(l => l.code === formData.lgu_code)?.name || 'Not selected'}
              </p>
            </Card>

            <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
              <input
                type="checkbox"
                id="terms"
                checked={formData.terms_accepted}
                onChange={(e) => updateField('terms_accepted', e.target.checked)}
                className="mt-1 w-4 h-4 text-sakay-green border-gray-300 rounded focus:ring-sakay-green"
                required
              />
              <label htmlFor="terms" className="text-sm text-gray-700">
                I agree to the
                <button type="button" onClick={() => setShowTermsModal(true)} className="text-sakay-green hover:underline">
                  Terms and Conditions
                </button>
                and certify that all information provided is true and accurate.
              </label>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900">Driver Registration</h1>
            <Badge variant="primary" size="sm" className="ml-2">
              Step {currentStep} of {REGISTRATION_STEPS.length}
            </Badge>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Stepper */}
        <div className="mb-8">
          {isMobile ? (
            <VerticalStepper
              currentStep={currentStep}
              completedSteps={completedSteps}
              steps={REGISTRATION_STEPS}
            />
          ) : (
            <Stepper
              currentStep={currentStep}
              completedSteps={completedSteps}
              steps={REGISTRATION_STEPS}
            />
          )}
        </div>

        {/* Form Content */}
        <Card className="p-6 sm:p-8">
          {renderStepContent()}

          {/* Navigation Buttons */}
          <div className="mt-8 flex justify-between pt-6 border-t border-gray-100">
            {currentStep > 1 && (
              <Button variant="secondary" onClick={handleBack} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                Back
              </Button>
            )}

            <div className="flex gap-3">
              {currentStep === REGISTRATION_STEPS.length ? (
                <Button
                  variant="primary"
                  onClick={handleNext}
                  isLoading={isSubmitting}
                  rightIcon={isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  disabled={!canProceed}
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Application'}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={handleNext}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  disabled={!canProceed}
                >
                  Continue
                </Button>
              )}
            </div>
          </div>
        </Card>
      </main>

      {/* Terms Modal */}
      <Modal
        isOpen={showTermsModal}
        onClose={() => setShowTermsModal(false)}
        title="Terms and Conditions"
        size="lg"
      >
        <div className="max-h-[60vh] overflow-y-auto prose text-gray-700">
          <h3 className="font-semibold mb-2">Sakay.ph Driver Terms of Service</h3>
          <p className="mb-4">Last updated: November 30, 2025</p>
          <ul className="list-disc list-inside space-y-2">
            <li>You must be at least 18 years old and hold a valid Philippine driver's license.</li>
            <li>Your vehicle must be registered, insured, and pass annual inspection.</li>
            <li>You must comply with all LGU regulations and traffic laws.</li>
            <li>Accreditation is subject to LGU approval and may be revoked for violations.</li>
            <li>You are responsible for maintaining valid documents at all times.</li>
            <li>Sakay.ph may suspend or deactivate your account for policy violations.</li>
            <li>Earnings are subject to platform fees and applicable taxes.</li>
          </ul>
          <p className="mt-4 text-sm text-gray-500">By checking the box, you agree to these terms and authorize Sakay.ph to verify your information with relevant government agencies.</p>
        </div>
      </Modal>
    </div>
  );
};