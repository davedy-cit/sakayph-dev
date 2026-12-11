// Main App Component with Routing
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { RideBookingPage } from './pages/passenger/RideBookingPage';
import { PassengerRideTrackingPage } from './pages/passenger/PassengerRideTrackingPage';
import { PakyawanPage } from './pages/passenger/PakyawanPage';
import { PassengerWalletPage } from './pages/passenger/PassengerWalletPage';
import { PaymentPage } from './pages/passenger/PaymentPage';
import { ReceiptPage } from './pages/passenger/ReceiptPage';
import { PassengerDashboardPage } from './pages/passenger/PassengerDashboardPage';
import { DriverRegistrationPage } from './pages/driver/DriverRegistrationPage';
import { DriverWalletPage } from './pages/driver/DriverWalletPage';
import { DriverDashboardPage } from './pages/driver/DriverDashboardPage';
import { DriverRideTrackingPage } from './pages/driver/DriverRideTrackingPage';
import { PakyawanDashboardPage } from './pages/driver/PakyawanDashboardPage';
import { AccreditationStatusPage } from './pages/driver/AccreditationStatusPage';
import { LGUOfficerDashboardPage } from './pages/driver/LGUOfficerDashboardPage';
import { BadgeVerificationPage } from './pages/public/BadgeVerificationPage';
import { SOSAlertPage } from './pages/safety/SOSAlertPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { SurgeManagementPage } from './pages/admin/SurgeManagementPage';
import { RideHistoryPage } from './pages/passenger/RideHistoryPage';
import { PrivateRoute, DriverRoute, LGUOfficerRoute, PassengerRoute, AdminRoute, RoleRedirect } from './components/auth/ProtectedRoute';
import './index.css';

// Create QueryClient
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Passenger Routes (Protected) */}
      <Route element={<PrivateRoute />}>
        <Route element={<PassengerRoute />}>
          <Route path="/passenger/book" element={<RideBookingPage />} />
          <Route path="/passenger/dashboard" element={<PassengerDashboardPage />} />
          <Route path="/passenger/history" element={<RideHistoryPage />} />
          <Route path="/passenger/rides/:rideId" element={<PassengerRideTrackingPage />} />
          <Route path="/passenger/pakyawan" element={<PakyawanPage />} />
          <Route path="/passenger/wallet" element={<PassengerWalletPage />} />
          <Route path="/passenger/payment/:rideId" element={<PaymentPage />} />
          <Route path="/passenger/receipts" element={<ReceiptPage />} />
        </Route>
      </Route>

      {/* Driver Routes (Protected) */}
      <Route element={<PrivateRoute />}>
        <Route element={<DriverRoute />}>
          <Route path="/driver/dashboard" element={<DriverDashboardPage />} />
          <Route path="/driver/rides/:rideId" element={<DriverRideTrackingPage />} />
          <Route path="/driver/registration" element={<DriverRegistrationPage />} />
          <Route path="/driver/register" element={<Navigate to="/driver/registration" replace />} />
          <Route path="/driver/accreditation/status" element={<AccreditationStatusPage />} />
          <Route path="/driver/profile" element={<div className="p-8 text-center">Profile Page - Coming Soon</div>} />
          <Route path="/driver/documents" element={<div className="p-8 text-center">Documents Page - Coming Soon</div>} />
          <Route path="/driver/vehicles" element={<div className="p-8 text-center">Vehicles Page - Coming Soon</div>} />
          <Route path="/driver/trainings" element={<div className="p-8 text-center">Trainings Page - Coming Soon</div>} />
          <Route path="/driver/earnings" element={<div className="p-8 text-center">Earnings Page - Coming Soon</div>} />
          <Route path="/driver/pakyawan" element={<PakyawanDashboardPage />} />
          <Route path="/driver/wallet" element={<DriverWalletPage />} />
        </Route>
      </Route>

      {/* LGU Officer Routes (Protected) */}
      <Route element={<PrivateRoute />}>
        <Route element={<LGUOfficerRoute />}>
          <Route path="/lgu/dashboard" element={<LGUOfficerDashboardPage />} />
          <Route path="/lgu/applications/:id" element={<div className="p-8 text-center">Application Detail - Coming Soon</div>} />
        </Route>
      </Route>

      {/* Admin Routes (Protected - Admin/Staff only) */}
      <Route element={<AdminRoute />}>
        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        <Route path="/admin/surge-management" element={<SurgeManagementPage />} />
      </Route>

      {/* Public Routes */}
      <Route path="/verify-badge" element={<BadgeVerificationPage />} />

      {/* Safety Routes (Protected) */}
      <Route element={<PrivateRoute />}>
        <Route path="/safety/alerts" element={<SOSAlertPage />} />
      </Route>

      {/* Default redirect */}
      <Route path="/" element={<RoleRedirect />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};

const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <AppRoutes />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;