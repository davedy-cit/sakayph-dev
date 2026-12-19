// Type definitions for Sakay.ph Frontend

// ==================== MAP TYPES ====================

/** Latitude/Longitude tuple */
export type LatLng = [number, number];

/** Bounding box */
export interface Bounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Map tile configuration */
export interface MapTilesConfig {
  url: string;
  attribution: string;
  max_zoom: number;
  subdomains: string;
  provider_name: string;
  requires_key: boolean;
}

/** Geocoding result */
export interface GeocodeResult {
  lat: number;
  lng: number;
  formatted_address: string;
  place_id: string;
  address_components?: Record<string, string>;
}

/** Reverse geocoding result */
export interface ReverseGeocodeResult {
  formatted_address: string;
  place_id: string;
  address_components?: Record<string, string>;
}

/** Place prediction for autocomplete */
export interface PlacePrediction {
  place_id: string;
  description: string;
  lat: number;
  lng: number;
  types?: string;
  importance?: number;
}

/** Route step */
export interface RouteStep {
  instruction: string;
  distance_m: number;
  duration_s: number;
  start_location?: LatLng;
  end_location?: LatLng;
}

/** Route result */
export interface RouteResult {
  distance_km: number;
  duration_min: number;
  duration_traffic_min: number;
  polyline: string;
  start_address: string;
  end_address: string;
  steps: RouteStep[];
}

/** Distance matrix element */
export interface DistanceMatrixElement {
  distance_km: number | null;
  duration_min: number | null;
  duration_traffic_min: number | null;
  status: 'OK' | 'NOT_FOUND' | 'ZERO_RESULTS';
}

/** Distance matrix response */
export interface DistanceMatrixResponse {
  rows: DistanceMatrixElement[][];
  origin_addresses: string[];
  destination_addresses: string[];
}

/** Snapped point for map matching */
export interface SnappedPoint {
  lat: number;
  lng: number;
  original_index: number;
  matched: boolean;
}

/** Maps health status */
export interface MapsHealth {
  provider: string;
  geocoding: 'ok' | 'degraded' | 'down';
  routing: 'ok' | 'degraded' | 'down';
  tiles: 'ok';
}

/** Place details result (for placeDetails API) */
export interface PlaceDetails {
  place_id: string;
  formatted_address: string;
  lat: number;
  lng: number;
  name: string;
  types: string[];
  address_components?: Record<string, string>;
}

/** Distance matrix result (alias for DistanceMatrixResponse) */
export type DistanceMatrixResult = DistanceMatrixResponse;

/** Route response type (alias for RouteResult) */
export type RouteResponse = RouteResult;

// ==================== BASE TYPES ====================

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string | { message: string };
  message?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ==================== USER & AUTH ====================

export type UserRole = 'passenger' | 'driver' | 'lgu_officer' | 'admin';
export type AccountStatus = 'active' | 'inactive' | 'suspended' | 'pending_verification' | 'banned';

export interface User {
  id: string;
  full_name: string;
  phone: string;
  email?: string;
  user_role: UserRole;
  user_type?: UserRole; // Alias for backward compatibility
  account_status: AccountStatus;
  profile_image?: string;
  date_of_birth?: string;
  gender?: string;
  lgu_unit_id?: string;
  lgu_unit_name?: string;
  created_at: string;
  updated_at: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface LoginCredentials {
  phone: string;
  password: string;
}

export interface RegisterData {
  phone: string;
  password: string;
  password_confirm: string;
  full_name: string;
  email?: string;
  user_role: UserRole;
  date_of_birth?: string;
  gender?: string;
  lgu_unit?: string;
}

export interface OTPVerifyData {
  phone: string;
  code: string;
  purpose: 'registration' | 'login';
}

export interface DriverProfile {
  driver_id: string;
  user_name: string;
  user_phone: string;
  license_number: string;
  accreditation_status: AccreditationStatus;
  accreditation_status_display: string;
  is_online: boolean;
  rating: number;
  rating_display: number;
  total_trips: number;
  current_location: { latitude: number; longitude: number } | null;
  max_search_radius_km: number;
  accepts_pakyawan: boolean;
  preferred_modes: string[];
  payout_method: string;
  payout_account: string;
  payout_name: string;
  accreditation: DriverAccreditation | null;
  vehicles: Vehicle[];
  primary_vehicle: Vehicle | null;
  documents: DriverDocument[];
  trainings: DriverTraining[];
}

// ==================== VEHICLE ====================

export type VehicleType = 'tricycle' | 'jeepney' | 'uv_express' | 'habal_habal' | 'etrike' | 'car';
export type VehicleStatus = 'active' | 'inactive' | 'maintenance' | 'retired';

export interface Vehicle {
  id: string;
  driver: string;
  plate_number: string;
  vehicle_type: VehicleType;
  vehicle_type_display: string;
  brand: string;
  model: string;
  color: string;
  year: number;
  seat_capacity: number;
  status: VehicleStatus;
  status_display: string;
  is_primary: boolean;
  or_number: string;
  cr_number: string;
  or_expiry: string;
  cr_expiry: string;
  insurance_expiry: string;
  or_image?: string;
  or_image_url?: string;
  cr_image?: string;
  cr_image_url?: string;
  insurance_image?: string;
  insurance_image_url?: string;
  is_documents_valid: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleRegistrationData {
  plate_number: string;
  vehicle_type: VehicleType;
  brand: string;
  model: string;
  color: string;
  year: number;
  seat_capacity: number;
  or_number?: string;
  cr_number?: string;
  or_expiry?: string;
  cr_expiry?: string;
  insurance_expiry?: string;
  or_image?: File | null;
  cr_image?: File | null;
  insurance_image?: File | null;
}

// ==================== LGU UNIT ====================

export type LGUType = 'city' | 'municipality' | 'barangay';

export interface LGUUnit {
  id: string;
  code: string;
  name: string;
  lgu_type: LGUType;
  lgu_type_display: string;
  province: string;
  region: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ==================== ACCREDITATION ====================

export type AccreditationStatus =
  | 'pending'
  | 'document_review'
  | 'verified'
  | 'expired'
  | 'suspended'
  | 'rejected';

export interface DriverAccreditation {
  id: string;
  driver: string;
  driver_name: string;
  driver_phone: string;
  lgu_unit: string;
  lgu_unit_name: string;
  lgu_unit_code: string;
  badge_number: string;
  accreditation_status: AccreditationStatus;
  accreditation_status_display: string;
  issued_at: string | null;
  expires_at: string | null;
  verified_by: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  rejection_reason: string;
  certificate_image?: string;
  certificate_image_url?: string;
  qr_code_image?: string;
  qr_code_image_url?: string;
  lgu_officer_notes: string;
  lgu_officer_name?: string;
  license_expiry?: string;
  vehicle_inspection_expiry?: string;
  franchise_expiry?: string;
  medical_expiry?: string;
  police_clearance_expiry?: string;
  training_certificates?: { id: string; name: string; expiry_date?: string }[];
  vehicles: Vehicle[];
  franchises: Franchise[];
  is_verified: boolean;
  is_expired: boolean;
  days_until_expiry: number;
  created_at: string;
  updated_at: string;
}

export interface AccreditationApplicationData {
  lgu_code: string;
  documents: {
    document_type: string;
    file: File;
  }[];
}

export interface BadgeData {
  badge_number: string;
  driver_name: string;
  lgu_unit: string;
  issued_at: string;
  expires_at: string;
  qr_code_url?: string;
  verification_url: string;
}

// ==================== DOCUMENTS ====================

export type DocumentType =
  | 'license'
  | 'accreditation'
  | 'vehicle_inspection'
  | 'franchise'
  | 'training'
  | 'medical'
  | 'police_clearance'
  | 'other';

export type DocumentStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface DriverDocument {
  id: string;
  driver: string;
  document_type: DocumentType;
  document_type_display: string;
  file: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  file_url: string;
  status: DocumentStatus;
  status_display: string;
  expiry_date: string | null;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  notes: string;
  resubmission_count: number;
  is_expired: boolean;
  created_at: string;
  updated_at: string;
}

// ==================== INSPECTION ====================

export type InspectionResult = 'passed' | 'failed' | 'conditional';

export interface VehicleInspection {
  id: string;
  vehicle: string;
  vehicle_plate: string;
  inspection_date: string;
  next_inspection_due: string;
  inspection_center: string;
  inspector_name: string;
  result: InspectionResult;
  result_display: string;
  certificate_image?: string;
  certificate_image_url?: string;
  notes: string;
  is_due_soon: boolean;
  is_overdue: boolean;
  created_at: string;
  updated_at: string;
}

// ==================== FRANCHISE ====================

export type FranchiseStatus = 'active' | 'expired' | 'suspended' | 'revoked';

export interface Franchise {
  id: string;
  vehicle: string;
  vehicle_plate: string;
  lgu_unit: string;
  lgu_unit_name: string;
  franchise_number: string;
  issued_at: string;
  expires_at: string;
  status: FranchiseStatus;
  status_display: string;
  route_covered: string;
  franchise_image?: string;
  franchise_image_url?: string;
  notes: string;
  is_active: boolean;
  is_expired: boolean;
  days_until_expiry: number;
  created_at: string;
  updated_at: string;
}

// ==================== TRAINING ====================

export type TrainingType =
  | 'defensive_driving'
  | 'first_aid'
  | 'customer_service'
  | 'ev_driving'
  | 'motorcycle_safety'
  | 'passenger_safety'
  | 'traffic_rules'
  | 'other';

export interface DriverTraining {
  id: string;
  driver: string;
  driver_name: string;
  training_type: TrainingType;
  training_type_display: string;
  provider: string;
  certificate_number: string;
  issued_at: string;
  expires_at: string | null;
  certificate_image?: string;
  certificate_image_url?: string;
  is_verified: boolean;
  verified_by: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  notes: string;
  is_valid: boolean;
  created_at: string;
  updated_at: string;
}


// ==================== FORM STEPS ====================

export interface DriverRegistrationFormData {
  // Step 1: Personal
  full_name: string;
  phone: string;
  email: string;
  date_of_birth: string;
  gender: string;

  // Step 2: License
  license_number: string;
  license_image_front: File | null;
  license_image_back: File | null;
  selfie_image: File | null;

  // Step 3: Vehicle
  vehicle: VehicleRegistrationData;

  // Step 4: Documents
  franchise_image: File | null;
  medical_image: File | null;
  police_clearance_image: File | null;
  training_image: File | null;

  // Step 5: LGU Selection
  lgu_code: string;

  // Step 6: Review
  terms_accepted: boolean;
}

export type RegistrationStep = 1 | 2 | 3 | 4 | 5 | 6;

export const REGISTRATION_STEPS: { step: RegistrationStep; title: string; description: string }[] = [
  { step: 1, title: 'Personal Info', description: 'Basic information' },
  { step: 2, title: 'License', description: 'Driver license & ID' },
  { step: 3, title: 'Vehicle', description: 'Vehicle registration' },
  { step: 4, title: 'Documents', description: 'OR/CR, Insurance, Franchise' },
  { step: 5, title: 'LGU Selection', description: 'Choose accreditation area' },
  { step: 6, title: 'Review & Submit', description: 'Confirm application' },
];

// ==================== RIDE TYPES ====================

export type RideModeType = 'tricycle' | 'jeepney' | 'uv_express' | 'habal_habal' | 'etrike' | 'car';

export type RideStatus = 'requested' | 'declined' | 'matched' | 'driver_en_route' | 'ongoing' | 'completed' | 'cancelled';

export interface RideMode {
  mode_code: RideModeType;
  mode_name: string;
  base_fare: string;
  per_km_rate: string;
  seat_capacity: number;
  is_shared: boolean;
  category: 'public' | 'private';
  booking_fee: string;
  is_active: boolean;
  display_order: number;
}

export interface FareBreakdown {
  base_fare: string;
  distance_fare: string;
  booking_fee: string;
  surge_multiplier: string;
  surge_amount: string;
  total_fare: string;
  currency: string;
}

export interface FareEstimateRequest {
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  mode_code: RideModeType;
}

export interface FareEstimateResponse {
  distance_km: number;
  duration_min: number;
  base_fare: string;
  distance_fare: string;
  booking_fee: string;
  surge_multiplier: string;
  surge_amount: string;
  total_fare: string;
  currency: string;
  mode_code: RideModeType;
  mode_name: string;
}

export interface RideLocation {
  id: string;
  street: string;
  barangay: string;
  city: string;
  province: string;
  landmark: string;
  latitude: number;
  longitude: number;
  formatted_address: string;
  place_id?: string;
}

export interface RideLeg {
  id: string;
  leg_no: number;
  mode: RideMode;
  origin_location: RideLocation;
  destination_location: RideLocation;
  fare: string;
  distance_km: string;
  eta_minutes: number;
  status: string;
  started_at?: string;
  completed_at?: string;
}

export interface Ride {
  id: string;
  passenger: string;
  passenger_name: string;
  driver?: string;
  driver_name?: string;
  driver_phone?: string;
  driver_license_number?: string;
  driver_badge_number?: string;
  driver_franchise_number?: string;
  vehicle?: string;
  mode: RideMode;
  pickup_location: RideLocation;
  dropoff_location: RideLocation;
  status: RideStatus;
  is_shared: boolean;
  pakyawan_group_id?: string;
  is_trip_chain: boolean;
  leg_count: number;
  fare_estimate: string;
  final_fare?: string;
  total_fare: string;
  request_time: string;
  matched_at?: string;
  started_at?: string;
  ended_at?: string;
  cancellation_reason?: string;
  cancellation_fee: string;
  refund_amount: string;
  cancelled_by_name?: string;
  cancelled_at?: string;
  passenger_notes: string;
  driver_notes: string;
  legs: RideLeg[];
  created_at: string;
  updated_at: string;
}

export interface RideCreateRequest {
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_address: string;
  dropoff_lat: number;
  dropoff_lng: number;
  mode_code: RideModeType;
  passenger_notes?: string;
  is_trip_chain?: boolean;
  is_shared?: boolean;
}

export interface RideCancelRequest {
  reason?: 'changed_mind' | 'driver_cancelled' | 'driver_not_found' | 'emergency' | 'weather' | 'other';
  notes?: string;
}

export interface RideRateRequest {
  rating: number;
  rating_type?: 'driver' | 'passenger' | 'ride';
  comment?: string;
}

export interface RideAcceptRequest {
  driver_id?: string;
  vehicle_id?: string;
}

// ==================== SAFETY (SOS BANTAY) TYPES ====================

export type SOSAlertStatus = 'active' | 'resolved' | 'cancelled';
export type ContactStatus = 'active' | 'inactive';

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: ContactStatus;
  created_at: string;
  updated_at: string;
}

export interface TrustedContactCreateRequest {
  name: string;
  phone: string;
  email?: string;
}

export interface TrustedContactResponse {
  trusted_contacts: TrustedContact[];
}

export interface SOSAlert {
  id: string;
  user: string;
  ride: string | null;
  latitude: number;
  longitude: number;
  status: SOSAlertStatus;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SOSAlertListResponse {
  alerts: SOSAlert[];
}

export interface SOSAlertTriggerRequest {
  latitude: number;
  longitude: number;
  ride_id?: string;
}

export interface SOSAlertTriggerResponse {
  message: string;
  alert_id: string;
  status: string;
  created_at: string;
}

export interface SOSAlertResolveResponse {
  message: string;
  alert_id: string;
  status: string;
}

// ==================== PAKYAWAN SHARE-RIDE TYPES ====================

export type PakyawanGroupStatus = 'forming' | 'matched' | 'ongoing' | 'completed' | 'cancelled';

export interface PakyawanGroup {
  id: string;
  ride: string;
  owner?: {
    id: string;
    full_name: string;
    phone: string;
  } | null;
  direction: string;
  max_seats: number;
  matched_seats: number;
  group_status: PakyawanGroupStatus;
  group_status_display: string;
  is_owner?: boolean;
  start_vote?: StartVote | null;
  created_at: string;
  updated_at: string;
}

export interface FareShare {
  id: string;
  passenger: string;
  passenger_name: string;
  group: string;
  passenger_count: number;
  share_amount: string;
  base_fare_share: string;
  distance_fare_share: string;
  booking_fee_amount: string;
  surge_amount: string;
  is_paid: boolean;
  paid_at: string | null;
  accepted: boolean;
}

// ==================== START VOTE TYPES ====================

export type StartVoteStatus = 'open' | 'extended' | 'completed' | 'force_started' | 'expired';
export type VoteChoice = 'accept' | 'decline';

export interface StartVote {
  id: string;
  group: string;
  status: StartVoteStatus;
  status_display: string;
  timer_seconds: number;
  extensions_used: number;
  max_extensions: number;
  expires_at: string | null;
  accept_count?: number;
  decline_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Vote {
  id: string;
  start_vote: string;
  passenger: string;
  choice: VoteChoice;
  created_at: string;
}

export interface AskStartRequest {
  timer_seconds?: number;
}

export interface VoteStartRequest {
  choice: VoteChoice;
}

export interface ForceStartRequest {}

export interface CreatePakyawanGroupRequest {
  ride_id: string;
  direction: string;
  max_seats?: number;
}

export interface JoinPakyawanGroupRequest {
  group_id: string;
  ride_id?: string;
}

export interface LeaveGroupResponse {
  message: string;
  group: PakyawanGroup;
}

export interface CancelGroupResponse {
  message: string;
  group: PakyawanGroup;
}

export interface TransferOwnershipRequest {
  new_owner_id: string;
}

export interface TransferOwnershipResponse {
  message: string;
  group: PakyawanGroup;
}

// ==================== UI STATE ====================

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  duration?: number;
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

// ==================== PAYMENT & WALLET TYPES ====================

export type WalletType = 'passenger' | 'driver' | 'system';
export type PaymentStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'refunded' | 'cancelled';
export type PaymentType = 'ride_fare' | 'wallet_topup' | 'driver_payout' | 'refund' | 'cancellation_fee';
export type PaymentMethod = 'gcash' | 'maya' | 'cash' | 'card' | 'bank_transfer' | 'wallet';
export type PayoutStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type ReceiptType = 'ride_fare' | 'wallet_topup' | 'driver_payout';

export interface Wallet {
  id: string;
  user: string;
  user_name?: string;
  user_phone?: string;
  wallet_type: WalletType;
  balance: string;
  currency: string;
  is_active: boolean;
  last_transaction_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  user: string;
  user_name?: string;
  ride?: string;
  ride_id?: string;
  payment_type: PaymentType;
  payment_method: PaymentMethod;
  amount: string;
  currency: string;
  status: PaymentStatus;
  external_reference?: string;
  processed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentProcessRequest {
  ride_id: string;
  payment_method: PaymentMethod;
}

export interface WalletTopUpRequest {
  amount: string;
  payment_method: PaymentMethod;
}

export interface Payout {
  id: string;
  driver: string;
  driver_name?: string;
  amount: string;
  currency: string;
  status: PayoutStatus;
  period_start: string;
  period_end: string;
  payout_method: string;
  payout_account: string;
  payout_name: string;
  external_reference?: string;
  processed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface PayoutCreateRequest {
  amount: string;
  payout_method: string;
  payout_account: string;
  payout_name: string;
  period_start: string;
  period_end: string;
}

export interface Receipt {
  id: string;
  payment?: string;
  ride_id?: string;
  receipt_number: string;
  receipt_type: ReceiptType;
  payment_amount?: string;
  payment_type?: string;
  base_fare_amount?: string;
  distance_fare_amount?: string;
  booking_fee_amount?: string;
  surge_amount?: string;
  user_name?: string;
  issued_at: string;
  download_url?: string;
}

// ==================== SURGE PRICING / BAGYO MODE TYPES (Feature #8) ====================

export type SurgeType = 'weather' | 'demand' | 'event' | 'holiday';

export interface SurgePeriod {
  id: string;
  name: string;
  surge_type: SurgeType;
  surge_type_display: string;
  multiplier: string;
  area_geojson: Record<string, unknown>;
  start_time: string;
  end_time: string;
  is_active: boolean;
  is_currently_active: boolean;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateSurgePeriodRequest {
  name: string;
  surge_type: SurgeType;
  multiplier: number;
  area_geojson?: Record<string, unknown>;
  start_time: string;
  end_time: string;
  is_active?: boolean;
}

export interface UpdateSurgePeriodRequest {
  name?: string;
  surge_type?: SurgeType;
  multiplier?: number;
  area_geojson?: Record<string, unknown>;
  start_time?: string;
  end_time?: string;
  is_active?: boolean;
}

export interface SurgeApplicableResponse {
  applicable_surges: SurgePeriod[];
  max_multiplier: string;
}

export interface SurgePeriodSummary {
  surge_type: string;
  active_count: number;
  average_multiplier: string;
  total_affected_rides: number;
}

// ==================== PAGASA WEATHER ALERT TYPES (Feature #8 - LGU/PAGASA) ====================

export type WeatherAlertType = 'typhoon' | 'heavy_rain' | 'flood' | 'storm_surge' | 'thunderstorm' | 'general';
export type WeatherAlertSeverity = 'info' | 'watch' | 'warning' | 'critical';

export interface WeatherAlert {
  id: string;
  alert_id: string;
  alert_type: WeatherAlertType;
  severity: WeatherAlertSeverity;
  title: string;
  description: string;
  area_geojson: Record<string, unknown>;
  issued_at: string;
  expires_at: string | null;
  is_active: boolean;
  is_currently_active: boolean;
  source: string;
  raw_data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AutoSurgeTrigger {
  id: string;
  name: string;
  alert_type: WeatherAlertType;
  min_severity: WeatherAlertSeverity;
  surge_multiplier: string;
  duration_hours: number;
  area_geojson: Record<string, unknown>;
  is_active: boolean;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateAutoSurgeTriggerRequest {
  name: string;
  alert_type: WeatherAlertType;
  min_severity: WeatherAlertSeverity;
  surge_multiplier: number;
  duration_hours: number;
  area_geojson?: Record<string, unknown>;
  is_active?: boolean;
}

export interface UpdateAutoSurgeTriggerRequest {
  name?: string;
  alert_type?: WeatherAlertType;
  min_severity?: WeatherAlertSeverity;
  surge_multiplier?: number;
  duration_hours?: number;
  area_geojson?: Record<string, unknown>;
  is_active?: boolean;
}

export type SurgeNotificationType = 'weather_surge' | 'surge_ended' | 'surge_updated';
export type SurgeNotificationRecipient = 'driver' | 'passenger' | 'all';

export interface SurgeNotification {
  id: string;
  surge_period: string;
  surge_period_name: string;
  surge_period_multiplier: string;
  notification_type: SurgeNotificationType;
  recipient_type: SurgeNotificationRecipient;
  title: string;
  message: string;
  sent_at: string;
  read_count: number;
}

// ==================== RATING TYPES (Feature #9) ====================

export type RatingType = 'driver' | 'passenger' | 'ride';

export interface Rating {
  id: string;
  ride: string;
  ride_id: string;
  rater: string;
  rater_name: string;
  ratee: string;
  ratee_name: string;
  rating_type: RatingType;
  rating_type_display: string;
  score: number;
  comment: string;
  tags: string[];
  created_at: string;
}

export interface CreateRatingRequest {
  ride_id: string;
  rating_type: RatingType;
  rating: number;
  comment?: string;
}

// ==================== ADMIN DASHBOARD TYPES (Feature #9) ====================

export interface SystemMetrics {
  total_users: number;
  total_drivers: number;
  total_passengers: number;
  total_rides: number;
  completed_rides: number;
  cancelled_rides: number;
  active_surge_periods: number;
  total_revenue: string;
  platform_fee_revenue: string;
}

export interface DriverPerformance {
  driver_id: string;
  driver_name: string;
  total_trips: number;
  average_rating: string;
  total_earnings: string;
  online_hours: string;
  accreditation_status: string;
}

export interface PendingAccreditation {
  id: string;
  driver_name: string;
  lgu_code: string | null;
  badge_number: string;
  submitted_at: string;
}

// ==================== DRIVER EARNINGS TYPES ====================

export interface DriverEarnings {
  id: string;
  driver: string;
  date: string;
  gross_earnings: string;
  platform_fee: string;
  net_earnings: string;
  total_trips: number;
  total_distance_km: string;
  online_hours: string;
  surge_earnings: string;
  tips: string;
  created_at: string;
  updated_at: string;
}

export interface DriverEarningsSummary {
  total_trips: number;
  completed_trips: number;
  cancelled_trips: number;
  gross_earnings: string;
  platform_fee: string;
  net_earnings: string;
  average_fare: string;
  average_rating: string;
  surge_earnings: string;
  tips: string;
  online_hours: string;
}

export interface DriverEarningsHistory {
  date: string;
  gross_earnings: string;
  net_earnings: string;
  total_trips: number;
  total_distance_km: string;
  surge_earnings: string;
  tips: string;
}

// ==================== PASSENGER REPORTS TYPES ====================

export interface PassengerSpending {
  id: string;
  passenger: string;
  date: string;
  total_spent: string;
  total_trips: number;
  total_distance_km: string;
  wallet_topups: string;
  cash_payments: string;
  created_at: string;
  updated_at: string;
}

export interface RatingBreakdown {
  score: number;
  count: number;
  label: string;
}

export interface PassengerReportSummary {
  total_rides: number;
  completed_rides: number;
  cancelled_rides: number;
  total_spent: string;
  average_fare: string;
  active_ride: boolean;
  pending_payments: number;
  rides_by_status: Array<{
    status: string;
    status_label: string;
    count: number;
  }>;
  rides_by_mode: Array<{
    mode_code: string;
    mode_name: string;
    count: number;
  }>;
  ratings_given: RatingBreakdown[];
  ratings_received: RatingBreakdown[];
}

export interface PassengerReportHistoryItem {
  id: string;
  pickup: string;
  dropoff: string;
  status: string;
  status_display: string;
  mode: string;
  fare: string;
  request_time: string;
  ended_at: string | null;
  driver_name: string;
  vehicle_plate: string | null;
  is_shared: boolean;
  passenger_rated: boolean;
  passenger_rating_score: number | null;
  driver_rated: boolean;
  driver_rating_score: number | null;
}

export interface PassengerSpendingBreakdown {
  by_payment_method: Array<{
    method: string;
    method_label: string;
    total: string;
    count: number;
  }>;
  daily_spending: PassengerSpending[];
}