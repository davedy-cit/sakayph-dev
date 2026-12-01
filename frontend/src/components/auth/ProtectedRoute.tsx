// Protected Route Components for Authentication & Authorization
import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Spinner } from '../ui/Spinner';

export const PrivateRoute: React.FC = () => {
  const { isLoading, isAuthenticated } = useAuth();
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
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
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
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated || !user || user.user_role !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  // Also check if user has LGU officer profile
  if (user.user_role === 'admin' && !user.lgu_unit_id) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export const PassengerRoute: React.FC = () => {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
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
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading || !isAuthenticated) {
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
    case 'admin':
      return <Navigate to="/lgu/dashboard" replace />;
    case 'passenger':
      return <Navigate to="/passenger/dashboard" replace />;
    default:
      return <Navigate to="/login" replace />;
  }
};