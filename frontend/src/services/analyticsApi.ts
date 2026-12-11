// Analytics API Service for Sakay.ph - Features #8 & #9
//
// Feature #8: Bagyo Mode & Surge Pricing
// Feature #9: Ratings, History & Admin
//
// Follows the same patterns as authApi, driverApi, lguApi in api.ts.
// All endpoints are under /api/v1/ (baseURL configured in api.ts).

import type {
  SurgePeriod,
  CreateSurgePeriodRequest,
  UpdateSurgePeriodRequest,
  SurgeApplicableResponse,
  SurgePeriodSummary,
  Rating,
  CreateRatingRequest,
  SystemMetrics,
  DriverPerformance,
  PendingAccreditation,
} from '../types';
import api from './api';

// ==================== SURGE PERIOD API (Feature #8) ====================

export const surgeApi = {
  // List all surge periods (with optional filtering)
  listSurgePeriods: async (params?: {
    is_active?: boolean;
    surge_type?: string;
    currently_active?: boolean;
  }): Promise<SurgePeriod[]> => {
    const response = await api.get('/analytics/surge-periods/', { params });
    const data = response.data;
    return Array.isArray(data) ? data : (data.results || data);
  },

  // Get a single surge period
  getSurgePeriod: async (id: string): Promise<SurgePeriod> => {
    const response = await api.get(`/analytics/surge-periods/${id}/`);
    return response.data;
  },

  // Create a new surge period (admin only)
  createSurgePeriod: async (data: CreateSurgePeriodRequest): Promise<SurgePeriod> => {
    const response = await api.post('/analytics/surge-periods/', data);
    return response.data;
  },

  // Update a surge period (admin only)
  updateSurgePeriod: async (id: string, data: UpdateSurgePeriodRequest): Promise<SurgePeriod> => {
    const response = await api.patch(`/analytics/surge-periods/${id}/`, data);
    return response.data;
  },

  // Delete a surge period (admin only)
  deleteSurgePeriod: async (id: string): Promise<void> => {
    await api.delete(`/analytics/surge-periods/${id}/`);
  },

  // Get currently active surge periods
  getActiveSurgePeriods: async (): Promise<SurgePeriod[]> => {
    const response = await api.get('/analytics/surge-periods/active/');
    return response.data;
  },

  // Get applicable surge multiplier for a location
  getApplicableSurge: async (lat: number, lng: number): Promise<SurgeApplicableResponse> => {
    const response = await api.get('/analytics/surge-periods/applicable/', { params: { lat, lng } });
    return response.data;
  },
};

// ==================== RATING API (Feature #9) ====================

export const ratingApi = {
  // Rate a ride (passenger rates driver, or driver rates passenger)
  rateRide: async (data: CreateRatingRequest): Promise<{ message: string; rating: Rating; created: boolean }> => {
    const response = await api.post('/analytics/ratings/rate-ride/', data);
    return response.data;
  },

  // Get ratings given by the current user
  getMyRatings: async (): Promise<Rating[]> => {
    const response = await api.get('/analytics/ratings/my-ratings/');
    return response.data;
  },

  // Get ratings received by the current user
  getReceivedRatings: async (): Promise<Rating[]> => {
    const response = await api.get('/analytics/ratings/received-ratings/');
    return response.data;
  },

  // List all ratings (with optional filtering by rating_type)
  listRatings: async (params?: { rating_type?: string }): Promise<Rating[]> => {
    const response = await api.get('/analytics/ratings/', { params });
    const data = response.data;
    return Array.isArray(data) ? data : (data.results || data);
  },

  // Get a single rating
  getRating: async (id: string): Promise<Rating> => {
    const response = await api.get(`/analytics/ratings/${id}/`);
    return response.data;
  },

  // Rate a ride via passenger endpoint (passenger → driver)
  rateRidePassenger: async (rideId: string, data: { rating: number; rating_type?: string; comment?: string }): Promise<{ message: string; rating: number }> => {
    const response = await api.post(`/passenger/rides/${rideId}/rate/`, data);
    return response.data;
  },

  // Rate a passenger via driver endpoint (driver → passenger)
  ratePassenger: async (rideId: string, data: { rating: number; rating_type?: string; comment?: string }): Promise<{ message: string; rating: number; created: boolean }> => {
    const response = await api.post(`/driver/rides/${rideId}/rate-passenger/`, data);
    return response.data;
  },
};

// ==================== ADMIN DASHBOARD API (Feature #9) ====================

export const adminApi = {
  // Get overall system metrics (admin only)
  getSystemMetrics: async (): Promise<SystemMetrics> => {
    const response = await api.get('/analytics/admin/dashboard/');
    return response.data;
  },

  // Get driver performance metrics (admin only)
  getDriverPerformance: async (): Promise<DriverPerformance[]> => {
    const response = await api.get('/analytics/admin/dashboard/driver-performance/');
    return response.data;
  },

  // Get surge period summary by type (admin only)
  getSurgeSummary: async (): Promise<SurgePeriodSummary[]> => {
    const response = await api.get('/analytics/admin/dashboard/surge-summary/');
    return response.data;
  },

  // Get pending accreditations (admin only)
  getPendingAccreditations: async (): Promise<PendingAccreditation[]> => {
    const response = await api.get('/analytics/admin/dashboard/pending-accreditations/');
    return response.data;
  },
};

export default { surgeApi, ratingApi, adminApi };
