// Public Badge Verification Page
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Shield, AlertCircle, User, Calendar, MapPin, QrCode } from 'lucide-react';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { publicApi } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';

interface VerificationResult {
  verified: boolean;
  driver_name: string;
  lgu_unit: string;
  expires_at: string;
  badge_number?: string;
}

export const BadgeVerificationPage: React.FC = () => {
  const { showToast } = useToast();
  const [badgeNumber, setBadgeNumber] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async () => {
    if (!badgeNumber.trim()) {
      setError('Please enter a badge number');
      return;
    }

    setIsVerifying(true);
    setError(null);
    setResult(null);

    try {
      // Extract LGU code from badge number format: LGU_CODE-YEAR-SEQUENCE
      // e.g., MM-CAL-001-2026-00001 -> MM-CAL-001
      const parts = badgeNumber.trim().split('-');
      const lguCode = parts.length >= 3 ? parts.slice(0, 3).join('-') : undefined;

      const response = await publicApi.verifyBadge(badgeNumber.trim(), lguCode);
      if (response.success && response.data) {
        setResult({ ...response.data, badge_number: badgeNumber.trim() });
        showToast({
          type: response.data.verified ? 'success' : 'error',
          title: response.data.verified ? 'Badge Verified' : 'Badge Invalid',
          message: response.data.verified
            ? `Badge belongs to ${response.data.driver_name}`
            : 'This badge number is not valid or has been revoked'
        });
      } else {
        const err = response.error;
        let errorMsg = 'Verification failed';
        if (err != null) {
          if (typeof err === 'object' && 'message' in err) {
            errorMsg = (err as { message: string }).message;
          } else if (typeof err === 'string') {
            errorMsg = err;
          }
        }
        setError(errorMsg);
      }
    } catch (err: any) {
      const apiErr = err.response?.data?.error;
      let errorMsg = 'Verification failed. Please try again.';
      if (apiErr != null) {
        if (typeof apiErr === 'object' && 'message' in apiErr) {
          errorMsg = (apiErr as { message: string }).message;
        } else if (typeof apiErr === 'string') {
          errorMsg = apiErr;
        }
      }
      setError(errorMsg);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleVerify();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 w-16 h-16 bg-sakay-green rounded-2xl flex items-center justify-center">
            <Shield className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Verify Driver Badge</h1>
          <p className="text-gray-500 mt-2">
            Enter a Sertipikadong Manong badge number to verify driver accreditation
          </p>
        </div>

        {/* Search Card */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Badge Number
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Search className="w-5 h-5" />
                  </div>
                  <Input
                    type="text"
                    value={badgeNumber}
                    onChange={(e) => {
                      setBadgeNumber(e.target.value.toUpperCase());
                      setError(null);
                    }}
                    onKeyPress={handleKeyPress}
                    placeholder="e.g., MM-QC-2024-00123"
                    className="pl-10 text-center tracking-wider"
                    disabled={isVerifying}
                    autoFocus
                  />
                </div>
                {error && (
                  <p className="text-sm text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    {error}
                  </p>
                )}
              </div>

              <Button
                variant="primary"
                className="w-full"
                size="lg"
                onClick={handleVerify}
                disabled={isVerifying || !badgeNumber.trim()}
              >
                {isVerifying ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Verifying...
                  </>
                ) : (
                  <>
                    <Shield className="w-4 h-4 mr-2" />
                    Verify Badge
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Result Card */}
        {result && (
          <Card className={result.verified ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}>
            <CardHeader
              title={result.verified ? 'Badge Verified' : 'Badge Invalid'}
              subtitle={result.verified
                ? `Valid badge for ${result.driver_name}`
                : 'This badge number is not recognized or has been revoked'}
              className="pb-2"
            />

            <CardContent>
              {result.verified && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-100">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                      <Badge variant="primary" className="w-5 h-5 text-white">Badge</Badge>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Badge Number</p>
                      <p className="font-mono font-semibold text-gray-900">{result.badge_number}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-100">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                      <User className="w-5 h-5 text-gray-500" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Driver Name</p>
                      <p className="font-medium text-gray-900">{result.driver_name}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-100">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                      <MapPin className="w-5 h-5 text-gray-500" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">LGU Unit</p>
                      <p className="font-medium text-gray-900">{result.lgu_unit}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-100">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                      <Calendar className="w-5 h-5 text-gray-500" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Expires On</p>
                      <p className="font-medium text-gray-900">
                        {new Date(result.expires_at).toLocaleDateString('en-PH', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Info Section */}
        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500">
            Need help?{' '}
            <Link to="/contact" className="text-sakay-green hover:underline">
              Contact Support
            </Link>
          </p>
        </div>

        {/* Back to Home */}
        <div className="mt-6 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sakay-green hover:underline font-medium"
          >
            <QrCode className="w-4 h-4" />
            Back to Sakay.ph
          </Link>
        </div>
      </div>
    </div>
  );
};