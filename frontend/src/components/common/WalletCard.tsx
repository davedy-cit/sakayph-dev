// WalletCard Component - Feature #6 Step 6.8
// Displays wallet balance and quick actions

import React from 'react';
import type { Wallet } from '../../types';

interface WalletCardProps {
  wallet: Wallet;
  onTopUp?: () => void;
  onPayoutRequest?: () => void;
}

export const WalletCard: React.FC<WalletCardProps> = ({
  wallet,
  onTopUp,
  onPayoutRequest,
}) => {
  const balance = parseFloat(wallet.balance);
  const isDriver = wallet.wallet_type === 'driver';

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            {isDriver ? 'Driver Earnings' : 'Passenger Wallet'}
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {wallet.wallet_type} wallet • {wallet.currency}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
            Available Balance
          </p>
          <p className="text-3xl font-bold text-gray-900">
            ₱{balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100 mb-6">
        <div>
          <p className="text-sm font-medium text-gray-700">Wallet Status</p>
          <p className={`text-sm ${wallet.is_active ? 'text-green-600' : 'text-red-600'} font-medium capitalize`}>
            {wallet.is_active ? 'active' : 'inactive'}
          </p>
        </div>
        {wallet.last_transaction_at && (
          <div className="text-right">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Last Transaction</p>
            <p className="text-sm text-gray-700">{new Date(wallet.last_transaction_at).toLocaleDateString()}</p>
          </div>
        )}
      </div>

      <div className="flex gap-3">
        {isDriver && onPayoutRequest && (
          <button
            onClick={onPayoutRequest}
            className="flex-1 px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
          >
            Request Payout
          </button>
        )}
        {!isDriver && onTopUp && (
          <button
            onClick={onTopUp}
            className="flex-1 px-4 py-2.5 rounded-lg bg-sakay-green text-white font-medium hover:bg-sakay-green-dark transition-colors"
          >
            Top Up Wallet
          </button>
        )}
      </div>
    </div>
  );
};

WalletCard.displayName = 'WalletCard';
