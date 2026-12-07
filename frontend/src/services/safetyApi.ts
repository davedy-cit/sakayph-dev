// Safety API Service Layer for Sakay.ph Frontend
// SOS Bantay emergency alerts and trusted contacts

import api from './api';

import type {
  TrustedContact,
  TrustedContactCreateRequest,
  TrustedContactResponse,
  SOSAlert,
  SOSAlertListResponse,
  SOSAlertTriggerRequest,
  SOSAlertTriggerResponse,
  SOSAlertResolveResponse,
} from '../types';

// ==================== SAFETY API ====================

export const safetyApi = {
  // List user's trusted contacts
  listTrustedContacts: async (): Promise<TrustedContactResponse> => {
    const response = await api.get('/safety/trusted-contacts/');
    return response.data;
  },

  // Create a new trusted contact
  createTrustedContact: async (data: TrustedContactCreateRequest): Promise<TrustedContact> => {
    const response = await api.post('/safety/trusted-contacts/', data);
    return response.data;
  },

  // List user's SOS alerts
  listSOSAlerts: async (): Promise<SOSAlertListResponse> => {
    const response = await api.get('/safety/alerts/');
    return response.data;
  },

  // Trigger SOS emergency alert
  triggerSOS: async (data: SOSAlertTriggerRequest): Promise<SOSAlertTriggerResponse> => {
    const response = await api.post('/safety/alerts/', data);
    return response.data;
  },

  // Resolve an SOS alert
  resolveSOSAlert: async (alertId: string): Promise<SOSAlertResolveResponse> => {
    const response = await api.post(`/safety/alerts/${alertId}/resolve/`);
    return response.data;
  },
};

export default safetyApi;
