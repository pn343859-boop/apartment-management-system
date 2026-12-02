import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLayout } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../services/api.client';
import { 
  CreditCard, 
  Package, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  Bell, 
  Building2, 
  Home, 
  Users, 
  Plus, 
  X, 
  Loader2, 
  Receipt, 
  Check, 
  AlertTriangle,
  Star,
  Wrench,
  Megaphone,
  ShieldAlert,
  Pin,
  ExternalLink,
  Sparkles,
  DoorOpen,
  CalendarCheck,
} from 'lucide-react';

interface ResidentOverview {
  unit: {
    flatId: string;
    flatNumber: string;
    floor: number;
    block?: string;
    bhkType?: string;
    areaSqFt?: number;
    building: {
      id: string;
      name: string;
      code: string;
      address: string;
      city: string;
    };
    isPrimaryOwner: boolean;
    coResidents: Array<{
      id: string;
      name: string;
      isPrimaryOwner: boolean;
      moveInDate: string;
    }>;
  };
  financials: {
    totalPendingDues: number;
    pendingCharges: Array<{
      id: string;
      title: string;
      amount: number;
      dueDate: string;
      status: string;
      type: string;
      description?: string;
    }>;
    recentPaidCharges: Array<{
      id: string;
      title: string;
      amount: number;
      transactionRef: string;
      paidAt: string;
    }>;
  };
  deliveries: Array<{
    id: string;
    company: string;
    trackingNo?: string;
    deliveryPerson?: string;
    status: string;
    receivedAtGate: string;
    notes?: string;
  }>;
  visitors: Array<{
    id: string;
    name: string;
    phone?: string;
    purpose: string;
    vehicleNo?: string;
    entryTime: string;
    status: string;
  }>;
  issues: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    priority: string;
    status: string;
    resolution?: string | null;
    resolvedAt?: string | null;
    rating?: number | null;
    feedback?: string | null;
    closedAt?: string | null;
    createdAt: string;
    assignedTo?: {
      name: string;
      phone?: string | null;
      staffProfile?: {
        designation: string;
      } | null;
    } | null;
  }>;
  notices: Array<{
    id: string;
    title: string;
    content: string;
    priority: string;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    isRead: boolean;
    createdAt: string;
  }>;
  unreadNotifCount: number;
}

export const ResidentDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [overview, setOverview] = useState<ResidentOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'PAYMENTS' | 'GATE' | 'ISSUES' | 'NOTICES' | 'BOOKINGS'>('OVERVIEW');

  // Notice Board & Emergency Broadcast State (Phase 15)
  const [emergencyNotice, setEmergencyNotice] = useState<any | null>(null);
  const [noticesList, setNoticesList] = useState<any[]>([]);
  const [noticesLoading, setNoticesLoading] = useState<boolean>(false);
  const [noticeCategoryFilter, setNoticeCategoryFilter] = useState<string>('ALL');
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  // Amenity Bookings State (Phase 16)
  const [amenities, setAmenities] = useState<any[]>([]);
  const [amenitiesLoading, setAmenitiesLoading] = useState<boolean>(false);
  const [myBookings, setMyBookings] = useState<any[]>([]);
  const [myBookingsLoading, setMyBookingsLoading] = useState<boolean>(false);
  const [bookingModalFacility, setBookingModalFacility] = useState<any | null>(null);
  const [bookingForm, setBookingForm] = useState({
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: '10:00',
    durationHours: 1,
    guestsCount: 1,
    purpose: '',
    specialRequests: '',
  });
  const [bookingSubmitting, setBookingSubmitting] = useState<boolean>(false);
  const [bookingFeedback, setBookingFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchAmenities = async () => {
    try {
      setAmenitiesLoading(true);
      const res = await apiClient.get('/bookings/facilities');
      if (res.data?.success) {
        setAmenities(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load amenities:', err);
    } finally {
      setAmenitiesLoading(false);
    }
  };

  const fetchMyBookings = async () => {
    try {
      setMyBookingsLoading(true);
      const res = await apiClient.get('/bookings/my');
      if (res.data?.success) {
        setMyBookings(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load my bookings:', err);
    } finally {
      setMyBookingsLoading(false);
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModalFacility) return;
    try {
      setBookingSubmitting(true);
      setBookingFeedback(null);
      const startDateTime = new Date(`${bookingForm.date}T${bookingForm.startTime}:00`);
      const endDateTime = new Date(startDateTime.getTime() + bookingForm.durationHours * 60 * 60 * 1000);

      const res = await apiClient.post('/bookings', {
        facilityId: bookingModalFacility.id,
        startTime: startDateTime.toISOString(),
        endTime: endDateTime.toISOString(),
        guestsCount: Number(bookingForm.guestsCount),
        purpose: bookingForm.purpose.trim() || undefined,
        specialRequests: bookingForm.specialRequests.trim() || undefined,
      });

      if (res.data?.success) {
        setBookingFeedback({
          type: 'success',
          message: bookingModalFacility.requiresApproval
            ? 'Booking request submitted! Awaiting society administrator approval.'
            : 'Booking confirmed instantly! Enjoy your session.',
        });
        await fetchMyBookings();
        setTimeout(() => {
          setBookingModalFacility(null);
          setBookingFeedback(null);
        }, 1800);
      }
    } catch (err: any) {
      setBookingFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to submit booking reservation',
      });
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm('Are you sure you want to cancel this reservation? The slot will be freed for other residents.')) {
      return;
    }
    try {
      const res = await apiClient.patch(`/bookings/${bookingId}/cancel`, {
        cancellationReason: 'Cancelled by resident',
      });
      if (res.data?.success) {
        await fetchMyBookings();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to cancel reservation');
    }
  };

  // Payment Modal State
  const [selectedCharge, setSelectedCharge] = useState<any | null>(null);
  const [paying, setPaying] = useState(false);
  const [paymentSuccessData, setPaymentSuccessData] = useState<any | null>(null);

  // Report Issue Modal State
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueCategory, setIssueCategory] = useState('PLUMBING');
  const [issuePriority, setIssuePriority] = useState('MEDIUM');
  const [issueDescription, setIssueDescription] = useState('');
  const [issueSubmitting, setIssueSubmitting] = useState(false);
  const [issueSuccess, setIssueSuccess] = useState(false);

  // Notifications Drawer State
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  // Resident Resolution Feedback Modal State (Phase 14)
  const [selectedFeedbackIssue, setSelectedFeedbackIssue] = useState<any | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComments, setFeedbackComments] = useState<string>('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState<boolean>(false);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedbackIssue) return;
    try {
      setFeedbackSubmitting(true);
      await apiClient.post(`/issues/${selectedFeedbackIssue.id}/feedback`, {
        rating: feedbackRating,
        feedback: feedbackComments.trim() || undefined,
      });
      setSelectedFeedbackIssue(null);
      setFeedbackRating(5);
      setFeedbackComments('');
      await fetchOverview();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit satisfaction feedback');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const fetchOverview = async () => {
    try {
      const res = await apiClient.get('/flats/my-overview');
      setOverview(res.data.data);
    } catch (err) {
      console.error('Failed to fetch resident dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmergencyNotice = async () => {
    try {
      const res = await apiClient.get('/notices/emergency');
      if (res.data?.success && res.data.data) {
        setEmergencyNotice(res.data.data);
      } else {
        setEmergencyNotice(null);
      }
    } catch (err) {
      console.error('Failed to check emergency broadcast:', err);
    }
  };

  const fetchNoticesList = async () => {
    try {
      setNoticesLoading(true);
      const res = await apiClient.get('/notices');
      if (res.data?.success) {
        setNoticesList(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch notices list:', err);
    } finally {
      setNoticesLoading(false);
    }
  };

  const handleAcknowledgeNotice = async (noticeId: string) => {
    try {
      setAcknowledgingId(noticeId);
      await apiClient.post(`/notices/${noticeId}/acknowledge`);
      await Promise.all([fetchEmergencyNotice(), fetchNoticesList()]);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to acknowledge notice');
    } finally {
      setAcknowledgingId(null);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchEmergencyNotice();
    fetchNoticesList();
    fetchAmenities();
    fetchMyBookings();
  }, []);

  // Tab synchronization from URL (?tab=...) and apartai-tab-change event
  useEffect(() => {
    const syncTab = (tabName: string | null) => {
      if (!tabName) return;
      const lower = tabName.toLowerCase();
      if (lower === 'dues' || lower === 'payments' || lower === 'billing') setActiveTab('PAYMENTS');
      else if (lower === 'deliveries' || lower === 'gate' || lower === 'visitors') setActiveTab('GATE');
      else if (lower === 'complaints' || lower === 'issues') setActiveTab('ISSUES');
      else if (lower === 'notices') setActiveTab('NOTICES');
      else if (lower === 'amenities' || lower === 'bookings') setActiveTab('BOOKINGS');
      else if (lower === 'dashboard' || lower === 'overview') setActiveTab('OVERVIEW');
    };

    const params = new URLSearchParams(window.location.search);
    syncTab(params.get('tab'));

    const handleCustomTab = (e: any) => {
      syncTab(e.detail?.tab);
    };

    window.addEventListener('apartai-tab-change', handleCustomTab);
    return () => window.removeEventListener('apartai-tab-change', handleCustomTab);
  }, []);

  const handleOpenPaymentModal = (charge: any) => {
    setSelectedCharge(charge);
    setPaymentSuccessData(null);
  };

  const handleProcessPayment = async () => {
    if (!selectedCharge) return;
    setPaying(true);

    try {
      const res = await apiClient.post('/payments/pay', {
        chargeId: selectedCharge.id,
        paymentMethod: 'SIMULATED_UPI',
      });
      setPaymentSuccessData(res.data.data);
      // Refresh dashboard data to update balance and payment history
      fetchOverview();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Payment processing failed');
    } finally {
      setPaying(false);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle.trim() || !issueDescription.trim()) return;

    setIssueSubmitting(true);
    try {
      await apiClient.post('/issues', {
        title: issueTitle,
        category: issueCategory,
        priority: issuePriority,
        description: issueDescription,
      });
      setIssueSuccess(true);
      fetchOverview();
      setTimeout(() => {
        setIsIssueModalOpen(false);
        setIssueSuccess(false);
        setIssueTitle('');
        setIssueDescription('');
      }, 1500);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit complaint');
    } finally {
      setIssueSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex h-96 items-center justify-center space-x-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
          <span>Loading your resident dashboard...</span>
        </div>
      </AppLayout>
    );
  }

  const unit = overview?.unit;
  const financials = overview?.financials;

  return (
    <AppLayout>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Welcome Unit Banner */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Primary Resident Portal Active</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Welcome home, {user?.name || 'Resident'}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-medium">
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                <Home className="w-3.5 h-3.5 text-sky-600" />
                Unit <strong>{unit?.flatNumber}</strong> (Floor {unit?.floor}, {unit?.bhkType || '2BHK'})
              </span>
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                {unit?.building.name} ({unit?.building.code})
              </span>
              {unit?.coResidents && unit.coResidents.length > 1 && (
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Users className="w-3.5 h-3.5" />
                  {unit.coResidents.length} Registered occupants
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsIssueModalOpen(true)}
              className="flex items-center space-x-2 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>{t('dashboard.reportIssue')}</span>
            </button>
            <button
              onClick={() => setIsNotifOpen(true)}
              className="relative flex items-center space-x-2 px-4 py-2.5 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>{t('nav.societyNotices')}</span>
              {overview && overview.unreadNotifCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center text-[10px] font-black border-2 border-white">
                  {overview.unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Emergency Broadcast Alert Banner (Phase 15) */}
        {emergencyNotice ? (
          <div className="bg-gradient-to-r from-rose-500/15 via-rose-500/10 to-rose-50 border-2 border-rose-400 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md animate-in fade-in duration-200">
            <div className="flex items-start space-x-3">
              <ShieldAlert className="w-6 h-6 text-rose-600 flex-shrink-0 animate-bounce mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white uppercase tracking-wider">
                    {t('header.emergencyAlert')}
                  </span>
                  <span className="text-[11px] text-rose-800 font-semibold">
                    {new Date(emergencyNotice.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <h4 className="text-sm font-extrabold text-rose-950 mt-1">
                  {emergencyNotice.title}
                </h4>
                <p className="text-xs text-rose-900 mt-0.5 leading-relaxed font-medium">
                  {emergencyNotice.content}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0 sm:self-center">
              {emergencyNotice.isAcknowledgedByCurrentUser ? (
                <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Acknowledged
                </span>
              ) : (
                <button
                  onClick={() => handleAcknowledgeNotice(emergencyNotice.id)}
                  disabled={acknowledgingId === emergencyNotice.id}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                >
                  {acknowledgingId === emergencyNotice.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  )}
                  <span>Acknowledge Alert</span>
                </button>
              )}
            </div>
          </div>
        ) : overview?.notices && overview.notices.length > 0 ? (
          <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-300 p-4 rounded-2xl flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                {t('nav.societyNotices')}: {overview.notices[0].title}
              </p>
              <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                {overview.notices[0].content}
              </p>
            </div>
          </div>
        ) : null}

        {/* Quick Operational Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Outstanding Balance */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('dashboard.outstandingBalance')}
              </span>
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-slate-900">
                ₹{financials ? financials.totalPendingDues.toLocaleString() : 0}
              </div>
              <p className="text-xs font-medium mt-1">
                {financials && financials.totalPendingDues > 0 ? (
                  <span className="text-rose-600 font-bold">{t('dashboard.pendingDues')}</span>
                ) : (
                  <span className="text-emerald-600 font-bold">{t('dashboard.cleared')}</span>
                )}
              </p>
            </div>
          </div>

          {/* Packages at Gate */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('nav.packagesAtGate')}
              </span>
              <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
                <Package className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-slate-900">
                {overview ? overview.deliveries.length : 0}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {overview?.deliveries[0]
                  ? `${overview.deliveries[0].company} (Guard Post)`
                  : 'No packages waiting'}
              </p>
            </div>
          </div>

          {/* Active Complaints */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('nav.myComplaints')}
              </span>
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-slate-900">
                {overview ? overview.issues.length : 0} {t('statuses.OPEN')}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {overview?.issues[0] ? overview.issues[0].title : 'All systems normal'}
              </p>
            </div>
          </div>

          {/* Visitors */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('dashboard.activeVisitors')}
              </span>
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-slate-900">
                {overview ? overview.visitors.length : 0}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {overview?.visitors[0]
                  ? `${overview.visitors[0].name} (Active)`
                  : 'No visitors recorded'}
              </p>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 space-x-8 text-sm font-semibold">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`pb-3 transition-colors cursor-pointer ${
              activeTab === 'OVERVIEW'
                ? 'border-b-2 border-sky-600 text-sky-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {t('nav.maintenanceDues')}
          </button>
          <button
            onClick={() => setActiveTab('GATE')}
            className={`pb-3 transition-colors cursor-pointer ${
              activeTab === 'GATE'
                ? 'border-b-2 border-sky-600 text-sky-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {t('nav.gatekeeperLogs')}
          </button>
          <button
            onClick={() => setActiveTab('ISSUES')}
            className={`pb-3 transition-colors cursor-pointer ${
              activeTab === 'ISSUES'
                ? 'border-b-2 border-sky-600 text-sky-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {t('nav.myComplaints')} ({overview?.issues.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('NOTICES')}
            className={`pb-3 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'NOTICES'
                ? 'border-b-2 border-sky-600 text-sky-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            <span>{t('nav.noticeBoard')}</span>
            {noticesList.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-sky-100 text-sky-800 font-bold">
                {noticesList.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('BOOKINGS')}
            className={`pb-3 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'BOOKINGS'
                ? 'border-b-2 border-sky-600 text-sky-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>{t('nav.amenityBookings')}</span>
            {myBookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL').length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-bold">
                {myBookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL').length}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Maintenance & Dues */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            {/* Pending Dues Section */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center justify-between">
                <span>Pending Society Maintenance Bills</span>
                <span className="text-xs font-normal text-slate-500">
                  Secure simulated bank & UPI settlement
                </span>
              </h2>

              {financials?.pendingCharges && financials.pendingCharges.length > 0 ? (
                <div className="space-y-3">
                  {financials.pendingCharges.map((ch) => (
                    <div
                      key={ch.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900 text-sm">{ch.title}</span>
                          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                            {ch.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {ch.description || 'Monthly community maintenance and elevator upkeep.'}
                        </p>
                        <p className="text-xs text-slate-600 font-medium mt-1">
                          Due Date: {new Date(ch.dueDate).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex items-center space-x-4">
                        <div className="text-right">
                          <span className="text-xs text-slate-500 block">Amount Due</span>
                          <span className="text-lg font-black text-slate-900">
                            ₹{ch.amount.toLocaleString()}
                          </span>
                        </div>
                        <button
                          onClick={() => handleOpenPaymentModal(ch)}
                          className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md transition-colors"
                        >
                          Pay ₹{ch.amount.toLocaleString()} Now
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-xs bg-emerald-50/50 border border-emerald-200 rounded-xl text-emerald-800">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                  <p className="font-bold text-sm">All Maintenance Charges Settled!</p>
                  <p className="text-slate-600 mt-1">
                    Your unit has no pending society charges or overdue fees for this billing cycle.
                  </p>
                </div>
              )}
            </div>

            {/* Past Payment Receipts History */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900">Recent Payment Receipts</h2>
              {financials?.recentPaidCharges && financials.recentPaidCharges.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {financials.recentPaidCharges.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-800">{p.title}</p>
                        <p className="text-slate-400 font-mono text-[11px] mt-0.5">
                          Ref: {p.transactionRef}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold text-emerald-600">₹{p.amount.toLocaleString()} Paid</p>
                        <span className="text-[10px] text-slate-400">
                          {new Date(p.paidAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">No past payment records.</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Gatekeeper Section */}
        {activeTab === 'GATE' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Packages */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Package className="w-5 h-5 text-sky-600" />
                <span>Packages Received at Gate</span>
              </h2>
              {overview?.deliveries && overview.deliveries.length > 0 ? (
                <div className="space-y-3">
                  {overview.deliveries.map((pkg) => (
                    <div key={pkg.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>{pkg.company} Logistics</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                          At Guard Post
                        </span>
                      </div>
                      {pkg.trackingNo && <p className="font-mono text-slate-500">Tracking: {pkg.trackingNo}</p>}
                      <p className="text-slate-400 text-[11px]">
                        Arrived: {new Date(pkg.receivedAtGate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">No packages waiting at security gate.</p>
              )}
            </div>

            {/* Visitors */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <Users className="w-5 h-5 text-emerald-600" />
                <span>Visitor Check-ins</span>
              </h2>
              {overview?.visitors && overview.visitors.length > 0 ? (
                <div className="space-y-3">
                  {overview.visitors.map((v) => (
                    <div key={v.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>{v.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          {v.status}
                        </span>
                      </div>
                      <p className="text-slate-500">Purpose: {v.purpose}</p>
                      {v.vehicleNo && <p className="text-slate-500 font-mono">Vehicle: {v.vehicleNo}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">No recent visitor records for your unit.</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Complaints Section */}
        {activeTab === 'ISSUES' && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Unit Maintenance & Complaints</h2>
                <p className="text-xs text-slate-500">Track technician progress on reported tickets</p>
              </div>
              <button
                onClick={() => setIsIssueModalOpen(true)}
                className="flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>New Ticket</span>
              </button>
            </div>

            {overview?.issues && overview.issues.length > 0 ? (
              <div className="space-y-4">
                {overview.issues.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="p-5 rounded-2xl bg-white border border-slate-200 text-xs space-y-4 shadow-sm"
                  >
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900 text-sm">{ticket.title}</span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-extrabold uppercase ${
                              ticket.priority === 'CRITICAL'
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : ticket.priority === 'HIGH'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-sky-100 text-sky-800 border border-sky-300'
                            }`}
                          >
                            {ticket.priority}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                            {ticket.category.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-slate-400 text-[11px] mt-0.5 font-mono">
                          Ticket #{ticket.id.slice(0, 8)} • Filed: {new Date(ticket.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                            ticket.status === 'OPEN'
                              ? 'bg-amber-100 text-amber-800'
                              : ticket.status === 'IN_PROGRESS'
                              ? 'bg-blue-100 text-blue-800'
                              : ticket.status === 'RESOLVED'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {ticket.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    {/* Progress Stepper */}
                    <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-bold py-1">
                      <div className={`p-1.5 rounded-lg ${ticket.status ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-400'}`}>
                        1. Reported
                      </div>
                      <div className={`p-1.5 rounded-lg ${['IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(ticket.status) ? 'bg-blue-100 text-blue-900' : 'bg-slate-100 text-slate-400'}`}>
                        2. In Progress
                      </div>
                      <div className={`p-1.5 rounded-lg ${['RESOLVED', 'CLOSED'].includes(ticket.status) ? 'bg-purple-100 text-purple-900' : 'bg-slate-100 text-slate-400'}`}>
                        3. Resolved
                      </div>
                      <div className={`p-1.5 rounded-lg ${ticket.status === 'CLOSED' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-400'}`}>
                        4. Verified & Closed
                      </div>
                    </div>

                    {/* Description */}
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <p className="text-slate-700 leading-relaxed">{ticket.description}</p>
                    </div>

                    {/* Assigned Technician Banner */}
                    <div className="flex items-center justify-between p-3 bg-sky-50/60 rounded-xl border border-sky-100 text-xs">
                      <div className="flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-sky-600 flex-shrink-0" />
                        <div>
                          {ticket.assignedTo ? (
                            <p className="text-slate-800">
                              <span className="font-semibold text-slate-600">Assigned Technician:</span>{' '}
                              <strong>{ticket.assignedTo.name}</strong> ({ticket.assignedTo.staffProfile?.designation || 'Staff'})
                              {ticket.assignedTo.phone && ` · ${ticket.assignedTo.phone}`}
                            </p>
                          ) : (
                            <p className="text-amber-800 font-medium">Awaiting staff dispatch from administration</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Technician Resolution Notes */}
                    {ticket.resolution && (
                      <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1">
                        <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-[11px] uppercase tracking-wider">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Technician Resolution Summary</span>
                        </div>
                        <p className="text-emerald-950 font-medium leading-relaxed">{ticket.resolution}</p>
                        {ticket.resolvedAt && (
                          <p className="text-[10px] text-emerald-600">
                            Completed on: {new Date(ticket.resolvedAt).toLocaleString()}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Resolution Verification & Feedback Prompt */}
                    {ticket.status === 'RESOLVED' && (
                      <div className="p-4 bg-gradient-to-r from-purple-50 via-purple-50/50 to-indigo-50 rounded-2xl border border-purple-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="font-bold text-purple-950 text-xs flex items-center gap-1.5">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                            Work Completed — Please Rate Your Experience
                          </p>
                          <p className="text-[11px] text-purple-800">
                            Has the issue been fixed to your satisfaction? Verify the work and rate the technician.
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedFeedbackIssue(ticket);
                            setFeedbackRating(5);
                            setFeedbackComments('');
                          }}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-sm transition text-xs flex items-center justify-center gap-1.5 flex-shrink-0"
                        >
                          <Check className="w-4 h-4" />
                          Verify & Rate Service
                        </button>
                      </div>
                    )}

                    {/* Submitted Feedback Rating Display */}
                    {ticket.rating && (
                      <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                            Your Satisfaction Rating
                          </span>
                          <div className="flex items-center gap-1 text-amber-500 font-bold text-xs">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-3.5 h-3.5 ${
                                  star <= (ticket.rating || 0)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-300'
                                }`}
                              />
                            ))}
                            <span className="text-amber-900 ml-1">{ticket.rating} / 5</span>
                          </div>
                        </div>
                        {ticket.feedback && (
                          <p className="text-xs text-amber-950 italic">"{ticket.feedback}"</p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No maintenance issues reported.</p>
            )}
          </div>
        )}

        {/* Tab 4: Notice Board & Community Circulars (Phase 15) */}
        {activeTab === 'NOTICES' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Category Filter Pills & Counter */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center space-x-2 overflow-x-auto pb-1 sm:pb-0 text-xs font-semibold">
                {['ALL', 'MAINTENANCE', 'EVENT', 'SECURITY_ALERT', 'FINANCIAL', 'RULES_REGULATIONS', 'EMERGENCY', 'GENERAL'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setNoticeCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl transition ${
                      noticeCategoryFilter === cat
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Notices' : cat.replace('_', ' ')}
                  </button>
                ))}
              </div>

              <span className="text-xs text-slate-400">
                {noticesList.filter((n) => noticeCategoryFilter === 'ALL' || n.category === noticeCategoryFilter).length} announcements
              </span>
            </div>

            {/* Notices List */}
            {noticesLoading ? (
              <div className="py-16 text-center text-slate-400 flex items-center justify-center space-x-2 text-xs">
                <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                <span>Loading community notices...</span>
              </div>
            ) : noticesList.filter((n) => noticeCategoryFilter === 'ALL' || n.category === noticeCategoryFilter).length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {noticesList
                  .filter((n) => noticeCategoryFilter === 'ALL' || n.category === noticeCategoryFilter)
                  .map((notice) => (
                    <div
                      key={notice.id}
                      className={`p-5 rounded-2xl border flex flex-col justify-between transition shadow-sm hover:shadow-md ${
                        notice.isEmergency
                          ? 'bg-rose-50/40 border-rose-300 ring-1 ring-rose-200'
                          : notice.isPinned
                          ? 'bg-amber-50/30 border-amber-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div>
                        {/* Header Pills */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {notice.isEmergency && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                EMERGENCY
                              </span>
                            )}
                            {notice.isPinned && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 flex items-center gap-1">
                                <Pin className="w-2.5 h-2.5 fill-amber-700" />
                                PINNED
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 uppercase">
                              {notice.category}
                            </span>
                          </div>

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              notice.priority === 'URGENT'
                                ? 'bg-rose-100 text-rose-800'
                                : notice.priority === 'HIGH'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {notice.priority}
                          </span>
                        </div>

                        {/* Title & Body */}
                        <div className="mt-3">
                          <h3 className="font-bold text-sm text-slate-900 leading-snug">
                            {notice.title}
                          </h3>
                          <p className="text-xs text-slate-600 mt-2 leading-relaxed whitespace-pre-wrap">
                            {notice.content}
                          </p>
                        </div>

                        {/* Attachments & Expiry */}
                        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-400 gap-2">
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{new Date(notice.createdAt).toLocaleDateString()}</span>
                            <span>• By {notice.author?.name || 'Society Office'}</span>
                          </div>

                          {notice.attachmentUrl && (
                            <a
                              href={notice.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-600 hover:text-sky-800 font-semibold flex items-center gap-1"
                            >
                              <span>Attachment</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Footer: Acknowledgment Button */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          {notice.acknowledgmentCount} residents acknowledged
                        </span>

                        {notice.isAcknowledgedByCurrentUser ? (
                          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Acknowledged
                          </span>
                        ) : (
                          <button
                            onClick={() => handleAcknowledgeNotice(notice.id)}
                            disabled={acknowledgingId === notice.id}
                            className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5"
                          >
                            {acknowledgingId === notice.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            )}
                            <span>Mark as Read</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 space-y-2">
                <Megaphone className="w-8 h-8 mx-auto text-slate-300" />
                <p className="font-semibold text-sm">No notices in this category</p>
                <p className="text-xs">All society announcements and circulars will be displayed here.</p>
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Amenity & Facility Bookings */}
        {activeTab === 'BOOKINGS' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* My Upcoming & Past Bookings Section */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <CalendarCheck className="w-5 h-5 text-sky-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">My Amenity Reservations</h2>
                    <p className="text-xs text-slate-500">Track and manage your upcoming and completed facility slots</p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {myBookings.length} Total
                </span>
              </div>

              {myBookingsLoading ? (
                <div className="py-8 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-sky-600" />
                  <span className="text-xs">Loading reservations...</span>
                </div>
              ) : myBookings.length === 0 ? (
                <div className="py-8 text-center text-slate-400 space-y-1">
                  <Sparkles className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="font-semibold text-xs text-slate-600">No active amenity reservations</p>
                  <p className="text-[11px] text-slate-400">Explore available community amenities below to book a slot.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {myBookings.map((b) => {
                    const start = new Date(b.startTime);
                    const end = new Date(b.endTime);
                    const isUpcoming = end.getTime() > Date.now();
                    const canCancel = isUpcoming && (b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL');

                    return (
                      <div
                        key={b.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 transition flex flex-col justify-between space-y-3"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-100 text-sky-800">
                                {b.facility.type}
                              </span>
                              <h4 className="font-bold text-slate-900 text-sm mt-1">{b.facility.name}</h4>
                            </div>

                            {b.status === 'PENDING_APPROVAL' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                Pending Review
                              </span>
                            )}
                            {b.status === 'CONFIRMED' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Confirmed
                              </span>
                            )}
                            {b.status === 'REJECTED' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Not Approved
                              </span>
                            )}
                            {b.status === 'CANCELLED' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                                Cancelled
                              </span>
                            )}
                          </div>

                          <div className="mt-3 space-y-1 text-xs text-slate-600">
                            <div className="flex items-center text-slate-800 font-semibold">
                              <Clock className="w-3.5 h-3.5 mr-1.5 text-sky-600" />
                              {start.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                            </div>
                            <div className="flex items-center text-slate-600">
                              <span className="w-3.5 inline-block text-slate-400 font-mono">⏰</span>
                              {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <div className="flex items-center text-slate-600">
                              <Users className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                              {b.guestsCount} Attendees
                            </div>
                            {b.purpose && (
                              <p className="text-[11px] text-slate-500 pt-1">
                                Event: <strong>{b.purpose}</strong>
                              </p>
                            )}
                            {b.rejectionReason && (
                              <p className="text-[11px] text-rose-600 bg-rose-50 p-2 rounded-lg border border-rose-100">
                                Reason: {b.rejectionReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between">
                          <span className="font-bold text-xs text-slate-900">
                            {b.totalFee > 0 ? `Rs. ${b.totalFee.toLocaleString()}` : 'Free Access'}
                          </span>

                          {canCancel && (
                            <button
                              onClick={() => handleCancelBooking(b.id)}
                              className="text-[11px] font-bold text-rose-600 hover:text-rose-700 transition"
                            >
                              Cancel Slot
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Available Community Amenities Catalog Section */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <Sparkles className="w-5 h-5 text-indigo-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Explore Society Amenities</h2>
                    <p className="text-xs text-slate-500">Reserve banquet halls, sports courts, and leisure facilities</p>
                  </div>
                </div>
              </div>

              {amenitiesLoading ? (
                <div className="py-8 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-indigo-600" />
                  <span className="text-xs">Loading amenities catalog...</span>
                </div>
              ) : amenities.length === 0 ? (
                <div className="py-8 text-center text-slate-400 space-y-1">
                  <DoorOpen className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="font-semibold text-xs text-slate-600">No amenities registered yet</p>
                  <p className="text-[11px] text-slate-400">Society administration has not added amenities for this building.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {amenities.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-300 hover:shadow-md transition flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100">
                            {a.type}
                          </span>
                          {a.requiresApproval ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              Requires Approval
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Instant Confirmation
                            </span>
                          )}
                        </div>

                        <h3 className="font-bold text-base text-slate-900 mt-2">{a.name}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {a.description || 'Community resource open for registered building residents.'}
                        </p>

                        <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-slate-400 text-[10px]">Capacity</span>
                            <p className="font-bold text-slate-800 flex items-center">
                              <Users className="w-3.5 h-3.5 mr-1 text-slate-400" />
                              {a.capacity} People
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Operating Hours</span>
                            <p className="font-bold text-slate-800 flex items-center">
                              <Clock className="w-3.5 h-3.5 mr-1 text-slate-400" />
                              {a.opensAt} - {a.closesAt}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Booking Fee</span>
                            <p className="font-bold text-slate-900">
                              {a.bookingFee > 0 ? `Rs. ${a.bookingFee.toLocaleString()} / slot` : 'Free'}
                            </p>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Advance Window</span>
                            <p className="font-bold text-slate-700">Up to {a.maxAdvanceDays} days</p>
                          </div>
                        </div>

                        {a.rules && (
                          <div className="mt-3 p-2.5 bg-slate-50 rounded-xl text-[11px] text-slate-600 border border-slate-100">
                            <span className="font-bold text-slate-700">Rules:</span> {a.rules}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 pt-3 border-t border-slate-100">
                        <button
                          onClick={() => {
                            setBookingModalFacility(a);
                            setBookingFeedback(null);
                            setBookingForm({
                              date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
                              startTime: a.opensAt || '10:00',
                              durationHours: Math.max(1, Math.round((a.slotDurationMinutes || 60) / 60)),
                              guestsCount: 1,
                              purpose: '',
                              specialRequests: '',
                            });
                          }}
                          className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Reserve Slot</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Simulated Payment Modal */}
      {selectedCharge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <Receipt className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Settle Society Dues</h3>
              </div>
              <button
                onClick={() => setSelectedCharge(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!paymentSuccessData ? (
              <div className="mt-4 space-y-4 text-xs">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>{selectedCharge.title}</span>
                    <span>₹{selectedCharge.amount.toLocaleString()}</span>
                  </div>
                  <p className="text-slate-500">Unit: {unit?.flatNumber} • {unit?.building.name}</p>
                  <p className="text-slate-500">Due Date: {new Date(selectedCharge.dueDate).toLocaleDateString()}</p>
                </div>

                <div className="p-3 bg-sky-50 border border-sky-100 rounded-xl text-sky-800">
                  <p className="font-semibold">Simulated Payment Gateway</p>
                  <p className="text-[11px] mt-0.5 text-sky-700">
                    This will execute a real ACID database transaction in PostgreSQL, create an audit record, and notify building administration.
                  </p>
                </div>

                <button
                  onClick={handleProcessPayment}
                  disabled={paying}
                  className="w-full flex items-center justify-center py-3 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 transition-colors shadow-md"
                >
                  {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : `Authorize Payment of ₹${selectedCharge.amount.toLocaleString()}`}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4 text-xs text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">Payment Successfully Settled!</h4>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px] text-left space-y-1">
                  <p><strong>Ref:</strong> {paymentSuccessData.transactionRef}</p>
                  <p><strong>Amount:</strong> ₹{paymentSuccessData.amountPaid.toLocaleString()}</p>
                  <p><strong>Method:</strong> {paymentSuccessData.paymentMethod}</p>
                  <p><strong>Status:</strong> <span className="text-emerald-600 font-bold">COMPLETED</span></p>
                </div>
                <button
                  onClick={() => setSelectedCharge(null)}
                  className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold"
                >
                  Close Receipt
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Issue Modal */}
      {isIssueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Report Maintenance Issue</h3>
              <button
                onClick={() => setIsIssueModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!issueSuccess ? (
              <form onSubmit={handleReportIssue} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 uppercase">Issue Summary</label>
                  <input
                    type="text"
                    required
                    value={issueTitle}
                    onChange={(e) => setIssueTitle(e.target.value)}
                    placeholder="e.g. Water leakage in kitchen sink"
                    className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase">Category</label>
                    <select
                      value={issueCategory}
                      onChange={(e) => setIssueCategory(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="PLUMBING">Plumbing</option>
                      <option value="ELECTRICITY">Electricity</option>
                      <option value="WATER_LEAKAGE">Water Leakage</option>
                      <option value="LIFT_PROBLEM">Lift / Elevator</option>
                      <option value="CLEANING">Cleaning & Waste</option>
                      <option value="PARKING">Parking / Vehicles</option>
                      <option value="SECURITY">Security</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 uppercase">Priority</label>
                    <select
                      value={issuePriority}
                      onChange={(e) => setIssuePriority(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase">Details & Location</label>
                  <textarea
                    required
                    rows={3}
                    value={issueDescription}
                    onChange={(e) => setIssueDescription(e.target.value)}
                    placeholder="Describe the issue in detail..."
                    className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={issueSubmitting}
                  className="w-full flex items-center justify-center py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl transition-colors shadow-md"
                >
                  {issueSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Submit Maintenance Ticket'}
                </button>
              </form>
            ) : (
              <div className="mt-4 p-6 text-center text-xs space-y-2 text-emerald-800">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="font-bold text-sm">Ticket Submitted Successfully!</p>
                <p className="text-slate-500">Technician staff has been notified.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      {isNotifOpen && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-white shadow-2xl border-l border-slate-200 flex flex-col">
          <div className="h-16 px-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Bell className="w-5 h-5 text-sky-400" />
              <h3 className="text-sm font-semibold">In-App Notifications</h3>
            </div>
            <button onClick={() => setIsNotifOpen(false)} className="text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 divide-y divide-slate-100 text-xs">
            {overview?.notifications && overview.notifications.length > 0 ? (
              overview.notifications.map((n) => (
                <div key={n.id} className="pt-3 first:pt-0">
                  <p className="font-bold text-slate-800">{n.title}</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {new Date(n.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-slate-400 text-center py-8">No notifications received.</p>
            )}
          </div>
        </div>
      )}

      {/* Resident Satisfaction Rating & Review Modal (Phase 14) */}
      {selectedFeedbackIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-purple-900">
                <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                <h3 className="font-bold text-base">Rate Maintenance Service</h3>
              </div>
              <button
                onClick={() => setSelectedFeedbackIssue(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-purple-50/60 rounded-xl space-y-1 text-xs border border-purple-100">
              <p className="font-bold text-slate-900">{selectedFeedbackIssue.title}</p>
              <p className="text-slate-600">Category: {selectedFeedbackIssue.category} · Priority: {selectedFeedbackIssue.priority}</p>
              {selectedFeedbackIssue.assignedTo && (
                <p className="text-slate-500 font-medium">
                  Technician: <strong>{selectedFeedbackIssue.assignedTo.name}</strong> ({selectedFeedbackIssue.assignedTo.staffProfile?.designation || 'Staff'})
                </p>
              )}
            </div>

            {selectedFeedbackIssue.resolution && (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-1">
                <p className="text-emerald-800 font-bold uppercase text-[10px]">Technician Resolution Notes:</p>
                <p className="text-emerald-950">{selectedFeedbackIssue.resolution}</p>
              </div>
            )}

            {/* Star Rating Selector */}
            <div className="text-center space-y-2 py-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                How satisfied are you with the resolution?
              </label>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setFeedbackRating(star)}
                    className="p-1 hover:scale-125 transition-transform"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= feedbackRating
                          ? 'fill-amber-400 text-amber-400 drop-shadow-sm'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="text-xs font-bold text-amber-800">
                {feedbackRating === 5 && 'Outstanding! Flawless service.'}
                {feedbackRating === 4 && 'Very Good! Issue resolved properly.'}
                {feedbackRating === 3 && 'Acceptable. Satisfactory fix.'}
                {feedbackRating === 2 && 'Needs improvement.'}
                {feedbackRating === 1 && 'Unsatisfactory resolution.'}
              </p>
            </div>

            {/* Optional Comments */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Feedback Comments (Optional)
              </label>
              <textarea
                rows={2}
                value={feedbackComments}
                onChange={(e) => setFeedbackComments(e.target.value)}
                placeholder="Share any comments about the technician's timeliness, cleanliness, or workmanship..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-500 bg-slate-50"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedFeedbackIssue(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitFeedback}
                disabled={feedbackSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition shadow-md disabled:opacity-50 flex items-center gap-1.5"
              >
                {feedbackSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Verify & Close Ticket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reserve Amenity Slot Modal (Phase 16) */}
      {bookingModalFacility && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-sky-600" />
                  <span>Reserve: {bookingModalFacility.name}</span>
                </h3>
                <p className="text-xs text-slate-500">Unit: {overview?.unit.flatNumber} · Max {bookingModalFacility.capacity} guests</p>
              </div>
              <button
                onClick={() => setBookingModalFacility(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bookingFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center justify-between ${
                  bookingFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                <span>{bookingFeedback.message}</span>
                <button onClick={() => setBookingFeedback(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleCreateBooking} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reservation Date *</label>
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={bookingForm.date}
                    onChange={(e) => setBookingForm({ ...bookingForm, date: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={bookingForm.startTime}
                    onChange={(e) => setBookingForm({ ...bookingForm, startTime: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Duration (Hours) *</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={bookingForm.durationHours}
                    onChange={(e) =>
                      setBookingForm({ ...bookingForm, durationHours: parseInt(e.target.value, 10) || 1 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Number of Attendees (Max {bookingModalFacility.capacity}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={bookingModalFacility.capacity}
                    required
                    value={bookingForm.guestsCount}
                    onChange={(e) =>
                      setBookingForm({ ...bookingForm, guestsCount: parseInt(e.target.value, 10) || 1 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Event / Purpose Name</label>
                <input
                  type="text"
                  placeholder="e.g. Birthday Celebration / Practice Match / Family Gathering"
                  value={bookingForm.purpose}
                  onChange={(e) => setBookingForm({ ...bookingForm, purpose: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Special Equipment / Setup Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Extra chairs, sound setup, lighting requirements..."
                  value={bookingForm.specialRequests}
                  onChange={(e) => setBookingForm({ ...bookingForm, specialRequests: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* Pricing & Deposit Summary */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>Estimated Total Fee:</span>
                  <span className="text-sky-700 text-sm">
                    {bookingModalFacility.bookingFee > 0
                      ? `Rs. ${(bookingModalFacility.bookingFee * bookingForm.durationHours).toLocaleString()}`
                      : 'Free (Complimentary)'}
                  </span>
                </div>
                {bookingModalFacility.depositAmount > 0 && (
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Refundable Security Deposit:</span>
                    <span>Rs. {bookingModalFacility.depositAmount.toLocaleString()}</span>
                  </div>
                )}
                <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-200">
                  {bookingModalFacility.requiresApproval
                    ? 'Note: This reservation requires review and sign-off by Society Administration before final confirmation.'
                    : 'Note: Instant booking. Your slot will be reserved immediately upon submission.'}
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setBookingModalFacility(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookingSubmitting}
                  className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl shadow-md transition flex items-center"
                >
                  {bookingSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Check className="w-3.5 h-3.5 mr-1.5 stroke-[3]" />
                  )}
                  {bookingModalFacility.requiresApproval ? 'Submit for Approval' : 'Confirm Reservation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
};
