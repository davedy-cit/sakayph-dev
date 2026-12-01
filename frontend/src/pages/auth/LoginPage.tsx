// Login Page
import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Lock, Eye, EyeOff, AlertCircle, Smartphone, Shield } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, sendOtp } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [countdown, setCountdown] = useState(0);

  const from = (location.state as any)?.from?.pathname || '/driver/dashboard';

  const formatPhoneNumber = (value: string) => {
    // Remove non-digits
    const digits = value.replace(/\D/g, '');
    // Limit to 11 digits (Philippines format)
    return digits.slice(0, 11);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setPhoneNumber(formatted);
  };

  const handleSendOtp = async () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      showToast({ type: 'error', title: 'Please enter a valid phone number' });
      return;
    }

    setIsSending(true);
    setOtpError('');
    try {
      await sendOtp(phoneNumber);
      setStep('otp');
      setCountdown(300); // 5 minutes
      showToast({ type: 'success', title: 'OTP sent', message: 'Check your SMS for the 6-digit code' });
    } catch (error: any) {
      showToast({
        type: 'error',
        title: 'Failed to send OTP',
        message: error.response?.data?.detail || 'Please try again'
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) {
      setOtpError('Please enter the 6-digit code');
      return;
    }

    setIsVerifying(true);
    setOtpError('');
    try {
      await login(phoneNumber, otp);
      showToast({ type: 'success', title: 'Welcome back!' });
      navigate(from, { replace: true });
    } catch (error: any) {
      setOtpError(error.response?.data?.detail || 'Invalid OTP. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    await handleSendOtp();
  };

  // Countdown timer
  React.useEffect(() => {
    if (countdown > 0) {
      const timer = setInterval(() => {
        setCountdown(prev => prev - 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [countdown]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader
          title="Welcome to Sakay.ph"
          subtitle={step === 'phone' ? 'Enter your phone number to continue' : 'Enter the 6-digit code sent via SMS'}
        />

        <CardContent className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 bg-sakay-green rounded-2xl flex items-center justify-center">
            <Shield className="w-8 h-8 text-white" />
          </div>
          <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
            {step === 'phone' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Phone Number
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <Input
                    type="tel"
                    value={phoneNumber}
                    onChange={handlePhoneChange}
                    placeholder="09XX XXX XXXX"
                    className="pl-10"
                    maxLength={11}
                    disabled={isSending}
                    autoComplete="tel"
                    autoFocus
                  />
                </div>
                <p className="text-xs text-gray-400 mt-1">Philippines format: 09XXXXXXXXX</p>
              </div>
            )}

            {step === 'otp' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Verification Code
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Lock className="w-5 h-5" />
                  </div>
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="pl-10 text-center text-2xl tracking-widest"
                    maxLength={6}
                    disabled={isVerifying}
                    autoComplete="one-time-code"
                    autoFocus
                    error={otpError}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5 text-gray-400" /> : <Eye className="w-5 h-5 text-gray-400" />}
                  </button>
                </div>
                {otpError && (
                  <p className="text-sm text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    {otpError}
                  </p>
                )}

                <div className="flex items-center justify-between mt-4">
                  <span className="text-sm text-gray-500">
                    Code expires in <span className="font-mono font-medium text-sakay-green">{formatTime(countdown)}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResendOtp}
                    disabled={countdown > 0 || isSending}
                  >
                    {countdown > 0 ? `Resend in ${formatTime(countdown)}` : 'Resend Code'}
                  </Button>
                </div>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              size="lg"
              onClick={step === 'phone' ? handleSendOtp : handleVerifyOtp}
              disabled={step === 'phone' ? isSending : isVerifying}
            >
              {step === 'phone'
                ? (isSending ? 'Sending...' : 'Send OTP')
                : (isVerifying ? 'Verifying...' : 'Verify & Login')
              }
            </Button>

            {step === 'otp' && (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                size="lg"
                onClick={() => { setStep('phone'); setOtp(''); setOtpError(''); }}
              >
                Back to Phone Number
              </Button>
            )}
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500">
              Don't have an account?{' '}
              <button
                onClick={() => navigate('/register')}
                className="text-sakay-green hover:underline font-medium"
              >
                Register
              </button>
            </p>
          </div>

          {/* Demo Accounts */}
          <div className="mt-8 p-4 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-500 text-center mb-3">Demo Accounts (for testing)</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 bg-white rounded text-left">
                <p className="font-medium text-gray-900">Driver</p>
                <p className="text-gray-500">09171234567</p>
              </div>
              <div className="p-2 bg-white rounded text-left">
                <p className="font-medium text-gray-900">LGU Officer</p>
                <p className="text-gray-500">09181234567</p>
              </div>
              <div className="p-2 bg-white rounded text-left">
                <p className="font-medium text-gray-900">Passenger</p>
                <p className="text-gray-500">09191234567</p>
              </div>
              <div className="p-2 bg-white rounded text-left">
                <p className="font-medium text-gray-900">OTP</p>
                <p className="text-gray-500">123456</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};