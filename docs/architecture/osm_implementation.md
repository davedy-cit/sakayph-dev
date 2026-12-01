# OSM-Based Maps Implementation Guide

## Overview

This document describes the implementation of **OpenStreetMap (OSM) based services** as the primary mapping solution for Sakay.ph, with Google Maps reserved only for future scale-up scenarios requiring enterprise features.

## Why OSM/Leaflet/OSRM?

| Factor | OSM Stack (Chosen) | Google Maps |
|--------|-------------------|-------------|
| **Cost** | Free (no API key, no billing) | Requires credit card, pay-per-use |
| **Philippines Coverage** | Excellent (community-mapped) | Excellent |
| **Rate Limits** | Self-hosted: none; Public: generous | 2,500 free/day then paid |
| **Offline Support** | Yes (vector tiles, MBTiles) | No |
| **Customization** | Full control over styling | Limited |
| **Data Ownership** | Open data, yours to use | Google owns your data |
| **Enterprise Features** | Build on demand | Built-in (premium) |

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (React)                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │  OSMMap.tsx │  │  maps.ts    │  │  React Leaflet +        │  │
│  │  (Map UI)   │──│  (API +     │──│  Custom Hooks           │  │
│  └─────────────┘  │   Hooks)    │  └─────────────────────────┘  │
└────────┬──────────┴──────┬───────┘                               │
         │                 │                                       │
         ▼                 ▼                                       │
┌─────────────────────────────────────────────────────────────────┐
│                      Backend (Django)                           │
│  ┌──────────────────┐  ┌─────────────────────────────────────┐  │
│  │ osm_services.py  │  │  maps/urls.py + views.py            │  │
│  │  - Nominatim     │──│  /api/v1/maps/autocomplete/         │  │
│  │  - OSRM          │  │  /api/v1/maps/place-details/        │  │
│  │  - Leaflet Tiles │  │  /api/v1/maps/calculate-route/      │  │
│  │  - Haversine     │  │  /api/v1/maps/distance-matrix/      │  │
│  └──────────────────┘  │  /api/v1/maps/geocode/              │  │
│                        └─────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Backend Implementation (`backend/core/osm_services.py`)

### 1. Nominatim Geocoding Service

```python
# File: backend/core/osm_services.py

import requests
from typing import Optional, List, Dict, Any
from dataclasses import dataclass
import logging

logger = logging.getLogger(__name__)

# Base URLs (can be overridden for self-hosted instances)
NOMINATIM_BASE = "https://nominatim.openstreetmap.org"
OSRM_BASE = "http://router.project-osrm.org"  # Public demo - use self-hosted for production
LEAFLET_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
LEAFLET_ATTRIBUTION = '© OpenStreetMap contributors'

@dataclass
class Coordinates:
    latitude: float
    longitude: float

@dataclass
class LocationData:
    coordinates: Coordinates
    address: str
    place_id: str
    raw: Dict[str, Any]

class OSMService:
    """OpenStreetMap-based geocoding and routing service."""
    
    def __init__(self, 
                 nominatim_base: str = NOMINATIM_BASE,
                 osrm_base: str = OSRM_BASE,
                 user_agent: str = "SakayPH/1.0"):
        self.nominatim_base = nominatim_base
        self.osrm_base = osrm_base
        self.headers = {'User-Agent': user_agent}
    
    # ==================== GEOCODING ====================
    
    def geocode(self, address: str, limit: int = 5) -> List[LocationData]:
        """Convert address to coordinates using Nominatim."""
        try:
            params = {
                'q': address,
                'format': 'json',
                'limit': limit,
                'countrycodes': 'ph',  # Philippines only
                'addressdetails': 1,
                'extratags': 1,
                'namedetails': 1,
            }
            response = requests.get(
                f"{self.nominatim_base}/search",
                params=params,
                headers=self.headers,
                timeout=10
            )
            response.raise_for_status()
            
            results = []
            for item in response.json():
                coords = Coordinates(
                    latitude=float(item['lat']),
                    longitude=float(item['lon'])
                )
                results.append(LocationData(
                    coordinates=coords,
                    address=item.get('display_name', ''),
                    place_id=item.get('place_id', ''),
                    raw=item
                ))
            return results
        except Exception as e:
            logger.error(f"Nominatim geocode failed for '{address}': {e}")
            return []
    
    def reverse_geocode(self, coords: Coordinates) -> Optional[LocationData]:
        """Convert coordinates to address."""
        try:
            params = {
                'lat': coords.latitude,
                'lon': coords.longitude,
                'format': 'json',
                'addressdetails': 1,
            }
            response = requests.get(
                f"{self.nominatim_base}/reverse",
                params=params,
                headers=self.headers,
                timeout=10
            )
            response.raise_for_status()
            
            item = response.json()
            return LocationData(
                coordinates=coords,
                address=item.get('display_name', ''),
                place_id=item.get('place_id', ''),
                raw=item
            )
        except Exception as e:
            logger.error(f"Nominatim reverse geocode failed: {e}")
            return None
    
    # ==================== ROUTING (OSRM) ====================
    
    def calculate_route(self, 
                       origin: Coordinates, 
                       destination: Coordinates,
                       waypoints: List[Coordinates] = None,
                       profile: str = 'driving') -> Optional[Dict[str, Any]]:
        """Calculate route using OSRM."""
        try:
            # Build coordinates string: lng,lat;lng,lat...
            coords_list = [f"{origin.longitude},{origin.latitude}"]
            if waypoints:
                for wp in waypoints:
                    coords_list.append(f"{wp.longitude},{wp.latitude}")
            coords_list.append(f"{destination.longitude},{destination.latitude}")
            coords_str = ";".join(coords_list)
            
            params = {
                'overview': 'full',
                'geometries': 'polyline',
                'steps': 'true',
                'annotations': 'duration,distance',
            }
            
            url = f"{self.osrm_base}/route/v1/{profile}/{coords_str}"
            response = requests.get(url, params=params, headers=self.headers, timeout=15)
            response.raise_for_status()
            
            data = response.json()
            if data['code'] != 'Ok' or not data['routes']:
                return None
            
            route = data['routes'][0]
            return {
                'distance_km': route['distance'] / 1000,
                'duration_min': route['duration'] / 60,
                'polyline': route['geometry'],
                'steps': self._parse_osrm_steps(route.get('legs', [])),
            }
        except Exception as e:
            logger.error(f"OSRM route calculation failed: {e}")
            return None
    
    def calculate_distance_matrix(self,
                                 origins: List[Coordinates],
                                 destinations: List[Coordinates],
                                 profile: str = 'driving') -> Optional[Dict[str, Any]]:
        """Calculate distance matrix using OSRM table endpoint."""
        try:
            all_coords = origins + destinations
            coords_str = ";".join([f"{c.longitude},{c.latitude}" for c in all_coords])
            
            params = {
                'sources': ";".join(str(i) for i in range(len(origins))),
                'destinations': ";".join(str(i) for i in range(len(origins), len(all_coords))),
                'annotations': 'duration,distance',
            }
            
            url = f"{self.osrm_base}/table/v1/{profile}/{coords_str}"
            response = requests.get(url, params=params, headers=self.headers, timeout=15)
            response.raise_for_status()
            
            data = response.json()
            if data['code'] != 'Ok':
                return None
            
            return {
                'distances': data.get('distances', []),  # meters
                'durations': data.get('durations', []),  # seconds
            }
        except Exception as e:
            logger.error(f"OSRM distance matrix failed: {e}")
            return None
    
    def get_tile_layer_config(self) -> Dict[str, Any]:
        """Get Leaflet tile layer configuration."""
        return {
            'url': LEAFLET_TILE_URL,
            'attribution': LEAFLET_ATTRIBUTION,
            'maxZoom': 19,
            'subdomains': 'abc',
        }
    
    # ==================== FALLBACK: HAVERSINE ====================
    
    @staticmethod
    def haversine_distance(origin: Coordinates, destination: Coordinates) -> float:
        """Calculate straight-line distance using Haversine formula."""
        from math import radians, sin, cos, sqrt, atan2
        
        R = 6371  # Earth radius in km
        lat1, lon1 = radians(origin.latitude), radians(origin.longitude)
        lat2, lon2 = radians(destination.latitude), radians(destination.longitude)
        
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        
        a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
        c = 2 * atan2(sqrt(a), sqrt(1-a))
        
        return R * c
    
    def _parse_osrm_steps(self, legs: List[Dict]) -> List[Dict]:
        """Parse OSRM route legs into step instructions."""
        steps = []
        for leg in legs:
            for step in leg.get('steps', []):
                steps.append({
                    'instruction': step.get('maneuver', {}).get('instruction', ''),
                    'distance_m': step.get('distance', 0),
                    'duration_s': step.get('duration', 0),
                    'start_location': [
                        step.get('maneuver', {}).get('location', [None, None])[1],
                        step.get('maneuver', {}).get('location', [None, None])[0],
                    ],
                    'end_location': None,  # Would need next step
                })
        return steps


# Singleton instance
osm_service = OSMService()
```

### 2. Django Views (`backend/maps/views.py`)

```python
# File: backend/maps/views.py

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_page
from core.osm_services import osm_service, Coordinates

class AutocompleteView(APIView):
    """Address autocomplete using Nominatim."""
    
    def get(self, request):
        query = request.query_params.get('input', '')
        if len(query) < 2:
            return Response({'predictions': []})
        
        results = osm_service.geocode(query, limit=5)
        predictions = [
            {
                'place_id': r.place_id,
                'description': r.address,
                'lat': r.coordinates.latitude,
                'lng': r.coordinates.longitude,
            }
            for r in results
        ]
        return Response({'predictions': predictions})


class PlaceDetailsView(APIView):
    """Get place details by place_id."""
    
    def get(self, request):
        place_id = request.query_params.get('place_id', '')
        if not place_id:
            return Response({'error': 'place_id required'}, status=400)
        
        # Nominatim doesn't have a direct place_id lookup
        # We search by the place_id in the raw data
        # Alternative: use reverse geocode if we have coordinates
        return Response({'error': 'Not implemented'}, status=501)


class CalculateRouteView(APIView):
    """Calculate route between two points."""
    
    def post(self, request):
        origin = request.data.get('origin')
        destination = request.data.get('destination')
        waypoints = request.data.get('waypoints', [])
        mode = request.data.get('mode', 'driving')
        
        if not origin or not destination:
            return Response({'error': 'origin and destination required'}, status=400)
        
        origin_coords = Coordinates(origin[0], origin[1])
        dest_coords = Coordinates(destination[0], destination[1])
        wp_coords = [Coordinates(w[0], w[1]) for w in waypoints]
        
        route = osm_service.calculate_route(origin_coords, dest_coords, wp_coords, mode)
        
        if not route:
            return Response({'error': 'Route calculation failed'}, status=500)
        
        return Response({
            'distance_km': route['distance_km'],
            'duration_min': route['duration_min'],
            'polyline': route['polyline'],
            'steps': route['steps'],
        })


class DistanceMatrixView(APIView):
    """Calculate distance matrix for multiple origins/destinations."""
    
    def post(self, request):
        origins = request.data.get('origins', [])
        destinations = request.data.get('destinations', [])
        mode = request.data.get('mode', 'driving')
        
        if not origins or not destinations:
            return Response({'error': 'origins and destinations required'}, status=400)
        
        origin_coords = [Coordinates(o[0], o[1]) for o in origins]
        dest_coords = [Coordinates(d[0], d[1]) for d in destinations]
        
        matrix = osm_service.calculate_distance_matrix(origin_coords, dest_coords, mode)
        
        if not matrix:
            return Response({'error': 'Matrix calculation failed'}, status=500)
        
        return Response({
            'rows': [
                [
                    {'distance_km': d/1000, 'duration_min': t/60}
                    for d, t in zip(row_dist, row_dur)
                ]
                for row_dist, row_dur in zip(matrix['distances'], matrix['durations'])
            ]
        })


class GeocodeView(APIView):
    """Geocode address to coordinates."""
    
    def get(self, request):
        address = request.query_params.get('address', '')
        if not address:
            return Response({'error': 'address required'}, status=400)
        
        results = osm_service.geocode(address, limit=1)
        if not results:
            return Response({'error': 'No results found'}, status=404)
        
        r = results[0]
        return Response({
            'lat': r.coordinates.latitude,
            'lng': r.coordinates.longitude,
            'formatted_address': r.address,
            'place_id': r.place_id,
        })


class MapsHealthView(APIView):
    """Health check for maps services."""
    
    def get(self, request):
        return Response({
            'provider': 'OpenStreetMap (OSM)',
            'geocoding': 'ok',  # Could add actual health checks
            'routing': 'ok',
            'tiles': 'ok',
        })


class TileConfigView(APIView):
    """Get tile layer configuration for Leaflet."""
    
    def get(self, request):
        return Response(osm_service.get_tile_layer_config())
```

### 3. URL Configuration (`backend/maps/urls.py`)

```python
# File: backend/maps/urls.py

from django.urls import path
from .views import (
    AutocompleteView,
    PlaceDetailsView,
    CalculateRouteView,
    DistanceMatrixView,
    GeocodeView,
    MapsHealthView,
    TileConfigView,
)

urlpatterns = [
    path('autocomplete/', AutocompleteView.as_view(), name='maps-autocomplete'),
    path('place-details/', PlaceDetailsView.as_view(), name='maps-place-details'),
    path('calculate-route/', CalculateRouteView.as_view(), name='maps-calculate-route'),
    path('distance-matrix/', DistanceMatrixView.as_view(), name='maps-distance-matrix'),
    path('geocode/', GeocodeView.as_view(), name='maps-geocode'),
    path('health/', MapsHealthView.as_view(), name='maps-health'),
    path('tiles/config/', TileConfigView.as_view(), name='maps-tile-config'),
]
```

## Frontend Implementation

### 1. Types (`frontend/src/types/index.ts`)

```typescript
// Map-related types
export type LatLng = [number, number];

export interface PlacePrediction {
  place_id: string;
  description: string;
  lat: number;
  lng: number;
  types?: string;
  importance?: number;
}

export interface PlaceDetails {
  place_id: string;
  formatted_address: string;
  lat: number;
  lng: number;
  name: string;
  types: string[];
  address_components?: Record<string, string>;
}

export interface RouteStep {
  instruction: string;
  distance_m: number;
  duration_s: number;
  start_location?: LatLng;
  end_location?: LatLng;
}

export interface RouteResult {
  distance_km: number;
  duration_min: number;
  duration_traffic_min: number;
  polyline: string;
  start_address: string;
  end_address: string;
  steps: RouteStep[];
}

export interface DistanceMatrixElement {
  distance_km: number | null;
  duration_min: number | null;
  duration_traffic_min: number | null;
  status: 'OK' | 'NOT_FOUND' | 'ZERO_RESULTS';
}

export interface DistanceMatrixResult {
  rows: DistanceMatrixElement[][];
  origin_addresses: string[];
  destination_addresses: string[];
}

export type DistanceMatrixResult = DistanceMatrixResponse;
export type RouteResponse = RouteResult;
```

### 2. Maps Service (`frontend/src/services/maps.ts`)

```typescript
// File: frontend/src/services/maps.ts

import { api } from './api';
import type { 
  PlacePrediction, 
  PlaceDetails, 
  RouteResult, 
  DistanceMatrixResult,
  LatLng 
} from '../types';

export const mapsApi = {
  // Address autocomplete using Nominatim
  autocomplete: async (input: string, sessionToken?: string): Promise<{ predictions: PlacePrediction[] }> => {
    const params = new URLSearchParams({ input });
    if (sessionToken) params.append('session_token', sessionToken);
    const response = await api.get(`/maps/autocomplete/?${params.toString()}`);
    return response.data;
  },

  // Place details
  placeDetails: async (placeId: string): Promise<PlaceDetails> => {
    const response = await api.get(`/maps/place-details/?place_id=${placeId}`);
    return response.data;
  },

  // Calculate route using OSRM
  calculateRoute: async (origin: LatLng, destination: LatLng, mode: string = 'driving'): Promise<RouteResult> => {
    const response = await api.post('/maps/calculate-route/', { origin, destination, mode });
    return response.data;
  },

  // Distance matrix
  distanceMatrix: async (origins: LatLng[], destinations: LatLng[], mode: string = 'driving'): Promise<DistanceMatrixResult> => {
    const response = await api.post('/maps/distance-matrix/', { origins, destinations, mode });
    return response.data;
  },

  // Geocode address
  geocode: async (address: string): Promise<{ lat: number; lng: number; formatted_address: string; place_id: string }> => {
    const response = await api.get(`/maps/geocode/?address=${encodeURIComponent(address)}`);
    return response.data;
  },

  // Get tile config for Leaflet
  getTileConfig: async (): Promise<{
    url: string;
    attribution: string;
    max_zoom: number;
    subdomains: string;
    provider_name: string;
    requires_key: boolean;
  }> => {
    const response = await api.get('/maps/tiles/config/');
    return response.data;
  },

  // Health check
  healthCheck: async (): Promise<{
    provider: string;
    geocoding: string;
    routing: string;
    tiles: string;
  }> => {
    const response = await api.get('/maps/health/');
    return response.data;
  },
};

// Haversine fallback for client-side distance calculation
export function haversineDistance(origin: LatLng, destination: LatLng): number {
  const R = 6371; // Earth radius in km
  const [lat1, lon1] = origin.map(deg => deg * Math.PI / 180);
  const [lat2, lon2] = destination.map(deg => deg * Math.PI / 180);
  
  const dlat = lat2 - lat1;
  const dlon = lon2 - lon1;
  
  const a = Math.sin(dlat/2)**2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon/2)**2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  
  return R * c;
}

// Polyline decoder for OSRM polylines
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  
  while (index < encoded.length) {
    let b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += dlat;
    
    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lng += dlng;
    
    points.push([lat * 1e-5, lng * 1e-5]);
  }
  
  return points;
}
```

### 3. Custom Hooks (`frontend/src/hooks/index.ts`)

```typescript
// File: frontend/src/hooks/index.ts (maps-related hooks)

import { useState, useEffect, useCallback, useRef } from 'react';
import type { PlacePrediction, PlaceDetails } from '../types';
import { mapsApi } from '../services/api';

// ==================== PLACES AUTOCOMPLETE HOOK ====================

export function usePlacesAutocomplete(sessionToken?: string) {
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const search = useCallback(async (input: string) => {
    if (input.length < 2) {
      setPredictions([]);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setError(null);

    try {
      const response = await mapsApi.autocomplete(input, sessionToken);
      setPredictions(response.predictions);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Failed to fetch predictions');
        setPredictions([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [sessionToken]);

  const clear = useCallback(() => {
    setPredictions([]);
    setError(null);
  }, []);

  return { predictions, isLoading, error, search, clear };
}

// ==================== PLACE DETAILS HOOK ====================

export function usePlaceDetails(placeId: string | null) {
  const [place, setPlace] = useState<PlaceDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!placeId) {
      setPlace(null);
      return;
    }

    const fetchPlace = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const details = await mapsApi.placeDetails(placeId);
        setPlace(details);
      } catch (err: any) {
        setError(err.message || 'Failed to fetch place details');
      } finally {
        setIsLoading(false);
      }
    };

    fetchPlace();
  }, [placeId]);

  return { place, isLoading, error };
}

// ==================== GEOLOCATION HOOK ====================

export function useGeolocation() {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const getCurrentLocation = useCallback((): Promise<{ lat: number; lng: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported'));
        return;
      }

      setIsLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setLocation(coords);
          setIsLoading(false);
          resolve(coords);
        },
        (err) => {
          setError(err.message);
          setIsLoading(false);
          reject(err);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
      );
    });
  }, []);

  const watchLocation = useCallback((onUpdate: (coords: { lat: number; lng: number }) => void) => {
    if (!navigator.geolocation) return null;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setLocation(coords);
        onUpdate(coords);
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return { location, error, isLoading, getCurrentLocation, watchLocation };
}
```

### 4. Map Component (`frontend/src/components/maps/OSMMap.tsx`)

```tsx
// File: frontend/src/components/maps/OSMMap.tsx

import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, Maximize } from 'lucide-react';
import { clsx } from 'clsx';
import type { LatLng } from '../../types';

// Fix default marker icon
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

const TILE_PROVIDERS = {
  osm: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
    subdomains: 'abc',
  },
  osm_humanitarian: {
    url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors, Humanitarian OSM Team',
    maxZoom: 19,
    subdomains: 'abc',
  },
  carto_light: {
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors, © CARTO',
    maxZoom: 20,
    subdomains: 'abcd',
  },
  carto_dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors, © CARTO',
    maxZoom: 20,
    subdomains: 'abcd',
  },
};

interface MapMarker {
  position: LatLng;
  popup?: string;
  icon?: L.Icon;
  draggable?: boolean;
  onDragEnd?: (position: LatLng) => void;
}

interface PolylineData {
  positions: LatLng[];
  color?: string;
  weight?: number;
  opacity?: number;
  dashArray?: string;
}

interface OSMMapProps {
  center: LatLng;
  zoom?: number;
  markers?: MapMarker[];
  polylines?: PolylineData[];
  height?: string;
  className?: string;
  tileProvider?: keyof typeof TILE_PROVIDERS;
  onClick?: (e: L.LeafletMouseEvent) => void;
  onMapReady?: (map: L.Map) => void;
  showZoomControl?: boolean;
  showAttribution?: boolean;
  interactive?: boolean;
  fitBounds?: LatLng[];
  maxBounds?: LatLng[];
}

const FullscreenMapContext = React.createContext<{
  isFullscreen: boolean;
  toggleFullscreen: () => void;
} | null>(null);

export const FullscreenMapProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const toggleFullscreen = () => setIsFullscreen(!isFullscreen);
  return (
    <FullscreenMapContext.Provider value={{ isFullscreen, toggleFullscreen }}>
      {children}
    </FullscreenMapContext.Provider>
  );
};

const useFullscreenMap = () => {
  const context = React.useContext(FullscreenMapContext);
  if (!context) throw new Error('useFullscreenMap must be used within FullscreenMapProvider');
  return context;
};

const MapEventsHandler: React.FC<{
  onClick?: (e: L.LeafletMouseEvent) => void;
  onMapReady?: (map: L.Map) => void;
}> = ({ onClick, onMapReady }) => {
  useMapEvents({
    click: onClick,
    load: (e) => onMapReady?.(e.target),
  });
  return null;
};

export const OSMMap: React.FC<OSMMapProps> = ({
  center,
  zoom = 15,
  markers = [],
  polylines = [],
  height = '400px',
  className = '',
  tileProvider = 'osm',
  onClick,
  onMapReady,
  showZoomControl = true,
  showAttribution = true,
  interactive = true,
  fitBounds,
  maxBounds,
}) => {
  const providerConfig = TILE_PROVIDERS[tileProvider];
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);

  const handleMapReady = (map: L.Map) => {
    setMapInstance(map);
    onMapReady?.(map);
    if (fitBounds && fitBounds.length > 0) {
      map.fitBounds(fitBounds, { padding: [20, 20] });
    }
    if (maxBounds && maxBounds.length === 2) {
      map.setMaxBounds(maxBounds);
    }
  };

  useEffect(() => {
    if (mapInstance) mapInstance.setView(center, mapInstance.getZoom());
  }, [center, mapInstance]);

  const { isFullscreen, toggleFullscreen } = useFullscreenMap();
  const effectiveHeight = isFullscreen ? '100vh' : height;
  const effectiveClassName = clsx(
    'relative rounded-xl overflow-hidden border border-gray-200',
    isFullscreen ? 'fixed inset-0 z-50 rounded-none' : '',
    className
  );

  return (
    <div className={effectiveClassName} style={{ height: effectiveHeight }}>
      {isFullscreen && (
        <button onClick={toggleFullscreen} className="absolute top-2 right-2 z-10 p-2 bg-white rounded-lg shadow-lg hover:bg-gray-50" aria-label="Exit fullscreen">
          <X className="w-5 h-5" />
        </button>
      )}
      {!isFullscreen && (
        <button onClick={toggleFullscreen} className="absolute top-2 right-2 z-10 p-2 bg-white rounded-lg shadow-lg hover:bg-gray-50" aria-label="Enter fullscreen">
          <Maximize className="w-5 h-5" />
        </button>
      )}

      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={interactive}
        zoomControl={showZoomControl}
        attributionControl={showAttribution}
        className="w-full h-full leaflet-container"
        maxBounds={maxBounds}
      >
        <TileLayer
          url={providerConfig.url}
          attribution={providerConfig.attribution}
          maxZoom={providerConfig.maxZoom}
          subdomains={providerConfig.subdomains}
        />

        <MapEventsHandler onClick={onClick} onMapReady={handleMapReady} />

        {markers.map((marker, index) => (
          <Marker
            key={marker.popup ? `marker-${marker.popup}` : `marker-${index}`}
            position={marker.position}
            draggable={marker.draggable || false}
            icon={marker.icon}
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng();
                marker.onDragEnd?.([pos.lat, pos.lng]);
              },
            }}
          >
            {marker.popup && <Popup>{marker.popup}</Popup>}
          </Marker>
        ))}

        {polylines.map((polyline, index) => (
          <Polyline
            key={`polyline-${index}`}
            positions={polyline.positions}
            color={polyline.color || '#3B82F6'}
            weight={polyline.weight || 4}
            opacity={polyline.opacity || 0.8}
            dashArray={polyline.dashArray}
            lineCap="round"
            lineJoin="round"
          />
        ))}
      </MapContainer>
    </div>
  );
};

export const useMap = () => {
  const map = useMapEvents({});
  return map;
};

export const createCustomIcon = (
  iconUrl: string,
  size: [number, number] = [32, 32],
  anchor: [number, number] = [16, 32]
): L.Icon => {
  return L.icon({
    iconUrl,
    iconSize: size,
    iconAnchor: anchor,
    popupAnchor: [0, -anchor[1]],
  });
};

export const MAP_ICONS = {
  driver: createCustomIcon('https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/car-15.svg', [30, 30], [15, 15]),
  passenger: createCustomIcon('https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/person-15.svg', [30, 30], [15, 15]),
  pickup: createCustomIcon('https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/marker-15.svg', [30, 40], [15, 40]),
  dropoff: createCustomIcon('https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/marker-15.svg', [30, 40], [15, 40]),
  vehicle: createCustomIcon('https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/bus-15.svg', [30, 30], [15, 15]),
};

export const PHILIPPINES_BOUNDS: LatLng[] = [
  [4.6437, 116.9313], // Southwest
  [21.5768, 126.6031], // Northeast
];

export const DEFAULT_CENTER: LatLng = [14.5995, 120.9842]; // Manila
export const DEFAULT_ZOOM = 13;
```

## Self-Hosted OSRM Setup (Production)

For production, you should self-host OSRM to avoid rate limits on the public demo server:

### Docker Setup

```yaml
# docker-compose.yml (add to existing)

services:
  osrm:
    image: osrm/osrm-backend:v5.27.0
    volumes:
      - ./osrm-data:/data
    ports:
      - "5000:5000"
    command: >
      sh -c "
        osrm-extract -p /opt/car.lua /data/philippines-latest.osm.pbf &&
        osrm-partition /data/philippines-latest.osrm &&
        osrm-customize /data/philippines-latest.osrm &&
        osrm-routed --algorithm mld /data/philippines-latest.osrm
      "
```

### Download Philippines Data

```bash
# Download OSM extract for Philippines
wget -O philippines-latest.osm.pbf https://download.geofabrik.de/asia/philippines-latest.osm.pbf

# Or use a smaller Metro Manila extract for testing
wget -O manila.osm.pbf https://download.geofabrik.de/asia/philippines/ncr-latest.osm.pbf
```

### Update Backend Config

```python
# backend/core/osm_services.py - Update OSRM_BASE
import os

OSRM_BASE = os.getenv('OSRM_BASE_URL', 'http://localhost:5000')
```

## Testing

```bash
# Test geocoding
curl "http://localhost:8000/api/v1/maps/geocode/?address=SM+Mall+of+Asia+Manila"

# Test autocomplete
curl "http://localhost:8000/api/v1/maps/autocomplete/?input=Quezon+City"

# Test routing
curl -X POST http://localhost:8000/api/v1/maps/calculate-route/ \
  -H "Content-Type: application/json" \
  -d '{"origin": [14.5995, 120.9842], "destination": [14.5547, 121.0244]}'

# Test distance matrix
curl -X POST http://localhost:8000/api/v1/maps/distance-matrix/ \
  -H "Content-Type: application/json" \
  -d '{"origins": [[14.5995, 120.9842]], "destinations": [[14.5547, 121.0244], [14.5826, 121.0586]]}'
```

## Google Maps Scale-Up Path

When the project requires Google Maps enterprise features (Street View, advanced traffic, Places API with business details, etc.):

1. **Add Google Maps Service** (`backend/core/services/googlemaps_service.py`) - already documented in `distance_calculator.md`
2. **Implement Interface Switching** - Use factory pattern to swap providers
3. **Update Environment Config** - Add `GOOGLE_MAPS_API_KEY`
4. **Keep OSM as Fallback** - For cost optimization and offline scenarios

```python
# Example factory pattern
from core.osm_services import OSMService
from core.services.googlemaps_service import GoogleMapsService

def get_geocoding_service():
    if os.getenv('GOOGLE_MAPS_API_KEY'):
        return GoogleMapsService(os.getenv('GOOGLE_MAPS_API_KEY'))
    return OSMService()
```

## References

- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)
- [OSRM Documentation](http://project-osrm.org/docs/v5.27.0/api/)
- [Leaflet Documentation](https://leafletjs.com/reference.html)
- [React Leaflet](https://react-leaflet.js.org/)
- [Philippines OSM Extract](https://download.geofabrik.de/asia/philippines.html)