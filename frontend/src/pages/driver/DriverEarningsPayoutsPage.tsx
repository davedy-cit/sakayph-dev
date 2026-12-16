// Driver Earnings & Payouts Page - Feature #6 Step 6.8
// Main earnings & payouts page for drivers with balance display, payout request, payout history, and receipts

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { paymentApi } from '../../services/paymentApi';
import type { Wallet, Payout, Receipt, PayoutStatus } from '../../types';
import { WalletCard } from '../../components/common/WalletCard';
import { Button } from '../../components/ui/Button';
import { AccreditationCTA } from '../../components/driver/AccreditationCTA';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const DriverEarningsPayoutsPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [payoutLoading, setPayoutLoading] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('gcash');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutName, setPayoutName] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [showPayoutModal, setShowPayoutModal] = useState(false);

  const payoutMethodOptions = [
    { value: 'gcash', label: 'GCash' },
    { value: 'maya', label: 'Maya' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
  ];

  const fetchWallet = useCallback(async () => {
    try {
      const data = await paymentApi.getWalletBalance();
      setWallet(data);
    } catch (error: any) {
      // Wallet may not exist yet — show zero balance instead of erroring
      if (error.response?.status === 404) {
        setWallet(null);
      } else {
        showToast({ type: 'error', title: 'Failed to load wallet balance.' });
      }
    }
  }, [showToast]);

  const fetchPayouts = useCallback(async () => {
    try {
      const data = await paymentApi.listPayouts();
      setPayouts(data.results || data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load payout history.' });
    }
  }, [showToast]);

  const fetchReceipts = useCallback(async () => {
    try {
      const data = await paymentApi.listReceipts();
      setReceipts(data.results || data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load receipts.' });
    }
  }, [showToast]);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      await Promise.allSettled([
        fetchWallet(),
        fetchPayouts(),
        fetchReceipts(),
      ]);
      if (mounted) setLoading(false);
    }
    loadData();
    return () => { mounted = false; };
  }, [fetchWallet, fetchPayouts, fetchReceipts]);

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutAmount || parseFloat(payoutAmount) <= 0) {
      setPayoutError('Please enter a valid amount.');
      return;
    }
    if (!payoutAccount || !payoutName || !periodStart || !periodEnd) {
      setPayoutError('Please fill in all required fields.');
      return;
    }
    setPayoutLoading(true);
    setPayoutError(null);
    try {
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
      setShowPayoutModal(false);
      await fetchWallet();
      await fetchPayouts();
      await fetchReceipts();
      showToast({ type: 'success', title: 'Payout requested successfully.' });
    } catch (error: any) {
      setPayoutError(error.response?.data?.error?.message || 'Failed to request payout.');
      showToast({ type: 'error', title: error.response?.data?.error?.message || 'Failed to request payout.' });
    } finally {
      setPayoutLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-4 border-sakay-green border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-600">Loading earnings...</p>
          </div>
        </div>
      </div>
    );
  }

  const balance = wallet ? parseFloat(wallet.balance) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Earnings & Payouts</h1>
            <p className="text-gray-600 mt-1">
              Manage your earnings, request payouts, and view payment receipts.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => navigate('/driver/payouts/coming-soon')}
            variant="primary"
            fullWidth={false}
          >
            Request Payout
          </Button>
          <AccreditationCTA />
        </div>
      </div>

      {/* Wallet Balance Card */}
      {wallet && (
        <WalletCard wallet={wallet} onPayoutRequest={() => navigate('/driver/payouts/coming-soon')} />
      )}

      {/* Request Payout Modal */}
      <div
        className={`fixed inset-0 z-50 ${showPayoutModal ? 'flex items-center justify-center' : 'hidden'}`}
      >
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowPayoutModal(false)} />
        <Card className="w-full max-w-md p-6 bg-white relative z-10">
          <CardHeader title="Request Payout" subtitle="Transfer earnings to your payout account" />
          <CardContent>
            <form onSubmit={handleRequestPayout} className="space-y-4">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Amount (₱)</label>
                <Input
                  type="number"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="e.g., 5000.00"
                  min="0"
                  step="0.01"
                  disabled={payoutLoading}
                  error={payoutError}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Payout Method</label>
                <Select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  options={payoutMethodOptions}
                  disabled={payoutLoading}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Payout Account</label>
                <Input
                  value={payoutAccount}
                  onChange={(e) => setPayoutAccount(e.target.value)}
                  placeholder="e.g., +639171234568"
                  disabled={payoutLoading}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Account Name</label>
                <Input
                  value={payoutName}
                  onChange={(e) => setPayoutName(e.target.value)}
                  placeholder="e.g., Juan Dela Cruz"
                  disabled={payoutLoading}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">Period Start</label>
                  <Input
                    type="date"
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                    disabled={payoutLoading}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-gray-700">Period End</label>
                  <Input
                    type="date"
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    disabled={payoutLoading}
                  />
                </div>
              </div>
              {payoutError && (
                <div className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                  {payoutError}
                </div>
              )}
            </form>
          </CardContent>
          <CardFooter>
            <Button
              onClick={() => setShowPayoutModal(false)}
              variant="outline"
              disabled={payoutLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={payoutLoading || !payoutAmount || parseFloat(payoutAmount) <= 0}
              className="w-full"
            >
              {payoutLoading ? 'Processing...' : 'Request Payout'}
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* Payout History */}
      <Card>
        <CardHeader
          title="Payout History"
          subtitle={`${payouts.length} payout request${payouts.length !== 1 ? 's' : ''}`}
        />
        <CardContent>
          {payouts.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No payout history yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Date</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Amount</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Method</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Status</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Period</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((payout) => (
                    <tr key={payout.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm text-gray-700">
                        {new Date(payout.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-gray-900">
                        ₱{parseFloat(payout.amount).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-700 capitalize">
                        {payout.payout_method}
                      </td>
                      <td className="py-3 px-4 text-sm">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            payout.status === 'completed'
                              ? 'bg-green-100 text-green-700'
                              : payout.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : payout.status === 'processing'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-yellow-100 text-yellow-700'
                          }`}
                        >
                          {(payout.status as PayoutStatus).charAt(0).toUpperCase() + payout.status.slice(1)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-700">
                        {new Date(payout.period_start).toLocaleDateString()} -{' '}
                        {new Date(payout.period_end).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Receipts */}
      <Card>
        <CardHeader
          title="Receipts"
          subtitle={`${receipts.length} receipt${receipts.length !== 1 ? 's' : ''} available`}
        />
        <CardContent>
          {receipts.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No receipts yet.
            </div>
          ) : (
            <div className="space-y-3">
              {receipts.map((receipt) => (
                <div key={receipt.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{receipt.receipt_number}</p>
                    <p className="text-xs text-gray-500 capitalize">
                      {receipt.receipt_type.replace('_', ' ')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-900">
                      ₱{parseFloat(receipt.payment_amount || '0').toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                    <p className="text-xs text-gray-500">
                      {new Date(receipt.issued_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default DriverEarningsPayoutsPage;
