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
  const [isAccredited, setIsAccredited] = useState(false);

  useEffect(() => {
    // Pages that do not require accreditation verification
    const exemptPaths = [
      '/driver/accreditation/status',
      '/driver/registration',
      '/driver/register',
    ];

    if (exemptPaths.includes(location.pathname)) {
      setAccreditationChecked(true);
      setIsAccredited(false);
      return;
    }

    // If already verified as accredited, skip re-check on subsequent navigations
    if (accreditationChecked && isAccredited) {
      return;
    }

    const checkAccreditation = async () => {
      if (!user || user.user_role !== 'driver') {
        setAccreditationChecked(true);
        return;
      }

      try {
        const accreditation = await driverApi.getAccreditation();
        const verified = accreditation.accreditation_status === 'verified';
        setIsAccredited(verified);
        setAccreditationChecked(true);

        if (!verified) {
          navigate('/driver/accreditation/status', { replace: true });
        }
      } catch (error) {
        // Accreditation endpoint may return 500 for drivers without an application
        // Redirect to accreditation status page so they can apply
        setAccreditationChecked(true);
        navigate('/driver/accreditation/status', { replace: true });
      }
    };

    checkAccreditation();
  }, [user, location.pathname, navigate, accreditationChecked, isAccredited]);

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

  if (!isAccredited) {
    return <Navigate to="/driver/accreditation/status" replace />;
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