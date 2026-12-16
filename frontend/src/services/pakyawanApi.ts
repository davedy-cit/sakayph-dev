// Pakyawan Share-Ride API Service - Feature #5: Pakyawan Group Management
//
// Follows the same patterns as rideApi, safetyApi in api.ts.
// All endpoints are under /api/v1/ (baseURL configured in api.ts).

import type {
  PakyawanGroup,
  FareShare,
  CreatePakyawanGroupRequest,
  JoinPakyawanGroupRequest,
  LeaveGroupResponse,
  CancelGroupResponse,
  TransferOwnershipRequest,
  TransferOwnershipResponse,
} from '../types';
import api from './api';

// ==================== PAKYAWAN SHARE-RIDE API ====================

export const pakyawanApi = {
  // ----- Passenger: Group Management -----

  // List available pakyawan groups (forming status with available seats)
  listGroups: async (): Promise<PakyawanGroup[]> => {
    const response = await api.get('/passenger/pakyawan/groups/');
    return response.data;
  },

  // Create a new pakyawan group from a ride
  // Backend wraps the group in a `group` key: { message, group: serializer.data }
  createGroup: async (data: CreatePakyawanGroupRequest): Promise<PakyawanGroup> => {
    const response = await api.post('/passenger/pakyawan/groups/', data);
    return response.data.group || response.data;
  },

  // Get pakyawan group details with fare shares
  getGroup: async (groupId: string): Promise<PakyawanGroup> => {
    const response = await api.get(`/passenger/pakyawan/groups/${groupId}/`);
    return response.data;
  },

  // Join an existing pakyawan group as a passenger
  joinGroup: async (data: JoinPakyawanGroupRequest): Promise<{
    message: string;
    group: PakyawanGroup;
    share_amount: string;
  }> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${data.group_id}/join/`,
      { group_id: data.group_id, ride_id: data.ride_id }
    );
    return response.data;
  },

  // List fare shares for a pakyawan group
  listFareShares: async (groupId: string): Promise<FareShare[]> => {
    const response = await api.get(`/passenger/pakyawan/groups/${groupId}/fare-shares/`);
    return response.data;
  },

  // Driver matches to a pakyawan group (accepts all rides in group)
  matchDriver: async (groupId: string): Promise<{
    message: string;
    group: PakyawanGroup;
  }> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${groupId}/match-driver/`
    );
    return response.data;
  },

  // Start the pakyawan group ride (all legs ongoing)
  startGroup: async (groupId: string): Promise<{
    message: string;
    group: PakyawanGroup;
  }> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${groupId}/start/`
    );
    return response.data;
  },

  // Complete the pakyawan group ride
  completeGroup: async (groupId: string): Promise<{
    message: string;
    group: PakyawanGroup;
  }> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${groupId}/complete/`
    );
    return response.data;
  },

  // Leave a pakyawan group (member)
  leaveGroup: async (groupId: string): Promise<LeaveGroupResponse> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${groupId}/leave/`
    );
    return response.data;
  },

  // Cancel a pakyawan group (owner only)
  cancelGroup: async (groupId: string): Promise<CancelGroupResponse> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${groupId}/cancel/`
    );
    return response.data;
  },

  // Transfer group ownership to another member (owner only)
  transferOwnership: async (
    groupId: string,
    data: TransferOwnershipRequest
  ): Promise<TransferOwnershipResponse> => {
    const response = await api.post(
      `/passenger/pakyawan/groups/${groupId}/transfer-ownership/`,
      data
    );
    return response.data;
  },
};

export default pakyawanApi;
