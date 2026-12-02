// Auth Context for Sakay.ph Frontend
import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { User } from '../types';
import { authApi, clearTokens, getAccessToken } from '../services/api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  userLoaded: boolean;
  login: (phone: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (data: any) => Promise<{ success: boolean; error?: string }>;
  requestOTP: (phone: string, purpose?: 'registration' | 'login' | 'password_reset' | 'phone_change') => Promise<{ success: boolean; error?: string }>;
  sendOtp: (phone: string, purpose?: 'registration' | 'login' | 'password_reset' | 'phone_change') => Promise<{ success: boolean; error?: string }>;
  verifyOTP: (phone: string, otp: string, purpose?: 'registration' | 'login' | 'password_reset' | 'phone_change') => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateUser: (userData: Partial<User>) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [authState, setAuthState] = useState<{
    user: User | null;
    isLoading: boolean;
    userLoaded: boolean;
  }>({
    user: null,
    isLoading: true,
    userLoaded: false,
  });

  // Load user on mount
  useEffect(() => {
    const loadUser = async () => {
      const token = getAccessToken();
      if (token) {
        try {
          const response = await authApi.getProfile();
          // Backend returns user object directly, not wrapped in ApiResponse
          if (response && response.id) {
            setAuthState(prev => ({ ...prev, user: response, isLoading: false, userLoaded: true }));
          } else {
            clearTokens();
            setAuthState(prev => ({ ...prev, isLoading: false, userLoaded: true }));
          }
        } catch (error) {
          clearTokens();
          setAuthState(prev => ({ ...prev, isLoading: false, userLoaded: true }));
        }
      } else {
        setAuthState({ user: null, isLoading: false, userLoaded: true });
      }
    };
    loadUser();
  }, []);

  const login = useCallback(async (phone: string, password: string) => {
    setAuthState(prev => ({ ...prev, isLoading: true }));
    try {
      const response = await authApi.login({ phone, password });
      if (response.success && response.data) {
        setAuthState(prev => ({ ...prev, user: response.data.user, isLoading: false }));
        return { success: true };
      }
      setAuthState(prev => ({ ...prev, isLoading: false }));
      return { success: false, error: response.error || 'Login failed' };
    } catch (error: any) {
      setAuthState(prev => ({ ...prev, isLoading: false }));
      const errorMessage = error.response?.data?.error?.message
        || (typeof error.response?.data?.error === 'string' ? error.response?.data?.error : undefined)
        || error.message
        || 'Login failed';
      return { success: false, error: errorMessage };
    }
  }, []);

  const register = useCallback(async (data: any) => {
    setAuthState(prev => ({ ...prev, isLoading: true }));
    try {
      const response = await authApi.register(data);
      if (response.success) {
        setAuthState(prev => ({ ...prev, isLoading: false }));
        return { success: true };
      }
      setAuthState(prev => ({ ...prev, isLoading: false }));
      const err = response.error;
      let errorMessage = 'Registration failed';
      if (err != null) {
        if (typeof err === 'object' && 'message' in err) {
          errorMessage = (err as { message: string }).message;
        } else if (typeof err === 'string') {
          errorMessage = err;
        }
      }
      return { success: false, error: errorMessage };
    } catch (error: any) {
      setAuthState(prev => ({ ...prev, isLoading: false }));
      const errorMessage = error.response?.data?.error?.message
        || (typeof error.response?.data?.error === 'string' ? error.response?.data?.error : undefined)
        || error.message
        || 'Registration failed';
      return { success: false, error: errorMessage };
    }
  }, []);

  const requestOTP = useCallback(async (phone: string, purpose: 'registration' | 'login' | 'password_reset' | 'phone_change' = 'registration') => {
    try {
      const response = await authApi.requestOTP(phone, purpose);
      return { success: response.success, error: response.error };
    } catch (error: any) {
      const errorMessage = error.response?.data?.error?.message
        || (typeof error.response?.data?.error === 'string' ? error.response?.data?.error : undefined)
        || error.message
        || 'Failed to send OTP';
      return { success: false, error: errorMessage };
    }
  }, []);

  const verifyOTP = useCallback(async (phone: string, otp_code: string, purpose: 'registration' | 'login' = 'login') => {
    setAuthState(prev => ({ ...prev, isLoading: true }));
    try {
      const response = await authApi.verifyOTP({ phone, code: otp_code, purpose });
      if (response.success) {
        // Fetch user profile after successful verification
        const profileResponse = await authApi.getProfile();
        // Backend returns user object directly, not wrapped in ApiResponse
        if (profileResponse && profileResponse.id) {
          // Atomic state update - set user, userLoaded, and isLoading in one call
          setAuthState(prev => ({ ...prev, user: profileResponse, userLoaded: true, isLoading: false }));
        } else {
          setAuthState(prev => ({ ...prev, isLoading: false, userLoaded: true }));
        }
        return { success: true };
      }
      setAuthState(prev => ({ ...prev, isLoading: false, userLoaded: true }));
      // Extract error message from backend error response structure
      const err = response.error;
      let errorMessage = 'Invalid OTP';
      if (err != null) {
        if (typeof err === 'object' && 'message' in err) {
          errorMessage = (err as { message: string }).message;
        } else if (typeof err === 'string') {
          errorMessage = err;
        }
      }
      return { success: false, error: errorMessage };
    } catch (error: any) {
      setAuthState(prev => ({ ...prev, isLoading: false, userLoaded: true }));
      // Extract error message from backend error response structure
      const errorMessage = error.response?.data?.error?.message || error.response?.data?.error || error.message || 'Invalid OTP';
      return { success: false, error: errorMessage };
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const response = await authApi.getProfile();
      // Backend returns user object directly, not wrapped in ApiResponse
      if (response && response.id) {
        setAuthState(prev => ({ ...prev, user: response, userLoaded: true }));
      } else {
        setAuthState(prev => ({ ...prev, userLoaded: true }));
      }
    } catch (error) {
      setAuthState(prev => ({ ...prev, userLoaded: true }));
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      // Ignore logout errors
    } finally {
      clearTokens();
      setAuthState({ user: null, isLoading: false, userLoaded: true });
    }
  }, []);

  const updateUser = useCallback((userData: Partial<User>) => {
    setAuthState(prev => ({ ...prev, user: prev.user ? { ...prev.user, ...userData } : null }));
  }, []);

  return (
    <AuthContext.Provider value={{
      user: authState.user,
      isAuthenticated: !!authState.user,
      isLoading: authState.isLoading,
      userLoaded: authState.userLoaded,
      login,
      register,
      requestOTP,
      sendOtp: requestOTP,
      verifyOTP,
      logout,
      updateUser,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};