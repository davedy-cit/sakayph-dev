// Driver Accreditation Call-to-Action
//
// A self-contained, reusable accreditation button for driver pages.
// Renders nothing for verified, non-expired drivers — they are completely
// unaffected. For every other accreditation state it shows the appropriate
// apply / re-apply / renew / check-status action.
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { driverApi } from '../../services/api';
import type { DriverAccreditation } from '../../types';
import { Button } from '../ui/Button';

interface AccreditationCTAProps {
  className?: string;
}

export const AccreditationCTA: React.FC<AccreditationCTAProps> = ({ className }) => {
  const navigate = useNavigate();
  const [accreditation, setAccreditation] = useState<DriverAccreditation | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    driverApi.getAccreditationStatus()
      .then((data) => { if (!cancelled) setAccreditation(data); })
      .catch(() => { if (!cancelled) setAccreditation(null); })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  if (!loaded) return null;

  // Verified, non-expired drivers are unaffected — no CTA is rendered.
  const shouldShow =
    !accreditation ||
    accreditation.accreditation_status !== 'verified' ||
    accreditation.is_expired;
  if (!shouldShow) return null;

  let label = 'Accreditation Status';
  let path = '/driver/accreditation/status';
  let variant: 'primary' | 'outline' = 'outline';

  if (!accreditation) {
    label = 'Apply for Accreditation';
    path = '/driver/registration';
    variant = 'primary';
  } else {
    switch (accreditation.accreditation_status) {
      case 'pending':
      case 'document_review':
        label = 'Check Application Status';
        path = '/driver/accreditation/status';
        variant = 'outline';
        break;
      case 'rejected':
        label = 'Re-apply for Accreditation';
        path = '/driver/registration';
        variant = 'primary';
        break;
      case 'verified':
        if (accreditation.is_expired) {
          label = 'Renew Accreditation';
          path = '/driver/registration';
          variant = 'primary';
        } else {
          label = 'View Accreditation Status';
          path = '/driver/accreditation/status';
          variant = 'outline';
        }
        break;
      default:
        label = 'Accreditation Status';
        path = '/driver/accreditation/status';
        variant = 'outline';
    }
  }

  return (
    <Button
      variant={variant}
      size="sm"
      className={className}
      onClick={() => navigate(path)}
    >
      <Shield className="w-4 h-4" />
      <span>{label}</span>
    </Button>
  );
};

export default AccreditationCTA;
