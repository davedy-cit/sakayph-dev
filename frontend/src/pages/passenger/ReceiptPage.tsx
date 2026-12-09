// Receipt Page - Feature #6 Step 6.10
// Page for viewing payment receipts with download options

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { paymentApi } from '../../services/paymentApi';
import type { Receipt } from '../../types';
import { ReceiptCard } from '../../components/common/ReceiptCard';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const ReceiptPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReceipts = useCallback(async () => {
    try {
      setLoading(true);
      const data = await paymentApi.listReceipts();
      setReceipts(data.results || data);
      setError(null);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load receipts.');
      showToast({ type: 'error', title: err.response?.data?.error || 'Failed to load receipts.' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchReceipts();
  }, [fetchReceipts]);

  const handleDownload = (receipt: Receipt) => {
    showToast({ type: 'info', title: `Downloading receipt ${receipt.receipt_number}...` });
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-4 border-sakay-green border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-600">Loading receipts...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Receipts</h1>
          <p className="text-gray-600 mt-1">
            View and download your payment receipts.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/passenger/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
          Back to Dashboard
        </Button>
        <Button onClick={() => navigate(-1)} variant="outline">
          Back
        </Button>
      </div>

      {error && (
        <div className="p-4 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <Card>
        <CardHeader
          title={`Receipts (${receipts.length})`}
          subtitle={`${receipts.length} receipt${receipts.length !== 1 ? 's' : ''} found`}
        />
        <CardContent>
          {receipts.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <div className="text-4xl mb-3">🧾</div>
              <p>No receipts found.</p>
              <p className="text-sm mt-2 text-gray-400">
                Receipts are automatically generated for completed payments.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {receipts.map((receipt) => (
                <ReceiptCard key={receipt.id} receipt={receipt} onDownload={() => handleDownload(receipt)} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ReceiptPage;
