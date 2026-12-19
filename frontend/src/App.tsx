// Main App Component with Routing
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { RideBookingPage } from './pages/passenger/RideBookingPage';
import { PassengerRideTrackingPage } from './pages/passenger/PassengerRideTrackingPage';
import { PakyawanPage } from './pages/passenger/PakyawanPage';
import { PakyawanGroupDetailPage } from './pages/passenger/PakyawanGroupDetailPage';
import { PassengerWalletPage } from './pages/passenger/PassengerWalletPage';
import { PaymentPage } from './pages/passenger/PaymentPage';
import { ReceiptPage } from './pages/passenger/ReceiptPage';
import { PassengerDashboardPage } from './pages/passenger/PassengerDashboardPage';
import { PassengerProfilePage } from './pages/passenger/PassengerProfilePage';
import { DriverRegistrationPage } from './pages/driver/DriverRegistrationPage';
import { DriverWalletPage } from './pages/driver/DriverWalletPage';
import { DriverDashboardPage } from './pages/driver/DriverDashboardPage';
import { DriverProfilePage } from './pages/driver/DriverProfilePage';
import { DriverRideTrackingPage } from './pages/driver/DriverRideTrackingPage';
import { PakyawanDashboardPage } from './pages/driver/PakyawanDashboardPage';
import { DriverPakyawanTrackingPage } from './pages/driver/DriverPakyawanTrackingPage';
import { AccreditationStatusPage } from './pages/driver/AccreditationStatusPage';
import { DriverReportsPage } from './pages/driver/DriverReportsPage';
import { DriverRideHistoryPage } from './pages/driver/DriverRideHistoryPage';
import { PassengerReportsPage } from './pages/passenger/PassengerReportsPage';
import { LGUOfficerDashboardPage } from './pages/driver/LGUOfficerDashboardPage';
import { FranchisePage } from './pages/driver/FranchisePage';
import { BadgeVerificationPage } from './pages/public/BadgeVerificationPage';
import { SOSAlertPage } from './pages/safety/SOSAlertPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { SurgeManagementPage } from './pages/admin/SurgeManagementPage';
import { RideHistoryPage } from './pages/passenger/RideHistoryPage';
import { PrivateRoute, DriverRoute, LGUOfficerRoute, PassengerRoute, AdminRoute, RoleRedirect } from './components/auth/ProtectedRoute';
import { Button } from './components/ui/Button';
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

const ComingSoonPage: React.FC<{ title: string }> = ({ title }) => {
  const navigate = useNavigate();
  return (
    <div className="p-8 text-center">
      <h2 className="text-xl font-medium text-gray-900 mb-2">{title}</h2>
      <p className="text-gray-500 mb-6">Coming Soon</p>
      <Button variant="outline" onClick={() => navigate('/driver/dashboard')}>
        Go Back to Dashboard
      </Button>
    </div>
  );
};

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
          <Route path="/passenger/reports" element={<PassengerReportsPage />} />
          <Route path="/passenger/profile" element={<PassengerProfilePage />} />
          <Route path="/passenger/history" element={<RideHistoryPage />} />
          <Route path="/passenger/rides/:rideId" element={<PassengerRideTrackingPage />} />
          <Route path="/passenger/pakyawan" element={<PakyawanPage />} />
          <Route path="/passenger/pakyawan/groups/:groupId" element={<PakyawanGroupDetailPage />} />
          <Route path="/passenger/wallet" element={<PassengerWalletPage />} />
          <Route path="/passenger/payment/:rideId" element={<PaymentPage />} />
          <Route path="/passenger/receipts" element={<ReceiptPage />} />
        </Route>
      </Route>

      {/* Driver Routes (Protected) */}
      <Route element={<PrivateRoute />}>
        <Route element={<DriverRoute />}>
          <Route path="/driver/dashboard" element={<DriverDashboardPage />} />
          <Route path="/driver/reports" element={<DriverReportsPage />} />
          <Route path="/driver/rides/:rideId" element={<DriverRideTrackingPage />} />
          <Route path="/driver/registration" element={<DriverRegistrationPage />} />
          <Route path="/driver/register" element={<Navigate to="/driver/registration" replace />} />
          <Route path="/driver/accreditation/status" element={<AccreditationStatusPage />} />
          <Route path="/driver/profile" element={<DriverProfilePage />} />
          <Route path="/driver/documents" element={<ComingSoonPage title="Documents" />} />
          <Route path="/driver/vehicles" element={<ComingSoonPage title="Vehicles" />} />
          <Route path="/driver/trainings" element={<ComingSoonPage title="Trainings" />} />
          <Route path="/driver/pakyawan" element={<PakyawanDashboardPage />} />
          <Route path="/driver/pakyawan/groups/:groupId" element={<DriverPakyawanTrackingPage />} />
          <Route path="/driver/wallet" element={<DriverWalletPage />} />
          <Route path="/driver/ride-history" element={<DriverRideHistoryPage />} />
          <Route path="/driver/earnings" element={<DriverReportsPage />} />
          <Route path="/driver/franchises" element={<FranchisePage />} />
          <Route path="/driver/payouts/coming-soon" element={<ComingSoonPage title="Driver Payouts" />} />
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