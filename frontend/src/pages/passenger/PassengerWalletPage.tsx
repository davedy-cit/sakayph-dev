// Passenger Wallet Page - Feature #6 Step 6.8
// Main wallet page for passengers with balance display, top-up, payment history, and receipts

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { paymentApi } from '../../services/paymentApi';
import type { Wallet, Payment, PaymentMethod, PaymentType, Receipt } from '../../types';
import { WalletCard } from '../../components/common/WalletCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const PassengerWalletPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [topupMethod, setTopupMethod] = useState<PaymentMethod>('gcash');
  const [topupError, setTopupError] = useState<string | null>(null);
  const [showTopupModal, setShowTopupModal] = useState(false);

  const paymentMethodOptions = [
    { value: 'gcash', label: 'GCash' },
    { value: 'maya', label: 'Maya' },
    { value: 'card', label: 'Credit/Debit Card' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
  ];

  const fetchWallet = useCallback(async () => {
    try {
      const data = await paymentApi.getWalletBalance();
      setWallet(data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load wallet balance.' });
    }
  }, [showToast]);

  const fetchPayments = useCallback(async () => {
    try {
      const data = await paymentApi.listPayments();
      setPayments(data.results || data);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load payment history.' });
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
        fetchPayments(),
        fetchReceipts(),
      ]);
      if (mounted) setLoading(false);
    }
    loadData();
    return () => { mounted = false; };
  }, [fetchWallet, fetchPayments, fetchReceipts]);

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topupAmount || parseFloat(topupAmount) <= 0) {
      setTopupError('Please enter a valid amount.');
      return;
    }
    setTopupLoading(true);
    setTopupError(null);
    try {
      await paymentApi.topupWallet({
        amount: topupAmount,
        payment_method: topupMethod,
      });
      setTopupAmount('');
      setShowTopupModal(false);
      await fetchWallet();
      await fetchReceipts();
      showToast({ type: 'success', title: 'Wallet topped up successfully.' });
    } catch (error: any) {
      setTopupError(error.response?.data?.error?.message || 'Failed to top up wallet.');
      showToast({ type: 'error', title: error.response?.data?.error?.message || 'Failed to top up wallet.' });
    } finally {
      setTopupLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-4 border-sakay-green border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-600">Loading wallet...</p>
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
          <Button variant="ghost" size="sm" onClick={() => navigate('/passenger/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Passenger Wallet</h1>
            <p className="text-gray-600 mt-1">
              Manage your wallet balance, top up funds, and view payment receipts.
            </p>
          </div>
        </div>
        <Button
          onClick={() => setShowTopupModal(true)}
          variant="primary"
          fullWidth={false}
        >
          Top Up Wallet
        </Button>
      </div>

      {/* Wallet Balance Card */}
      {wallet && (
        <WalletCard wallet={wallet} onTopUp={() => setShowTopupModal(true)} />
      )}

      {/* Top Up Modal */}
      <div
        className={`fixed inset-0 z-50 ${showTopupModal ? 'flex items-center justify-center' : 'hidden'}`}
      >
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowTopupModal(false)} />
        <Card className="w-full max-w-md p-6 bg-white relative z-10">
          <CardHeader title="Top Up Wallet" subtitle="Add funds to your passenger wallet" />
          <form onSubmit={handleTopUp} className="space-y-4">
            <CardContent>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Amount (₱)</label>
                <Input
                  type="number"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="e.g., 500.00"
                  min="0"
                  step="0.01"
                  disabled={topupLoading}
                  error={topupError}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Payment Method</label>
                <Select
                  value={topupMethod}
                  onChange={(e) => setTopupMethod(e.target.value as PaymentMethod)}
                  options={paymentMethodOptions}
                  disabled={topupLoading}
                />
              </div>
              {topupError && (
                <div className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                  {topupError}
                </div>
              )}
            </CardContent>
            <CardFooter>
              <Button
                onClick={() => setShowTopupModal(false)}
                variant="outline"
                disabled={topupLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={topupLoading || !topupAmount || parseFloat(topupAmount) <= 0}
                className="w-full"
              >
                {topupLoading ? 'Processing...' : 'Top Up'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>

      {/* Payment History */}
      <Card>
        <CardHeader
          title="Payment History"
          subtitle={`${payments.length} recent transaction${payments.length !== 1 ? 's' : ''}`}
        />
        <CardContent>
          {payments.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No payment history yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Date</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Type</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Method</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500 text-right">Amount</th>
                    <th className="py-3 px-4 text-sm font-medium text-gray-500">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm text-gray-700">
                        {new Date(payment.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-700 capitalize">
                        {payment.payment_type.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-700 capitalize">
                        {payment.payment_method}
                      </td>
                      <td className="py-3 px-4 text-sm font-medium text-gray-900 text-right">
                        ₱{parseFloat(payment.amount).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-4 text-sm">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            payment.status === 'completed'
                              ? 'bg-green-100 text-green-700'
                              : payment.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-yellow-100 text-yellow-700'
                          }`}
                        >
                          {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                        </span>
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

export default PassengerWalletPage;
