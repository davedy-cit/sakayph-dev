// Ride API Service for Sakay.ph - Feature #3: Ride Booking & Matching
//
// Follows the same patterns as authApi, driverApi, lguApi in api.ts.
// All endpoints are under /api/v1/ (baseURL configured in api.ts).

import type {
  RideMode,
  Ride,
  RideCreateRequest,
  FareEstimateRequest,
  FareEstimateResponse,
  RideCancelRequest,
  RideRateRequest,
  RideAcceptRequest,
} from '../types';
import api from './api';

// ==================== RIDES API ====================

export const rideApi = {
  // ----- Passenger: Ride Booking -----

  // Get available ride modes (tricycle, jeepney, UV Express, etc.)
  getAvailableModes: async (): Promise<RideMode[]> => {
    const response = await api.get('/passenger/modes/');
    return response.data;
  },

  // Estimate fare for a ride
  estimateFare: async (data: FareEstimateRequest): Promise<FareEstimateResponse> => {
    const response = await api.post('/passenger/book/estimate/', data);
    return response.data;
  },

  // Book a new ride
  createRide: async (data: RideCreateRequest): Promise<Ride> => {
    const response = await api.post('/passenger/book/', data);
    return response.data;
  },

  // List passenger's rides
  listRides: async (): Promise<{ rides: Ride[] }> => {
    const response = await api.get('/passenger/rides/');
    return response.data;
  },

  // Get ride details
  getRide: async (rideId: string): Promise<{ ride: Ride }> => {
    const response = await api.get(`/passenger/rides/${rideId}/`);
    return response.data;
  },

  // Cancel a ride (passenger)
  cancelRide: async (rideId: string, data: RideCancelRequest): Promise<{ message: string }> => {
    const response = await api.post(`/passenger/rides/${rideId}/cancel/`, data);
    return response.data;
  },

  // Rate a completed ride (passenger)
  rateRide: async (rideId: string, data: RideRateRequest): Promise<{ message: string; rating: number }> => {
    const response = await api.post(`/passenger/rides/${rideId}/rate/`, data);
    return response.data;
  },

  // ----- Driver: Ride Requests -----

  // List incoming ride requests for driver
  listRideRequests: async (): Promise<{ requests: Ride[] }> => {
    const response = await api.get('/driver/rides/requests/');
    return response.data;
  },

  // Get ride request details
  getRideRequest: async (rideId: string): Promise<{ request: Ride }> => {
    const response = await api.get(`/driver/rides/requests/${rideId}/`);
    return response.data;
  },

  // Accept a ride request
  acceptRideRequest: async (rideId: string, data: RideAcceptRequest): Promise<{ message: string; ride: Ride }> => {
    const response = await api.post(`/driver/rides/requests/${rideId}/accept/`, data);
    return response.data;
  },

  // Decline a ride request
  declineRideRequest: async (rideId: string): Promise<{ message: string }> => {
    const response = await api.post(`/driver/rides/requests/${rideId}/decline/`);
    return response.data;
  },

  // ----- Driver: Active Rides -----

  // List driver's active rides
  listActiveRides: async (): Promise<{ rides: Ride[] }> => {
    const response = await api.get('/driver/rides/');
    return response.data;
  },

  // Start a ride (driver begins trip after pickup)
  startRide: async (rideId: string): Promise<{ message: string; ride: Ride }> => {
    const response = await api.post(`/driver/rides/${rideId}/start/`);
    return response.data;
  },

  // End a ride (driver completes trip)
  endRide: async (rideId: string): Promise<{ message: string; ride: Ride }> => {
    const response = await api.post(`/driver/rides/${rideId}/end/`);
    return response.data;
  },

  // Cancel a ride (driver)
  cancelDriverRide: async (rideId: string, data: RideCancelRequest): Promise<{ message: string }> => {
    const response = await api.post(`/driver/rides/${rideId}/cancel/`, data);
    return response.data;
  },

  // Get ride details (driver endpoint - driver can access their own rides)
  getDriverRide: async (rideId: string): Promise<{ ride: Ride }> => {
    const response = await api.get(`/driver/rides/${rideId}/`);
    return response.data;
  },

  // List driver's ride history (completed and cancelled rides)
  listDriverRideHistory: async (): Promise<{ rides: Ride[] }> => {
    const response = await api.get('/driver/rides/history/');
    return response.data;
  },
};

export default rideApi;
