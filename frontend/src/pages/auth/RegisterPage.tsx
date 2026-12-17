// Register Page
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, User, Shield, Smartphone, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card, CardContent } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { lguApi } from '../../services/api';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { register, verifyOTP } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<'info' | 'otp'>('info');
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone_number: '',
    password: '',
    confirm_password: '',
    user_type: 'driver' as 'driver' | 'passenger' | 'lgu_officer',
  });
  const [otp, setOtp] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lguUnits, setLguUnits] = useState<Array<{id: string; code: string; name: string}>>([]);
  const [selectedLguUnit, setSelectedLguUnit] = useState('');

  const validateStep1 = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.full_name.trim()) {
      newErrors.full_name = 'Full name is required';
    } else if (formData.full_name.trim().length < 2) {
      newErrors.full_name = 'Name must be at least 2 characters';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email';
    }

    if (!formData.phone_number.trim()) {
      newErrors.phone_number = 'Phone number is required';
    } else if (formData.phone_number.length < 10) {
      newErrors.phone_number = 'Please enter a valid phone number';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one uppercase letter';
    } else if (!/[a-z]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one lowercase letter';
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one number';
    }

    if (formData.password !== formData.confirm_password) {
      newErrors.confirm_password = 'Passwords do not match';
    }

    if (formData.user_type === 'lgu_officer' && !selectedLguUnit) {
      newErrors.lgu_unit = 'LGU unit is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const formatPhoneNumber = (value: string) => {
    // Remove non-digits except leading +
    let digits = value.replace(/[^\d+]/g, '');

    // If starts with +, keep + and limit total length
    if (digits.startsWith('+')) {
      // +63 + 10 digits = 13 chars max (+639XXXXXXXXX)
      return digits.slice(0, 13);
    }

    // Local format: 09XXXXXXXXX (11 digits)
    return digits.slice(0, 11);
  };

  const handleChange = (field: string, value: string) => {
    if (field === 'phone_number') {
      value = formatPhoneNumber(value);
    }
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user types
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleRegister = async () => {
    if (!validateStep1()) return;

    setIsSending(true);
    setOtpError('');
    try {
      await register({
        phone: formData.phone_number,
        password: formData.password,
        password_confirm: formData.confirm_password,
        full_name: formData.full_name,
        email: formData.email,
        user_role: formData.user_type,
        ...(formData.user_type === 'lgu_officer' && { lgu_unit: selectedLguUnit }),
      });
      setStep('otp');
      setCountdown(300); // 5 minutes
      showToast({ type: 'success', title: 'Account created', message: 'Enter the 6-digit code to activate your account.' });
    } catch (error: any) {
      // Backend returns errors as { error: { code, message, details } }
      // DRF default errors may have .detail at top level
      const backendMessage = error.response?.data?.error?.message;
      const drfDetail = error.response?.data?.detail;
      const fieldErrors = error.response?.data?.error?.details;
      const fieldMessage = fieldErrors
        ? Object.values(fieldErrors).flat().join(' ')
        : null;
      showToast({
        type: 'error',
        title: 'Registration failed',
        message: backendMessage || fieldMessage || drfDetail || 'Please try again',
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (otp.length !== 6) {
      setOtpError('Please enter the 6-digit code');
      return;
    }

    setIsRegistering(true);
    setOtpError('');
    try {
      await verifyOTP(formData.phone_number, otp, 'registration');
      showToast({ type: 'success', title: 'Account activated!', message: 'Your account is now active.' });
      // Redirect based on user role: drivers go to accreditation registration,
      // passengers to dashboard, LGU officers to their dashboard
      if (formData.user_type === 'driver') {
        navigate('/driver/registration');
      } else if (formData.user_type === 'lgu_officer') {
        navigate('/lgu/dashboard');
      } else {
        navigate('/passenger/dashboard');
      }
    } catch (error: any) {
      setOtpError(error.response?.data?.detail || 'Invalid OTP. Please try again.');
    } finally {
      setIsRegistering(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    await handleRegister();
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

    // Fetch LGU units when user selects LGU officer role
    React.useEffect(() => {
      if (formData.user_type === 'lgu_officer') {
        lguApi.listLGUs().then((res: any) => {
          const units = res.results?.map((u: any) => ({
            id: u.id,
            code: u.code,
            name: u.name,
          })) || [];
          setLguUnits(units);
        }).catch(() => {
          // Fail silently — LGU unit dropdown will be empty
        });
      }
    }, [formData.user_type]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const userTypeOptions = [
    { value: 'driver', label: 'Driver', description: 'Drive passengers and earn', icon: Shield },
    { value: 'passenger', label: 'Passenger', description: 'Book rides conveniently', icon: User },
    { value: 'lgu_officer', label: 'LGU Officer', description: 'Verify driver accreditations', icon: CheckCircle },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-8 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-xl">
        <CardContent className="pt-6">
          <div className="text-center mb-6">
            <div className="mx-auto mb-4 w-16 h-16 bg-sakay-green rounded-2xl flex items-center justify-center">
              <Shield className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Create Account</h1>
            <p className="text-gray-500 mt-1">
              {step === 'info' ? 'Enter your details to get started' : 'Enter the 6-digit code sent via SMS'}
            </p>
          </div>
          <form onSubmit={(e) => e.preventDefault()} className="space-y-5">
            {step === 'info' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Account Type
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {userTypeOptions.map(option => {
                      const Icon = option.icon;
                      const isSelected = formData.user_type === option.value;
                      return (
                        <Button
                          key={option.value}
                          type="button"
                          variant={isSelected ? 'primary' : 'outline'}
                          className="h-24 flex-col gap-2 text-left"
                          onClick={() => handleChange('user_type', option.value)}
                        >
                          <Icon className={`w-6 h-6 ${isSelected ? 'text-white' : 'text-gray-400'}`} />
                          <span className="font-medium">{option.label}</span>
                          <span className="text-xs text-gray-500">{option.description}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Full Name *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                      <User className="w-5 h-5" />
                    </div>
                    <Input
                      value={formData.full_name}
                      onChange={(e) => handleChange('full_name', e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="pl-10"
                      error={errors.full_name}
                      autoFocus
                    />
                  </div>
                  {errors.full_name && <p className="text-sm text-red-600 mt-1">{errors.full_name}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email Address *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                      <Mail className="w-5 h-5" />
                    </div>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                      placeholder="juan@example.com"
                      className="pl-10"
                      error={errors.email}
                    />
                  </div>
                  {errors.email && <p className="text-sm text-red-600 mt-1">{errors.email}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Phone Number *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <Input
                      type="tel"
                      value={formData.phone_number}
                      onChange={(e) => handleChange('phone_number', e.target.value)}
                      placeholder="09XX XXX XXXX or +639XXXXXXXXX"
                      className="pl-10"
                      maxLength={13}
                      error={errors.phone_number}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">Philippines format: 09XXXXXXXXX or +639XXXXXXXXX</p>
                  {errors.phone_number && <p className="text-sm text-red-600 mt-1">{errors.phone_number}</p>}
                </div>

                {formData.user_type === 'lgu_officer' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        LGU Unit *
                      </label>
                      <select
                        value={selectedLguUnit}
                        onChange={(e) => setSelectedLguUnit(e.target.value)}
                        className="w-full pl-10 border border-gray-300 rounded-md py-2 px-3 focus:ring-2 focus:ring-sakay-green focus:border-sakay-green outline-none"
                        error={errors.lgu_unit}
                      >
                        <option value="">Select your LGU unit</option>
                        {lguUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.code} — {u.name}
                          </option>
                        ))}
                      </select>
                      {errors.lgu_unit && <p className="text-sm text-red-600 mt-1">{errors.lgu_unit}</p>}
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Password *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                      <Lock className="w-5 h-5" />
                    </div>
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => handleChange('password', e.target.value)}
                      placeholder="••••••••"
                      className="pl-10"
                      error={errors.password}
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 pr-3 flex items-center"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5 text-gray-400" /> : <Eye className="w-5 h-5 text-gray-400" />}
                    </button>
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    <p>Min. 8 characters with uppercase, lowercase & number</p>
                    {errors.password && <p className="text-red-600">{errors.password}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                      <Lock className="w-5 h-5" />
                    </div>
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      value={formData.confirm_password}
                      onChange={(e) => handleChange('confirm_password', e.target.value)}
                      placeholder="••••••••"
                      className="pl-10"
                      error={errors.confirm_password}
                    />
                  </div>
                  {errors.confirm_password && <p className="text-sm text-red-600 mt-1">{errors.confirm_password}</p>}
                </div>
              </>
            )}

            {step === 'otp' && (
              <div>
                <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600 text-center">
                    We sent a 6-digit code to <strong>{formData.phone_number}</strong>
                  </p>
                </div>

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
                    disabled={isRegistering}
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
              onClick={step === 'info' ? handleRegister : handleVerifyOTP}
              disabled={step === 'info' ? isSending : isRegistering}
            >
              {step === 'info'
                ? (isSending ? 'Creating Account...' : 'Create Account')
                : (isRegistering ? 'Verifying...' : 'Verify & Activate')
              }
            </Button>

            {step === 'otp' && (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                size="lg"
                onClick={() => { setStep('info'); setOtp(''); setOtpError(''); }}
              >
                Back to Information
              </Button>
            )}
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500">
              Already have an account?{' '}
              <button
                onClick={() => navigate('/login')}
                className="text-sakay-green hover:underline font-medium"
              >
                Login
              </button>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};