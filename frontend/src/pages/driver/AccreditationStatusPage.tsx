// Accreditation Status Page
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  CheckCircle, QrCode, Download, Clock, Copy, ArrowLeft, RefreshCw, ExternalLink,
  FileText, Upload, AlertTriangle
} from 'lucide-react';
import type { DriverAccreditation, BadgeData, DriverDocument } from '../../types';
import { driverApi } from '../../services/api';
import { AccreditationBadge } from '../../components/driver/AccreditationBadge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Spinner } from '../../components/ui/Spinner';
import { useToast } from '../../contexts/ToastContext';

export const AccreditationStatusPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [accreditation, setAccreditation] = useState<DriverAccreditation | null>(null);
  const [badgeData, setBadgeData] = useState<BadgeData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showQRModal, setShowQRModal] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);

  // Document resubmission state
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [resubmittingDocId, setResubmittingDocId] = useState<string | null>(null);
  const [resubmitFile, setResubmitFile] = useState<File | null>(null);
  const [resubmitDocId, setResubmitDocId] = useState<string | null>(null);
  const [resubmitNotes, setResubmitNotes] = useState('');

  const loadAccreditation = useCallback(async () => {
    try {
      const response = await driverApi.getAccreditation();
      setAccreditation(response);

      // Also fetch badge data if verified
      if (response.accreditation_status === 'verified') {
        try {
          const badge = await driverApi.getBadge();
          setBadgeData(badge);
        } catch (error) {
          console.warn('Could not fetch badge data:', error);
        }
      }
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load accreditation' });
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAccreditation();
  }, [loadAccreditation]);

  // Load documents for resubmission
  const loadDocuments = useCallback(async () => {
    setIsLoadingDocs(true);
    try {
      const response = await driverApi.listDocuments();
      setDocuments(response.results || []);
    } catch (error) {
      console.warn('Could not load documents:', error);
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  // Handle document resubmission
  const handleResubmit = async () => {
    if (!resubmitDocId || !resubmitFile) return;

    setIsResubmitting(true);
    try {
      const resubmittedDoc = await driverApi.resubmitDocument(resubmitDocId, resubmitFile, resubmitNotes);
      const count = resubmittedDoc?.resubmission_count || 0;
      showToast({
        type: 'info',
        title: 'Document Resubmitted',
        message: `This document has been resubmitted ${count} time(s). Please wait for LGU officer review.`,
      });
      setResubmitDocId(null);
      setResubmitFile(null);
      setResubmitNotes('');
      await loadDocuments();
      await loadAccreditation();
    } catch (error: any) {
      showToast({
        type: 'error',
        title: 'Failed to resubmit document',
        message: error.response?.data?.detail || error.message,
      });
    } finally {
      setIsResubmitting(false);
    }
  };

  // Generate QR code on the frontend from the verification URL when backend
  // does not provide a qr_code_url
  useEffect(() => {
    const generateQR = async () => {
      if (badgeData?.verification_url) {
        try {
          const dataUrl = await QRCode.toDataURL(badgeData.verification_url);
          setQrCodeDataUrl(dataUrl);
        } catch (error) {
          console.warn('Failed to generate QR code:', error);
        }
      }
    };
    generateQR();
  }, [badgeData?.verification_url]);

  const handleDownload = async () => {
    if (!badgeData) return;
    try {
      const blob = await driverApi.downloadBadge();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `sakay-badge-${badgeData.badge_number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast({ type: 'success', title: 'Badge downloaded' });
    } catch (error) {
      showToast({ type: 'error', title: 'Download failed' });
    }
  };

  const handleShare = () => {
    if (!badgeData) return;
    if (navigator.share) {
      navigator.share({
        title: 'My Sakay.ph Accreditation Badge',
        text: `Verify my accreditation: ${badgeData.verification_url}`,
        url: badgeData.verification_url,
      });
    } else {
      navigator.clipboard.writeText(badgeData.verification_url);
      showToast({ type: 'success', title: 'Verification link copied to clipboard' });
    }
  };

  const handleCopyLink = () => {
    if (!badgeData) return;
    navigator.clipboard.writeText(badgeData.verification_url);
    showToast({ type: 'success', title: 'Link copied to clipboard' });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading accreditation...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Back to Dashboard
            </Button>
            <h1 className="text-xl font-bold text-gray-900">Accreditation Status</h1>
            <div className="w-24" /> {/* spacer for alignment */}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Main Badge */}
        <AccreditationBadge
          accreditation={accreditation}
          badgeData={badgeData}
          showQR={true}
          onDownloadClick={handleDownload}
          onShareClick={handleShare}
        />

        {/* Verification Section */}
        {badgeData && (
          <Card className="mt-6">
            <CardHeader title="Public Verification" />
            <CardContent>
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-gray-600 mb-2">Share this link with passengers to verify your accreditation:</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={badgeData.verification_url}
                      readOnly
                      className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono text-gray-900"
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                    />
                    <Button variant="secondary" leftIcon={<Copy className="w-4 h-4" />} onClick={handleCopyLink}>
                      Copy Link
                    </Button>
                    <Button variant="outline" leftIcon={<ExternalLink className="w-4 h-4" />} onClick={() => window.open(badgeData.verification_url, '_blank')}>
                      Open
                    </Button>
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-100">
                  <p className="text-sm text-gray-600 mb-2">Or scan the QR code:</p>
                  <div className="flex items-center justify-center gap-4">
                    {badgeData && (qrCodeDataUrl || badgeData.qr_code_url) && (
                      <div className="w-40 h-40 bg-white rounded-lg p-2 border border-gray-200">
                        <img
                          src={qrCodeDataUrl || badgeData.qr_code_url!}
                          alt="QR Code for verification"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="text-center">
                      <Button variant="outline" leftIcon={<QrCode className="w-4 h-4" />} onClick={() => setShowQRModal(true)}>
                        View Large QR
                      </Button>
                      <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={handleDownload} className="mt-2 w-full sm:w-auto">
                        Download Badge
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Accreditation Timeline */}
        {accreditation && (
          <Card className="mt-6">
            <CardHeader title="Accreditation Timeline" />
            <CardContent>
              <div className="relative pl-4 border-l-2 border-gray-200">
                <TimelineItem
                  date={accreditation.created_at}
                  title="Application Submitted"
                  description="Your accreditation application was submitted for review"
                  status="completed"
                  isLast={false}
                />
                <TimelineItem
                  date={accreditation.updated_at}
                  title="Document Review Started"
                  description="LGU officer began reviewing your documents"
                  status={['document_review', 'verified', 'rejected'].includes(accreditation.accreditation_status) ? 'completed' : 'pending'}
                  isLast={false}
                />
                <TimelineItem
                  date={accreditation.verified_at}
                  title="Accreditation Verified"
                  description="Your accreditation was approved and badge issued"
                  status={accreditation.accreditation_status === 'verified' ? 'completed' : 'pending'}
                  isLast={!accreditation.expires_at}
                />
                {accreditation.expires_at && (
                  <TimelineItem
                    date={accreditation.expires_at}
                    title="Accreditation Expires"
                    description="Your accreditation will expire and needs renewal"
                    status={accreditation.is_expired ? 'completed' : 'pending'}
                    isLast={true}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Requirements Checklist */}
        <Card className="mt-6">
          <CardHeader title="Requirements Status" />
          <CardContent>
            <div className="space-y-3">
              <RequirementItem
                label="Valid Driver's License"
                status={accreditation?.license_expiry ? 'completed' : 'pending'}
                detail={accreditation?.license_expiry ? `Expires ${new Date(accreditation.license_expiry).toLocaleDateString()}` : 'Not submitted'}
              />
              <RequirementItem
                label="Vehicle Inspection Certificate"
                status={accreditation?.vehicle_inspection_expiry ? 'completed' : 'pending'}
                detail={accreditation?.vehicle_inspection_expiry ? `Expires ${new Date(accreditation.vehicle_inspection_expiry).toLocaleDateString()}` : 'Not submitted'}
              />
              <RequirementItem
                label="Franchise / Permit"
                status={accreditation?.franchise_expiry ? 'completed' : 'pending'}
                detail={accreditation?.franchise_expiry ? `Expires ${new Date(accreditation.franchise_expiry).toLocaleDateString()}` : 'Not submitted'}
              />
              <RequirementItem
                label="Medical Certificate"
                status={accreditation?.medical_expiry ? 'completed' : 'pending'}
                detail={accreditation?.medical_expiry ? `Expires ${new Date(accreditation.medical_expiry).toLocaleDateString()}` : 'Not submitted'}
              />
              <RequirementItem
                label="Police Clearance"
                status={accreditation?.police_clearance_expiry ? 'completed' : 'pending'}
                detail={accreditation?.police_clearance_expiry ? `Expires ${new Date(accreditation.police_clearance_expiry).toLocaleDateString()}` : 'Not submitted'}
              />
              <RequirementItem
                label="Training Certificate"
                status={accreditation?.training_certificates && accreditation.training_certificates.length > 0 ? 'completed' : 'pending'}
                detail={accreditation?.training_certificates && accreditation.training_certificates.length > 0
                  ? `${accreditation.training_certificates.length} certificate(s)`
                  : 'Not submitted'}
              />
            </div>
          </CardContent>
        </Card>

        {/* Document Resubmission */}
        {accreditation && documents.length > 0 && (
          <Card className="mt-6">
            <CardHeader
              title="Document Resubmission"
              subtitle="Resubmit rejected documents with corrected files"
            />
            <CardContent>
              {isLoadingDocs ? (
                <div className="text-center py-8">
                  <Spinner size="lg" />
                  <p className="mt-4 text-gray-600">Loading documents...</p>
                </div>
              ) : (
                <>
                  {documents.filter(d => d.status === 'rejected').length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                      <p className="text-lg font-medium text-gray-900 mb-1">No Rejected Documents</p>
                      <p className="text-gray-500">All your documents have been approved or are pending review.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-sm text-gray-500 mb-4">
                        The following documents were rejected. Please review the rejection notes and resubmit with corrected files.
                      </p>
                      {documents.filter(d => d.status === 'rejected').map(doc => (
                        <div key={doc.id} className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <FileText className="w-5 h-5 text-gray-400" />
                              <div>
                                <p className="font-medium text-gray-900">{doc.file_name}</p>
                                <p className="text-sm text-gray-500">{doc.document_type_display}</p>
                              </div>
                            </div>
                            <StatusBadge status={doc.status} type="document" size="sm" />
                          </div>

                          {doc.notes && (
                            <div className="mb-3 p-3 bg-red-50 border border-red-100 rounded-lg">
                              <p className="text-xs text-red-800 uppercase tracking-wide mb-1">Rejection Reason</p>
                              <p className="text-sm text-red-700">{doc.notes}</p>
                            </div>
                          )}

                          {doc.resubmission_count > 0 && (
                            <div className="mb-3 p-3 bg-amber-50 border border-amber-100 rounded-lg">
                              <p className="text-xs text-amber-800 uppercase tracking-wide mb-1">Resubmission Count</p>
                              <p className="text-sm text-amber-700 font-medium">
                                {doc.resubmission_count} time(s) resubmitted
                              </p>
                            </div>
                          )}

                          <div className="space-y-3">
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={(e) => {
                                if (e.target.files?.[0]) {
                                  setResubmitFile(e.target.files[0]);
                                  setResubmitDocId(doc.id);
                                }
                              }}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sakay-green focus:border-transparent text-sm disabled:bg-gray-100"
                              disabled={isResubmitting && resubmittingDocId === doc.id}
                            />
                            <Input
                              label="Resubmission Notes (optional)"
                              value={resubmitNotes}
                              onChange={(e) => setResubmitNotes(e.target.value)}
                              helperText="Add notes explaining what you corrected"
                              disabled={isResubmitting && resubmittingDocId === doc.id}
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={handleResubmit}
                              disabled={!resubmitFile || isResubmitting || resubmittingDocId === doc.id}
                              isLoading={isResubmitting && resubmittingDocId === doc.id}
                              leftIcon={<Upload className="w-4 h-4" />}
                            >
                              {resubmittingDocId === doc.id ? 'Resubmitting...' : 'Resubmit Document'}
                            </Button>
                            {resubmitDocId === doc.id && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setResubmitDocId(null);
                                  setResubmitFile(null);
                                  setResubmitNotes('');
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* LGU Info */}
        {accreditation && (
          <Card className="mt-6">
            <CardHeader title="LGU Information" />
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InfoRow label="LGU Unit" value={accreditation.lgu_unit_name || 'Not assigned'} />
                <InfoRow label="Badge Number" value={badgeData?.badge_number || 'Not issued'} />
                <InfoRow label="Officer" value={accreditation.lgu_officer_name || 'Not assigned'} />
                <InfoRow label="Review Notes" value={accreditation.lgu_officer_notes || 'No notes'} />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Actions */}
        <div className="mt-6 flex flex-wrap gap-3 justify-center">
          <Button variant="secondary" onClick={loadAccreditation} leftIcon={<RefreshCw className="w-4 h-4" />}>
            Refresh Status
          </Button>
          {accreditation?.accreditation_status === 'rejected' && (
            <Button variant="primary" onClick={() => navigate('/driver/registration')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Re-apply
            </Button>
          )}
          {accreditation?.accreditation_status === 'verified' && accreditation?.is_expired && (
            <Button variant="primary" onClick={() => navigate('/driver/registration')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Apply for Renewal
            </Button>
          )}
        </div>
      </main>

      {/* QR Modal */}
      <Modal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        title="Verification QR Code"
        size="sm"
      >
        <div className="text-center">
          {(qrCodeDataUrl || badgeData?.qr_code_url) && (
            <img
              src={qrCodeDataUrl || badgeData?.qr_code_url!}
              alt="QR Code for verification"
              className="w-64 h-64 mx-auto mb-4 bg-white p-4 rounded-lg border"
            />
          )}
          <p className="text-sm text-gray-600 mb-4">
            Scan this code to verify your accreditation status
          </p>
          <div className="flex gap-2 justify-center">
            <Button variant="secondary" onClick={handleDownload}>Download</Button>
            <Button variant="secondary" onClick={handleShare}>Share</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

// Timeline Item Component
interface TimelineItemProps {
  date: string | null | undefined;
  title: string;
  description: string;
  status: 'completed' | 'pending';
  isLast: boolean;
}

const TimelineItem: React.FC<TimelineItemProps> = ({ date, title, description, status, isLast }) => {
  const Icon = status === 'completed' ? CheckCircle : Clock;
  const iconColor = status === 'completed' ? 'text-green-500' : 'text-gray-400';
  const lineClass = isLast ? 'hidden' : (status === 'completed' ? 'bg-green-500' : 'bg-gray-200');

  return (
    <div className="relative pb-6 sm:pb-8 last:pb-0">
      <div className="absolute left-0 top-0 w-6 h-6 flex items-center justify-center bg-white rounded-full border-2 border-gray-200 z-10">
        <Icon className={`w-3 h-3 ${iconColor}`} />
      </div>
      <div className={`absolute left-2 top-6 bottom-0 w-0.5 ${lineClass}`} />
      <div className="ml-6">
        <div className="flex items-center justify-between">
          <h4 className="font-medium text-gray-900">{title}</h4>
          {date && (
            <span className="text-sm text-gray-500 whitespace-nowrap">
              {new Date(date).toLocaleDateString()}
            </span>
          )}
        </div>
        <p className="text-sm text-gray-500 mt-0.5">{description}</p>
      </div>
    </div>
  );
};

// Requirement Item Component
interface RequirementItemProps {
  label: string;
  status: 'completed' | 'pending';
  detail: string;
}

const RequirementItem: React.FC<RequirementItemProps> = ({ label, status, detail }) => {
  return (
    <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-lg">
      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${status === 'completed' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}`}>
        {status === 'completed' ? <CheckCircle className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
      </div>
      <div className="flex-1">
        <p className="font-medium text-gray-900">{label}</p>
        <p className="text-sm text-gray-500">{detail}</p>
      </div>
      <StatusBadge status={status === 'completed' ? 'verified' : 'pending'} type={status === 'completed' ? 'accreditation' : 'document'} />
    </div>
  );
};

// Info Row Component
interface InfoRowProps {
  label: string;
  value: string;
}

const InfoRow: React.FC<InfoRowProps> = ({ label, value }) => (
  <div>
    <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
    <p className="font-medium text-gray-900 mt-0.5">{value}</p>
  </div>
);