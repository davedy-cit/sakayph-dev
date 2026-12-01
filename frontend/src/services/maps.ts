// Frontend Map Services using OSM Backend APIs
// Replaces Google Maps services - Free, no credit card required

import api from './api';
import type { LatLng, GeocodeResult, ReverseGeocodeResult, PlacePrediction, RouteResponse, DistanceMatrixResponse, SnappedPoint, MapTilesConfig, MapsHealth } from '../types';

// API Base URL
const MAPS_API_BASE = '/api/v1/core';

// =============================================================================
// MAP SERVICE CLASS
// =============================================================================

class MapsService {
  private baseUrl: string;

  constructor(baseUrl: string = MAPS_API_BASE) {
    this.baseUrl = baseUrl;
  }

  // ---------------------------------------------------------------------------
  // GEOCODING
  // ---------------------------------------------------------------------------

  /**
   * Convert address to coordinates
   * @param address - Address string (e.g., "SM Megamall, Mandaluyong")
   * @param language - Language code (default: 'en')
   */
  async geocode(address: string, language: string = 'en'): Promise<GeocodeResult> {
    const response = await api.get(`${this.baseUrl}/geocode/`, {
      params: { address, language },
    });
    return response.data;
  }

  /**
   * Convert coordinates to address
   * @param lat - Latitude
   * @param lng - Longitude
   * @param language - Language code (default: 'en')
   */
  async reverseGeocode(lat: number, lng: number, language: string = 'en'): Promise<ReverseGeocodeResult> {
    const response = await api.get(`${this.baseUrl}/reverse-geocode/`, {
      params: { lat, lng, language },
    });
    return response.data;
  }

  /**
   * Get place predictions for autocomplete
   * @param input - Search text (min 2 chars)
   * @param language - Language code (default: 'en')
   * @param limit - Max results (default: 5)
   * @param sessionToken - Optional session token
   */
  async autocomplete(
    input: string,
    language: string = 'en',
    limit: number = 5,
    sessionToken?: string
  ): Promise<PlacePrediction[]> {
    if (!input || input.length < 2) return [];

    const response = await api.get(`${this.baseUrl}/autocomplete/`, {
      params: { input, language, limit, session_token: sessionToken },
    });
    return response.data.predictions || [];
  }

  /**
   * Get detailed place information
   * @param placeId - Place ID from autocomplete or geocode
   * @param language - Language code (default: 'en')
   */
  async getPlaceDetails(placeId: string, language: string = 'en'): Promise<ReverseGeocodeResult> {
    const response = await api.get(`${this.baseUrl}/place-details/`, {
      params: { place_id: placeId, language },
    });
    return response.data;
  }

  // ---------------------------------------------------------------------------
  // ROUTING
  // ---------------------------------------------------------------------------

  /**
   * Calculate route between two points
   * @param origin - [lat, lng]
   * @param destination - [lat, lng]
   * @param mode - Travel mode
   * @param alternatives - Return alternative routes
   */
  async calculateRoute(
    origin: LatLng,
    destination: LatLng,
    mode: 'driving' | 'walking' | 'cycling' = 'driving',
    alternatives: boolean = true
  ): Promise<RouteResponse> {
    const response = await api.post(`${this.baseUrl}/calculate-route/`, {
      origin,
      destination,
      mode,
      alternatives,
      avoid: [],
    });
    return response.data;
  }

  /**
   * Calculate distance matrix for multiple points
   * @param origins - Array of [lat, lng]
   * @param destinations - Array of [lat, lng]
   * @param mode - Travel mode
   */
  async getDistanceMatrix(
    origins: LatLng[],
    destinations: LatLng[],
    mode: 'driving' | 'walking' | 'cycling' = 'driving'
  ): Promise<DistanceMatrixResponse> {
    const response = await api.post(`${this.baseUrl}/distance-matrix/`, {
      origins,
      destinations,
      mode,
    });
    return response.data;
  }

  /**
   * Snap GPS points to road network (map matching)
   * @param path - Array of [lat, lng] points
   */
  async snapToRoads(path: LatLng[]): Promise<SnappedPoint[]> {
    const response = await api.post(`${this.baseUrl}/snap-to-roads/`, { path });
    return response.data;
  }

  // ---------------------------------------------------------------------------
  // MAP CONFIGURATION
  // ---------------------------------------------------------------------------

  /**
   * Get Leaflet tile configuration
   * @param provider - Tile provider ('osm', 'carto_light', 'carto_dark', etc.)
   */
  async getMapTilesConfig(provider: string = 'osm'): Promise<MapTilesConfig> {
    const response = await api.get(`${this.baseUrl}/map-tiles/`, {
      params: { provider },
    });
    return response.data;
  }

  // ---------------------------------------------------------------------------
  // HEALTH CHECK
  // ---------------------------------------------------------------------------

  /**
   * Check health of map services
   */
  async healthCheck(): Promise<MapsHealth> {
    const response = await api.get(`${this.baseUrl}/health/`);
    return response.data;
  }
}

// =============================================================================
// SINGLETON INSTANCE
// =============================================================================

export const mapsService = new MapsService();

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Create a debounced autocomplete function
 */
export function createAutocompleteDebounce(
  mapsServiceInstance: MapsService,
  delay: number = 300
): (input: string) => Promise<PlacePrediction[]> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return (input: string): Promise<PlacePrediction[]> => {
    if (timeoutId) clearTimeout(timeoutId);

    return new Promise((resolve) => {
      timeoutId = setTimeout(async () => {
        try {
          const results = await mapsServiceInstance.autocomplete(input);
          resolve(results);
        } catch (error) {
          resolve([]);
        }
      }, delay);
    });
  };
}

/**
 * Calculate Haversine distance (client-side fallback)
 * @param origin - [lat, lng]
 * @param destination - [lat, lng]
 * @returns Distance in kilometers
 */
export function haversineDistance(origin: LatLng, destination: LatLng): number {
  const toRad = (deg: number): number => deg * Math.PI / 180;
  const [lat1, lon1] = origin.map(toRad);
  const [lat2, lon2] = destination.map(toRad);

  const dlat = lat2 - lat1;
  const dlon = lon2 - lon1;

  const a = Math.sin(dlat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return 6371.0 * c; // Earth radius in km
}

/**
 * Estimate travel time based on distance
 * @param distanceKm - Distance in kilometers
 * @param avgSpeedKmh - Average speed (default: 30 km/h for Metro Manila)
 * @returns Time in minutes
 */
export function estimateTravelTime(distanceKm: number, avgSpeedKmh: number = 30): number {
  return (distanceKm / avgSpeedKmh) * 60;
}

/**
 * Format distance for display
 */
export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

/**
 * Format duration for display
 */
export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${Math.round(minutes)} min`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

/**
 * Decode Google polyline (for OSRM polyline format)
 * Note: OSRM returns GeoJSON LineString by default, but can return polyline
 */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b;
    let shift = 0;
    let result = 0;

    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);

    const dlat = (result & 1) ? ~(result >> 1) : (result >> 1);
    lat += dlat;

    shift = 0;
    result = 0;

    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);

    const dlng = (result & 1) ? ~(result >> 1) : (result >> 1);
    lng += dlng;

    points.push([lat / 1e5, lng / 1e5]);
  }

  return points;
}

/**
 * Encode coordinates to polyline (for sending to OSRM)
 */
export function encodePolyline(points: LatLng[]): string {
  let encoded = '';
  let prevLat = 0;
  let prevLng = 0;

  for (const [lat, lng] of points) {
    const dlat = Math.round(lat * 1e5) - prevLat;
    const dlng = Math.round(lng * 1e5) - prevLng;
    prevLat = Math.round(lat * 1e5);
    prevLng = Math.round(lng * 1e5);

    encoded += encodeValue(dlat);
    encoded += encodeValue(dlng);
  }

  return encoded;
}

function encodeValue(value: number): string {
  value = value < 0 ? ~(value << 1) : (value << 1);
  let encoded = '';
  while (value >= 0x20) {
    encoded += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
    value >>= 5;
  }
  encoded += String.fromCharCode(value + 63);
  return encoded;
}

/**
 * Get bounding box from coordinates
 */
export function getBounds(coordinates: LatLng[]): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
  if (coordinates.length === 0) {
    return { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 };
  }

  let minLat = coordinates[0][0];
  let maxLat = coordinates[0][0];
  let minLng = coordinates[0][1];
  let maxLng = coordinates[0][1];

  for (const [lat, lng] of coordinates) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }

  return { minLat, maxLat, minLng, maxLng };
}

/**
 * Calculate center point of coordinates
 */
export function getCenter(coordinates: LatLng[]): LatLng {
  if (coordinates.length === 0) return [14.5995, 120.9842];

  let sumLat = 0;
  let sumLng = 0;

  for (const [lat, lng] of coordinates) {
    sumLat += lat;
    sumLng += lng;
  }

  return [sumLat / coordinates.length, sumLng / coordinates.length];
}

// =============================================================================
// REACT HOOKS FOR MAPS
// =============================================================================

import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Hook for address autocomplete
 */
export function useAddressAutocomplete(
  mapsServiceInstance: MapsService = mapsService,
  options: { delay?: number; minLength?: number } = {}
) {
  const { delay = 300, minLength = 2 } = options;
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (input: string) => {
    if (!input || input.length < minLength) {
      setPredictions([]);
      return;
    }

    setIsLoading(true);
    setError(null);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    timeoutRef.current = setTimeout(async () => {
      try {
        const results = await mapsServiceInstance.autocomplete(input);
        setPredictions(results);
      } catch (err) {
        setError('Failed to fetch predictions');
        setPredictions([]);
      } finally {
        setIsLoading(false);
      }
    }, delay);
  }, [delay, minLength, mapsServiceInstance]);

  const clear = useCallback(() => {
    setPredictions([]);
    setError(null);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return { predictions, isLoading, error, search, clear };
}

/**
 * Hook for geocoding
 */
export function useGeocode(mapsServiceInstance: MapsService = mapsService) {
  const [result, setResult] = useState<GeocodeResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const geocode = useCallback(async (address: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await mapsServiceInstance.geocode(address);
      setResult(data);
      return data;
    } catch (err) {
      setError('Geocoding failed');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [mapsServiceInstance]);

  return { result, isLoading, error, geocode };
}

/**
 * Hook for reverse geocoding
 */
export function useReverseGeocode(mapsServiceInstance: MapsService = mapsService) {
  const [result, setResult] = useState<ReverseGeocodeResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await mapsServiceInstance.reverseGeocode(lat, lng);
      setResult(data);
      return data;
    } catch (err) {
      setError('Reverse geocoding failed');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [mapsServiceInstance]);

  return { result, isLoading, error, reverseGeocode };
}

/**
 * Hook for route calculation
 */
export function useRoute(mapsServiceInstance: MapsService = mapsService) {
  const [route, setRoute] = useState<RouteResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculateRoute = useCallback(async (
    origin: LatLng,
    destination: LatLng,
    mode: 'driving' | 'walking' | 'cycling' = 'driving'
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await mapsServiceInstance.calculateRoute(origin, destination, mode);
      setRoute(data);
      return data;
    } catch (err) {
      setError('Route calculation failed');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [mapsServiceInstance]);

  const clear = useCallback(() => {
    setRoute(null);
    setError(null);
  }, []);

  return { route, isLoading, error, calculateRoute, clear };
}

/**
 * Hook for distance matrix
 */
export function useDistanceMatrix(mapsServiceInstance: MapsService = mapsService) {
  const [matrix, setMatrix] = useState<DistanceMatrixResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = useCallback(async (
    origins: LatLng[],
    destinations: LatLng[],
    mode: 'driving' | 'walking' | 'cycling' = 'driving'
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await mapsServiceInstance.getDistanceMatrix(origins, destinations, mode);
      setMatrix(data);
      return data;
    } catch (err) {
      setError('Distance matrix calculation failed');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [mapsServiceInstance]);

  return { matrix, isLoading, error, calculate };
}

// Export everything
export default mapsService;