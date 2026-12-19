// ReceiptCard Component - Feature #6 Step 6.10
// Displays a single receipt with details and download option

import React from 'react';
import type { Receipt } from '../../types';

interface ReceiptCardProps {
  receipt: Receipt;
  onDownload?: () => void;
}

export const ReceiptCard: React.FC<ReceiptCardProps> = ({ receipt, onDownload }) => {
  const amount = parseFloat(receipt.payment_amount || '0');

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Receipt</h2>
          <p className="text-sm text-gray-500">{receipt.receipt_type.replace('_', ' ')}</p>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">
            receipt number
          </span>
          <span className="text-sm font-mono font-bold text-gray-900">
            {receipt.receipt_number}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="p-4 bg-gray-50 rounded-lg">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
            Issued At
          </p>
          <p className="text-sm text-gray-900">
            {new Date(receipt.issued_at).toLocaleString()}
          </p>
        </div>
        <div className="p-4 bg-gray-50 rounded-lg">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
            Amount
          </p>
          <p className="text-lg font-bold text-gray-900">
            ₱{amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-gray-100">
        <span className="text-sm text-gray-500">
          Payment: {receipt.payment_type ? receipt.payment_type.replace('_', ' ') : 'N/A'}
        </span>
        <button
          onClick={onDownload}
          disabled={!onDownload}
          className="flex items-center gap-2 text-sm font-medium text-sakay-green hover:text-sakay-green-dark underline underline-offset-4"
        >
          Download Receipt
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
        </button>
      </div>

      {/* Fare breakdown */}
      {(receipt.base_fare_amount || receipt.distance_fare_amount || receipt.booking_fee_amount || receipt.surge_amount) && (
        <div className="mt-6 pt-4 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">
            Fare Breakdown
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {receipt.base_fare_amount && parseFloat(receipt.base_fare_amount) > 0 && (
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
                  Base Fare
                </p>
                <p className="text-sm font-bold text-gray-900">
                  ₱{parseFloat(receipt.base_fare_amount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}
            {receipt.distance_fare_amount && parseFloat(receipt.distance_fare_amount) > 0 && (
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
                  Distance Fare
                </p>
                <p className="text-sm font-bold text-gray-900">
                  ₱{parseFloat(receipt.distance_fare_amount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}
            {receipt.booking_fee_amount && parseFloat(receipt.booking_fee_amount) > 0 && (
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
                  Booking Fee
                </p>
                <p className="text-sm font-bold text-gray-900">
                  ₱{parseFloat(receipt.booking_fee_amount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}
            {receipt.surge_amount && parseFloat(receipt.surge_amount) > 0 && (
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-100">
                <p className="text-xs font-medium text-amber-600 uppercase tracking-wider mb-1">
                  Surge Amount
                </p>
                <p className="text-sm font-bold text-amber-800">
                  ₱{parseFloat(receipt.surge_amount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}
          </div>
          <div className="mt-3 pt-3 border-t border-gray-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-900">Total</span>
            <span className="text-sm font-bold text-gray-900">
              ₱{amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

ReceiptCard.displayName = 'ReceiptCard';
