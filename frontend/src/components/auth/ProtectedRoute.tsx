// Protected Route Components for Authentication & Authorization
import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Spinner } from '../ui/Spinner';
import { driverApi } from '../../services/api';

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
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [accreditationChecked, setAccreditationChecked] = useState(false);
  const [redirectPath, setRedirectPath] = useState<string | null>(null);

  useEffect(() => {
    // Pages that do not require accreditation verification
    const exemptPaths = [
      '/driver/accreditation/status',
      '/driver/registration',
      '/driver/register',
      '/driver/franchises',
    ];

    if (exemptPaths.includes(location.pathname)) {
      setAccreditationChecked(true);
      setRedirectPath(null);
      return;
    }

    // If already checked and no redirect needed, skip re-check
    if (accreditationChecked && redirectPath === null) {
      return;
    }

    const checkAccreditation = async () => {
      if (!user || user.user_role !== 'driver') {
        setAccreditationChecked(true);
        return;
      }

      try {
        const accreditation = await driverApi.getAccreditation();
        if (accreditation.accreditation_status === 'verified') {
          // Fully accredited — allow access to all driver features
          setRedirectPath(null);
          setAccreditationChecked(true);
        } else {
          // Has accreditation record but not yet verified — show status page
          setRedirectPath('/driver/accreditation/status');
          setAccreditationChecked(true);
          navigate('/driver/accreditation/status', { replace: true });
        }
      } catch (error) {
        // No accreditation record exists (endpoint returns 500) — redirect to application form
        setRedirectPath('/driver/registration');
        setAccreditationChecked(true);
        navigate('/driver/registration', { replace: true });
      }
    };

    checkAccreditation();
  }, [user, location.pathname, navigate, accreditationChecked, redirectPath]);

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

  if (!accreditationChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (redirectPath) {
    return <Navigate to={redirectPath} replace />;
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

export const AdminRoute: React.FC = () => {
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();

  if (isLoading || !userLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated || !user || (user.user_role !== 'admin' && !user.is_staff)) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

// Role-based redirect component
export const RoleRedirect: React.FC = () => {
  const { user, isLoading, isAuthenticated, userLoaded } = useAuth();

  if (isLoading || !userLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user || !isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  switch (user.user_role) {
    case 'admin':
      return <Navigate to="/admin/dashboard" replace />;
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