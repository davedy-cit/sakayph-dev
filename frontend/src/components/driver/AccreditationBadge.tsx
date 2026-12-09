// Accreditation Badge Component
import React from 'react';
import QRCode from 'qrcode';
import { Shield, QrCode, Share2, Download, AlertTriangle, Clock, Copy } from 'lucide-react';
import type { DriverAccreditation, BadgeData } from '../../types';
import { Badge, StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Modal } from '../ui/Modal';

interface AccreditationBadgeProps {
  accreditation: DriverAccreditation | null;
  badgeData?: BadgeData | null;
  showQR?: boolean;
  onDownloadClick?: () => void;
  onShareClick?: () => void;
  className?: string;
}

export const AccreditationBadge: React.FC<AccreditationBadgeProps> = ({
  accreditation,
  badgeData,
  showQR = true,
  onDownloadClick,
  onShareClick,
  className = '',
}) => {
  const [showQRModal, setShowQRModal] = React.useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string | null>(null);

  if (!accreditation) {
    return (
      <Card className={`${className} text-center py-8`}>
        <Shield className="w-16 h-16 text-gray-300 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-1">Not Accredited</h3>
        <p className="text-gray-500 mb-4">Complete the accreditation process to get your Sertipikadong Manong badge</p>
        <Badge variant="gray" dot={true}>Pending</Badge>
      </Card>
    );
  }

  const isVerified = accreditation.accreditation_status === 'verified';
  const isExpired = accreditation.is_expired;
  const daysLeft = accreditation.days_until_expiry;

  // Generate QR code on the frontend from the verification URL when backend
  // does not provide a qr_code_url (e.g. qr_code_image was not saved)
  React.useEffect(() => {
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

  return (
    <Card className={className}>
      {/* Badge Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`
            w-14 h-14 rounded-xl flex items-center justify-center
            ${isVerified ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}
          `}>
            <Shield className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-xl font-semibold text-gray-900">{accreditation.driver_name}</h3>
            <p className="text-sm text-gray-500">LGU Accredited Driver</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge status={accreditation.accreditation_status} type="accreditation" />
        </div>
      </div>

      {/* Badge Details */}
      {isVerified && badgeData && (
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl p-4 mb-4 border border-green-100">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Badge Number</p>
              <p className="font-mono font-semibold text-gray-900">{badgeData.badge_number}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">LGU</p>
              <p className="font-medium text-gray-900">{badgeData.lgu_unit}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Issued</p>
              <p className="font-medium text-gray-900">{new Date(badgeData.issued_at).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Expires</p>
              <p className={`font-medium ${daysLeft <= 30 ? 'text-red-600' : 'text-gray-900'}`}>
                {new Date(badgeData.expires_at).toLocaleDateString()}
                {daysLeft <= 30 && <span className="ml-1 text-red-500">({daysLeft} days)</span>}
              </p>
            </div>
          </div>

          {/* QR Code */}
          {showQR && badgeData && (qrCodeDataUrl || badgeData.qr_code_url) && (
            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-20 h-20 bg-white rounded-lg p-2 border border-gray-200">
                  <img
                    src={qrCodeDataUrl || badgeData.qr_code_url!}
                    alt="QR Code"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Scan to Verify</p>
                  <p className="text-xs text-gray-500">Passengers can verify your badge</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<QrCode className="w-4 h-4" />}
                  onClick={() => setShowQRModal(true)}
                >
                  View QR
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="w-4 h-4" />}
                  onClick={onDownloadClick}
                >
                  Download
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Share2 className="w-4 h-4" />}
                  onClick={onShareClick}
                >
                  Share
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Status-specific info */}
      {!isVerified && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
            <div>
              <p className="font-medium text-yellow-800">
                {accreditation.accreditation_status === 'pending'
                  ? 'Application Submitted'
                  : accreditation.accreditation_status === 'document_review'
                  ? 'Under Document Review'
                  : accreditation.accreditation_status === 'rejected'
                  ? 'Application Rejected'
                  : 'Accreditation Expired'}
              </p>
              <p className="text-sm text-yellow-700 mt-1">
                {accreditation.accreditation_status === 'pending'
                  ? 'Your application is being processed. An LGU officer will review your documents soon.'
                  : accreditation.accreditation_status === 'document_review'
                  ? 'LGU officer is reviewing your documents. You may be asked to provide additional documents.'
                  : accreditation.accreditation_status === 'rejected'
                  ? `Reason: ${accreditation.rejection_reason || 'Not specified'}`
                  : 'Your accreditation has expired. Please apply for renewal.'}
              </p>
              {accreditation.lgu_officer_notes && (
                <p className="text-sm text-yellow-700 mt-2">
                  <strong>Officer Notes:</strong> {accreditation.lgu_officer_notes}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {isVerified && isExpired && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
            <div>
              <p className="font-medium text-red-800">Accreditation Expired</p>
              <p className="text-sm text-red-700 mt-1">
                Your accreditation expired on {new Date(accreditation.expires_at!).toLocaleDateString()}.
                You cannot go online until renewed.
              </p>
            </div>
          </div>
        </div>
      )}

      {isVerified && !isExpired && daysLeft <= 60 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-4">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-blue-600 mt-0.5" />
            <div>
              <p className="font-medium text-blue-800">Renewal Coming Up</p>
              <p className="text-sm text-blue-700 mt-1">
                Your accreditation expires in {daysLeft} days ({new Date(accreditation.expires_at!).toLocaleDateString()}).
                Start the renewal process early to avoid interruption.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Verification Link */}
      {isVerified && badgeData && (
        <div className="bg-gray-50 rounded-xl p-4">
          <p className="text-sm text-gray-600 mb-2">Verification Link for Passengers:</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={badgeData.verification_url}
              readOnly
              className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-mono text-gray-900"
              onClick={(e) => {
                const target = e.target as HTMLInputElement;
                target.select();
              }}
            />
            <Button
              variant="secondary"
              leftIcon={<Copy className="w-4 h-4" />}
              onClick={() => {
                navigator.clipboard.writeText(badgeData.verification_url);
              }}
            >
              Copy
            </Button>
          </div>
        </div>
      )}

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
          <p className="text-sm text-gray-600">
            Scan this code to verify your accreditation status
          </p>
          <div className="mt-4 flex gap-2 justify-center">
            <Button variant="secondary" onClick={onDownloadClick}>Download</Button>
            <Button variant="secondary" onClick={onShareClick}>Share</Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
};

// Small badge for dashboard/header
export const MiniAccreditationBadge: React.FC<{
  accreditation: DriverAccreditation | null;
  className?: string;
}> = ({ accreditation, className = '' }) => {
  if (!accreditation) {
    return (
      <Badge variant="gray" className={className} dot={true}>
        Not Accredited
      </Badge>
    );
  }

  return (
    <StatusBadge
      status={accreditation.accreditation_status}
      type="accreditation"
      className={className}
    />
  );
};