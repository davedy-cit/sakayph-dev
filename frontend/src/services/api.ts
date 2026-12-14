// API Service Layer for Sakay.ph Frontend
import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type {
  ApiResponse,
  PaginatedResponse,
  User,
  AuthTokens,
  LoginCredentials,
  RegisterData,
  OTPVerifyData,
  Vehicle,
  VehicleRegistrationData,
  LGUUnit,
  DriverAccreditation,
  AccreditationApplicationData,
  BadgeData,
  DriverDocument,
  VehicleInspection,
  Franchise,
  DriverTraining,
  DriverProfile,
  PlacePrediction,
  PlaceDetails,
  RouteResult,
  DistanceMatrixResult
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Token management
let accessToken: string | null = null;
let refreshToken: string | null = null;

export const setTokens = (tokens: AuthTokens) => {
  accessToken = tokens.access;
  refreshToken = tokens.refresh;
  localStorage.setItem('access_token', tokens.access);
  localStorage.setItem('refresh_token', tokens.refresh);
  api.defaults.headers.common['Authorization'] = `Bearer ${tokens.access}`;
};

export const clearTokens = () => {
  accessToken = null;
  refreshToken = null;
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  delete api.defaults.headers.common['Authorization'];
};

export const getAccessToken = () => accessToken;
export const getRefreshToken = () => refreshToken;

// Initialize tokens from localStorage
const initTokens = () => {
  const storedAccess = localStorage.getItem('access_token');
  const storedRefresh = localStorage.getItem('refresh_token');
  if (storedAccess && storedRefresh) {
    accessToken = storedAccess;
    refreshToken = storedRefresh;
    api.defaults.headers.common['Authorization'] = `Bearer ${storedAccess}`;
  }
};

initTokens();

// Request interceptor
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Add timestamp for cache busting on GET requests
    if (config.method === 'get') {
      config.params = { ...config.params, _t: Date.now() };
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for token refresh
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // Wait for token refresh
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        }).catch((err) => {
          return Promise.reject(err);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refresh = getRefreshToken();
        if (!refresh) throw new Error('No refresh token');

        const response = await axios.post(`${API_BASE_URL}/auth/token/refresh/`, { refresh });
        const newAccess = response.data.access;

        setTokens({ access: newAccess, refresh });
        processQueue(null, newAccess);

        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearTokens();
        // Redirect to login if not already there
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ==================== AUTH API ====================

export const authApi = {
  // Register new user
  register: async (data: RegisterData): Promise<ApiResponse<{ user: User }>> => {
    const response = await api.post('/auth/register/', data);
    return response.data;
  },

  // Login with phone/password
  login: async (credentials: LoginCredentials): Promise<ApiResponse<{ user: User; tokens: AuthTokens }>> => {
    const response = await api.post('/auth/login/', credentials);
    if (response.data.success && response.data.data?.tokens) {
      setTokens(response.data.data.tokens);
    }
    return response.data;
  },

  // Request OTP
  requestOTP: async (phone: string, purpose: 'registration' | 'login' | 'password_reset' | 'phone_change' = 'registration'): Promise<ApiResponse> => {
    const response = await api.post('/auth/otp/request/', { phone, purpose });
    return response.data;
  },

  // Verify OTP
  verifyOTP: async (data: OTPVerifyData): Promise<ApiResponse<{ user: User; tokens: AuthTokens }>> => {
    const response = await api.post('/auth/otp/verify/', data);
    const responseData = response.data;
    // Backend returns tokens directly in response (access_token, refresh_token)
    // or under data.tokens - handle both cases
    if (responseData.success) {
      const tokens = responseData.data?.tokens || {
        access: responseData.access_token || responseData.access,
        refresh: responseData.refresh_token || responseData.refresh,
      };
      if (tokens.access && tokens.refresh) {
        setTokens(tokens);
      }
    }
    return responseData;
  },

  // Logout
  logout: async (): Promise<ApiResponse> => {
    const refresh = getRefreshToken();
    const response = await api.post('/auth/logout/', { refresh });
    clearTokens();
    return response.data;
  },

  // Get current user profile - backend returns User directly, not wrapped in ApiResponse
  getProfile: async (): Promise<User> => {
    const response = await api.get('/auth/profile/user/me/');
    return response.data;
  },

  // Update profile - backend returns User directly
  updateProfile: async (data: Partial<User>): Promise<User> => {
    const response = await api.patch('/auth/profile/user/me/', data);
    return response.data;
  },

  // Change password
  changePassword: async (current_password: string, new_password: string, confirm_password: string): Promise<ApiResponse> => {
    const response = await api.post('/auth/profile/change-password/', { current_password, new_password, confirm_password });
    return response.data;
  },

  // Register driver profile
  registerDriverProfile: async (data: { license_number: string }): Promise<ApiResponse> => {
    const response = await api.post('/auth/driver/register/', data);
    return response.data;
  },

  // Driver go online
  goOnline: async (): Promise<ApiResponse> => {
    const response = await api.post('/auth/driver/go-online/');
    return response.data;
  },

  // Driver go offline
  goOffline: async (): Promise<ApiResponse> => {
    const response = await api.post('/auth/driver/go-offline/');
    return response.data;
  },

  // Update driver location
  updateLocation: async (latitude: number, longitude: number): Promise<ApiResponse> => {
    const response = await api.post('/auth/driver/update-location/', { latitude, longitude });
    return response.data;
  },
};

// ==================== DRIVER API ====================

export const driverApi = {
  // ----- Vehicle CRUD -----
  listVehicles: async (): Promise<PaginatedResponse<Vehicle>> => {
    const response = await api.get('/driver/vehicles/');
    return response.data;
  },

  getVehicle: async (id: string): Promise<Vehicle> => {
    const response = await api.get(`/driver/vehicles/${id}/`);
    return response.data;
  },

  registerVehicle: async (data: VehicleRegistrationData): Promise<Vehicle> => {
    const formData = new FormData();
    Object.entries(data).forEach(([key, value]) => {
      if (value instanceof File) {
        formData.append(key, value);
      } else if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });
    const response = await api.post('/driver/vehicles/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  updateVehicle: async (id: string, data: Partial<VehicleRegistrationData>): Promise<Vehicle> => {
    const formData = new FormData();
    Object.entries(data).forEach(([key, value]) => {
      if (value instanceof File) {
        formData.append(key, value);
      } else if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });
    const response = await api.patch(`/driver/vehicles/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  deleteVehicle: async (id: string): Promise<void> => {
    await api.delete(`/driver/vehicles/${id}/`);
  },

  setPrimaryVehicle: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await api.post(`/driver/vehicles/${id}/set-primary/`);
    return response.data;
  },

  // ----- Accreditation -----
  getAccreditationStatus: async (): Promise<DriverAccreditation> => {
    const response = await api.get('/driver/accreditation/me/');
    return response.data;
  },

  submitAccreditationApplication: async (data: AccreditationApplicationData): Promise<ApiResponse<{ accreditation_id: string }>> => {
    // Convert File objects to base64 strings for backend
    const documents = await Promise.all(
      data.documents.map(async (doc) => {
        const file = doc.file;
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        return {
          document_type: doc.document_type,
          file: base64,
          file_name: file.name,
          mime_type: file.type,
        };
      })
    );

    const response = await api.post('/driver/accreditation/apply/', {
      lgu_code: data.lgu_code,
      documents,
    });
    return response.data;
  },

  getBadge: async (): Promise<BadgeData> => {
    const response = await api.get('/driver/accreditation/badge/');
    // Backend wraps response as { success: true, badge: { ... } }
    return response.data.badge;
  },

  // ----- Documents -----
  listDocuments: async (): Promise<PaginatedResponse<DriverDocument>> => {
    const response = await api.get('/driver/documents/');
    return response.data;
  },

  uploadDocument: async (document_type: string, file: File, expiry_date?: string): Promise<DriverDocument> => {
    const formData = new FormData();
    formData.append('document_type', document_type);
    formData.append('file', file);
    if (expiry_date) formData.append('expiry_date', expiry_date);
    const response = await api.post('/driver/documents/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  deleteDocument: async (id: string): Promise<void> => {
    await api.delete(`/driver/documents/${id}/`);
  },

  resubmitDocument: async (id: string, file: File, notes?: string): Promise<DriverDocument> => {
    const formData = new FormData();
    formData.append('file', file);
    if (notes) formData.append('notes', notes);
    const response = await api.post(`/driver/documents/${id}/resubmit/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // ----- Inspections -----
  listInspections: async (): Promise<PaginatedResponse<VehicleInspection>> => {
    const response = await api.get('/driver/inspections/');
    return response.data;
  },

  createInspection: async (data: Omit<VehicleInspection, 'id' | 'created_at' | 'updated_at' | 'vehicle_plate' | 'is_due_soon' | 'is_overdue'>): Promise<VehicleInspection> => {
    const response = await api.post('/driver/inspections/', data);
    return response.data;
  },

  // ----- Franchises -----
  listFranchises: async (): Promise<PaginatedResponse<Franchise>> => {
    const response = await api.get('/driver/franchises/');
    return response.data;
  },

  createFranchise: async (data: Omit<Franchise, 'id' | 'created_at' | 'updated_at' | 'vehicle_plate' | 'lgu_unit_name' | 'is_active' | 'is_expired' | 'days_until_expiry'>): Promise<Franchise> => {
    const response = await api.post('/driver/franchises/', data, {
      headers: {
        ...(data instanceof FormData && { 'Content-Type': 'multipart/form-data' }),
      },
    });
    return response.data;
  },

  fetchFranchise: async (id: string): Promise<Franchise> => {
    const response = await api.get(`/driver/franchises/${id}/`);
    return response.data;
  },

  updateFranchise: async (id: string, data: Partial<Franchise>): Promise<Franchise> => {
    const response = await api.put(`/driver/franchises/${id}/`, data);
    return response.data;
  },

  deleteFranchise: async (id: string): Promise<void> => {
    await api.delete(`/driver/franchises/${id}/`);
  },

  // ----- Trainings -----
  listTrainings: async (): Promise<PaginatedResponse<DriverTraining>> => {
    const response = await api.get('/driver/trainings/');
    return response.data;
  },

  createTraining: async (data: Omit<DriverTraining, 'id' | 'created_at' | 'updated_at' | 'driver_name' | 'is_valid'>): Promise<DriverTraining> => {
    const response = await api.post('/driver/trainings/', data);
    return response.data;
  },

  // ----- Driver Profile -----
  getProfile: async (): Promise<DriverProfile> => {
    const response = await api.get('/driver/profile/me/');
    return response.data;
  },

  getAccreditation: async (): Promise<DriverAccreditation> => {
    const response = await api.get('/driver/accreditation/me/');
    return response.data;
  },

  downloadBadge: async (): Promise<Blob> => {
    const response = await api.get('/driver/accreditation/badge/download/', { responseType: 'blob' });
    return response.data;
  },

  verifyBadge: async (badge_number: string, lgu_code?: string): Promise<ApiResponse<{ verified: boolean; driver_name: string; lgu_unit: string; expires_at: string }>> => {
    const params = new URLSearchParams({ badge_number });
    if (lgu_code) params.append('lgu_code', lgu_code);
    const response = await api.get(`/driver/public/verify-badge/?${params.toString()}`);
    return response.data;
  },
};

// ==================== LGU OFFICER API ====================

interface ListParams {
  page?: number;
  page_size?: number;
  status?: string;
  search?: string;
  ordering?: string;
  application?: string;
}

export const lguApi = {
  // LGU Units (public endpoint for driver application)
  listLGUs: async (): Promise<PaginatedResponse<LGUUnit>> => {
    const response = await api.get('/driver/lgu/units/');
    return response.data;
  },

  // Accreditations (LGU Officer only)
  listAccreditations: async (params?: ListParams): Promise<PaginatedResponse<DriverAccreditation>> => {
    const response = await api.get('/driver/lgu/accreditations/', { params });
    return response.data;
  },

  listPendingAccreditations: async (params?: ListParams): Promise<PaginatedResponse<DriverAccreditation>> => {
    const response = await api.get('/driver/lgu/accreditations/pending/', { params });
    return response.data;
  },

  getAccreditation: async (id: string): Promise<DriverAccreditation> => {
    const response = await api.get(`/driver/lgu/accreditations/${id}/`);
    return response.data;
  },

  approveAccreditation: async (id: string, notes: string): Promise<ApiResponse<{ badge_number: string }>> => {
    const response = await api.post(`/driver/lgu/accreditations/${id}/approve/`, { notes });
    return response.data;
  },

  rejectAccreditation: async (id: string, notes: string): Promise<ApiResponse> => {
    const response = await api.post(`/driver/lgu/accreditations/${id}/reject/`, { notes });
    return response.data;
  },

  requestMoreDocs: async (id: string, notes: string): Promise<ApiResponse> => {
    const response = await api.post(`/driver/lgu/accreditations/${id}/request-more-docs/`, { notes });
    return response.data;
  },

  // Documents (LGU Officer only)
  listPendingDocuments: async (params?: ListParams): Promise<PaginatedResponse<DriverDocument>> => {
    const response = await api.get('/driver/lgu/documents/', { params });
    return response.data;
  },

  approveDocument: async (id: string, notes: string): Promise<ApiResponse> => {
    const response = await api.post(`/driver/lgu/documents/${id}/approve/`, { notes });
    return response.data;
  },

  rejectDocument: async (id: string, notes: string): Promise<ApiResponse> => {
    const response = await api.post(`/driver/lgu/documents/${id}/reject/`, { notes });
    return response.data;
  },
};

// ==================== PUBLIC API ====================

export const publicApi = {
  verifyBadge: async (badge_number: string, lgu_code?: string): Promise<ApiResponse<{ verified: boolean; driver_name: string; lgu_unit: string; expires_at: string }>> => {
    const params = new URLSearchParams({ badge_number });
    if (lgu_code) params.append('lgu_code', lgu_code);
    const response = await api.get(`/driver/public/verify-badge/?${params.toString()}`);
    return response.data;
  },
};

// ==================== GOOGLE MAPS API ====================

export const mapsApi = {
  autocomplete: async (input: string, sessionToken?: string): Promise<{ predictions: PlacePrediction[] }> => {
    const params = new URLSearchParams({ input });
    if (sessionToken) params.append('session_token', sessionToken);
    const response = await api.get(`/maps/autocomplete/?${params.toString()}`);
    return response.data;
  },

  placeDetails: async (placeId: string): Promise<PlaceDetails> => {
    const response = await api.get(`/maps/place-details/?place_id=${placeId}`);
    return response.data;
  },

  calculateRoute: async (origin: [number, number], destination: [number, number], mode: string = 'driving'): Promise<RouteResult> => {
    const response = await api.post('/maps/calculate-route/', { origin, destination, mode });
    return response.data;
  },

  distanceMatrix: async (origins: [number, number][], destinations: [number, number][], mode: string = 'driving'): Promise<DistanceMatrixResult> => {
    const response = await api.post('/maps/distance-matrix/', { origins, destinations, mode });
    return response.data;
  },

  geocode: async (address: string): Promise<{ lat: number; lng: number; formatted_address: string; place_id: string }> => {
    const response = await api.get(`/maps/geocode/?address=${encodeURIComponent(address)}`);
    return response.data;
  },
};

export default api;