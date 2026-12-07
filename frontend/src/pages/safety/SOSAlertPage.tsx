// SOSAlertPage.tsx - SOS Bantay Emergency Alerts Page
//
// Features:
// - SOS history (past alerts)
// - Active alerts display
// - Contact notification status
// - Resolve active alerts

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle, X, Clock, Phone, User, ChevronRight } from 'lucide-react';
import type { SOSAlert } from '../../types';
import { safetyApi } from '../../services/safetyApi';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { ConfirmModal } from '../../components/ui/Modal';
import { useToast } from '../../contexts/ToastContext';

interface SOSAlertPageProps {}

export const SOSAlertPage: React.FC<SOSAlertPageProps> = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [alerts, setAlerts] = useState<SOSAlert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [alertToResolve, setAlertToResolve] = useState<SOSAlert | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  const loadAlerts = useCallback(async () => {
    try {
      const response = await safetyApi.listSOSAlerts();
      setAlerts(response.alerts || []);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to load SOS alerts', message: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const activeAlerts = alerts.filter((a) => a.status === 'active');
  const resolvedAlerts = alerts.filter((a) => a.status === 'resolved');
  const cancelledAlerts = alerts.filter((a) => a.status === 'cancelled');

  const handleResolveAlert = async (alert: SOSAlert) => {
    setAlertToResolve(alert);
  };

  const confirmResolveAlert = async () => {
    if (!alertToResolve?.id) return;
    setIsResolving(true);
    try {
      await safetyApi.resolveSOSAlert(alertToResolve.id);
      showToast({ type: 'success', title: 'Alert Resolved', message: 'SOS alert has been resolved.' });
      setAlertToResolve(null);
      loadAlerts();
    } catch (error: any) {
      showToast({ type: 'error', title: 'Resolve Failed', message: error.message });
    } finally {
      setIsResolving(false);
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

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleString();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading SOS alerts...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/')} leftIcon={<ChevronRight className="w-4 h-4" />}>
                Back to Home
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant={activeAlerts.length > 0 ? 'danger' : 'success'} size="sm">
                {activeAlerts.length > 0 ? `${activeAlerts.length} Active Alert${activeAlerts.length > 1 ? 's' : ''}` : 'No Active Alerts'}
              </Badge>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">SOS Bantay</h1>
          <p className="text-gray-500 mt-1">Emergency alerts and trusted contact notifications.</p>
        </div>

        {/* Active Alerts */}
        {activeAlerts.length > 0 && (
          <Card>
            <CardHeader title="Active Alerts" subtitle="Alerts that require your attention" />
            <CardContent>
              <div className="space-y-3">
                {activeAlerts.map((alert) => (
                  <div key={alert.id} className="border border-red-100 bg-red-50 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-red-600" />
                        <span className="font-semibold text-red-900">Active SOS Alert</span>
                      </div>
                      <Badge variant="danger" size="sm">ACTIVE</Badge>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Alert ID</p>
                        <p className="font-medium text-gray-900 truncate">{alert.id}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Location</p>
                        <p className="font-medium text-gray-900">{alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Triggered</p>
                        <p className="font-medium text-gray-900">{formatDate(alert.created_at)}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Status</p>
                        <p className="font-medium text-gray-900">{alert.status}</p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleResolveAlert(alert)}
                      isLoading={isResolving && alertToResolve?.id === alert.id}
                      leftIcon={<CheckCircle className="w-4 h-4" />}
                      className="mt-3 bg-white text-red-600 border-red-200 hover:bg-red-100 focus:ring-red-200"
                    >
                      Mark as Resolved
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Alert History */}
        <Card>
          <CardHeader
            title="SOS History"
            subtitle={`Past alerts (${resolvedAlerts.length + cancelledAlerts.length})`}
          />
          <CardContent>
            {resolvedAlerts.length + cancelledAlerts.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                <p className="text-sm text-gray-500">No past SOS alerts.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {[...resolvedAlerts, ...cancelledAlerts].sort(
                  (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                ).map((alert) => (
                  <div key={alert.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        alert.status === 'resolved' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {alert.status === 'resolved' ? <CheckCircle className="w-4 h-4" /> : <X className="w-4 h-4" />}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">SOS Alert {alert.id.slice(0, 8)}...</p>
                        <p className="text-xs text-gray-500">{formatDate(alert.created_at)}</p>
                      </div>
                    </div>
                    <Badge variant={statusVariant(alert.status)} size="sm">
                      {alert.status.charAt(0).toUpperCase() + alert.status.slice(1)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Resolve Confirm Modal */}
      <ConfirmModal
        isOpen={alertToResolve !== null}
        onClose={() => setAlertToResolve(null)}
        onConfirm={confirmResolveAlert}
        title="Resolve SOS Alert"
        message="Are you sure you want to mark this SOS alert as resolved? This cannot be undone."
        confirmText="Resolve"
        cancelText="Keep Active"
        variant="danger"
        isLoading={isResolving}
      />
    </div>
  );
};

export default SOSAlertPage;
