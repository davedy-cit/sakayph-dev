// Driver Earnings & Payout Page - Feature #6 Step 6.8
// Shows driver's total earnings and allows requesting a payout

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Banknote } from 'lucide-react';
import { paymentApi } from '../../services/paymentApi';
import { driverReportsApi } from '../../services/analyticsApi';
import type { Payout } from '../../types';
import { Button } from '../../components/ui/Button';
import { AccreditationCTA } from '../../components/driver/AccreditationCTA';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

const payoutMethodOptions = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'gcash', label: 'GCash' },
  { value: 'maya', label: 'Maya' },
];

export const DriverWalletPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  // State
  const [netEarnings, setNetEarnings] = useState<string>('0.00');
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [earningsHistory, setEarningsHistory] = useState<{ date: string; net_earnings: string; total_trips: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestLoading, setRequestLoading] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('bank_transfer');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutName, setPayoutName] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);

  // --- Data Fetching ---

  const fetchEarnings = useCallback(async () => {
    try {
      const data = await driverReportsApi.getEarningsSummary();
      setNetEarnings(data.net_earnings);
    } catch (error) {
      setNetEarnings('0.00');
    }
  }, []);

  const fetchPayouts = useCallback(async () => {
    try {
      const data = await paymentApi.listPayouts();
      setPayouts(data.results || data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load payout history.' });
    }
  }, [showToast]);

  const fetchEarningsHistory = useCallback(async () => {
    try {
      const data = await driverReportsApi.getEarningsHistory();
      setEarningsHistory(data.slice(0, 5).map((e) => ({
        date: e.date,
        net_earnings: e.net_earnings,
        total_trips: e.total_trips,
      })));
    } catch (error) {
      // Silently ignore — earnings history may not be available yet
    }
  }, []);

  const loadAllData = useCallback(async () => {
    await Promise.allSettled([fetchEarnings(), fetchPayouts(), fetchEarningsHistory()]);
  }, [fetchEarnings, fetchPayouts, fetchEarningsHistory]);

  useEffect(() => {
    loadAllData()
      .then(() => setLoading(false))
      .catch(() => setLoading(false));
  }, [loadAllData]);

  // --- Actions ---

  const formatCurrency = (value: string | number) => {
    return parseFloat(value as string).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);

    if (!payoutAmount || parseFloat(payoutAmount) <= 0) {
      setRequestError('Please enter a valid amount.');
      return;
    }

    const amount = parseFloat(payoutAmount);
    if (amount > parseFloat(netEarnings)) {
      setRequestError('Payout amount exceeds your available earnings.');
      return;
    }

    setRequestLoading(true);
    try {
      const now = new Date();
      const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const periodEnd = now.toISOString();

      await paymentApi.requestPayout({
        amount: payoutAmount,
        payout_method: payoutMethod,
        payout_account: payoutAccount,
        payout_name: payoutName,
        period_start: periodStart,
        period_end: periodEnd,
      });

      setPayoutAmount('');
      setPayoutAccount('');
      setPayoutName('');
      setRequestError(null);
      showToast({ type: 'success', title: 'Payout requested successfully.' });
      await loadAllData();
    } catch (error: any) {
      setRequestError(error.response?.data?.error || 'Failed to request payout.');
    } finally {
      setRequestLoading(false);
    }
  };

  const balance = parseFloat(netEarnings);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Earnings and Payout</h1>
            <p className="text-gray-600 mt-1">
              View your current total earnings and request a payout.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <AccreditationCTA />
        </div>
      </div>

      {/* Total Earnings Card */}
      <Card>
        <CardHeader
          title="Total Earnings"
          subtitle="Current earnings available for payout"
        />
        <CardContent>
          <div className="flex flex-col items-center justify-center py-12">
            <div className="text-6xl font-bold text-gray-900 mb-2">
              ₱{formatCurrency(balance)}
            </div>
            <div className="flex items-center gap-2 text-gray-500 text-sm">
              <Banknote className="w-4 h-4" />
              <span>Available to pay out</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Request Payout Card */}
      <Card>
        <CardHeader
          title="Request Payout"
          subtitle="Transfer your earnings to your bank account or e-wallet"
        />
        <CardContent>
          <form onSubmit={handleRequestPayout} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Payout Amount (₱)</label>
                <Input
                  type="number"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="e.g., 500.00"
                  min="0"
                  step="0.01"
                  disabled={requestLoading}
                  error={requestError}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Payout Method</label>
                <Select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  options={payoutMethodOptions}
                  disabled={requestLoading}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Account Number</label>
              <Input
                type="text"
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(e.target.value)}
                placeholder="e.g., 1234567890"
                disabled={requestLoading}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Account Name</label>
              <Input
                type="text"
                value={payoutName}
                onChange={(e) => setPayoutName(e.target.value)}
                placeholder="e.g., Juan Dela Cruz"
                disabled={requestLoading}
              />
            </div>
            {requestError && (
              <div className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                {requestError}
              </div>
            )}
            <Button
              type="submit"
              disabled={requestLoading || !payoutAmount || parseFloat(payoutAmount) <= 0}
              className="w-full"
            >
              {requestLoading ? 'Processing...' : 'Request Payout'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Recent Earnings */}
      <Card>
        <CardHeader
          title="Recent Earnings"
          subtitle={earningsHistory.length > 0 ? `Latest ${Math.min(earningsHistory.length, 5)} day(s)` : 'No earnings yet'}
        />
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-gray-500">
              Loading earnings...
            </div>
          ) : earningsHistory.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No earnings yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Date</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500 text-right">Net Earnings</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Trips</th>
                  </tr>
                </thead>
                <tbody>
                  {earningsHistory.map((earning) => (
                    <tr key={earning.date} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm text-gray-700">
                        {new Date(earning.date).toLocaleDateString('en-PH', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-gray-900 text-right">
                        ₱{formatCurrency(earning.net_earnings)}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-700">
                        {earning.total_trips}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

function BadgeInline({ variant, size, children }: { variant: 'success' | 'danger' | 'warning'; size: 'sm'; children: React.ReactNode }) {
  const base = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium';
  const variants: Record<string, string> = {
    success: 'bg-green-100 text-green-700',
    danger: 'bg-red-100 text-red-700',
    warning: 'bg-yellow-100 text-yellow-700',
  };
  return <span className={`${base} ${variants[variant]}`}>{children}</span>;
}

export default DriverWalletPage;
