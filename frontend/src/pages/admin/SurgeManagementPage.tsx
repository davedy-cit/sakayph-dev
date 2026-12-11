// Surge Management Page - Feature #8: Bagyo Mode & Surge Pricing
// Admin page for managing surge periods (CRUD operations)

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Edit,
  Delete,
  Clock,
  Zap,
  AlertTriangle,
  Activity,
  Menu,
  ChevronDown,
  Search,
} from 'lucide-react';
import type { SurgePeriod, CreateSurgePeriodRequest, SurgeType } from '../../types';
import { surgeApi } from '../../services/analyticsApi';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../contexts/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { ConfirmModal } from '../../components/ui/Modal';

const SURGE_TYPE_LABELS: Record<SurgeType, string> = {
  weather: 'Weather (Bagyo Mode)',
  demand: 'High Demand',
  event: 'Special Event',
  holiday: 'Holiday',
};

const SURGE_TYPE_COLORS: Record<SurgeType, string> = {
  weather: 'bg-blue-100 text-blue-700',
  demand: 'bg-orange-100 text-orange-700',
  event: 'bg-purple-100 text-purple-700',
  holiday: 'bg-green-100 text-green-700',
};

export const SurgeManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [surgePeriods, setSurgePeriods] = useState<SurgePeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [openConfirm, setOpenConfirm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  // Form state
  const [formData, setFormData] = useState<CreateSurgePeriodRequest>({
    name: '',
    surge_type: 'demand',
    multiplier: 1.5,
    area_geojson: {},
    start_time: '',
    end_time: '',
    is_active: true,
  });

  const fetchSurgePeriods = useCallback(async () => {
    try {
      const data = await surgeApi.listSurgePeriods();
      setSurgePeriods(data);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to load surge periods', message: error?.response?.data?.detail || error.message });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchSurgePeriods();
  }, [fetchSurgePeriods]);

  const handleInputChange = (key: string, value: string | number | boolean) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleOpenCreate = () => {
    setIsEditMode(false);
    setFormData({
      name: '',
      surge_type: 'demand',
      multiplier: 1.5,
      area_geojson: {},
      start_time: '',
      end_time: '',
      is_active: true,
    });
    setEditId(null);
    setOpenModal(true);
  };

  const handleOpenEdit = (surge: SurgePeriod) => {
    setIsEditMode(true);
    setFormData({
      name: surge.name,
      surge_type: surge.surge_type as SurgeType,
      multiplier: parseFloat(surge.multiplier),
      area_geojson: surge.area_geojson,
      start_time: surge.start_time,
      end_time: surge.end_time,
      is_active: surge.is_active,
    });
    setEditId(surge.id);
    setOpenModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      if (isEditMode && editId) {
        await surgeApi.updateSurgePeriod(editId, formData);
        showToast({ type: 'success', title: 'Surge period updated successfully' });
      } else {
        await surgeApi.createSurgePeriod(formData);
        showToast({ type: 'success', title: 'Surge period created successfully' });
      }
      setOpenModal(false);
      await fetchSurgePeriods();
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to save surge period', message: error?.response?.data?.detail || error.message });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setDeleting(true);
    try {
      await surgeApi.deleteSurgePeriod(id);
      showToast({ type: 'success', title: 'Surge period deleted successfully' });
      await fetchSurgePeriods();
    } catch (error: any) {
      showToast({ type: 'error', title: 'Failed to delete surge period', message: error?.response?.data?.detail || error.message });
    } finally {
      setDeleting(false);
      setDeletingId(null);
      setOpenConfirm(false);
    }
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const isActive = (surge: SurgePeriod) => {
    return surge.is_currently_active;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bagyo Mode & Surge Pricing</h1>
          <p className="text-gray-600 mt-1">
            Manage surge pricing periods for weather, demand, events, and holidays.
          </p>
        </div>
        <Button onClick={handleOpenCreate} disabled={loading}>
          <Plus className="w-4 h-4 mr-2" /> Create Surge Period
        </Button>
      </div>

      {/* Surge Periods List */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <span className="text-sm font-medium text-gray-600">Surge Periods</span>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search surge periods..."
                className="w-64"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Activity className="w-8 h-8 animate-spin text-sakay-green" />
            </div>
          ) : surgePeriods.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400">
              <Zap className="w-12 h-12 mb-3" />
              <p>No surge periods found.</p>
              <Button onClick={handleOpenCreate} size="sm">
                Create your first surge period
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Name</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Type</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Multiplier</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Active Window</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600">Status</th>
                    <th className="py-3 px-4 text-sm font-semibold text-gray-600 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {surgePeriods.map((surge) => (
                    <tr key={surge.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4 text-sm font-medium text-gray-900">{surge.name}</td>
                      <td className="py-3 px-4 text-sm">
                        <Badge className={SURGE_TYPE_COLORS[surge.surge_type as SurgeType]}>
                          {SURGE_TYPE_LABELS[surge.surge_type as SurgeType]}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-sm font-medium">
                        {parseFloat(surge.multiplier).toFixed(1)}x
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600">
                        <div>{formatDateTime(surge.start_time)}</div>
                        <div className="text-gray-400 text-xs">to {formatDateTime(surge.end_time)}</div>
                      </td>
                      <td className="py-3 px-4 text-sm">
                        <Badge
                          className={
                            isActive(surge)
                              ? 'bg-green-100 text-green-700'
                              : surge.is_active
                              ? 'bg-yellow-100 text-yellow-700'
                              : 'bg-gray-100 text-gray-700'
                          }
                        >
                          {isActive(surge) ? 'Active Now' : surge.is_active ? 'Scheduled' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-sm text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEdit(surge)}
                          disabled={loading || deletingId === surge.id}
                        >
                          <Edit className="w-3 h-3 mr-1" /> Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDeletingId(surge.id);
                            setOpenConfirm(true);
                          }}
                          disabled={loading || deletingId === surge.id}
                        >
                          <Delete className="w-3 h-3 mr-1" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
        <CardFooter>
          <div className="text-xs text-gray-500">
            {surgePeriods.length} surge period{surgePeriods.length !== 1 ? 's' : ''}
          </div>
        </CardFooter>
      </Card>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={openModal}
        onClose={() => setOpenModal(false)}
        title={isEditMode ? 'Edit Surge Period' : 'Create Surge Period'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Surge Name</label>
              <Input
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                placeholder="e.g. Typhoon Carina Surge"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Surge Type</label>
              <Select
                value={formData.surge_type}
                onChange={(e) => handleInputChange('surge_type', e.target.value as SurgeType)}
                options={Object.entries(SURGE_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Multiplier</label>
              <Input
                type="number"
                step="0.1"
                min="1.0"
                max="3.0"
                value={String(formData.multiplier)}
                onChange={(e) => handleInputChange('multiplier', parseFloat(e.target.value))}
                placeholder="1.5"
                required
              />
              <p className="text-xs text-gray-500">Multiplier applied to base fare (1.0 - 3.0)</p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Is Active</label>
              <select
                value={formData.is_active ? 'true' : 'false'}
                onChange={(e) => handleInputChange('is_active', e.target.value === 'true')}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sakay-green focus:border-sakay-green"
              >
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Start Time</label>
            <Input
              type="datetime-local"
              value={formData.start_time}
              onChange={(e) => handleInputChange('start_time', e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">End Time</label>
            <Input
              type="datetime-local"
              value={formData.end_time}
              onChange={(e) => handleInputChange('end_time', e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Area (GeoJSON)</label>
            <Input
              value={formData.area_geojson ? JSON.stringify(formData.area_geojson) : ''}
              onChange={(e) => {
                try {
                  handleInputChange('area_geojson', e.target.value ? JSON.parse(e.target.value) : {});
                } catch {
                  // Ignore invalid JSON, will show error on save
                }
              }}
              placeholder='{"type": "FeatureCollection", "features": []}'
              className="font-mono text-xs"
            />
            <p className="text-xs text-gray-500">Leave empty for area-wide surge</p>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpenModal(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? 'Saving...' : isEditMode ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={openConfirm}
        onClose={() => setOpenConfirm(false)}
        onConfirm={() => handleDelete(deletingId!)}
        title="Delete Surge Period"
        message="Are you sure you want to delete this surge period? This cannot be undone."
        confirmText="Delete"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
};

SurgeManagementPage.displayName = 'SurgeManagementPage';
