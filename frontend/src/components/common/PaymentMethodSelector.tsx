// PaymentMethodSelector Component - Feature #6 Step 6.9
// Allows user to select a payment method for ride fare payment

import React from 'react';
import type { PaymentMethod } from '../../types';

interface PaymentMethodOption {
  value: PaymentMethod;
  label: string;
  icon: React.ReactNode;
}

interface PaymentMethodSelectorProps {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  className?: string;
}

const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
  { value: 'wallet', label: 'Wallet Balance', icon: <span className="w-5 h-5">💰</span> },
  { value: 'gcash', label: 'GCash', icon: <span className="w-5 h-5">₱</span> },
  { value: 'maya', label: 'Maya', icon: <span className="w-5 h-5">₱</span> },
  { value: 'card', label: 'Credit/Debit Card', icon: <span className="w-5 h-5">💳</span> },
  { value: 'cash', label: 'Cash', icon: <span className="w-5 h-5">💵</span> },
];

export const PaymentMethodSelector: React.FC<PaymentMethodSelectorProps> = ({
  value,
  onChange,
  className = '',
}) => {
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {PAYMENT_METHOD_OPTIONS.map((option) => {
          const isSelected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(option.value);
              }}
              className={`flex flex-col items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all ${
                isSelected
                  ? 'border-sakay-green bg-green-50 text-sakay-green'
                  : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              <span className="text-xl">{option.icon}</span>
              <span className="text-sm font-medium capitalize">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

PaymentMethodSelector.displayName = 'PaymentMethodSelector';
