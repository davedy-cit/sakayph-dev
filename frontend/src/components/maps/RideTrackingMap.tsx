// RideTrackingMap.tsx
// Real-time ride tracking map using Leaflet + WebSocket
//
// Features:
// - Driver marker with bearing indicator
// - Passenger pickup/dropoff markers
// - Route polyline
// - Real-time position updates via WebSocket (ws://localhost:8000/ws/ride/{ride_id}/)

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_ICONS, DEFAULT_CENTER, PHILIPPINES_BOUNDS } from './OSMMap';

export interface RideTrackingMapProps {
  /** WebSocket ride ID for real-time location updates */
  rideId: string;
  /** Initial driver position [lat, lng] */
  driverPosition: [number, number] | null;
  /** Passenger pickup position [lat, lng] */
  passengerPosition: [number, number] | null;
  /** Dropoff position [lat, lng] */
  dropoffPosition: [number, number] | null;
  /** Route polyline coordinates */
  routePolyline: [number, number][] | null;
  /** Map height */
  height?: string;
}

/** Fix default marker icon for Leaflet in Vite */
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

export const RideTrackingMap: React.FC<RideTrackingMapProps> = ({
  rideId,
  driverPosition: initialDriverPosition,
  passengerPosition,
  dropoffPosition,
  routePolyline,
  height = '500px',
}) => {
  const [driverPos, setDriverPos] = useState<[number, number] | null>(initialDriverPosition);
  const [bearing, setBearing] = useState(0);
  const mapRef = useRef<L.Map | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // WebSocket connection for real-time driver location
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const token = localStorage.getItem('access_token');
    const wsUrl = token
      ? `${protocol}//${host}/ws/ride/${rideId}/?token=${token}`
      : `${protocol}//${host}/ws/ride/${rideId}/`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log(`[RideTrackingMap] WebSocket connected: ride ${rideId}`);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'driver_location') {
          const newPos: [number, number] = [data.lat, data.lng];
          setDriverPos(newPos);

          if (driverMarkerRef.current) {
            driverMarkerRef.current.setLatLng(newPos);
            if (data.bearing !== undefined) {
              driverMarkerRef.current.setRotationAngle(data.bearing);
              setBearing(data.bearing);
            }
          }

          if (mapRef.current) {
            mapRef.current.panTo(newPos);
          }
        }

        if (data.type === 'sos_triggered') {
          console.warn(`[RideTrackingMap] SOS alert received: ${data.alert_id}`);
        }
      } catch (err) {
        console.error('[RideTrackingMap] Failed to parse WebSocket message:', err);
      }
    };

    ws.onclose = () => {
      console.log(`[RideTrackingMap] WebSocket disconnected: ride ${rideId}`);
    };

    ws.onerror = (err) => {
      console.error(`[RideTrackingMap] WebSocket error:`, err);
    };

    return () => {
      ws.close();
    };
  }, [rideId]);

  // Initialize driver marker on mount
  useEffect(() => {
    if (driverPos && mapRef.current && !driverMarkerRef.current) {
      const driverIcon = L.icon({
        iconUrl: MAP_ICONS.driver.options.iconUrl,
        iconSize: MAP_ICONS.driver.options.iconSize,
        iconAnchor: MAP_ICONS.driver.options.iconAnchor,
        rotationAngle: bearing,
      });
      driverMarkerRef.current = L.marker(driverPos, { icon: driverIcon });
    }
  }, [driverPos, bearing]);

  // Update driver marker position (bearing stored for future rotated-marker support)
  useEffect(() => {
    if (driverPos && driverMarkerRef.current) {
      driverMarkerRef.current.setLatLng(driverPos);
    }
  }, [driverPos]);

  // Determine map center
  const center = driverPos ?? passengerPosition ?? dropoffPosition ?? DEFAULT_CENTER;

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border border-gray-200 shadow-sm" style={{ height }}>
      <MapContainer
        ref={(el) => {
          mapRef.current = el;
        }}
        center={center}
        zoom={15}
        scrollWheelZoom={false}
        zoomControl={true}
        attributionControl={true}
        className="w-full h-full leaflet-container"
        maxBounds={PHILIPPINES_BOUNDS}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="© OpenStreetMap contributors"
          maxZoom={19}
        />

        {/* Driver marker with bearing */}
        {driverPos && (
          <Marker position={driverPos} icon={MAP_ICONS.driver}>
            <Popup>Driver</Popup>
          </Marker>
        )}

        {/* Passenger pickup marker */}
        {passengerPosition && (
          <Marker position={passengerPosition} icon={MAP_ICONS.pickup}>
            <Popup>Pickup</Popup>
          </Marker>
        )}

        {/* Dropoff marker */}
        {dropoffPosition && (
          <Marker position={dropoffPosition} icon={MAP_ICONS.dropoff}>
            <Popup>Dropoff</Popup>
          </Marker>
        )}

        {/* Route polyline */}
        {routePolyline && routePolyline.length > 1 && (
          <Polyline positions={routePolyline} color="#3B82F6" weight={4} opacity={0.8} />
        )}
      </MapContainer>

      {/* Live indicator */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2 px-3 py-1.5 bg-green-900 text-white rounded-full text-xs font-medium shadow-lg">
        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
        Live tracking
      </div>
    </div>
  );
};

export default RideTrackingMap;
