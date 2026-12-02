import React, { useState, useEffect } from 'react';
import apiClient from '../../services/api.client';
import {
  Calendar,
  Clock,
  Users,
  Banknote,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  Search,
  Check,
  X,
  Loader2,
  Sparkles,
  ShieldAlert,
  DoorOpen,
  CalendarCheck,
} from 'lucide-react';

interface FacilityItem {
  id: string;
  name: string;
  type: string;
  description?: string | null;
  capacity: number;
  bookingFee: number;
  depositAmount: number;
  opensAt: string;
  closesAt: string;
  slotDurationMinutes: number;
  maxAdvanceDays: number;
  requiresApproval: boolean;
  isActive: boolean;
  rules?: string | null;
  imageUrl?: string | null;
  activeBookingsCount?: number;
}

interface BookingItem {
  id: string;
  facilityId: string;
  facility: FacilityItem;
  userId: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
  };
  flatId: string;
  flat: {
    id: string;
    flatNumber: string;
    block?: string | null;
  };
  startTime: string;
  endTime: string;
  guestsCount: number;
  purpose?: string | null;
  specialRequests?: string | null;
  totalFee: number;
  depositAmount: number;
  status: 'PENDING_APPROVAL' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  approvedBy?: { id: string; name: string } | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
}

interface AdminBookingsTabProps {
  selectedBuildingId: string;
}

export const AdminBookingsTab: React.FC<AdminBookingsTabProps> = ({ selectedBuildingId }) => {
  const [activeSubTab, setActiveSubTab] = useState<'LEDGER' | 'CATALOG'>('LEDGER');

  // KPI & Data State
  const [metrics, setMetrics] = useState({
    totalFacilities: 0,
    totalBookings: 0,
    pendingApprovalCount: 0,
    confirmedCount: 0,
    totalRevenue: 0,
  });
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters State
  const [facilityFilter, setFacilityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals State
  const [createFacilityOpen, setCreateFacilityOpen] = useState(false);
  const [createFacilitySubmitting, setCreateFacilitySubmitting] = useState(false);
  const [facilityForm, setFacilityForm] = useState({
    name: '',
    type: 'PARTY_HALL',
    description: '',
    capacity: 50,
    bookingFee: 0,
    depositAmount: 0,
    opensAt: '06:00',
    closesAt: '22:00',
    slotDurationMinutes: 60,
    maxAdvanceDays: 30,
    requiresApproval: true,
    rules: '',
  });

  // Review Booking Modal (Approve / Reject)
  const [reviewModalBooking, setReviewModalBooking] = useState<BookingItem | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Cancel Booking Modal
  const [cancelModalBooking, setCancelModalBooking] = useState<BookingItem | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Fetch Facilities & Bookings
  const fetchData = async () => {
    if (!selectedBuildingId) return;
    try {
      setLoading(true);
      const [facRes, bookRes] = await Promise.all([
        apiClient.get(`/bookings/facilities?buildingId=${selectedBuildingId}&includeInactive=true`),
        apiClient.get(
          `/bookings/admin?buildingId=${selectedBuildingId}&facilityId=${
            facilityFilter !== 'ALL' ? facilityFilter : ''
          }&status=${statusFilter !== 'ALL' ? statusFilter : ''}&date=${dateFilter}`
        ),
      ]);

      if (facRes.data?.success) {
        setFacilities(facRes.data.data);
      }
      if (bookRes.data?.success) {
        setBookings(bookRes.data.data.bookings || []);
        if (bookRes.data.data.metrics) {
          setMetrics(bookRes.data.data.metrics);
        }
      }
    } catch (err) {
      console.error('Failed to load facilities & bookings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedBuildingId, facilityFilter, statusFilter, dateFilter]);

  // Handle Create Facility
  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facilityForm.name.trim()) {
      alert('Please provide a name for the facility');
      return;
    }

    try {
      setCreateFacilitySubmitting(true);
      const res = await apiClient.post('/bookings/facilities', {
        ...facilityForm,
        buildingId: selectedBuildingId,
        capacity: Number(facilityForm.capacity),
        bookingFee: Number(facilityForm.bookingFee),
        depositAmount: Number(facilityForm.depositAmount),
        slotDurationMinutes: Number(facilityForm.slotDurationMinutes),
        maxAdvanceDays: Number(facilityForm.maxAdvanceDays),
      });

      if (res.data?.success) {
        setCreateFacilityOpen(false);
        setFacilityForm({
          name: '',
          type: 'PARTY_HALL',
          description: '',
          capacity: 50,
          bookingFee: 0,
          depositAmount: 0,
          opensAt: '06:00',
          closesAt: '22:00',
          slotDurationMinutes: 60,
          maxAdvanceDays: 30,
          requiresApproval: true,
          rules: '',
        });
        await fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create facility');
    } finally {
      setCreateFacilitySubmitting(false);
    }
  };

  // Toggle Facility Status
  const handleToggleFacilityStatus = async (facility: FacilityItem) => {
    try {
      const res = await apiClient.patch(`/bookings/facilities/${facility.id}`, {
        isActive: !facility.isActive,
      });
      if (res.data?.success) {
        await fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to toggle status');
    }
  };

  // Handle Review (Approve / Reject)
  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalBooking) return;
    if (reviewAction === 'REJECT' && !rejectionReason.trim()) {
      alert('Please specify a rejection reason');
      return;
    }

    try {
      setReviewSubmitting(true);
      const res = await apiClient.patch(`/bookings/${reviewModalBooking.id}/review`, {
        action: reviewAction,
        rejectionReason: reviewAction === 'REJECT' ? rejectionReason.trim() : undefined,
      });

      if (res.data?.success) {
        setReviewModalBooking(null);
        setRejectionReason('');
        await fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to review booking request');
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Handle Cancel Booking
  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalBooking) return;

    try {
      setCancelSubmitting(true);
      const res = await apiClient.patch(`/bookings/${cancelModalBooking.id}/cancel`, {
        cancellationReason: cancellationReason.trim() || 'Cancelled by society administration',
      });

      if (res.data?.success) {
        setCancelModalBooking(null);
        setCancellationReason('');
        await fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to cancel booking');
    } finally {
      setCancelSubmitting(false);
    }
  };

  // Quick 1-click Approve
  const handleQuickApprove = async (booking: BookingItem) => {
    try {
      const res = await apiClient.patch(`/bookings/${booking.id}/review`, {
        action: 'APPROVE',
      });
      if (res.data?.success) {
        await fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to approve booking');
    }
  };

  // Filtered Bookings for Search
  const displayedBookings = bookings.filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      b.facility.name.toLowerCase().includes(q) ||
      b.flat.flatNumber.toLowerCase().includes(q) ||
      b.user.name.toLowerCase().includes(q) ||
      (b.purpose && b.purpose.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* 4 Top KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Facilities Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Amenities
            </span>
            <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900">{metrics.totalFacilities}</div>
            <p className="text-xs text-slate-500 mt-1">Available for resident reservation</p>
          </div>
        </div>

        {/* Pending Approvals Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Pending Approvals
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900">
              {metrics.pendingApprovalCount}
            </div>
            <p className="text-xs text-amber-600 font-semibold mt-1">
              {metrics.pendingApprovalCount > 0 ? 'Action required by administrator' : 'All requests processed'}
            </p>
          </div>
        </div>

        {/* Confirmed Bookings Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Confirmed Bookings
            </span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900">{metrics.confirmedCount}</div>
            <p className="text-xs text-slate-500 mt-1">Approved upcoming & completed events</p>
          </div>
        </div>

        {/* Total Booking Revenue Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Booking Revenue
            </span>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Banknote className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-indigo-700">
              Rs. {metrics.totalRevenue.toLocaleString()}
            </div>
            <p className="text-xs text-slate-500 mt-1">Collected amenity fees</p>
          </div>
        </div>
      </div>

      {/* Main Container Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Tab Controls & Add Facility Action Header */}
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveSubTab('LEDGER')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center ${
                activeSubTab === 'LEDGER'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 mr-1.5" />
              Bookings & Event Ledger ({bookings.length})
              {metrics.pendingApprovalCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-amber-950 font-black">
                  {metrics.pendingApprovalCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveSubTab('CATALOG')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center ${
                activeSubTab === 'CATALOG'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <DoorOpen className="w-3.5 h-3.5 mr-1.5" />
              Amenities & Facilities Catalog ({facilities.length})
            </button>
          </div>

          <button
            onClick={() => setCreateFacilityOpen(true)}
            className="flex items-center justify-center space-x-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Amenity</span>
          </button>
        </div>

        {/* SUB-TAB 1: BOOKINGS LEDGER */}
        {activeSubTab === 'LEDGER' && (
          <div>
            {/* Filter Bar */}
            <div className="p-4 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search Input */}
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search resident, unit, event..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 w-60"
                  />
                </div>

                {/* Facility Filter */}
                <select
                  value={facilityFilter}
                  onChange={(e) => setFacilityFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="ALL">All Amenities</option>
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING_APPROVAL">Pending Approval</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>

                {/* Date Picker */}
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />

                {dateFilter && (
                  <button
                    onClick={() => setDateFilter('')}
                    className="text-xs text-slate-500 hover:text-slate-800 underline"
                  >
                    Clear Date
                  </button>
                )}
              </div>

              <div className="text-xs text-slate-500">
                Showing <span className="font-bold text-slate-800">{displayedBookings.length}</span> reservations
              </div>
            </div>

            {/* Bookings Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                    <th className="py-3 px-4">Amenity</th>
                    <th className="py-3 px-4">Resident & Unit</th>
                    <th className="py-3 px-4">Slot Date & Time</th>
                    <th className="py-3 px-4">Guests & Purpose</th>
                    <th className="py-3 px-4">Fee / Deposit</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-sky-600" />
                        <span>Loading bookings ledger...</span>
                      </td>
                    </tr>
                  ) : displayedBookings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <CalendarCheck className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                        <p className="font-semibold text-slate-600">No reservations found</p>
                        <p className="text-[11px] mt-0.5">Try adjusting your filters or date selection</p>
                      </td>
                    </tr>
                  ) : (
                    displayedBookings.map((b) => {
                      const start = new Date(b.startTime);
                      const end = new Date(b.endTime);

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/70 transition">
                          {/* Amenity */}
                          <td className="py-3.5 px-4 font-semibold text-slate-900">
                            <div>
                              <span className="font-bold text-slate-900">{b.facility.name}</span>
                              <div className="mt-0.5">
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-600">
                                  {b.facility.type}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Resident & Unit */}
                          <td className="py-3.5 px-4">
                            <div>
                              <span className="font-bold text-slate-800">Unit {b.flat.flatNumber}</span>
                              <p className="text-slate-600 text-[11px]">{b.user.name}</p>
                              {b.user.phone && (
                                <p className="text-slate-400 text-[10px]">{b.user.phone}</p>
                              )}
                            </div>
                          </td>

                          {/* Slot Date & Time */}
                          <td className="py-3.5 px-4">
                            <div>
                              <div className="font-bold text-slate-800">
                                {start.toLocaleDateString([], {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </div>
                              <p className="text-slate-500 text-[11px] mt-0.5">
                                {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} -{' '}
                                {end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          </td>

                          {/* Guests & Purpose */}
                          <td className="py-3.5 px-4">
                            <div>
                              <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                <Users className="w-3 h-3 mr-1" />
                                {b.guestsCount} Guests
                              </span>
                              <p className="text-slate-600 text-[11px] mt-1 font-medium truncate max-w-xs">
                                {b.purpose || 'Community Gathering'}
                              </p>
                              {b.specialRequests && (
                                <p className="text-[10px] text-slate-400 italic">
                                  Note: {b.specialRequests}
                                </p>
                              )}
                            </div>
                          </td>

                          {/* Fee / Deposit */}
                          <td className="py-3.5 px-4">
                            <div>
                              <span className="font-bold text-slate-900">
                                {b.totalFee > 0 ? `Rs. ${b.totalFee.toLocaleString()}` : 'Free'}
                              </span>
                              {b.depositAmount > 0 && (
                                <p className="text-[10px] text-slate-400">
                                  Dep: Rs. {b.depositAmount.toLocaleString()}
                                </p>
                              )}
                            </div>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4">
                            {b.status === 'PENDING_APPROVAL' && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
                                <Clock className="w-3 h-3 mr-1" />
                                Pending Approval
                              </span>
                            )}
                            {b.status === 'CONFIRMED' && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Confirmed
                              </span>
                            )}
                            {b.status === 'REJECTED' && (
                              <div>
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <XCircle className="w-3 h-3 mr-1" />
                                  Rejected
                                </span>
                                {b.rejectionReason && (
                                  <p className="text-[10px] text-rose-600 mt-0.5 truncate max-w-xs">
                                    {b.rejectionReason}
                                  </p>
                                )}
                              </div>
                            )}
                            {b.status === 'CANCELLED' && (
                              <div>
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                  Cancelled
                                </span>
                                {b.cancellationReason && (
                                  <p className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">
                                    {b.cancellationReason}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {b.status === 'PENDING_APPROVAL' && (
                                <>
                                  <button
                                    onClick={() => handleQuickApprove(b)}
                                    title="Quick Approve"
                                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition border border-emerald-200"
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setReviewModalBooking(b);
                                      setReviewAction('REJECT');
                                      setRejectionReason('');
                                    }}
                                    title="Reject with note"
                                    className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition border border-rose-200"
                                  >
                                    <X className="w-3.5 h-3.5 stroke-[2.5]" />
                                  </button>
                                </>
                              )}

                              {b.status === 'CONFIRMED' && (
                                <button
                                  onClick={() => {
                                    setCancelModalBooking(b);
                                    setCancellationReason('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-[10px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
                                >
                                  Cancel Event
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUB-TAB 2: FACILITIES CATALOG */}
        {activeSubTab === 'CATALOG' && (
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {facilities.map((f) => (
                <div
                  key={f.id}
                  className={`rounded-2xl border transition p-5 flex flex-col justify-between ${
                    f.isActive
                      ? 'bg-white border-slate-200 shadow-sm hover:border-slate-300'
                      : 'bg-slate-50 border-slate-200 opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-sky-100 text-sky-800">
                          {f.type}
                        </span>
                        <h3 className="font-bold text-slate-900 text-base mt-1.5">{f.name}</h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          f.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {f.isActive ? 'Active' : 'Maintenance'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {f.description || 'Community amenity available for registered residents.'}
                    </p>

                    <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px]">Capacity</span>
                        <div className="font-bold text-slate-800 flex items-center">
                          <Users className="w-3.5 h-3.5 mr-1 text-slate-400" />
                          {f.capacity} People
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-400 text-[10px]">Hours</span>
                        <div className="font-bold text-slate-800 flex items-center">
                          <Clock className="w-3.5 h-3.5 mr-1 text-slate-400" />
                          {f.opensAt} - {f.closesAt}
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-400 text-[10px]">Booking Fee</span>
                        <div className="font-bold text-slate-900">
                          {f.bookingFee > 0 ? `Rs. ${f.bookingFee.toLocaleString()}` : 'Free'}
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-400 text-[10px]">Security Deposit</span>
                        <div className="font-bold text-slate-700">
                          {f.depositAmount > 0 ? `Rs. ${f.depositAmount.toLocaleString()}` : 'None'}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-1.5 text-[11px]">
                      {f.requiresApproval ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold border border-amber-200 flex items-center">
                          <ShieldAlert className="w-3 h-3 mr-1" />
                          Admin Review Required
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 flex items-center">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Instant Confirmation
                        </span>
                      )}
                    </div>

                    {f.rules && (
                      <div className="mt-3 p-2.5 bg-slate-50 rounded-xl text-[11px] text-slate-600 border border-slate-100">
                        <span className="font-bold text-slate-700">Guidelines:</span> {f.rules}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <button
                      onClick={() => handleToggleFacilityStatus(f)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-xl border transition ${
                        f.isActive
                          ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                          : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {f.isActive ? 'Set to Maintenance' : 'Reactivate Amenity'}
                    </button>

                    <div className="text-[11px] text-slate-400">
                      Up to {f.maxAdvanceDays} days advance
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CREATE AMENITY MODAL */}
      {createFacilityOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <Sparkles className="w-5 h-5 text-sky-600 mr-2" />
                Add Community Amenity
              </h3>
              <button
                onClick={() => setCreateFacilityOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateFacility} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amenity Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Grand Royal Banquet & Party Hall"
                  value={facilityForm.name}
                  onChange={(e) => setFacilityForm({ ...facilityForm, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Facility Type *</label>
                  <select
                    value={facilityForm.type}
                    onChange={(e) => setFacilityForm({ ...facilityForm, type: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="PARTY_HALL">Party / Banquet Hall</option>
                    <option value="CLUBHOUSE">Clubhouse Lounge</option>
                    <option value="TENNIS_COURT">Tennis Court</option>
                    <option value="BADMINTON_COURT">Badminton Court</option>
                    <option value="SWIMMING_POOL">Swimming Pool</option>
                    <option value="GYM">Fitness Gym</option>
                    <option value="ROOFTOP_TERRACE">Rooftop Terrace</option>
                    <option value="MEETING_ROOM">Conference / Meeting Room</option>
                    <option value="SQUASH_COURT">Squash Court</option>
                    <option value="OTHER">Other Amenity</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Capacity (People) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={facilityForm.capacity}
                    onChange={(e) =>
                      setFacilityForm({ ...facilityForm, capacity: parseInt(e.target.value, 10) || 1 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Booking Fee (Rs.)</label>
                  <input
                    type="number"
                    min={0}
                    value={facilityForm.bookingFee}
                    onChange={(e) =>
                      setFacilityForm({ ...facilityForm, bookingFee: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Refundable Deposit (Rs.)</label>
                  <input
                    type="number"
                    min={0}
                    value={facilityForm.depositAmount}
                    onChange={(e) =>
                      setFacilityForm({ ...facilityForm, depositAmount: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Opens At (HH:mm)</label>
                  <input
                    type="text"
                    value={facilityForm.opensAt}
                    onChange={(e) => setFacilityForm({ ...facilityForm, opensAt: e.target.value })}
                    placeholder="06:00"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Closes At (HH:mm)</label>
                  <input
                    type="text"
                    value={facilityForm.closesAt}
                    onChange={(e) => setFacilityForm({ ...facilityForm, closesAt: e.target.value })}
                    placeholder="22:00"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Slot Duration (Mins)</label>
                  <input
                    type="number"
                    min={15}
                    value={facilityForm.slotDurationMinutes}
                    onChange={(e) =>
                      setFacilityForm({
                        ...facilityForm,
                        slotDurationMinutes: parseInt(e.target.value, 10) || 60,
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Advance Booking (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={facilityForm.maxAdvanceDays}
                    onChange={(e) =>
                      setFacilityForm({ ...facilityForm, maxAdvanceDays: parseInt(e.target.value, 10) || 30 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="requiresApprovalCheck"
                  checked={facilityForm.requiresApproval}
                  onChange={(e) =>
                    setFacilityForm({ ...facilityForm, requiresApproval: e.target.checked })
                  }
                  className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4"
                />
                <label htmlFor="requiresApprovalCheck" className="font-semibold text-slate-700 cursor-pointer">
                  Require Society Administrator Approval for reservations
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Usage Rules & Guidelines</label>
                <textarea
                  rows={2}
                  value={facilityForm.rules}
                  onChange={(e) => setFacilityForm({ ...facilityForm, rules: e.target.value })}
                  placeholder="e.g. Proper non-marking sports shoes mandatory; no loud music past 10 PM..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setCreateFacilityOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createFacilitySubmitting}
                  className="px-4 py-2 bg-sky-600 text-white font-semibold rounded-xl hover:bg-sky-700 transition flex items-center"
                >
                  {createFacilitySubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                  Save Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REVIEW BOOKING MODAL (Approve / Reject) */}
      {reviewModalBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <AlertCircle className="w-5 h-5 text-amber-500 mr-2" />
                Review Booking Request
              </h3>
              <button
                onClick={() => setReviewModalBooking(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl space-y-1 text-xs text-slate-700 border border-slate-100">
              <div>
                <span className="font-bold">Facility:</span> {reviewModalBooking.facility.name}
              </div>
              <div>
                <span className="font-bold">Resident:</span> {reviewModalBooking.user.name} (Unit{' '}
                {reviewModalBooking.flat.flatNumber})
              </div>
              <div>
                <span className="font-bold">Date:</span>{' '}
                {new Date(reviewModalBooking.startTime).toLocaleDateString([], {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </div>
              <div>
                <span className="font-bold">Time:</span>{' '}
                {new Date(reviewModalBooking.startTime).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                -{' '}
                {new Date(reviewModalBooking.endTime).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
              <div>
                <span className="font-bold">Purpose:</span> {reviewModalBooking.purpose || 'Community Gathering'}
              </div>
              <div>
                <span className="font-bold">Guests:</span> {reviewModalBooking.guestsCount} attendees
              </div>
            </div>

            <form onSubmit={handleConfirmReview} className="space-y-3 text-xs">
              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={() => setReviewAction('APPROVE')}
                  className={`flex-1 py-2 rounded-xl font-bold border transition flex items-center justify-center ${
                    reviewAction === 'APPROVE'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 mr-1" />
                  Approve Request
                </button>

                <button
                  type="button"
                  onClick={() => setReviewAction('REJECT')}
                  className={`flex-1 py-2 rounded-xl font-bold border transition flex items-center justify-center ${
                    reviewAction === 'REJECT'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <X className="w-3.5 h-3.5 mr-1" />
                  Reject Request
                </button>
              </div>

              {reviewAction === 'REJECT' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Rejection Explanation for Resident *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Explain why this booking cannot be approved (e.g. Schedule clash with society maintenance)..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setReviewModalBooking(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className={`px-4 py-2 font-semibold text-white rounded-xl transition flex items-center ${
                    reviewAction === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {reviewSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                  Confirm {reviewAction === 'APPROVE' ? 'Approval' : 'Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CANCEL BOOKING MODAL */}
      {cancelModalBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <AlertCircle className="w-5 h-5 text-rose-500 mr-2" />
                Cancel Reservation
              </h3>
              <button
                onClick={() => setCancelModalBooking(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Are you sure you want to cancel the confirmed reservation for{' '}
              <span className="font-bold text-slate-900">{cancelModalBooking.facility.name}</span> by Unit{' '}
              <span className="font-bold text-slate-900">{cancelModalBooking.flat.flatNumber}</span>? The slot
              will immediately be freed for other residents.
            </p>

            <form onSubmit={handleConfirmCancel} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Cancellation Note for Resident
                </label>
                <input
                  type="text"
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  placeholder="e.g. Cancelled per resident phone request / emergency facility repair..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setCancelModalBooking(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition"
                >
                  Keep Reservation
                </button>
                <button
                  type="submit"
                  disabled={cancelSubmitting}
                  className="px-4 py-2 bg-rose-600 text-white font-semibold rounded-xl hover:bg-rose-700 transition flex items-center"
                >
                  {cancelSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                  Confirm Cancellation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
