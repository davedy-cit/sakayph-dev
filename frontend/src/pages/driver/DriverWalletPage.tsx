// Driver Wallet Page - Feature #6 Step 6.8
// Simple wallet page for drivers showing balance and top-up option

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { paymentApi } from '../../services/paymentApi';
import type { Wallet } from '../../types';
import { Button } from '../../components/ui/Button';
import { AccreditationCTA } from '../../components/driver/AccreditationCTA';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const DriverWalletPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [topupMethod, setTopupMethod] = useState('gcash');
  const [topupError, setTopupError] = useState<string | null>(null);
  const [showTopupModal, setShowTopupModal] = useState(false);

  const topupMethodOptions = [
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

  useEffect(() => {
    let mounted = true;
    if (mounted) {
      fetchWallet().finally(() => setLoading(false));
    }
    return () => { mounted = false; };
  }, [fetchWallet]);

  const handleTopup = async (e: React.FormEvent) => {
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
      showToast({ type: 'success', title: 'Wallet topped up successfully.' });
    } catch (error: any) {
      setTopupError(error.response?.data?.error || 'Failed to top up wallet.');
    } finally {
      setTopupLoading(false);
    }
  };

  const balance = wallet ? parseFloat(wallet.balance) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Driver Wallet</h1>
            <p className="text-gray-600 mt-1">
              Your wallet balance and top-up options.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setShowTopupModal(true)} variant="primary" fullWidth={false}>
            Top Up Wallet
          </Button>
          <AccreditationCTA />
        </div>
      </div>

      {/* Wallet Balance Card */}
      <Card>
        <CardHeader title="Wallet Balance" subtitle={wallet ? wallet.currency : 'PHP'} />
        <CardContent>
          <div className="flex flex-col items-center justify-center py-12">
            <div className="text-6xl font-bold text-gray-900 mb-2">
              ₱{balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {!wallet ? (
              <p className="text-gray-500 text-sm">No wallet found. Top up to get started.</p>
            ) : (
              <div className="flex items-center gap-4 text-gray-500 text-sm mt-4">
                <span>Last transaction: {wallet.last_transaction_at ? new Date(wallet.last_transaction_at).toLocaleDateString() : 'None'}</span>
              </div>
            )}
            {!wallet && (
              <Button variant="outline" size="sm" mt-4 onClick={() => setShowTopupModal(true)}>
                Top Up Now
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Top Up Modal */}
      <div
        className={`fixed inset-0 z-50 ${showTopupModal ? 'flex items-center justify-center' : 'hidden'}`}
      >
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowTopupModal(false)} />
        <Card className="w-full max-w-md p-6 bg-white relative z-10">
          <CardHeader title="Top Up Wallet" subtitle="Add funds to your wallet balance" />
          <CardContent>
            <form onSubmit={handleTopup} className="space-y-4">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Amount (₱)</label>
                <Input
                  type="number"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="e.g., 1000.00"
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
                  onChange={(e) => setTopupMethod(e.target.value)}
                  options={topupMethodOptions}
                  disabled={topupLoading}
                />
              </div>
              {topupError && (
                <div className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                  {topupError}
                </div>
              )}
            </form>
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
        </Card>
      </div>
    </div>
  );
};

export default DriverWalletPage;
