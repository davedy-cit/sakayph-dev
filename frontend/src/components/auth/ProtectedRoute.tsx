// Protected Route Components for Authentication & Authorization
import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Spinner } from '../ui/Spinner';

export const PrivateRoute: React.FC = () => {
  const { isLoading, isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
};

export const DriverRoute: React.FC = () => {
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();

  if (isLoading || !userLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated || !user || user.user_role !== 'driver') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export const LGUOfficerRoute: React.FC = () => {
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();

  if (isLoading || !userLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  // LGU officers have user_role === 'lgu_officer' (not 'admin')
  if (!isAuthenticated || !user || user.user_role !== 'lgu_officer') {
    return <Navigate to="/login" replace />;
  }

  // Also check if user has LGU officer profile (lgu_unit_id or lgu_unit_name)
  if (!user.lgu_unit_id && !user.lgu_unit_name) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export const PassengerRoute: React.FC = () => {
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();

  if (isLoading || !userLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated || !user || user.user_role !== 'passenger') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

// Role-based redirect component
export const RoleRedirect: React.FC = () => {
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();

  if (isLoading || !userLoaded || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  switch (user.user_role) {
    case 'driver':
      return <Navigate to="/driver/dashboard" replace />;
    case 'lgu_officer':
      return <Navigate to="/lgu/dashboard" replace />;
    case 'passenger':
      return <Navigate to="/passenger/dashboard" replace />;
    default:
      return <Navigate to="/login" replace />;
  }
};