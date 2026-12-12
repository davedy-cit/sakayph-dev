// Ride Mode Selection Component
// Step 3.12: Ride Mode Selection Component
//
// Displays available ride modes (tricycle, jeepney, UV Express, etc.)
// with selection state. Follows Sakay.ph design system.

import React, { useState, useCallback } from 'react';
import { Car, Bus, Truck, Motorbike, User } from 'lucide-react';
import type { RideMode } from '../../types';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';

interface RideModeSelectorProps {
  modes: RideMode[];
  selectedMode: RideMode | null;
  onModeSelect: (mode: RideMode) => void;
  className?: string;
}

const modeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  tricycle: Motorbike,
  jeepney: Bus,
  uv_express: Bus,
  habal_habal: Motorbike,
  etrike: Motorbike,
  car: Car,
};

const modeColors: Record<string, string> = {
  tricycle: 'bg-orange-500',
  jeepney: 'bg-green-500',
  uv_express: 'bg-blue-500',
  habal_habal: 'bg-purple-500',
  etrike: 'bg-emerald-500',
  car: 'bg-indigo-500',
};

export const RideModeSelector: React.FC<RideModeSelectorProps> = ({
  modes,
  selectedMode,
  onModeSelect,
  className = '',
}) => {
  const handleSelect = useCallback((mode: RideMode) => {
    onModeSelect(mode);
  }, [onModeSelect]);

  if (!modes || modes.length === 0) {
    return (
      <div className="text-center py-8 ${className}">
        <div className="w-12 h-12 text-gray-300 mx-auto mb-4">
          <Bus className="w-full h-full" />
        </div>
        <p className="text-gray-500 text-sm">No ride modes available</p>
      </div>
    );
  }

  const publicModes = modes.filter((m) => m.category === 'public');
  const privateModes = modes.filter((m) => m.category === 'private');

  const renderModeGroup = (title: string, modesList: RideMode[], icon: React.ComponentType<{ className?: string }>) => {
    if (modesList.length === 0) return null;
    return (
      <div key={title} className="space-y-2">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-px h-4 bg-gray-300" />
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{title}</span>
          <div className="w-px h-4 bg-gray-300" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
          {modesList.map((mode) => {
            const Icon = modeIcons[mode.mode_code] || Car;
            const isSelected = selectedMode?.mode_code === mode.mode_code;
            const colorClass = modeColors[mode.mode_code] || 'bg-gray-500';

            return (
              <Card
                key={mode.mode_code}
                hover
                padding="sm"
                className={`cursor-pointer transition-all duration-200 max-w-full ${isSelected ? 'border-2 border-sakay-green bg-sakay-green/5' : 'border-gray-100'}`}
                onClick={() => handleSelect(mode)}
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4 min-w-0">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-xl ${colorClass} flex items-center justify-center flex-shrink-0`}>
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 truncate max-w-full">{mode.mode_name}</h3>
                      <p className="text-xs text-gray-500 truncate max-w-full">
                        {mode.seat_capacity} seat{mode.seat_capacity !== 1 ? 's' : ''} • {mode.is_shared ? 'Shared' : 'Private'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right min-w-0">
                    <span className="block font-bold text-gray-900 truncate max-w-full">₱{parseFloat(mode.base_fare).toFixed(2)}</span>
                    <span className="text-xs text-gray-500 truncate max-w-full">base fare</span>
                    <span className="block text-xs text-gray-500 mt-1 truncate max-w-full">
                      ₱{parseFloat(mode.per_km_rate).toFixed(2)} / km
                    </span>
                    <span className="block text-xs text-gray-500 mt-0.5 truncate max-w-full">
                      ₱{parseFloat(mode.booking_fee).toFixed(2)} booking fee
                    </span>
                  </div>
                </div>
                {isSelected && (
                  <div className="mt-3 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-sakay-green" />
                    <span className="text-xs font-medium text-sakay-green">Selected</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className={`${className} space-y-6`}>
      {renderModeGroup('Public Modes (PUV)', publicModes, User)}
      {renderModeGroup('Private Modes', privateModes, Car)}
    </div>
  );
};

RideModeSelector.displayName = 'RideModeSelector';
