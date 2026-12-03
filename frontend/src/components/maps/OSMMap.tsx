// OpenStreetMap Map Component using React Leaflet
// Free alternative to Google Maps - No API key required

import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { X, Maximize } from 'lucide-react';
import { clsx } from 'clsx';

// Fix default marker icon issue in React Leaflet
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

// Tile provider configurations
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
  position: [number, number];
  popup?: string;
  icon?: L.Icon;
  draggable?: boolean;
  onDragEnd?: (position: [number, number]) => void;
}

interface PolylineData {
  positions: [number, number][];
  color?: string;
  weight?: number;
  opacity?: number;
  dashArray?: string;
}

interface OSMMapProps {
  // Map center [lat, lng]
  center: [number, number];
  // Initial zoom level
  zoom?: number;
  // Markers to display
  markers?: MapMarker[];
  // Polylines (routes)
  polylines?: PolylineData[];
  // Map height
  height?: string;
  // Custom className
  className?: string;
  // Tile provider
  tileProvider?: keyof typeof TILE_PROVIDERS;
  // Event handlers
  onClick?: (e: L.LeafletMouseEvent) => void;
  onMapReady?: (map: L.Map) => void;
  // Controls
  showZoomControl?: boolean;
  showAttribution?: boolean;
  // Interaction
  interactive?: boolean;
  // Bounds to fit
  fitBounds?: [number, number][];
  // Max bounds (restrict panning)
  maxBounds?: [number, number][];
}

// Fullscreen map state
const FullscreenMapContext = React.createContext<{
  isFullscreen: boolean;
  toggleFullscreen: () => void;
} | null>(null);

export const FullscreenMapProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  return (
    <FullscreenMapContext.Provider value={{ isFullscreen, toggleFullscreen }}>
      {children}
    </FullscreenMapContext.Provider>
  );
};

const useFullscreenMap = () => {
  const context = React.useContext(FullscreenMapContext);
  if (!context) {
    return { isFullscreen: false, toggleFullscreen: () => {} };
  }
  return context;
};

// Internal component to handle map events
const MapEventsHandler: React.FC<{
  onClick?: (e: L.LeafletMouseEvent) => void;
  onMapReady?: (map: L.Map) => void;
}> = ({ onClick, onMapReady }) => {
  useMapEvents({
    ...(onClick ? { click: onClick } : {}),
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
  const mapRef = useRef<L.Map | null>(null);
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);

  // Handle map ready
  const handleMapReady = (map: L.Map) => {
    mapRef.current = map;
    setMapInstance(map);
    onMapReady?.(map);

    // Fit bounds if provided
    if (fitBounds && fitBounds.length > 0) {
      map.fitBounds(fitBounds, { padding: [20, 20] });
    }

    // Set max bounds if provided
    if (maxBounds && maxBounds.length === 2) {
      map.setMaxBounds(maxBounds);
    }
  };

  // Update map center when center prop changes
  useEffect(() => {
    if (mapInstance) {
      mapInstance.setView(center, mapInstance.getZoom());
    }
  }, [center, mapInstance]);

  // Update markers when they change
  useEffect(() => {
    if (mapInstance) {
      // Markers are handled by React Leaflet declaratively
    }
  }, [markers, mapInstance]);

  // Handle fullscreen
  const { isFullscreen, toggleFullscreen } = useFullscreenMap();

  const effectiveHeight = isFullscreen ? '100vh' : height;
  const effectiveClassName = clsx(
    'relative rounded-xl overflow-hidden border border-gray-200',
    isFullscreen ? 'fixed inset-0 z-50 rounded-none' : '',
    className
  );

  return (
    <div className={effectiveClassName} style={{ height: effectiveHeight }}>
      {/* Fullscreen Toggle Button */}
      {isFullscreen && (
        <button
          onClick={toggleFullscreen}
          className="absolute top-2 right-2 z-10 p-2 bg-white rounded-lg shadow-lg hover:bg-gray-50 transition-colors"
          aria-label="Exit fullscreen"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {!isFullscreen && (
        <button
          onClick={toggleFullscreen}
          className="absolute top-2 right-2 z-10 p-2 bg-white rounded-lg shadow-lg hover:bg-gray-50 transition-colors"
          aria-label="Enter fullscreen"
        >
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

        {/* Render Markers */}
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

        {/* Render Polylines */}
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

// Simple marker component for reuse
export const MapMarker: React.FC<{
  position: [number, number];
  children?: React.ReactNode;
  icon?: L.Icon;
  onClick?: () => void;
}> = ({ position, children, icon, onClick }) => (
  <Marker position={position} icon={icon} eventHandlers={{ click: onClick }}>
    {children && <Popup>{children}</Popup>}
  </Marker>
);

// Polyline component for routes
export const RoutePolyline: React.FC<{
  positions: [number, number][];
  color?: string;
  weight?: number;
  animated?: boolean;
}> = ({ positions, color = '#3B82F6', weight = 4, animated = false }) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (animated && positions.length > 1) {
      const duration = Math.min(positions.length * 50, 3000);
      const start = Date.now();

      const animate = () => {
        const elapsed = Date.now() - start;
        const progress = Math.min(elapsed / duration, 1);
        setProgress(progress);

        if (progress < 1) {
          requestAnimationFrame(animate);
        }
      };

      animate();
    }
  }, [positions, animated]);

  const visiblePositions = animated
    ? positions.slice(0, Math.max(2, Math.floor(positions.length * progress)))
    : positions;

  if (visiblePositions.length < 2) return null;

  return (
    <Polyline
      positions={visiblePositions}
      color={color}
      weight={weight}
      opacity={0.8}
      lineCap="round"
      lineJoin="round"
    />
  );
};

// Custom hook to use map instance
export const useMap = () => {
  const map = useMapEvents({});
  return map;
};

// Helper to create custom marker icons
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

// Predefined icons
export const MAP_ICONS = {
  driver: createCustomIcon(
    'https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/car-15.svg',
    [30, 30],
    [15, 15]
  ),
  passenger: createCustomIcon(
    'https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/person-15.svg',
    [30, 30],
    [15, 15]
  ),
  pickup: createCustomIcon(
    'https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/marker-15.svg',
    [30, 40],
    [15, 40]
  ),
  dropoff: createCustomIcon(
    'https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/marker-15.svg',
    [30, 40],
    [15, 40]
  ),
  vehicle: createCustomIcon(
    'https://cdn.jsdelivr.net/npm/@mapbox/maki@6.2.0/icons/bus-15.svg',
    [30, 30],
    [15, 15]
  ),
};

// Bounds for Philippines (to restrict map panning)
export const PHILIPPINES_BOUNDS: [number, number][] = [
  [4.6437, 116.9313], // Southwest
  [21.5768, 126.6031], // Northeast
];

// Default center (Manila)
export const DEFAULT_CENTER: [number, number] = [14.5995, 120.9842];
export const DEFAULT_ZOOM = 13;