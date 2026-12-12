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
  /** Current ride status - animation only runs when 'ongoing' */
  rideStatus?: string;
  /** ETA in minutes - determines animation duration */
  etaMinutes?: number;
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
  driverPosition,
  passengerPosition,
  dropoffPosition,
  routePolyline,
  height = '500px',
  rideStatus,
  etaMinutes,
}) => {
  const [vehiclePos, setVehiclePos] = useState<[number, number] | null>(null);
  const [vehicleBearing, setVehicleBearing] = useState(0);
  const mapRef = useRef<L.Map | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const animationStartTimeRef = useRef<number>(0);
  const isAnimatingRef = useRef(false);

  // Helper: linear interpolate between two lat/lng points
  const lerpLatLng = useCallback(
    (from: [number, number], to: [number, number], t: number): [number, number] => [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
    ],
    []
  );

  // Helper: get position at progress (0-1) along polyline or straight line fallback
  const getPositionAtProgress = useCallback(
    (progress: number): [number, number] => {
      if (!passengerPosition || !dropoffPosition) return [0, 0];

      if (!routePolyline || routePolyline.length < 2) {
        return lerpLatLng(passengerPosition, dropoffPosition, progress);
      }

      // Build segments with distances along the polyline
      let totalDistance = 0;
      const segments: Array<{
        from: [number, number];
        to: [number, number];
        dist: number;
      }> = [];

      for (let i = 1; i < routePolyline.length; i++) {
        const from = routePolyline[i - 1];
        const to = routePolyline[i];
        const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
        segments.push({ from, to, dist });
        totalDistance += dist;
      }

      if (totalDistance === 0) return dropoffPosition;

      const targetDistance = totalDistance * progress;
      let accumulated = 0;

      for (const segment of segments) {
        if (accumulated + segment.dist >= targetDistance) {
          const segmentProgress =
            segment.dist === 0 ? 0 : (targetDistance - accumulated) / segment.dist;
          return lerpLatLng(segment.from, segment.to, segmentProgress);
        }
        accumulated += segment.dist;
      }

      return dropoffPosition;
    },
    [routePolyline, passengerPosition, dropoffPosition, lerpLatLng]
  );

  // Helper: calculate bearing (degrees) between two points
  const getBearing = useCallback(
    (from: [number, number], to: [number, number]): number => {
      const dx = to[1] - from[1];
      const dy = to[0] - from[0];
      return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
    },
    []
  );

  // Animation effect: move vehicle from pickup to dropoff based on ETA.
  // Only runs while ride is ongoing and no real-time WebSocket driver position is available.
  useEffect(() => {
    const shouldAnimate =
      rideStatus === 'ongoing' &&
      !!passengerPosition &&
      !!dropoffPosition &&
      !!etaMinutes &&
      etaMinutes > 0 &&
      !driverPosition; // Yield to real-time driver position

    if (shouldAnimate && !isAnimatingRef.current) {
      isAnimatingRef.current = true;
      animationStartTimeRef.current = Date.now();

      const animate = () => {
        if (!isAnimatingRef.current) return;

        const elapsed = Date.now() - animationStartTimeRef.current;
        const duration = etaMinutes * 60 * 1000;
        const progress = Math.min(elapsed / duration, 1);

        const pos = getPositionAtProgress(progress);
        setVehiclePos(pos);

        // Rotate vehicle toward direction of travel
        const nextProgress = Math.min(progress + 0.005, 1);
        const nextPos = getPositionAtProgress(nextProgress);
        if (nextPos[0] !== pos[0] || nextPos[1] !== pos[1]) {
          setVehicleBearing(getBearing(pos, nextPos));
        }

        if (progress < 1) {
          animationFrameRef.current = requestAnimationFrame(animate);
        } else {
          isAnimatingRef.current = false;
          setVehiclePos(null); // Hide vehicle once it reaches dropoff
        }
      };

      animationFrameRef.current = requestAnimationFrame(animate);
    } else if (!shouldAnimate && isAnimatingRef.current) {
      // Stop animation when conditions no longer met
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      isAnimatingRef.current = false;
      setVehiclePos(null);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      isAnimatingRef.current = false;
    };
  }, [
    rideStatus,
    driverPosition,
    passengerPosition,
    dropoffPosition,
    etaMinutes,
    getPositionAtProgress,
    getBearing,
  ]);

  // Initialize driver marker on mount
  useEffect(() => {
    if (driverPosition && mapRef.current && !driverMarkerRef.current) {
      const driverIcon = L.icon({
        iconUrl: MAP_ICONS.driver.options.iconUrl,
        iconSize: MAP_ICONS.driver.options.iconSize,
        iconAnchor: MAP_ICONS.driver.options.iconAnchor,
      });
      driverMarkerRef.current = L.marker(driverPosition, { icon: driverIcon });
    }
  }, [driverPosition]);

  // Update driver marker position
  useEffect(() => {
    if (driverPosition && driverMarkerRef.current) {
      driverMarkerRef.current.setLatLng(driverPosition);
    }
  }, [driverPosition]);

  // Determine map center
  const center = driverPosition ?? passengerPosition ?? dropoffPosition ?? DEFAULT_CENTER;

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

        {/* Driver marker (real-time position from WebSocket via parent) */}
        {driverPosition && (
          <Marker position={driverPosition} icon={MAP_ICONS.driver}>
            <Popup>Driver</Popup>
          </Marker>
        )}

        {/* Animated vehicle icon (ETA-based estimate, shown when no real-time position yet) */}
        {vehiclePos && (
          <Marker position={vehiclePos} icon={MAP_ICONS.vehicle}>
            <Popup>Ride Vehicle</Popup>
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
