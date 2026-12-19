// Driver Ride History Page
// Lists all completed and cancelled rides for the driver.
// Each ride can be opened to view detailed info including fare breakdown,
// group members with allocated fare, and receipt details.

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock, MapPin, Car, Users, FileText, AlertCircle,
  ChevronRight, TrendingUp, CreditCard, Receipt as ReceiptIcon, X
} from 'lucide-react';
import type { Ride, RideStatus, FareShare, Receipt } from '../../types';
import { rideApi } from '../../services/rideApi';
import { pakyawanApi } from '../../services/pakyawanApi';
import { paymentApi } from '../../services/paymentApi';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { AccreditationCTA } from '../../components/driver/AccreditationCTA';
import { useToast } from '../../contexts/ToastContext';

const statusColors: Record<RideStatus, string> = {
  requested: 'bg-blue-100 text-blue-700',
  declined: 'bg-red-100 text-red-700',
  matched: 'bg-yellow-100 text-yellow-700',
  driver_en_route: 'bg-indigo-100 text-indigo-700',
  ongoing: 'bg-orange-100 text-orange-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-600',
};

interface FareShareWithReceipt extends FareShare {
  receipt?: Receipt;
}

export const DriverRideHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRide, setSelectedRide] = useState<Ride | null>(null);
  const [fareShares, setFareShares] = useState<FareShare[]>([]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const justOpenedRef = useRef(false);

  const loadRides = useCallback(async () => {
    try {
      const data = await rideApi.listDriverRideHistory();
      setRides(data.rides || []);
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load ride history.' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadRides();
  }, [loadRides]);

  const formatCurrency = (value: string | number) => {
    return parseFloat(value as string).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('en-PH', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700';
      case 'cancelled': return 'bg-gray-100 text-gray-600';
      default: return 'bg-gray-100 text-gray-600';
    }
  };

  const handleViewRide = async (ride: Ride) => {
    justOpenedRef.current = true;
    setSelectedRide(ride);
    setFareShares([]);
    setReceipt(null);
    setDetailLoading(true);

    try {
      // For shared (Pakyawan) rides, fetch fare shares for group members
      if (ride.is_shared && ride.pakyawan_group_id) {
        const shares = await pakyawanApi.listFareShares(ride.pakyawan_group_id);
        setFareShares(shares);
      }

      // Try to fetch receipt for this ride
      try {
        const receipts = await paymentApi.listReceipts();
        const receiptsData = receipts.results || receipts;
        const rideReceipt = receiptsData.find((r: Receipt) => r.ride_id === ride.id || r.payment === ride.id);
        if (rideReceipt) {
          setReceipt(rideReceipt);
        }
      } catch {
        // Receipt may not exist yet
      }
    } catch (error) {
      showToast({ type: 'error', title: 'Failed to load ride details.' });
    } finally {
      setDetailLoading(false);
      // Reset the just-opened flag after the click event loop completes so the
      // backdrop click handler doesn't immediately close the drawer on the same
      // user click that opened it (ghost-click / click-event leak protection).
      requestAnimationFrame(() => {
        justOpenedRef.current = false;
      });
    }
  };

  const closeDetail = () => {
    setSelectedRide(null);
    setFareShares([]);
    setReceipt(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-sakay-green border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading ride history...</p>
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
              <Button variant="ghost" size="sm" onClick={() => navigate('/driver/dashboard')} leftIcon={<ChevronRight className="w-4 h-4" />}>
                Back to Dashboard
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Ride History</h1>
                <p className="text-gray-600 text-sm">
                  View your completed and cancelled rides.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AccreditationCTA />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Ride History List */}
        <Card>
          <CardHeader
            title="Ride History"
            subtitle={rides.length > 0 ? `${rides.length} ride${rides.length !== 1 ? 's' : ''}` : 'No rides yet'}
          />
          <CardContent>
            {rides.length === 0 ? (
              <div className="text-center py-12">
                <AlertCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No ride history</h3>
                <p className="text-gray-500 mb-6">
                  Your completed and cancelled rides will appear here.
                </p>
                <Button variant="outline" onClick={() => navigate('/driver/dashboard')}>
                  Back to Dashboard
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {rides.map((ride) => {
                  const isCompleted = ride.status === 'completed';
                  const isShared = ride.is_shared;
                  const fare = parseFloat(ride.total_fare || ride.fare_estimate || '0');
                  return (
                    <div
                      key={ride.id}
                      onClick={() => handleViewRide(ride)}
                      className="flex items-center justify-between p-4 bg-white border border-gray-100 rounded-xl hover:bg-gray-50 hover:border-sakay-green transition-all cursor-pointer group"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-sakay-green flex-shrink-0">
                            <Car className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start mb-1">
                              <h4 className="font-semibold text-gray-900 text-sm">
                                Ride #{ride.id.slice(0, 8)}
                              </h4>
                              <Badge variant={isCompleted ? 'success' : 'danger'} size="sm">
                                {ride.status.replace('_', ' ').toUpperCase()}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                              {ride.mode.mode_name}
                              <span className="w-px h-3 bg-gray-300 mx-1" />
                              {isShared ? (
                                <span className="flex items-center gap-1">
                                  <Users className="w-3 h-3" />
                                  <span>Shared (Pakyawan)</span>
                                </span>
                              ) : (
                                <span>Private</span>
                              )}
                            </div>
                            <div className="space-y-1 mt-1">
                              <div className="flex items-center gap-1 text-sm text-gray-700">
                                <MapPin className="w-3 h-3 text-gray-400" />
                                <span className="truncate">{ride.pickup_location.formatted_address}</span>
                              </div>
                              <div className="flex items-center gap-1 text-sm text-gray-700">
                                <MapPin className="w-3 h-3 text-gray-400" />
                                <span className="truncate">{ride.dropoff_location.formatted_address}</span>
                              </div>
                              <div className="flex items-center gap-1 text-sm text-gray-500">
                                <Clock className="w-3 h-3" />
                                <span>{formatDate(ride.request_time)} • {formatTime(ride.request_time)}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 pt-3 border-t border-gray-50 flex justify-between items-center">
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase">Total Fare</p>
                            <p className="text-lg font-bold text-gray-900">
                              ₱{formatCurrency(fare)}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-sakay-green transition-colors" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Ride Detail Drawer */}
        {selectedRide && (
          <div className="fixed inset-0 z-50 flex items-end" onClick={(e) => {
            if (e.target === e.currentTarget && !justOpenedRef.current) closeDetail();
          }}>
            <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={(e) => {
              if (!justOpenedRef.current) closeDetail();
            }} />
            <div className="w-full max-w-2xl bg-white rounded-t-2xl shadow-2xl flex flex-col h-[85vh] z-50">
              <div className="flex items-center justify-between p-6 border-b border-gray-100">
                <h2 className="text-xl font-bold text-gray-900">Ride Details</h2>
                <Button variant="ghost" size="sm" onClick={closeDetail} className="text-gray-500 hover:text-gray-900">
                  <span className="sr-only">Close</span>
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div className="overflow-y-auto p-6 flex-1">
                <div className="space-y-6">
                  {/* Ride Overview */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Pickup</p>
                        <p className="text-sm font-medium text-gray-900">{selectedRide.pickup_location?.formatted_address || '—'}</p>
                        {selectedRide.pickup_location?.place_id && (
                          <p className="text-xs text-gray-500 mt-1">{selectedRide.pickup_location.place_id}</p>
                        )}
                      </div>
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Dropoff</p>
                        <p className="text-sm font-medium text-gray-900">{selectedRide.dropoff_location?.formatted_address || '—'}</p>
                        {selectedRide.dropoff_location?.place_id && (
                          <p className="text-xs text-gray-500 mt-1">{selectedRide.dropoff_location.place_id}</p>
                        )}
                      </div>
                    </div>
                    <div className="space-y-4">
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Mode</p>
                        <p className="text-sm font-medium text-gray-900">{selectedRide.mode?.mode_name || '—'}</p>
                      </div>
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Status</p>
                        <Badge variant={getStatusColor(selectedRide.status) === 'bg-green-100 text-green-700' ? 'success' : 'danger'} size="sm">
                          {selectedRide.status.replace('_', ' ').toUpperCase()}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-xs font-medium text-gray-500 uppercase">Passenger</p>
                      <p className="text-sm font-medium text-gray-900">{selectedRide.passenger_name}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-xs font-medium text-gray-500 uppercase">Total Fare</p>
                      <p className="text-lg font-bold text-gray-900">
                        ₱{formatCurrency(selectedRide.total_fare || selectedRide.fare_estimate || '0')}
                      </p>
                    </div>
                  </div>

                  {/* Timestamps */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {selectedRide.request_time && (
                      <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Requested</p>
                        <p className="text-sm text-gray-700">{formatDate(selectedRide.request_time)}</p>
                      </div>
                    )}
                    {selectedRide.matched_at && (
                      <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Matched</p>
                        <p className="text-sm text-gray-700">{formatDate(selectedRide.matched_at)}</p>
                      </div>
                    )}
                    {selectedRide.started_at && (
                      <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Started</p>
                        <p className="text-sm text-gray-700">{formatDate(selectedRide.started_at)}</p>
                      </div>
                    )}
                    {selectedRide.ended_at && (
                      <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                        <p className="text-xs font-medium text-gray-500 uppercase">Ended</p>
                        <p className="text-sm text-gray-700">{formatDate(selectedRide.ended_at)}</p>
                      </div>
                    )}
                  </div>

                  {/* Fare Breakdown for Each Passenger (Shared rides) */}
                  {selectedRide.is_shared && fareShares.length > 0 && (
                    <div className="border-t border-gray-100 pt-6">
                      <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <Users className="w-5 h-5 text-sakay-green" />
                        Fare Breakdown by Passenger
                      </h3>
                      <div className="space-y-3">
                        {fareShares.map((share) => (
                          <div key={share.id} className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                            <div className="flex justify-between items-start">
                              <div>
                                <p className="text-sm font-medium text-gray-900">{share.passenger_name}</p>
                                <p className="text-xs text-gray-500">
                                  {share.passenger_count} passenger{share.passenger_count !== 1 ? 's' : ''}
                                  {share.is_paid ? ' • Paid' : ' • Unpaid'}
                                </p>
                              </div>
                              <p className="text-sm font-bold text-gray-900">
                                ₱{formatCurrency(share.share_amount)}
                              </p>
                            </div>
                            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                              <div>
                                <p className="text-gray-500 uppercase text-[10px]">Base Fare</p>
                                <p className="text-gray-700">₱{formatCurrency(share.base_fare_share)}</p>
                              </div>
                              <div>
                                <p className="text-gray-500 uppercase text-[10px]">Distance</p>
                                <p className="text-gray-700">₱{formatCurrency(share.distance_fare_share)}</p>
                              </div>
                              <div>
                                <p className="text-gray-500 uppercase text-[10px]">Booking Fee</p>
                                <p className="text-gray-700">₱{formatCurrency(share.booking_fee_amount)}</p>
                              </div>
                              <div>
                                <p className="text-gray-500 uppercase text-[10px]">Surge</p>
                                <p className="text-gray-700">₱{formatCurrency(share.surge_amount)}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Group Members with Allocated Fare */}
                  {selectedRide.is_shared && selectedRide.pakyawan_group_id && (
                    <div className="border-t border-gray-100 pt-6">
                      <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <Users className="w-5 h-5 text-blue-600" />
                        Group Members
                      </h3>
                      <p className="text-sm text-gray-500 mb-4">
                        Pakyawan Group: {selectedRide.pakyawan_group_id.slice(0, 8)}
                      </p>
                      {fareShares.length > 0 ? (
                        <div className="space-y-2">
                          {fareShares.map((share) => (
                            <div key={share.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                                  <Users className="w-4 h-4" />
                                </div>
                                <div>
                                  <p className="text-sm font-medium text-gray-900">{share.passenger_name}</p>
                                  <p className="text-xs text-gray-500">
                                    Allocated fare: ₱{formatCurrency(share.share_amount)}
                                  </p>
                                </div>
                              </div>
                              <Badge
                                variant={share.is_paid ? 'success' : 'warning'}
                                size="sm"
                              >
                                {share.is_paid ? 'Paid' : 'Pending'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-gray-500">
                          <p>No group members found.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Receipt Details */}
                  {receipt && (
                    <div className="border-t border-gray-100 pt-6">
                      <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <ReceiptIcon className="w-5 h-5 text-green-600" />
                        Receipt Details
                      </h3>
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase">Receipt Number</p>
                            <p className="text-sm font-medium text-gray-900 font-mono">{receipt.receipt_number}</p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase">Type</p>
                            <p className="text-sm text-gray-700 capitalize">{receipt.receipt_type.replace('_', ' ')}</p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase">Amount</p>
                            <p className="text-lg font-bold text-gray-900">
                              ₱{formatCurrency(receipt.payment_amount || '0')}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase">Issued</p>
                            <p className="text-sm text-gray-700">{new Date(receipt.issued_at).toLocaleDateString('en-PH')}</p>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-xs font-medium text-gray-500 uppercase">Breakdown</p>
                            <div className="space-y-1 mt-1 text-sm">
                              {receipt.base_fare_amount && (
                                <div className="flex justify-between text-gray-700">
                                  <span>Base Fare</span>
                                  <span>₱{formatCurrency(receipt.base_fare_amount)}</span>
                                </div>
                              )}
                              {receipt.distance_fare_amount && (
                                <div className="flex justify-between text-gray-700">
                                  <span>Distance Fare</span>
                                  <span>₱{formatCurrency(receipt.distance_fare_amount)}</span>
                                </div>
                              )}
                              {receipt.booking_fee_amount && (
                                <div className="flex justify-between text-gray-700">
                                  <span>Booking Fee</span>
                                  <span>₱{formatCurrency(receipt.booking_fee_amount)}</span>
                                </div>
                              )}
                              {receipt.surge_amount && (
                                <div className="flex justify-between text-gray-700">
                                  <span>Surge</span>
                                  <span>₱{formatCurrency(receipt.surge_amount)}</span>
                                </div>
                              )}
                              <div className="flex justify-between pt-2 border-t border-gray-200 font-bold">
                                <span>Total</span>
                                <span>₱{formatCurrency(receipt.payment_amount || '0')}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {!receipt && (
                    <div className="border-t border-gray-100 pt-6">
                      <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-gray-400" />
                        Receipt
                      </h3>
                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 text-center">
                        <p className="text-gray-500 text-sm">
                          No receipt available for this ride yet.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-gray-100 p-6 flex justify-end gap-3">
                <Button variant="outline" size="sm" onClick={closeDetail}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default DriverRideHistoryPage;
