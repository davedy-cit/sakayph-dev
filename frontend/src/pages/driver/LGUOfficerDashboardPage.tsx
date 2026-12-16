// LGU Officer Dashboard Page
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, FileText, CheckCircle, XCircle,
  Search, Eye, Clock,
  MapPin, BadgePercent, Calendar, Settings, LogOut
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ConfirmModal } from '../../components/ui/Modal';
import type { DriverAccreditation, DriverDocument, PaginatedResponse } from '../../types';
import { lguApi } from '../../services/api';
import { MiniAccreditationBadge } from '../../components/driver/AccreditationBadge';
import { DocumentReviewList } from '../../components/driver/DocumentUploader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useToast } from '../../contexts/ToastContext';

export const LGUOfficerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  // State
  const [applications, setApplications] = useState<DriverAccreditation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, page_size: 10, total: 0, total_pages: 1 });
  const [filters, setFilters] = useState({
    status: '',
    lgu_unit: '',
    search: '',
    sort: '-created_at',
  });
  const [selectedApplication, setSelectedApplication] = useState<DriverAccreditation | null>(null);
  const [selectedDocuments, setSelectedDocuments] = useState<DriverDocument[]>([]);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject' | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [reviewingDocumentId, setReviewingDocumentId] = useState<string | null>(null);
  const [documentReviewNotes, setDocumentReviewNotes] = useState<Record<string, string>>({});
  const [finalizeNotes, setFinalizeNotes] = useState('');
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [stats, setStats] = useState({
    pending: 0,
    document_review: 0,
    verified: 0,
    rejected: 0,
    total: 0,
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // Load applications
  const loadApplications = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = {
        page: pagination.page,
        page_size: pagination.page_size,
        status: filters.status || undefined,
        search: filters.search || undefined,
        ordering: filters.sort,
      };
      const response: PaginatedResponse<DriverAccreditation> = await lguApi.listPendingAccreditations(params);
      setApplications(response.results);
      if (response.count !== undefined) {
        setPagination(prev => ({ ...prev, total: response.count, total_pages: Math.ceil(response.count / pagination.page_size) }));
      }
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load applications' });
    } finally {
      setIsLoading(false);
    }
  }, [pagination.page, pagination.page_size, filters, showToast]);

  // Load stats - compute from applications
  const loadStats = useCallback(async () => {
    try {
      const response: PaginatedResponse<DriverAccreditation> = await lguApi.listAccreditations({ page_size: 1000 });
      const allApps = response.results;
      setStats({
        total: allApps.length,
        pending: allApps.filter(a => a.accreditation_status === 'pending').length,
        document_review: allApps.filter(a => a.accreditation_status === 'document_review').length,
        verified: allApps.filter(a => a.accreditation_status === 'verified').length,
        rejected: allApps.filter(a => a.accreditation_status === 'rejected').length,
      });
    } catch (error) {
      console.warn('Could not load stats:', error);
    }
  }, []);

  // Load documents for selected application
  const loadDocuments = useCallback(async (applicationId: string) => {
    setIsLoadingDocs(true);
    try {
      const response: PaginatedResponse<DriverDocument> = await lguApi.listPendingDocuments({ application: applicationId });
      setSelectedDocuments(response.results);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load documents' });
    } finally {
      setIsLoadingDocs(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadApplications();
    loadStats();
  }, [loadApplications, loadStats]);

  const handleReview = async (application: DriverAccreditation, action: 'approve' | 'reject') => {
    setSelectedApplication(application);
    setReviewAction(action);
    setReviewNotes('');
    setShowReviewModal(true);
    await loadDocuments(application.id);
  };

  const handleViewDocuments = async (application: DriverAccreditation) => {
    setSelectedApplication(application);
    await loadDocuments(application.id);
    setShowReviewModal(true);
    setReviewAction(null); // Just viewing
  };

  const handleSubmitReview = async () => {
    if (!selectedApplication || !reviewAction) return;
    if (reviewAction === 'reject' && !reviewNotes.trim()) {
      showToast({ type: 'error', title: 'Rejection reason is required' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (reviewAction === 'approve') {
        await lguApi.approveAccreditation(selectedApplication.id, reviewNotes);
        showToast({ type: 'success', title: 'Application approved' });
      } else {
        await lguApi.rejectAccreditation(selectedApplication.id, reviewNotes);
        showToast({ type: 'success', title: 'Application rejected' });
      }
      setShowReviewModal(false);
      setSelectedApplication(null);
      setReviewAction(null);
      loadApplications();
      loadStats();
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to submit review', message: error.response?.data?.error?.message || error.response?.data?.detail || undefined });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Per-document approve
  const handleDocumentApprove = async (doc: DriverDocument, notes: string) => {
    setReviewingDocumentId(doc.id);
    setDocumentReviewNotes(prev => ({ ...prev, [doc.id]: notes }));
    try {
      await lguApi.approveDocument(doc.id, notes);
      showToast({ type: 'success', title: `Document "${doc.file_name}" approved` });

      // Compute updated documents and update state
      const updatedDocs = selectedDocuments.map(d =>
        d.id === doc.id
          ? { ...d, status: 'approved' as const, reviewed_by_name: 'You', reviewed_at: new Date().toISOString() }
          : d
      );
      setSelectedDocuments(updatedDocs);

      // Auto-finalize accreditation when all documents are approved via per-document review
      // Keep the modal open so the officer can still see all submitted documents
      const allReviewed = updatedDocs.every(d => d.status !== 'pending');
      const allApproved = updatedDocs.every(d => d.status === 'approved');
      if (allReviewed && allApproved && selectedApplication) {
        try {
          await lguApi.approveAccreditation(selectedApplication.id, finalizeNotes.trim());
          showToast({ type: 'success', title: 'Accreditation verified — all documents approved' });
          loadApplications();
          loadStats();
        } catch (error: any) {
          showToast({ type: 'error', title: 'Failed to finalize accreditation', message: error.response?.data?.error?.message || error.response?.data?.detail || undefined });
        }
      }
    } catch (error: any) {
      showToast({ type: 'error', title: `Failed to approve "${doc.file_name}"`, message: error.response?.data?.error?.message || error.response?.data?.detail || undefined });
    } finally {
      setReviewingDocumentId(null);
    }
  };

  // Per-document reject
  const handleDocumentReject = async (doc: DriverDocument, notes: string) => {
    setReviewingDocumentId(doc.id);
    setDocumentReviewNotes(prev => ({ ...prev, [doc.id]: notes }));
    try {
      await lguApi.rejectDocument(doc.id, notes);
      showToast({ type: 'warning', title: `Document "${doc.file_name}" rejected` });
      setSelectedDocuments(prev =>
        prev.map(d =>
          d.id === doc.id
            ? { ...d, status: 'rejected' as const, reviewed_by_name: 'You', reviewed_at: new Date().toISOString() }
            : d
        )
      );
    } catch (error: any) {
      showToast({ type: 'error', title: `Failed to reject "${doc.file_name}"`, message: error.response?.data?.error?.message || error.response?.data?.detail || undefined });
    } finally {
      setReviewingDocumentId(null);
    }
  };

  // Reset per-document review state when modal closes
  const resetDocumentReviewState = () => {
    setReviewingDocumentId(null);
    setDocumentReviewNotes({});
    setFinalizeNotes('');
  };

  // Finalize accreditation based on per-document reviews
  const handleFinalizeReview = async () => {
    if (!selectedApplication) return;

    const allReviewed = selectedDocuments.every(d => d.status !== 'pending');
    if (!allReviewed) {
      showToast({ type: 'error', title: 'Please review all documents before finalizing' });
      return;
    }

    const allApproved = selectedDocuments.every(d => d.status === 'approved');
    const anyRejected = selectedDocuments.some(d => d.status === 'rejected');

    // Require notes if any document was rejected
    if (anyRejected && !finalizeNotes.trim()) {
      showToast({ type: 'error', title: 'Final rejection reason is required' });
      return;
    }

    setIsFinalizing(true);
    try {
      if (allApproved) {
        await finalizeApprovedAccreditation();
      } else {
        await lguApi.rejectAccreditation(selectedApplication.id, finalizeNotes.trim());
        showToast({ type: 'success', title: 'Accreditation rejected — document issues found' });
        setShowReviewModal(false);
        setSelectedApplication(null);
        setReviewAction(null);
        setSelectedDocuments([]);
        resetDocumentReviewState();
        loadApplications();
        loadStats();
      }
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to finalize review', message: error.response?.data?.error?.message || error.response?.data?.detail || undefined });
    } finally {
      setIsFinalizing(false);
    }
  };

  // Finalize accreditation with approve action (used by manual Finalize Review and auto-finalize after per-document approval)
  const finalizeApprovedAccreditation = async () => {
    if (!selectedApplication) return;
    setIsFinalizing(true);
    try {
      await lguApi.approveAccreditation(selectedApplication.id, finalizeNotes.trim());
      showToast({ type: 'success', title: 'Accreditation verified — all documents approved' });
      setShowReviewModal(false);
      setSelectedApplication(null);
      setReviewAction(null);
      setSelectedDocuments([]);
      resetDocumentReviewState();
      loadApplications();
      loadStats();
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to finalize review', message: error.response?.data?.error?.message || error.response?.data?.detail || undefined });
    } finally {
      setIsFinalizing(false);
    }
  };


  if (isLoading && applications.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-gray-900">LGU Officer Dashboard</h1>
              <Badge variant="primary" className="text-xs">
                {user?.lgu_unit_name || 'LGU Officer'}
              </Badge>
            </div>

            <div className="flex items-center gap-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')}>
                <Settings className="w-4 h-4" />
                Driver View
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowLogoutConfirm(true)}>
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <StatCard
            title="Total Applications"
            value={stats.total}
            icon={Users}
            color="blue"
            trend={{ value: stats.total, label: 'all time' }}
          />
          <StatCard
            title="Pending Review"
            value={stats.pending + stats.document_review}
            icon={Clock}
            color="yellow"
            trend={{ value: stats.pending, label: 'new', subValue: stats.document_review, subLabel: 'doc review' }}
          />
          <StatCard
            title="Approved"
            value={stats.verified}
            icon={CheckCircle}
            color="green"
            trend={{ value: stats.verified, label: 'verified' }}
          />
          <StatCard
            title="Rejected"
            value={stats.rejected}
            icon={XCircle}
            color="red"
            trend={{ value: stats.rejected, label: 'rejected' }}
          />
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <Input
                  placeholder="Search by name, badge number..."
                  value={filters.search}
                  onChange={(e) => { setFilters(prev => ({ ...prev, search: e.target.value })); setPagination(prev => ({ ...prev, page: 1 })); }}
                  leftIcon={<Search className="w-4 h-4" />}
                />
              </div>
              <Select
                value={filters.status}
                onChange={(e) => { setFilters(prev => ({ ...prev, status: e.target.value })); setPagination(prev => ({ ...prev, page: 1 })); }}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'document_review', label: 'Document Review' },
                  { value: 'verified', label: 'Verified' },
                  { value: 'rejected', label: 'Rejected' },
                  { value: 'expired', label: 'Expired' },
                ]}
                className="w-full sm:w-48"
              />
              <Select
                value={filters.sort}
                onChange={(e) => setFilters(prev => ({ ...prev, sort: e.target.value }))}
                options={[
                  { value: '-created_at', label: 'Newest First' },
                  { value: 'created_at', label: 'Oldest First' },
                  { value: '-updated_at', label: 'Recently Updated' },
                  { value: 'driver_name', label: 'Name A-Z' },
                ]}
                className="w-full sm:w-48"
              />
            </div>
          </CardContent>
        </Card>

        {/* Applications List */}
        <Card>
          <CardHeader
            title="Accreditation Applications"
            subtitle={`${pagination.total} total • Showing ${applications.length} per page`}
          />
          <CardContent>
            {isLoading && applications.length === 0 ? (
              <div className="text-center py-8">
                <div className="w-8 h-8 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-gray-600">Loading applications...</p>
              </div>
            ) : applications.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-1">No Applications Found</h3>
                <p className="text-gray-500 mb-6">No accreditation applications match your filters</p>
                <Button variant="outline" onClick={() => { setFilters({ ...filters, status: '', search: '' }); setPagination(prev => ({ ...prev, page: 1 })); }}>
                  Clear Filters
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {applications.map(app => (
                  <ApplicationRow
                    key={app.id}
                    application={app}
                    onReview={handleReview}
                    onViewDocuments={handleViewDocuments}
                  />
                ))}
              </div>
            )}

            {/* Pagination */}
            {pagination.total_pages > 1 && (
              <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-100">
                <p className="text-sm text-gray-500">
                  Page {pagination.page} of {pagination.total_pages} ({pagination.total} total)
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === 1}
                    onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === pagination.total_pages}
                    onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Review Modal */}
      <Modal
        isOpen={showReviewModal}
        onClose={() => {
          setShowReviewModal(false);
          setSelectedApplication(null);
          setReviewAction(null);
          setSelectedDocuments([]);
          resetDocumentReviewState();
        }}
        title={reviewAction ? `${reviewAction === 'approve' ? 'Approve' : 'Reject'} Application` : 'Application Details'}
        size="xl"
      >
        {selectedApplication && (
          <div className="space-y-6">
            {/* Driver Info */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center">
                    <Users className="w-8 h-8 text-gray-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-gray-900">{selectedApplication.driver_name}</h3>
                    <p className="text-gray-500">{selectedApplication.driver_phone}</p>
                    <p className="text-gray-500">Badge: {selectedApplication.badge_number}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">LGU Unit</p>
                    <p className="font-medium">{selectedApplication.lgu_unit_name}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Status</p>
                    <p className="font-medium capitalize">{selectedApplication.accreditation_status_display}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Applied</p>
                    <p className="font-medium">{new Date(selectedApplication.created_at).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Expires</p>
                    <p className="font-medium">
                      {selectedApplication.expires_at ? new Date(selectedApplication.expires_at).toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                </div>

                <MiniAccreditationBadge accreditation={selectedApplication} />
              </div>

              <div className="space-y-3">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Current Status</p>
                  <StatusBadge status={selectedApplication.accreditation_status} type="accreditation" className="mt-1" />
                </div>
                {selectedApplication.lgu_officer_notes && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-xs text-blue-800 uppercase tracking-wide mb-1">Officer Notes</p>
                    <p className="text-sm text-blue-700">{selectedApplication.lgu_officer_notes}</p>
                  </div>
                )}
                {selectedApplication.rejection_reason && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                    <p className="text-xs text-red-800 uppercase tracking-wide mb-1">Rejection Reason</p>
                    <p className="text-sm text-red-700">{selectedApplication.rejection_reason}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Documents */}
            <div className="border-t border-gray-100 pt-6">
              <h4 className="font-medium text-gray-900 mb-4">Submitted Documents</h4>
              {isLoadingDocs ? (
                <div className="text-center py-8">
                  <div className="w-8 h-8 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                  <p className="text-gray-600">Loading documents...</p>
                </div>
              ) : (
                <>
                  <DocumentReviewList
                    documents={selectedDocuments}
                    onView={(doc) => window.open(doc.file_url, '_blank')}
                    onApprove={handleDocumentApprove}
                    onReject={handleDocumentReject}
                    reviewingDocId={reviewingDocumentId}
                    reviewNotes={documentReviewNotes}
                  />

                  {/* Finalize Review Section (shown when all documents reviewed in View Docs mode) */}
                  {reviewAction === null && selectedDocuments.length > 0 && selectedDocuments.every(d => d.status !== 'pending') && (
                    <div className="mt-6 pt-6 border-t border-gray-100">
                      <h4 className="font-medium text-gray-900 mb-4">Finalize Review</h4>
                      <div className="flex items-center gap-3 mb-4">
                        <Badge variant={selectedDocuments.every(d => d.status === 'approved') ? 'success' : 'danger'} className="px-3 py-1">
                          {selectedDocuments.every(d => d.status === 'approved') ? 'All Documents Approved' : 'Some Documents Rejected'}
                        </Badge>
                        <span className="text-sm text-gray-500">
                          {selectedDocuments.filter(d => d.status === 'approved').length} approved •
                          {selectedDocuments.filter(d => d.status === 'rejected').length} rejected
                        </span>
                      </div>
                      <textarea
                        value={finalizeNotes}
                        onChange={(e) => setFinalizeNotes(e.target.value)}
                        placeholder={selectedDocuments.some(d => d.status === 'rejected') ? 'Required: Enter final rejection reason...' : 'Optional: Add final notes...'}
                        rows={3}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sakay-green focus:border-transparent text-sm"
                      />
                      <div className="flex justify-end gap-3 mt-4">
                        <Button variant="secondary" onClick={() => { setFinalizeNotes(''); }}>
                          Cancel
                        </Button>
                        <Button
                          variant={selectedDocuments.some(d => d.status === 'rejected') ? 'danger' : 'primary'}
                          onClick={handleFinalizeReview}
                          disabled={isFinalizing || (selectedDocuments.some(d => d.status === 'rejected') && !finalizeNotes.trim())}
                        >
                          {isFinalizing ? 'Finalizing...' : 'Finalize Review'}
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Registered Vehicles */}
            {selectedApplication && selectedApplication.vehicles && selectedApplication.vehicles.length > 0 && (
              <div className="border-t border-gray-100 pt-6">
                <h4 className="font-medium text-gray-900 mb-4">Registered Vehicles</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {selectedApplication.vehicles.map((v) => (
                    <div key={v.id} className="p-4 bg-gray-50 border border-gray-100 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${v.status === 'active' ? 'bg-green-100 text-green-700' : v.status === 'maintenance' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'}`}>
                          {v.status_display}
                        </span>
                        {v.is_primary && (
                          <span className="text-xs font-medium text-sakay-green bg-green-50 px-2 py-0.5 rounded">Primary</span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-gray-900 truncate">{v.plate_number}</p>
                      <p className="text-sm text-gray-600 capitalize">{v.vehicle_type_display}</p>
                      <p className="text-sm text-gray-600">{v.brand} {v.model}</p>
                      <p className="text-sm text-gray-600">Year: {v.year} • Seats: {v.seat_capacity}</p>
                      <div className="space-y-1 mt-3">
                        <p className="text-xs text-gray-500">OR Expiry</p>
                        <p className="text-sm text-gray-600">{v.or_expiry || 'N/A'}</p>
                        <p className="text-xs text-gray-500">CR Expiry</p>
                        <p className="text-sm text-gray-600">{v.cr_expiry || 'N/A'}</p>
                        <p className="text-xs text-gray-500">Insurance Expiry</p>
                        <p className="text-sm text-gray-600">{v.insurance_expiry || 'N/A'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Registered Franchise */}
            {selectedApplication && selectedApplication.franchises && selectedApplication.franchises.length > 0 && (
              <div className="border-t border-gray-100 pt-6">
                <h4 className="font-medium text-gray-900 mb-4">Registered Franchise(s)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {selectedApplication.franchises.map((f) => (
                    <div key={f.id} className="p-4 bg-gray-50 border border-gray-100 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${f.is_active ? 'bg-green-100 text-green-700' : f.is_expired ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'}`}>
                          {f.status_display}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-gray-900 truncate">#{f.franchise_number}</p>
                      <p className="text-sm text-gray-600">Vehicle: {f.vehicle_plate}</p>
                      <p className="text-sm text-gray-600">LGU: {f.lgu_unit_name}</p>
                      <p className="text-sm text-gray-600 capitalize">{f.route_covered || 'N/A'}</p>
                      <div className="space-y-1 mt-3">
                        <p className="text-xs text-gray-500">Issued</p>
                        <p className="text-sm text-gray-600">{f.issued_at}</p>
                        <p className="text-xs text-gray-500">Expires</p>
                        <p className="text-sm text-gray-600">{f.expires_at}</p>
                        <p className="text-xs text-gray-500">Days Until Expiry</p>
                        <p className="text-sm text-gray-600">{f.days_until_expiry}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Review Actions */}
            {reviewAction && (
              <div className="border-t border-gray-100 pt-6">
                <h4 className="font-medium text-gray-900 mb-4">
                  {reviewAction === 'approve' ? 'Approve Application' : 'Reject Application'}
                </h4>
                <div className="space-y-3">
                  <textarea
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder={reviewAction === 'approve' ? 'Optional: Add approval notes...' : 'Required: Enter rejection reason...'}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sakay-green focus:border-transparent text-sm"
                    required={reviewAction === 'reject'}
                  />
                  <div className="flex justify-end gap-3">
                    <Button variant="secondary" onClick={() => { setReviewAction(null); setReviewNotes(''); }}>
                      Back
                    </Button>
                    <Button
                      variant={reviewAction === 'approve' ? 'primary' : 'danger'}
                      onClick={handleSubmitReview}
                      disabled={isSubmitting || (reviewAction !== 'approve' && !reviewNotes.trim())}
                    >
                      {isSubmitting ? 'Processing...' : reviewAction === 'approve' ? 'Approve' : 'Reject'}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Logout Confirm */}
      <ConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleLogout}
        title="Log Out"
        message="Are you sure you want to log out?"
        confirmText="Log Out"
        variant="danger"
      />
    </div>
  );
};

// Stat Card Component
interface StatCardProps {
  title: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  color: 'blue' | 'green' | 'yellow' | 'red' | 'purple';
  trend?: { value: number; label: string; subValue?: number; subLabel?: string };
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon: Icon, color, trend }) => {
  const colorClasses = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    green: 'bg-green-50 text-green-600 border-green-100',
    yellow: 'bg-yellow-50 text-yellow-600 border-yellow-100',
    red: 'bg-red-50 text-red-600 border-red-100',
    purple: 'bg-purple-50 text-purple-600 border-purple-100',
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value.toLocaleString()}</p>
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colorClasses[color]}`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
      {trend && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <p className="text-sm text-gray-600">
            <span className="font-medium text-gray-900">{trend.value.toLocaleString()}</span> {trend.label}
            {trend.subValue !== undefined && (
              <> • <span className="font-medium text-gray-900">{trend.subValue.toLocaleString()}</span> {trend.subLabel}</>
            )}
          </p>
        </div>
      )}
    </Card>
  );
};

// Application Row Component
interface ApplicationRowProps {
  application: DriverAccreditation;
  onReview: (app: DriverAccreditation, action: 'approve' | 'reject') => void;
  onViewDocuments: (app: DriverAccreditation) => void;
}

const ApplicationRow: React.FC<ApplicationRowProps> = ({ application, onReview, onViewDocuments }) => {
  const statusColors: Record<string, string> = {
    pending: 'bg-yellow-50 text-yellow-700 border-yellow-100',
    document_review: 'bg-blue-50 text-blue-700 border-blue-100',
    verified: 'bg-green-50 text-green-700 border-green-100',
    rejected: 'bg-red-50 text-red-700 border-red-100',
    expired: 'bg-gray-50 text-gray-700 border-gray-100',
  };

  const statusColor = statusColors[application.accreditation_status] || statusColors.pending;

  return (
    <div className="card-hover p-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Driver Info */}
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0">
            <Users className="w-5 h-5 text-gray-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="font-medium text-gray-900 truncate">{application.driver_name}</h4>
              <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${statusColor}`}>
                {application.accreditation_status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-sm text-gray-500 truncate">{application.driver_phone}</p>
          </div>
        </div>

        {/* LGU Info */}
        <div className="flex items-center gap-4 text-sm text-gray-500 hidden sm:flex">
          <div className="flex items-center gap-1">
            <MapPin className="w-4 h-4" />
            <span>{application.lgu_unit_name}</span>
          </div>
          <div className="flex items-center gap-1">
            <BadgePercent className="w-4 h-4" />
            <span>Badge: {application.badge_number}</span>
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="w-4 h-4" />
            <span>{new Date(application.created_at).toLocaleDateString()}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => onViewDocuments(application)} leftIcon={<Eye className="w-3 h-3" />}>
            View Docs
          </Button>
          {application.accreditation_status === 'pending' || application.accreditation_status === 'document_review' ? (
            <>
              <Button variant="outline" size="sm" onClick={() => onReview(application, 'approve')} leftIcon={<CheckCircle className="w-3 h-3" />} className="text-green-600 border-green-600 hover:bg-green-50">
                Approve
              </Button>
              <Button variant="outline" size="sm" onClick={() => onReview(application, 'reject')} leftIcon={<XCircle className="w-3 h-3" />} className="text-red-600 border-red-600 hover:bg-red-50">
                Reject
              </Button>
            </>
          ) : application.accreditation_status === 'verified' ? (
            <Badge variant="success" className="whitespace-nowrap">
              <CheckCircle className="w-3 h-3 mr-1" />
              Verified
            </Badge>
          ) : application.accreditation_status === 'rejected' ? (
            <Badge variant="danger" className="whitespace-nowrap">
              <XCircle className="w-3 h-3 mr-1" />
              Rejected
            </Badge>
          ) : (
            <Badge variant="gray" className="whitespace-nowrap">
              <Clock className="w-3 h-3 mr-1" />
              Expired
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
};