// Document Uploader Component
import React from 'react';
import { FileText, ImageIcon, X, Eye, Download, Calendar } from 'lucide-react';
import type { DriverDocument, DocumentType } from '../../types';
import { FileUpload } from '../ui/FileUpload';
import { Badge, StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Modal } from '../ui/Modal';

interface DocumentUploaderProps {
  documents: DriverDocument[];
  onUpload: (document_type: DocumentType, file: File, expiry_date?: string) => void;
  onDelete: (id: string) => void;
  onView?: (document: DriverDocument) => void;
  onDownload?: (document: DriverDocument) => void;
  canUpload?: boolean;
  className?: string;
}

const documentTypeConfig: Record<DocumentType, { label: string; icon: React.ComponentType<{ className?: string }>; accept: string }> = {
  license: { label: 'Driver License', icon: ImageIcon, accept: 'image/*,application/pdf' },
  accreditation: { label: 'Accreditation Certificate', icon: FileText, accept: 'image/*,application/pdf' },
  vehicle_inspection: { label: 'Vehicle Inspection', icon: FileText, accept: 'image/*,application/pdf' },
  franchise: { label: 'Franchise/Permit', icon: FileText, accept: 'image/*,application/pdf' },
  training: { label: 'Training Certificate', icon: FileText, accept: 'image/*,application/pdf' },
  medical: { label: 'Medical Certificate', icon: FileText, accept: 'image/*,application/pdf' },
  police_clearance: { label: 'Police Clearance', icon: FileText, accept: 'image/*,application/pdf' },
  other: { label: 'Other Document', icon: FileText, accept: 'image/*,application/pdf' },
};

const requiredDocuments: DocumentType[] = ['license', 'vehicle_inspection', 'franchise'];

export const DocumentUploader: React.FC<DocumentUploaderProps> = ({
  documents,
  onUpload,
  onDelete,
  onView,
  onDownload,
  canUpload = true,
  className = '',
}) => {
  const [viewingDoc, setViewingDoc] = React.useState<DriverDocument | null>(null);

  const getUploadedDoc = (type: DocumentType) => documents.find(d => d.document_type === type);
  const isRequired = (type: DocumentType) => requiredDocuments.includes(type);

  const handleView = (doc: DriverDocument) => {
    setViewingDoc(doc);
    onView?.(doc);
  };

  const handleDownload = (doc: DriverDocument) => {
    if (doc.file_url) {
      const link = document.createElement('a');
      link.href = doc.file_url;
      link.download = doc.file_name;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    onDownload?.(doc);
  };

  return (
    <div className={className}>
      {/* Document Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(documentTypeConfig).map(([type, config]) => {
          const docType = type as DocumentType;
          const doc = getUploadedDoc(docType);
          const isUploaded = !!doc;
          const isExpired = doc?.is_expired;

          return (
            <Card key={type} className={`relative ${!canUpload && isUploaded ? 'opacity-75' : ''}`}>
              <div className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <config.icon className="w-5 h-5 text-gray-400" />
                    <div>
                      <p className="font-medium text-gray-900 text-sm">{config.label}</p>
                      {isRequired(docType) && (
                        <Badge variant="gray" size="sm">Required</Badge>
                      )}
                    </div>
                  </div>

                  {doc && (
                    <StatusBadge status={doc.status} type="document" />
                  )}
                </div>

                {isUploaded && doc ? (
                  <div className="space-y-3">
                    {/* File Info */}
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <config.icon className="w-8 h-8 text-sakay-green" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{doc.file_name}</p>
                        <p className="text-xs text-gray-500">
                          {(doc.file_size / 1024).toFixed(1)} KB • {doc.mime_type}
                        </p>
                        {doc.expiry_date && (
                          <p className={`text-xs mt-1 flex items-center gap-1 ${isExpired ? 'text-red-600' : 'text-gray-500'}`}>
                            <Calendar className="w-3 h-3" />
                            Expires: {new Date(doc.expiry_date).toLocaleDateString()}
                            {isExpired && ' (EXPIRED)'}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      {doc.file_url && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Eye className="w-3 h-3" />}
                            onClick={() => handleView(doc)}
                          >
                            View
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Download className="w-3 h-3" />}
                            onClick={() => handleDownload(doc)}
                          >
                            Download
                          </Button>
                        </>
                      )}
                      {canUpload && (
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<X className="w-3 h-3" />}
                          onClick={() => onDelete(doc.id)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-sm text-gray-500 mb-3">No document uploaded</p>
                    {canUpload && (
                      <FileUpload
                        field={docType}
                        label="Upload"
                        accept={config.accept}
                        onFileSelect={(files) => {
                          if (files.length > 0) {
                            onUpload(docType, files[0]);
                          }
                        }}
                      />
                    )}
                    {!canUpload && (
                      <p className="text-xs text-gray-400">Complete previous steps to upload</p>
                    )}
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Document List Table (alternative view) */}
      <div className="mt-6 hidden lg:block">
        <h4 className="font-medium text-gray-900 mb-3">All Documents</h4>
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Document</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">File</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Expiry</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {documents.map((doc) => {
                const docConfig = documentTypeConfig[doc.document_type];
                const Icon = docConfig?.icon;
                return (
                <tr key={doc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {Icon && <Icon className="w-5 h-5 text-gray-400" />}
                      <span className="text-sm font-medium text-gray-900">
                        {docConfig?.label}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={doc.status} type="document" />
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-gray-600 truncate max-w-xs">{doc.file_name}</span>
                  </td>
                  <td className="px-4 py-3">
                    {doc.expiry_date ? (
                      <span className={`text-sm ${doc.is_expired ? 'text-red-600' : 'text-gray-600'}`}>
                        {new Date(doc.expiry_date).toLocaleDateString()}
                        {doc.is_expired && ' (Expired)'}
                      </span>
                    ) : (
                      <span className="text-sm text-gray-400">No expiry</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {doc.file_url && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => handleView(doc)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDownload(doc)}>
                            <Download className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                      {canUpload && (
                        <Button variant="ghost" size="sm" onClick={() => onDelete(doc.id)} className="text-red-600 hover:bg-red-50">
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
              })}
              {documents.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                    No documents uploaded yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Document Viewer Modal */}
      <Modal
        isOpen={!!viewingDoc}
        onClose={() => setViewingDoc(null)}
        title={viewingDoc?.file_name}
        size="lg"
      >
        {viewingDoc && viewingDoc.file_url && (
          <div className="text-center">
            {viewingDoc.mime_type.startsWith('image/') ? (
              <img
                src={viewingDoc.file_url}
                alt={viewingDoc.file_name}
                className="max-w-full max-h-[60vh] rounded-lg shadow-lg"
              />
            ) : (
              <div className="flex flex-col items-center justify-center py-12">
                <FileText className="w-16 h-16 text-gray-300 mb-4" />
                <p className="text-gray-600">PDF Document - <a href={viewingDoc.file_url} target="_blank" rel="noopener noreferrer" className="text-sakay-green hover:underline">Open in new tab</a></p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

// Simple document list for LGU officer review
// When onApprove/onReject are provided, shows per-document approve/reject buttons
export const DocumentReviewList: React.FC<{
  documents: DriverDocument[];
  onView: (document: DriverDocument) => void;
  onApprove?: (document: DriverDocument, notes: string) => void;
  onReject?: (document: DriverDocument, notes: string) => void;
  reviewingDocId?: string | null;
  reviewNotes?: Record<string, string>;
  onNotesChange?: (docId: string, notes: string) => void;
}> = ({ documents, onView, onApprove, onReject, reviewingDocId, reviewNotes = {}, onNotesChange }) => {
  const canReview = !!onApprove && !!onReject;

  // Inline document viewer state
  const [viewingDoc, setViewingDoc] = React.useState<DriverDocument | null>(null);

  return (
    <>
    <div className="space-y-3">
      {documents.map((doc) => {
        const isReviewing = reviewingDocId === doc.id;
        const docNotes = reviewNotes[doc.id] || '';
        const isPending = doc.status === 'pending';

        return (
          <Card key={doc.id} className={`p-4 ${isReviewing ? 'border-sakay-green' : ''}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                  <FileText className="w-5 h-5 text-gray-500" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">{doc.file_name}</p>
                  <p className="text-sm text-gray-500">
                    {documentTypeConfig[doc.document_type]?.label} • {(doc.file_size / 1024).toFixed(1)} KB
                    {doc.reviewed_at && (
                      <span className="text-xs text-gray-400 ml-2">• Reviewed {new Date(doc.reviewed_at).toLocaleDateString()}</span>
                    )}
                  </p>
                  {doc.notes && (
                    <p className="text-xs text-gray-500 mt-1">{doc.notes}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <StatusBadge status={doc.status} type="document" />

                {canReview && isPending ? (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isReviewing}
                      onClick={() => {
                        const notes = window.prompt(`Add approval notes for "${doc.file_name}" (optional):`, '');
                        onApprove?.(doc, notes || '');
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={isReviewing}
                      onClick={() => {
                        const notes = window.prompt(`Enter rejection reason for "${doc.file_name}" (required):`, '');
                        if (notes !== null && notes.trim()) {
                          onReject?.(doc, notes.trim());
                        } else if (notes !== null) {
                          // User clicked OK with empty or only whitespace
                          // We'll let the backend handle validation, but show a visual hint
                          onReject?.(doc, '');
                        }
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    {!isPending && (
                      <Badge variant="gray" size="sm" className="text-xs">
                        Reviewed
                      </Badge>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => setViewingDoc(doc)}>
                      View
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </Card>
        );
      })}
      {documents.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          No documents submitted yet
        </div>
      )}
    </div>

    {/* Document Viewer Modal */}
    <Modal
      isOpen={!!viewingDoc}
      onClose={() => setViewingDoc(null)}
      title={viewingDoc?.file_name}
      size="lg"
    >
      {viewingDoc && viewingDoc.file_url && (
        <div className="text-center">
          {viewingDoc.mime_type.startsWith('image/') ? (
            <img
              src={viewingDoc.file_url}
              alt={viewingDoc.file_name}
              className="max-w-full max-h-[60vh] rounded-lg shadow-lg"
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-12">
              <FileText className="w-16 h-16 text-gray-300 mb-4" />
              <p className="text-gray-600">
                PDF Document -{' '}
                <a
                  href={viewingDoc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sakay-green hover:underline"
                >
                  Open in new tab
                </a>
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
    </>
  );
};