// FareSharePayButton Component - Feature #5 Phase 3: Per-passenger payment
// Allows a passenger to pay their individual fare share for a completed pakyawan group ride.

import React, { useState } from 'react';
import type { FareShare } from '../../types';
import { pakyawanApi } from '../../services/pakyawanApi';
import { PaymentMethodSelector } from '../common/PaymentMethodSelector';
import type { PaymentMethod } from '../../types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { CardContent } from '../ui/Card';
import { useToast } from '../../contexts/ToastContext';

interface FareSharePayButtonProps {
  fareShare: FareShare;
  onPaid?: () => void;
}

export const FareSharePayButton: React.FC<FareSharePayButtonProps> = ({
  fareShare,
  onPaid,
}) => {
  const { showToast } = useToast();
  const [processing, setProcessing] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wallet');
  const [showPaymentMethod, setShowPaymentMethod] = useState(false);

  const handlePay = async () => {
    if (fareShare.is_paid) return;
    setProcessing(true);
    try {
      await pakyawanApi.payShare(fareShare.group, {
        payment_method: paymentMethod,
      });
      showToast({
        type: 'success',
        title: 'Fare share paid',
        message: `₱${fareShare.share_amount} paid successfully.`,
      });
      onPaid?.();
    } catch (error: any) {
      showToast({
        type: 'error',
        title: 'Payment failed',
        message:
          error.response?.data?.error?.message || 'Failed to pay fare share.',
      });
    } finally {
      setProcessing(false);
    }
  };

  if (fareShare.is_paid) {
    return (
      <Card className="border-green-200 bg-green-50">
        <CardContent className="p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-green-500" />
            <span className="text-sm font-medium text-green-800">Paid</span>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-500">Fare share</div>
            <div className="text-sm font-bold text-green-800">
              ₱{fareShare.share_amount}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-orange-200 bg-orange-50">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-orange-700 uppercase tracking-wide">
              Pay Your Share
            </div>
            <div className="text-sm font-bold text-orange-900">
              ₱{fareShare.share_amount}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Pay your fare share to complete the ride.
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-500">Status</div>
            <div className="text-sm font-medium text-orange-700">Unpaid</div>
          </div>
        </div>

        <div
          className={`p-3 rounded-lg border transition-all duration-200 ${
            showPaymentMethod
              ? 'bg-white border-orange-300 shadow-sm'
              : 'bg-orange-100/50 border-orange-200'
          }`}
          onClick={() => setShowPaymentMethod(!showPaymentMethod)}
        >
          {showPaymentMethod ? (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-gray-600">
                    Payment Method
                  </label>
                  <PaymentMethodSelector
                    value={paymentMethod}
                    onChange={setPaymentMethod}
                  />
                </div>
                <Button
                  onClick={handlePay}
                  disabled={processing}
                  variant="primary"
                  className="w-full"
                >
                  {processing ? 'Processing...' : 'Pay Now'}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">
                Select payment method to pay
              </span>
              <Button variant="outline" size="sm" onClick={() => setShowPaymentMethod(true)}>
                Choose Method
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

FareSharePayButton.displayName = 'FareSharePayButton';
