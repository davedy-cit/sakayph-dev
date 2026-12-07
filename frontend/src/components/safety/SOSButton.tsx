// SOSButton.tsx - SOS Bantay Emergency Alert Trigger Button
//
// Features:
// - Prominent red SOS trigger button
// - Confirmation dialog before triggering
// - Alert status display (active/resolved/cancelled)
// - Trusted contacts list for SOS notifications

import React, { useState } from 'react';
import { AlertCircle, CheckCircle, X, Phone, User, Clock } from 'lucide-react';
import type { SOSAlertTriggerRequest, SOSAlertTriggerResponse } from '../../types';
import { safetyApi } from '../../services/safetyApi';
import { Button } from '../ui/Button';
import { ConfirmModal } from '../ui/Modal';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { useToast } from '../../contexts/ToastContext';

interface SOSButtonProps {
  /** Optional ride ID to associate the SOS alert with */
  rideId?: string;
  /** Current latitude (from Geolocation API) */
  latitude?: number;
  /** Current longitude (from Geolocation API) */
  longitude?: number;
  /** Whether to show the trusted contacts list */
  showContacts?: boolean;
}

export const SOSButton: React.FC<SOSButtonProps> = ({
  rideId,
  latitude,
  longitude,
  showContacts = true,
}) => {
  const { showToast } = useToast();
  const [isTriggering, setIsTriggering] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [triggeredAlert, setTriggeredAlert] = useState<SOSAlertTriggerResponse | null>(null);
  const [trustedContacts, setTrustedContacts] = useState<Array<{ name: string; phone: string }>>([]);
  const [contactsLoading, setContactsLoading] = useState(false);

  // Load trusted contacts
  const loadTrustedContacts = async () => {
    if (!showContacts) return;
    setContactsLoading(true);
    try {
      const response = await safetyApi.listTrustedContacts();
      setTrustedContacts(response.trusted_contacts || []);
    } catch (error: any) {
      // Silently fail - trusted contacts are optional
      console.warn('[SOSButton] Failed to load trusted contacts:', error.message);
    } finally {
      setContactsLoading(false);
    }
  };

  // Get current geolocation
  const getCurrentLocation = (): Promise<{ latitude: number; longitude: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 10000 },
      );
    });
  };

  const handleTriggerSOS = async () => {
    setIsTriggering(true);
    try {
      // Use provided coords or fetch from geolocation
      let lat = latitude;
      let lng = longitude;
      if (lat == null || lng == null) {
        const pos = await getCurrentLocation();
        lat = pos.latitude;
        lng = pos.longitude;
      }

      const request: SOSAlertTriggerRequest = {
        latitude: lat!,
        longitude: lng!,
        ...(rideId ? { ride_id: rideId } : {}),
      };

      const response: SOSAlertTriggerResponse = await safetyApi.triggerSOS(request);
      setTriggeredAlert(response);
      setShowConfirm(false);

      showToast({
        type: 'warning',
        title: 'SOS Alert Triggered',
        message: 'Emergency services and trusted contacts have been notified.',
      });
    } catch (error: any) {
      showToast({
        type: 'error',
        title: 'SOS Trigger Failed',
        message: error.message || 'Failed to trigger SOS alert. Please try again.',
      });
    } finally {
      setIsTriggering(false);
    }
  };

  const handleResolveAlert = async () => {
    if (!triggeredAlert?.alert_id) return;
    setIsTriggering(true);
    try {
      await safetyApi.resolveSOSAlert(triggeredAlert.alert_id);
      setTriggeredAlert(null);
      showToast({ type: 'success', title: 'SOS Alert Resolved', message: 'Your SOS alert has been resolved.' });
    } catch (error: any) {
      showToast({
        type: 'error',
        title: 'Resolve Failed',
        message: error.message || 'Failed to resolve SOS alert.',
      });
    } finally {
      setIsTriggering(false);
    }
  };

  const statusVariant = (status: string) => {
    switch (status) {
      case 'active': return 'danger';
      case 'resolved': return 'success';
      case 'cancelled': return 'gray';
      default: return 'info';
    }
  };

  return (
    <div className="space-y-4">
      {/* SOS Trigger Button */}
      <Button
        variant="danger"
        size="lg"
        fullWidth
        onClick={() => setShowConfirm(true)}
        isLoading={isTriggering && !triggeredAlert}
        leftIcon={<AlertCircle className="w-5 h-5" />}
        className="bg-red-600 text-white hover:bg-red-700 focus:ring-red-500 shadow-lg shadow-red-500/30"
      >
        SOS - Emergency
      </Button>

      {/* Confirmation Dialog */}
      <ConfirmModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleTriggerSOS}
        title="Trigger SOS Alert"
        message="This will send an emergency alert with your current location to trusted contacts and emergency services. Are you sure?"
        confirmText="Yes, Trigger SOS"
        cancelText="Cancel"
        variant="danger"
        isLoading={isTriggering && !triggeredAlert}
      />

      {/* Alert Status Display */}
      {triggeredAlert && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader
            title="SOS Alert Active"
            subtitle="Emergency services have been notified"
            action={
              <Badge variant="danger" size="sm">
                ACTIVE
              </Badge>
            }
          />
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-red-600" />
              <div>
                <p className="text-sm font-medium text-gray-900">Alert ID</p>
                <p className="text-sm text-gray-600">{triggeredAlert.alert_id}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-gray-600" />
              <div>
                <p className="text-sm font-medium text-gray-900">Triggered at</p>
                <p className="text-sm text-gray-600">{new Date(triggeredAlert.created_at).toLocaleString()}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleResolveAlert}
              isLoading={isTriggering && !!triggeredAlert}
              leftIcon={<CheckCircle className="w-4 h-4" />}
              className="bg-white text-red-600 border-red-200 hover:bg-red-100 focus:ring-red-200"
            >
              Resolve Alert
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Trusted Contacts List */}
      {showContacts && (
        <Card>
          <CardHeader
            title="Trusted Contacts"
            subtitle="Contacts who will be notified during an SOS alert"
          />
          <CardContent>
            {contactsLoading ? (
              <div className="flex items-center justify-center py-8 text-gray-500">
                <span className="animate-spin"></span> Loading contacts...
              </div>
            ) : trustedContacts.length === 0 ? (
              <div className="text-center py-8">
                <User className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                <p className="text-sm text-gray-500">No trusted contacts added yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {trustedContacts.map((contact, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <User className="w-4 h-4 text-gray-400" />
                      <span className="text-sm text-gray-700">{contact.name}</span>
                    </div>
                    <span className="text-sm text-gray-500">{contact.phone}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default SOSButton;
