// Pakyawan Share-Ride API Service Tests
// Feature #5 Step 5.5: Pakyawan Group Service Tests

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AxiosInstance } from 'axios';
import pakyawanApi, { pakyawanApi as namedPakyawanApi } from './pakyawanApi';
import type {
  PakyawanGroup,
  FareShare,
  CreatePakyawanGroupRequest,
  JoinPakyawanGroupRequest,
} from '../types';

// Mock the api module
vi.mock('./api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  } as unknown as AxiosInstance,
}));

import api from './api';

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);

const mockGroup: PakyawanGroup = {
  id: 'group-123',
  ride: 'ride-456',
  direction: 'Manila → Quezon City',
  max_seats: 4,
  matched_seats: 1,
  group_status: 'forming',
  group_status_display: 'Forming',
  created_at: '2026-12-08T10:00:00Z',
  updated_at: '2026-12-08T10:00:00Z',
};

const mockCreateRequest: CreatePakyawanGroupRequest = {
  ride_id: 'ride-456',
  direction: 'Manila → Quezon City',
  max_seats: 4,
};

const mockJoinRequest: JoinPakyawanGroupRequest = {
  group_id: 'group-123',
  ride_id: 'ride-789',
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('pakyawanApi', () => {
  describe('listGroups', () => {
    it('should GET available pakyawan groups', async () => {
      mockGet.mockResolvedValueOnce({ data: [mockGroup] });

      const result = await pakyawanApi.listGroups();

      expect(mockGet).toHaveBeenCalledWith('/passenger/pakyawan/groups/');
      expect(result).toEqual([mockGroup]);
    });

    it('should return empty array when no groups available', async () => {
      mockGet.mockResolvedValueOnce({ data: [] });

      const result = await pakyawanApi.listGroups();

      expect(result).toEqual([]);
    });

    it('should propagate API errors', async () => {
      const error = new Error('Network error');
      mockGet.mockRejectedValueOnce(error);

      await expect(pakyawanApi.listGroups()).rejects.toThrow('Network error');
    });
  });

  describe('createGroup', () => {
    it('should POST to create a new pakyawan group', async () => {
      mockPost.mockResolvedValueOnce({ data: mockGroup });

      const result = await pakyawanApi.createGroup(mockCreateRequest);

      expect(mockPost).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/',
        mockCreateRequest
      );
      expect(result).toEqual(mockGroup);
    });

    it('should work with default max_seats when not provided', async () => {
      const requestWithoutSeats: CreatePakyawanGroupRequest = {
        ride_id: 'ride-456',
        direction: 'Manila → Quezon City',
      };
      mockPost.mockResolvedValueOnce({ data: mockGroup });

      await pakyawanApi.createGroup(requestWithoutSeats);

      expect(mockPost).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/',
        requestWithoutSeats
      );
    });

    it('should propagate API errors', async () => {
      const error = new Error('Ride already belongs to a pakyawan group');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.createGroup(mockCreateRequest)).rejects.toThrow(
        'Ride already belongs to a pakyawan group'
      );
    });
  });

  describe('getGroup', () => {
    it('should GET pakyawan group details by ID', async () => {
      mockGet.mockResolvedValueOnce({ data: mockGroup });

      const result = await pakyawanApi.getGroup('group-123');

      expect(mockGet).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/group-123/'
      );
      expect(result).toEqual(mockGroup);
    });

    it('should propagate 404 when group not found', async () => {
      const error = new Error('Group not found');
      mockGet.mockRejectedValueOnce(error);

      await expect(pakyawanApi.getGroup('nonexistent')).rejects.toThrow(
        'Group not found'
      );
    });
  });

  describe('joinGroup', () => {
    it('should POST to join a pakyawan group', async () => {
      const mockResponse = {
        message: 'Joined pakyawan group.',
        group: mockGroup,
        share_amount: '50.00',
      };
      mockPost.mockResolvedValueOnce({ data: mockResponse });

      const result = await pakyawanApi.joinGroup(mockJoinRequest);

      expect(mockPost).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/group-123/join/',
        { group_id: 'group-123', ride_id: 'ride-789' }
      );
      expect(result).toEqual(mockResponse);
    });

    it('should return share amount in response', async () => {
      const mockResponse = {
        message: 'Joined pakyawan group.',
        group: mockGroup,
        share_amount: '75.00',
      };
      mockPost.mockResolvedValueOnce({ data: mockResponse });

      const result = await pakyawanApi.joinGroup(mockJoinRequest);

      expect(result.share_amount).toBe('75.00');
    });

    it('should propagate "group is full" error', async () => {
      const error = new Error('Group is full.');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.joinGroup(mockJoinRequest)).rejects.toThrow(
        'Group is full.'
      );
    });

    it('should propagate "group not forming" error', async () => {
      const error = new Error('Group is not accepting new members.');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.joinGroup(mockJoinRequest)).rejects.toThrow(
        'Group is not accepting new members.'
      );
    });
  });

  describe('matchDriver', () => {
    it('should POST to match driver to a pakyawan group', async () => {
      const mockResponse = {
        message: 'Driver matched to pakyawan group.',
        group: { ...mockGroup, group_status: 'matched' },
      };
      mockPost.mockResolvedValueOnce({ data: mockResponse });

      const result = await pakyawanApi.matchDriver('group-123');

      expect(mockPost).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/group-123/match-driver/'
      );
      expect(result.message).toBe('Driver matched to pakyawan group.');
    });

    it('should propagate "driver does not accept pakyawan" error', async () => {
      const error = new Error('Driver does not accept pakyawan rides.');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.matchDriver('group-123')).rejects.toThrow(
        'Driver does not accept pakyawan rides.'
      );
    });

    it('should propagate "group not available" error', async () => {
      const error = new Error('Group is not available for matching.');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.matchDriver('group-123')).rejects.toThrow(
        'Group is not available for matching.'
      );
    });
  });

  describe('startGroup', () => {
    it('should POST to start a pakyawan group ride', async () => {
      const mockResponse = {
        message: 'Pakyawan group ride started.',
        group: { ...mockGroup, group_status: 'ongoing' },
      };
      mockPost.mockResolvedValueOnce({ data: mockResponse });

      const result = await pakyawanApi.startGroup('group-123');

      expect(mockPost).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/group-123/start/'
      );
      expect(result.message).toBe('Pakyawan group ride started.');
      expect(result.group.group_status).toBe('ongoing');
    });

    it('should propagate error when group cannot be started', async () => {
      const error = new Error('Group is not in matched status.');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.startGroup('group-123')).rejects.toThrow(
        'Group is not in matched status.'
      );
    });
  });

  describe('completeGroup', () => {
    it('should POST to complete a pakyawan group ride', async () => {
      const mockResponse = {
        message: 'Pakyawan group ride completed.',
        group: { ...mockGroup, group_status: 'completed' },
      };
      mockPost.mockResolvedValueOnce({ data: mockResponse });

      const result = await pakyawanApi.completeGroup('group-123');

      expect(mockPost).toHaveBeenCalledWith(
        '/passenger/pakyawan/groups/group-123/complete/'
      );
      expect(result.message).toBe('Pakyawan group ride completed.');
      expect(result.group.group_status).toBe('completed');
    });

    it('should propagate error when group cannot be completed', async () => {
      const error = new Error('Group is not ongoing.');
      mockPost.mockRejectedValueOnce(error);

      await expect(pakyawanApi.completeGroup('group-123')).rejects.toThrow(
        'Group is not ongoing.'
      );
    });
  });
});
