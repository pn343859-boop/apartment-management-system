import React, { useState, useEffect } from 'react';
import { AppLayout } from '../../components/layout/AppLayout';
import apiClient from '../../services/api.client';
import {
  ShieldCheck,
  Clock,
  UserCheck,
  Package,
  CheckCircle2,
  AlertCircle,
  Play,
  Building2,
  X,
  Loader2,
  Plus,
  Car,
  Phone,
  LogOut,
  Calendar,
  FileText,
  Banknote,
  ShieldAlert,
  Megaphone,
  Check,
  Sparkles,
  Users
} from 'lucide-react';

interface TodayEvent {
  id: string;
  facilityName: string;
  facilityType: string;
  flatNumber: string;
  residentName: string;
  residentPhone?: string;
  guestsCount?: number;
  purpose: string;
  startTime: string;
  endTime: string;
}

interface SecurityOverview {
  officer: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    badgeNumber: string;
    agencyName: string;
    assignedShift: string;
    monthlySalary: number;
    building: {
      id: string;
      name: string;
      code: string;
      address: string;
      city: string;
    };
  };
  attendance: {
    today: {
      id: string;
      date: string;
      shift: string;
      checkIn?: string;
      checkOut?: string;
      totalHours?: number;
      status: string;
      notes?: string;
    } | null;
    isCheckedIn: boolean;
    isCheckedOut: boolean;
    monthSummary: {
      month: string;
      daysPresent: number;
      daysLate: number;
      totalHoursWorked: number;
      totalRecordedDays: number;
    };
  };
  stats: {
    activeVisitorsCount: number;
    gateDeliveriesCount: number;
    totalFlatsInBuilding: number;
  };
  activeVisitors: Array<{
    id: string;
    name: string;
    phone?: string;
    purpose: string;
    vehicleNo?: string;
    entryTime: string;
    status: string;
    notes?: string;
    flatNumber: string;
    flatId: string;
  }>;
  gateDeliveries: Array<{
    id: string;
    company: string;
    deliveryPerson?: string;
    trackingNo?: string;
    receivedAtGate: string;
    status: string;
    notes?: string;
    flatNumber: string;
    flatId: string;
  }>;
  flats: Array<{
    id: string;
    flatNumber: string;
    floor: number;
    block?: string;
  }>;
  notices: Array<{
    id: string;
    title: string;
    content: string;
    priority: string;
    category?: string;
    isEmergency?: boolean;
    createdAt: string;
  }>;
}

export const SecurityDashboardPage: React.FC = () => {
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Live Digital Clock
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Active view tab
  const [activeTab, setActiveTab] = useState<'VISITORS' | 'DELIVERIES' | 'EVENTS'>('VISITORS');

  // Today's Confirmed Amenity Events (Phase 16)
  const [todayEvents, setTodayEvents] = useState<TodayEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState<boolean>(false);

  // Attendance Punch State
  const [punchNotes, setPunchNotes] = useState<string>('');
  const [isPunching, setIsPunching] = useState<boolean>(false);
  const [punchFeedback, setPunchFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Visitor Check-In Modal
  const [visitorModalOpen, setVisitorModalOpen] = useState<boolean>(false);
  const [isSubmittingVisitor, setIsSubmittingVisitor] = useState<boolean>(false);
  const [visitorForm, setVisitorForm] = useState({
    flatId: '',
    name: '',
    phone: '',
    purpose: 'Personal Visit',
    vehicleNo: '',
    notes: '',
  });

  // Delivery Logging Modal
  const [deliveryModalOpen, setDeliveryModalOpen] = useState<boolean>(false);
  const [isSubmittingDelivery, setIsSubmittingDelivery] = useState<boolean>(false);
  const [deliveryForm, setDeliveryForm] = useState({
    flatId: '',
    company: 'Amazon',
    deliveryPerson: '',
    trackingNo: '',
    notes: '',
  });

  // Leave Management State
  const [leaveModalOpen, setLeaveModalOpen] = useState<boolean>(false);
  const [myLeavesOpen, setMyLeavesOpen] = useState<boolean>(false);
  const [myLeaves, setMyLeaves] = useState<any[]>([]);
  const [leavesLoading, setLeavesLoading] = useState<boolean>(false);
  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'CASUAL',
    startDate: '',
    endDate: '',
    reason: '',
  });
  const [isApplyingLeave, setIsApplyingLeave] = useState<boolean>(false);
  const [leaveFeedback, setLeaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [mySalariesOpen, setMySalariesOpen] = useState<boolean>(false);
  const [mySalariesLoading, setMySalariesLoading] = useState<boolean>(false);
  const [mySalariesData, setMySalariesData] = useState<any | null>(null);

  const fetchMySalaries = async () => {
    try {
      setMySalariesLoading(true);
      const res = await apiClient.get('/payroll/my-salaries');
      if (res.data?.success) {
        setMySalariesData(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load salaries:', err);
    } finally {
      setMySalariesLoading(false);
    }
  };

  const fetchMyLeaves = async () => {
    try {
      setLeavesLoading(true);
      const res = await apiClient.get('/attendance/leaves/my');
      if (res.data?.success) {
        setMyLeaves(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load leaves:', err);
    } finally {
      setLeavesLoading(false);
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveForm.startDate || !leaveForm.endDate || !leaveForm.reason.trim()) {
      alert('Please fill out all leave details');
      return;
    }

    try {
      setIsApplyingLeave(true);
      setLeaveFeedback(null);
      const res = await apiClient.post('/attendance/leaves', leaveForm);
      if (res.data?.success) {
        setLeaveFeedback({ type: 'success', message: 'Leave application submitted for admin approval.' });
        setLeaveForm({ leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' });
        await fetchMyLeaves();
      }
    } catch (err: any) {
      setLeaveFeedback({ type: 'error', message: err.response?.data?.message || 'Failed to apply for leave' });
    } finally {
      setIsApplyingLeave(false);
    }
  };

  // Ticker for live clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get('/visitors/overview');
      if (res.data?.success) {
        setData(res.data.data);
        if (res.data.data?.officer?.building?.id) {
          fetchTodayEvents(res.data.data.officer.building.id);
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load security dashboard');
    } finally {
      setLoading(false);
    }
  };

  const fetchTodayEvents = async (buildingId?: string) => {
    try {
      setEventsLoading(true);
      const url = buildingId ? `/bookings/today-events?buildingId=${buildingId}` : '/bookings/today-events';
      const res = await apiClient.get(url);
      if (res.data?.success) {
        setTodayEvents(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load today amenity events:', err);
    } finally {
      setEventsLoading(false);
    }
  };

  const [emergencyNotice, setEmergencyNotice] = useState<any | null>(null);
  const [ackSubmittingId, setAckSubmittingId] = useState<string | null>(null);

  const fetchEmergencyNotice = async () => {
    try {
      const res = await apiClient.get('/notices/emergency');
      if (res.data?.success) {
        setEmergencyNotice(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load emergency notice:', err);
    }
  };

  const handleAcknowledgeNotice = async (noticeId: string) => {
    try {
      setAckSubmittingId(noticeId);
      await apiClient.post(`/notices/${noticeId}/acknowledge`);
      await Promise.all([fetchOverview(), fetchEmergencyNotice(), fetchTodayEvents()]);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to acknowledge announcement');
    } finally {
      setAckSubmittingId(null);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchEmergencyNotice();
    fetchTodayEvents();
  }, []);

  // Tab synchronization from URL (?tab=...) and apartai-tab-change event
  useEffect(() => {
    const syncTab = (tabName: string | null) => {
      if (!tabName) return;
      const lower = tabName.toLowerCase();
      if (lower === 'visitors' || lower === 'dashboard') setActiveTab('VISITORS');
      else if (lower === 'deliveries' || lower === 'packages') setActiveTab('DELIVERIES');
      else if (lower === 'events' || lower === 'bookings') setActiveTab('EVENTS');
    };

    const params = new URLSearchParams(window.location.search);
    syncTab(params.get('tab'));

    const handleCustomTab = (e: any) => {
      syncTab(e.detail?.tab);
    };

    window.addEventListener('apartai-tab-change', handleCustomTab);
    return () => window.removeEventListener('apartai-tab-change', handleCustomTab);
  }, []);

  // Handle Attendance Punch In
  const handleCheckIn = async () => {
    try {
      setIsPunching(true);
      setPunchFeedback(null);
      const res = await apiClient.post('/attendance/check-in', {
        notes: punchNotes.trim() || undefined,
      });
      if (res.data?.success) {
        setPunchFeedback({
          type: 'success',
          message: 'Punched in for guard duty! Log visitors and packages securely.',
        });
        setPunchNotes('');
        await fetchOverview();
      }
    } catch (err: any) {
      setPunchFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to punch in.',
      });
    } finally {
      setIsPunching(false);
    }
  };

  // Handle Attendance Punch Out
  const handleCheckOut = async () => {
    try {
      setIsPunching(true);
      setPunchFeedback(null);
      const res = await apiClient.post('/attendance/check-out', {
        notes: punchNotes.trim() || undefined,
      });
      if (res.data?.success) {
        setPunchFeedback({
          type: 'success',
          message: `Shift ended! Total hours on duty: ${res.data.data?.totalHours || 0} hrs.`,
        });
        setPunchNotes('');
        await fetchOverview();
      }
    } catch (err: any) {
      setPunchFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to punch out.',
      });
    } finally {
      setIsPunching(false);
    }
  };

  // Handle Log Visitor
  const handleLogVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorForm.flatId || !visitorForm.name.trim() || !visitorForm.purpose.trim()) {
      alert('Please fill out the destination unit, visitor name, and purpose');
      return;
    }

    try {
      setIsSubmittingVisitor(true);
      const res = await apiClient.post('/visitors', visitorForm);
      if (res.data?.success) {
        setVisitorModalOpen(false);
        setVisitorForm({
          flatId: '',
          name: '',
          phone: '',
          purpose: 'Personal Visit',
          vehicleNo: '',
          notes: '',
        });
        await fetchOverview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to check in visitor');
    } finally {
      setIsSubmittingVisitor(false);
    }
  };

  // Handle Visitor Departure
  const handleCheckOutVisitor = async (visitorId: string) => {
    try {
      const res = await apiClient.patch(`/visitors/${visitorId}/exit`);
      if (res.data?.success) {
        await fetchOverview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to check out visitor');
    }
  };

  // Handle Log Delivery
  const handleLogDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryForm.flatId || !deliveryForm.company.trim()) {
      alert('Please select unit and enter courier company name');
      return;
    }

    try {
      setIsSubmittingDelivery(true);
      const res = await apiClient.post('/deliveries', deliveryForm);
      if (res.data?.success) {
        setDeliveryModalOpen(false);
        setDeliveryForm({
          flatId: '',
          company: 'Amazon',
          deliveryPerson: '',
          trackingNo: '',
          notes: '',
        });
        await fetchOverview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to log delivery');
    } finally {
      setIsSubmittingDelivery(false);
    }
  };

  // Handle Mark Delivery Collected
  const handleCollectDelivery = async (deliveryId: string) => {
    try {
      const res = await apiClient.patch(`/deliveries/${deliveryId}/collect`);
      if (res.data?.success) {
        await fetchOverview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to mark package as collected');
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex h-full items-center justify-center">
          <Loader2 className="w-8 h-8 text-sky-500 animate-spin" />
        </div>
      </AppLayout>
    );
  }

  if (error || !data) {
    return (
      <AppLayout>
        <div className="p-8 max-w-2xl mx-auto text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-800 mb-2">Error Loading Gatekeeper Center</h2>
          <p className="text-slate-600 mb-6">{error || 'Data unavailable'}</p>
          <button
            onClick={fetchOverview}
            className="px-4 py-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition"
          >
            Retry
          </button>
        </div>
      </AppLayout>
    );
  }

  const { officer, attendance, stats, activeVisitors, gateDeliveries, flats, notices } = data;

  return (
    <AppLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Top Hero / Security Officer Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center space-x-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shadow-inner">
                <ShieldCheck className="w-9 h-9" />
              </div>
              <div>
                <div className="flex items-center space-x-3">
                  <h1 className="text-2xl font-bold">{officer.name}</h1>
                  <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
                    SECURITY
                  </span>
                  <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    Badge: {officer.badgeNumber}
                  </span>
                </div>
                <p className="text-slate-300 text-sm mt-0.5">{officer.agencyName}</p>
                <div className="flex items-center space-x-4 text-xs text-slate-400 mt-2">
                  <span className="flex items-center">
                    <Building2 className="w-3.5 h-3.5 mr-1 text-slate-400" />
                    {officer.building.name} ({officer.building.code})
                  </span>
                  {officer.phone && (
                    <span className="flex items-center">
                      <Phone className="w-3.5 h-3.5 mr-1 text-slate-400" />
                      {officer.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Shift & Live Clock Widget */}
            <div className="flex items-center gap-4 bg-slate-800/60 backdrop-blur-sm border border-slate-700/50 rounded-xl p-4">
              <div className="text-right">
                <div className="text-xs text-slate-400 font-medium">Duty Shift</div>
                <div className="text-sm font-bold text-sky-400 uppercase tracking-wide">
                  {officer.assignedShift} SHIFT
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {officer.assignedShift === 'MORNING'
                    ? '08:00 AM - 04:00 PM'
                    : officer.assignedShift === 'EVENING'
                    ? '04:00 PM - 12:00 AM'
                    : '12:00 AM - 08:00 AM'}
                </div>
              </div>
              <div className="h-10 w-px bg-slate-700" />
              <div className="text-right">
                <div className="text-xs text-slate-400 font-medium">Gate Clock</div>
                <div className="text-lg font-mono font-bold text-white">
                  {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
                <div className="text-xs text-slate-400">
                  {currentTime.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Emergency Alert Banner (Phase 15) */}
        {emergencyNotice && (
          <div className="bg-rose-50 border-2 border-rose-400 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md animate-in fade-in duration-150">
            <div className="flex items-start space-x-3">
              <ShieldAlert className="w-6 h-6 text-rose-600 flex-shrink-0 animate-bounce mt-0.5" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white uppercase tracking-wider">
                    Emergency Broadcast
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

            <div className="flex-shrink-0">
              {emergencyNotice.isAcknowledgedByCurrentUser ? (
                <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Acknowledged
                </span>
              ) : (
                <button
                  onClick={() => handleAcknowledgeNotice(emergencyNotice.id)}
                  disabled={ackSubmittingId === emergencyNotice.id}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-md transition flex items-center gap-1.5"
                >
                  {ackSubmittingId === emergencyNotice.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  )}
                  <span>Acknowledge Alert</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Shift Duty Attendance & Quick Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Duty Attendance Punch Card */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <Clock className="w-5 h-5 text-sky-600" />
                <h2 className="font-bold text-slate-900 text-lg">Gate Officer Attendance</h2>
              </div>
              <div className="flex items-center space-x-3 text-xs">
                <button
                  onClick={() => {
                    setLeaveFeedback(null);
                    setLeaveModalOpen(true);
                  }}
                  className="font-semibold text-sky-600 hover:text-sky-700 flex items-center hover:underline"
                >
                  <Calendar className="w-3.5 h-3.5 mr-1" />
                  Apply Leave
                </button>
                <span className="text-slate-300">|</span>
                <button
                  onClick={() => {
                    fetchMyLeaves();
                    setMyLeavesOpen(true);
                  }}
                  className="font-semibold text-slate-600 hover:text-slate-700 flex items-center hover:underline"
                >
                  <FileText className="w-3.5 h-3.5 mr-1" />
                  My Leaves
                </button>
                <span className="text-slate-300">|</span>
                <button
                  onClick={() => {
                    fetchMySalaries();
                    setMySalariesOpen(true);
                  }}
                  className="font-semibold text-emerald-600 hover:text-emerald-700 flex items-center hover:underline"
                >
                  <Banknote className="w-3.5 h-3.5 mr-1" />
                  Pay Slips
                </button>
                <span className="text-slate-300">|</span>
                <span className="text-slate-500 flex items-center">
                  <Calendar className="w-3.5 h-3.5 mr-1" />
                  Month: <strong className="ml-1">{attendance.monthSummary.daysPresent} days present</strong>
                </span>
              </div>
            </div>

            {/* Feedback alert */}
            {punchFeedback && (
              <div
                className={`mt-4 p-3 rounded-xl text-sm flex items-center justify-between ${
                  punchFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                <span>{punchFeedback.message}</span>
                <button onClick={() => setPunchFeedback(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div
                className={`p-4 rounded-xl border ${
                  attendance.isCheckedIn
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Duty Check-In
                </div>
                <div className="text-xl font-bold mt-1 text-slate-900">
                  {attendance.today?.checkIn
                    ? new Date(attendance.today.checkIn).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '--:--'}
                </div>
                <div className="mt-2 text-xs flex items-center">
                  {attendance.isCheckedIn ? (
                    <span className="inline-flex items-center text-emerald-700 font-medium">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
                      On Gate Duty
                    </span>
                  ) : (
                    <span className="text-slate-400">Awaiting Punch</span>
                  )}
                </div>
              </div>

              <div
                className={`p-4 rounded-xl border ${
                  attendance.isCheckedOut
                    ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Duty Check-Out
                </div>
                <div className="text-xl font-bold mt-1 text-slate-900">
                  {attendance.today?.checkOut
                    ? new Date(attendance.today.checkOut).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '--:--'}
                </div>
                <div className="mt-2 text-xs flex items-center">
                  {attendance.isCheckedOut ? (
                    <span className="text-indigo-700 font-medium">Shift Finished</span>
                  ) : attendance.isCheckedIn ? (
                    <span className="text-amber-600 font-medium">Guard Active</span>
                  ) : (
                    <span className="text-slate-400">Not Started</span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl border bg-slate-50 border-slate-200 text-slate-800">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Hours Logged
                </div>
                <div className="text-xl font-bold mt-1 text-slate-900">
                  {attendance.today?.totalHours ? `${attendance.today.totalHours} hrs` : '--'}
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  Status: <strong>{attendance.today?.status || 'PENDING'}</strong>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <input
                type="text"
                value={punchNotes}
                onChange={(e) => setPunchNotes(e.target.value)}
                placeholder="Gate notes (e.g. Main gate checkpoint verified)..."
                className="w-full sm:w-80 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                disabled={isPunching || attendance.isCheckedOut}
              />

              <div className="flex items-center space-x-3 w-full sm:w-auto">
                {!attendance.isCheckedIn ? (
                  <button
                    onClick={handleCheckIn}
                    disabled={isPunching}
                    className="w-full sm:w-auto flex items-center justify-center px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 shadow-sm transition disabled:opacity-50"
                  >
                    {isPunching ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4 mr-2 fill-current" />
                    )}
                    Punch In Guard Duty
                  </button>
                ) : !attendance.isCheckedOut ? (
                  <button
                    onClick={handleCheckOut}
                    disabled={isPunching}
                    className="w-full sm:w-auto flex items-center justify-center px-6 py-2.5 rounded-xl bg-amber-600 text-white font-semibold hover:bg-amber-700 shadow-sm transition disabled:opacity-50"
                  >
                    {isPunching ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <LogOut className="w-4 h-4 mr-2" />
                    )}
                    Punch Out Shift
                  </button>
                ) : (
                  <div className="flex items-center text-sm text-emerald-700 font-medium px-4 py-2 bg-emerald-50 rounded-lg border border-emerald-200">
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    Duty Completed
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Gatekeeper Stats & Quick Action Card */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <div className="flex items-center space-x-2 pb-4 border-b border-slate-100">
                <ShieldCheck className="w-5 h-5 text-sky-600" />
                <h2 className="font-bold text-slate-900 text-lg">Gate Quick Actions</h2>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
                  <div className="text-[11px] text-sky-800 font-semibold uppercase">Visitors</div>
                  <div className="text-xl font-bold text-sky-950 mt-1">
                    {stats.activeVisitorsCount}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
                  <div className="text-[11px] text-amber-800 font-semibold uppercase">Parcels</div>
                  <div className="text-xl font-bold text-amber-950 mt-1">
                    {stats.gateDeliveriesCount}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-purple-50 border border-purple-100">
                  <div className="text-[11px] text-purple-800 font-semibold uppercase">Events</div>
                  <div className="text-xl font-bold text-purple-950 mt-1">
                    {todayEvents.length}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2 pt-4 border-t border-slate-100">
              <button
                onClick={() => setVisitorModalOpen(true)}
                className="w-full flex items-center justify-center px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 shadow-sm transition"
              >
                <Plus className="w-4 h-4 mr-2" />
                Log Visitor Entry
              </button>

              <button
                onClick={() => setDeliveryModalOpen(true)}
                className="w-full flex items-center justify-center px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm transition"
              >
                <Package className="w-4 h-4 mr-2" />
                Log Incoming Parcel
              </button>
            </div>
          </div>
        </div>

        {/* Today's Confirmed Amenity Events Notice Banner */}
        {todayEvents.length > 0 && (
          <div className="bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 border border-purple-200 p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-xl bg-purple-600 text-white shadow-sm flex-shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-purple-200 text-purple-800 tracking-wider">
                    Today's Amenity Bookings
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {todayEvents.length} Confirmed Society Event{todayEvents.length > 1 ? 's' : ''} Today
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Gate officers: Expect guest arrivals for Clubhouse, Party Halls, or Sports Courts. Check booking details below for effortless entry clearance.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('EVENTS')}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 flex-shrink-0"
            >
              <span>View Today's Events</span>
            </button>
          </div>
        )}

        {/* Gate Activity Console: Tabs for Visitors, Deliveries, and Amenity Events */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Tab Header */}
          <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-slate-900 text-lg">Gate Activity Console</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time tracking of visitors, parcel deliveries, and today's amenity reservations
              </p>
            </div>

            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              <button
                onClick={() => setActiveTab('VISITORS')}
                className={`px-4 py-2 rounded-lg transition flex items-center ${
                  activeTab === 'VISITORS'
                    ? 'bg-white text-sky-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4 mr-1.5" />
                Active Visitors ({activeVisitors.length})
              </button>
              <button
                onClick={() => setActiveTab('DELIVERIES')}
                className={`px-4 py-2 rounded-lg transition flex items-center ${
                  activeTab === 'DELIVERIES'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Package className="w-4 h-4 mr-1.5" />
                Pending Packages ({gateDeliveries.length})
              </button>
              <button
                onClick={() => setActiveTab('EVENTS')}
                className={`px-4 py-2 rounded-lg transition flex items-center ${
                  activeTab === 'EVENTS'
                    ? 'bg-white text-purple-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-4 h-4 mr-1.5 text-purple-600" />
                Amenity Bookings ({todayEvents.length})
              </button>
            </div>
          </div>

          {/* Active Visitors Table */}
          {activeTab === 'VISITORS' && (
            <div className="divide-y divide-slate-100">
              {activeVisitors.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <UserCheck className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-medium">No active visitors currently inside the building</p>
                </div>
              ) : (
                activeVisitors.map((vis) => (
                  <div
                    key={vis.id}
                    className="p-6 hover:bg-slate-50/70 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          INSIDE PREMISES
                        </span>
                        <span className="text-xs font-bold text-slate-900 px-2.5 py-0.5 bg-slate-100 rounded-full border border-slate-200">
                          Unit {vis.flatNumber}
                        </span>
                        {vis.vehicleNo && (
                          <span className="text-xs font-mono text-slate-600 flex items-center bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            <Car className="w-3.5 h-3.5 mr-1 text-slate-500" />
                            {vis.vehicleNo}
                          </span>
                        )}
                        <span className="text-xs text-slate-400">
                          Entered at {new Date(vis.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3">
                        <h3 className="font-bold text-slate-900 text-base">{vis.name}</h3>
                        {vis.phone && (
                          <span className="text-xs text-slate-500 flex items-center">
                            <Phone className="w-3 h-3 mr-1 text-slate-400" />
                            {vis.phone}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600">
                        Purpose: <strong className="text-slate-800">{vis.purpose}</strong>
                        {vis.notes && ` | Notes: ${vis.notes}`}
                      </p>
                    </div>

                    <div>
                      <button
                        onClick={() => handleCheckOutVisitor(vis.id)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition flex items-center shadow-sm"
                      >
                        <LogOut className="w-3.5 h-3.5 mr-1.5" />
                        Log Exit / Check Out
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Pending Deliveries Table */}
          {activeTab === 'DELIVERIES' && (
            <div className="divide-y divide-slate-100">
              {gateDeliveries.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <Package className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-medium">No parcels awaiting pickup at the gate</p>
                </div>
              ) : (
                gateDeliveries.map((del) => (
                  <div
                    key={del.id}
                    className="p-6 hover:bg-slate-50/70 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          HELD AT GATE
                        </span>
                        <span className="text-xs font-bold text-slate-900 px-2.5 py-0.5 bg-slate-100 rounded-full border border-slate-200">
                          Unit {del.flatNumber}
                        </span>
                        <span className="text-xs text-slate-400">
                          Arrived {new Date(del.receivedAtGate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3">
                        <h3 className="font-bold text-slate-900 text-base">{del.company}</h3>
                        {del.trackingNo && (
                          <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            TRK: {del.trackingNo}
                          </span>
                        )}
                      </div>

                      {del.deliveryPerson && (
                        <p className="text-xs text-slate-600">
                          Courier Agent: <strong>{del.deliveryPerson}</strong>
                        </p>
                      )}
                      {del.notes && <p className="text-xs text-slate-500">{del.notes}</p>}
                    </div>

                    <div>
                      <button
                        onClick={() => handleCollectDelivery(del.id)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition flex items-center shadow-sm"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                        Handover to Resident
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Today's Confirmed Amenity Bookings & Events */}
          {activeTab === 'EVENTS' && (
            <div className="divide-y divide-slate-100">
              {eventsLoading ? (
                <div className="py-12 flex justify-center items-center text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-600 mr-2" />
                  <span>Loading today's society events...</span>
                </div>
              ) : todayEvents.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <Sparkles className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-medium">No facility bookings or community events scheduled for today</p>
                  <p className="text-xs text-slate-400 mt-1">Clubhouse, party halls, and sports courts are open for regular walk-in hours</p>
                </div>
              ) : (
                todayEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-6 hover:bg-slate-50/70 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                          CONFIRMED EVENT
                        </span>
                        <span className="text-xs font-bold text-slate-900 px-2.5 py-0.5 bg-slate-100 rounded-full border border-slate-200">
                          Unit {evt.flatNumber}
                        </span>
                        <span className="text-xs font-semibold text-slate-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                          {evt.facilityName} ({evt.facilityType.replace(/_/g, ' ')})
                        </span>
                        {evt.guestsCount !== undefined && evt.guestsCount > 0 && (
                          <span className="text-xs text-slate-600 flex items-center bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                            <Users className="w-3.5 h-3.5 mr-1 text-slate-500" />
                            ~{evt.guestsCount} Guests
                          </span>
                        )}
                        <span className="text-xs text-purple-800 font-semibold bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200 flex items-center">
                          <Clock className="w-3.5 h-3.5 mr-1 text-purple-600" />
                          {new Date(evt.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} -{' '}
                          {new Date(evt.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3">
                        <h3 className="font-bold text-slate-900 text-base">{evt.purpose}</h3>
                        <span className="text-xs text-slate-400">|</span>
                        <span className="text-xs text-slate-600 font-medium">
                          Host: <strong className="text-slate-800">{evt.residentName}</strong>
                        </span>
                        {evt.residentPhone && (
                          <span className="text-xs text-slate-500 flex items-center">
                            <Phone className="w-3 h-3 mr-1 text-slate-400" />
                            {evt.residentPhone}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500">
                        Gate Instructions: Admit event attendees for this unit. Verify visitor identity with resident if crowd exceeds expected count.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200 flex items-center gap-1.5 shadow-sm">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Gate Cleared
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Notices Section */}
        {notices.length > 0 && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="flex items-center space-x-2 pb-4 border-b border-slate-100">
              <Megaphone className="w-5 h-5 text-sky-600" />
              <h2 className="font-bold text-slate-900 text-lg">Gatekeeper Announcements & Bulletins</h2>
            </div>
            <div className="mt-4 space-y-3">
              {notices.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 rounded-xl border transition ${
                    n.isEmergency
                      ? 'bg-rose-50/50 border-rose-300'
                      : 'bg-slate-50 border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {n.category && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 uppercase">
                          {n.category}
                        </span>
                      )}
                      <h4 className="font-semibold text-slate-800 text-sm">{n.title}</h4>
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(n.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed whitespace-pre-wrap">{n.content}</p>
                  <div className="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-end">
                    <button
                      onClick={() => handleAcknowledgeNotice(n.id)}
                      disabled={ackSubmittingId === n.id}
                      className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-lg text-xs transition flex items-center gap-1 shadow-sm"
                    >
                      {ackSubmittingId === n.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      <span>Acknowledge</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Log Visitor Modal */}
      {visitorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <UserCheck className="w-5 h-5 text-sky-600 mr-2" />
                Log Visitor Entry
              </h3>
              <button
                onClick={() => setVisitorModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogVisitor} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Destination Unit *
                </label>
                <select
                  required
                  value={visitorForm.flatId}
                  onChange={(e) => setVisitorForm({ ...visitorForm, flatId: e.target.value })}
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="">-- Select Flat --</option>
                  {flats.map((f) => (
                    <option key={f.id} value={f.id}>
                      Unit {f.flatNumber} (Floor {f.floor})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Visitor Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={visitorForm.name}
                  onChange={(e) => setVisitorForm({ ...visitorForm, name: e.target.value })}
                  placeholder="e.g. Ramesh Chandra"
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={visitorForm.phone}
                    onChange={(e) => setVisitorForm({ ...visitorForm, phone: e.target.value })}
                    placeholder="+91 9876543210"
                    className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    value={visitorForm.vehicleNo}
                    onChange={(e) => setVisitorForm({ ...visitorForm, vehicleNo: e.target.value })}
                    placeholder="KA 03 AB 1234"
                    className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Purpose of Visit *
                </label>
                <input
                  type="text"
                  required
                  value={visitorForm.purpose}
                  onChange={(e) => setVisitorForm({ ...visitorForm, purpose: e.target.value })}
                  placeholder="e.g. Guest / Food Delivery / Service"
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setVisitorModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingVisitor}
                  className="px-5 py-2 text-sm bg-sky-600 text-white rounded-xl font-semibold hover:bg-sky-700 transition flex items-center shadow-sm disabled:opacity-50"
                >
                  {isSubmittingVisitor ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <UserCheck className="w-4 h-4 mr-2" />
                  )}
                  Record Entry & Alert Resident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Delivery Modal */}
      {deliveryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <Package className="w-5 h-5 text-indigo-600 mr-2" />
                Log Incoming Parcel
              </h3>
              <button
                onClick={() => setDeliveryModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogDelivery} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Destination Unit *
                </label>
                <select
                  required
                  value={deliveryForm.flatId}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, flatId: e.target.value })}
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Select Flat --</option>
                  {flats.map((f) => (
                    <option key={f.id} value={f.id}>
                      Unit {f.flatNumber} (Floor {f.floor})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Courier / Company *
                </label>
                <input
                  type="text"
                  required
                  value={deliveryForm.company}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, company: e.target.value })}
                  placeholder="Amazon, Flipkart, Swiggy, Zomato, etc."
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tracking Number (Optional)
                </label>
                <input
                  type="text"
                  value={deliveryForm.trackingNo}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, trackingNo: e.target.value })}
                  placeholder="e.g. AWB-98234710"
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Courier Agent Name (Optional)
                </label>
                <input
                  type="text"
                  value={deliveryForm.deliveryPerson}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, deliveryPerson: e.target.value })}
                  placeholder="Agent Name"
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeliveryModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDelivery}
                  className="px-5 py-2 text-sm bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition flex items-center shadow-sm disabled:opacity-50"
                >
                  {isSubmittingDelivery ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Package className="w-4 h-4 mr-2" />
                  )}
                  Log Package & Alert Resident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Application Modal */}
      {leaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <Calendar className="w-5 h-5 text-sky-600 mr-2" />
                Apply for Guard Leave
              </h3>
              <button
                onClick={() => setLeaveModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {leaveFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center justify-between ${
                  leaveFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                <span>{leaveFeedback.message}</span>
                <button onClick={() => setLeaveFeedback(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleApplyLeave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Leave Type
                </label>
                <select
                  value={leaveForm.leaveType}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
                >
                  <option value="CASUAL">Casual Leave</option>
                  <option value="SICK">Sick Leave</option>
                  <option value="EMERGENCY">Emergency Leave</option>
                  <option value="ANNUAL">Annual Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveForm.startDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveForm.endDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Leave
                </label>
                <textarea
                  rows={3}
                  required
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  placeholder="Explain reason for leave request..."
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isApplyingLeave}
                  className="px-5 py-2 text-xs bg-sky-600 text-white rounded-xl font-semibold hover:bg-sky-700 transition flex items-center shadow-sm disabled:opacity-50"
                >
                  {isApplyingLeave ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Calendar className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Submit Leave Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* My Leaves Modal */}
      {myLeavesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <FileText className="w-5 h-5 text-sky-600 mr-2" />
                My Guard Duty Leaves
              </h3>
              <button
                onClick={() => setMyLeavesOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {leavesLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 text-sky-600 animate-spin" />
                </div>
              ) : myLeaves.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <p className="text-xs">No leave applications submitted yet</p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Dates</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Admin Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {myLeaves.map((leave) => (
                      <tr key={leave.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {leave.leaveType}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {new Date(leave.startDate).toLocaleDateString()} to{' '}
                          {new Date(leave.endDate).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">
                          {leave.reason}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              leave.status === 'APPROVED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : leave.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {leave.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {leave.reviewNotes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setMyLeavesOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs hover:bg-slate-200 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pay Slips & Salary Disbursement Modal */}
      {mySalariesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Security Officer Pay Slips</h3>
                  <p className="text-xs text-slate-500">
                    Monthly society disbursements and transaction records
                  </p>
                </div>
              </div>
              <button
                onClick={() => setMySalariesOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-500">Contract Base Salary:</span>
                <span className="font-bold text-slate-900 ml-1.5">
                  Rs. {mySalariesData?.employee?.baseMonthlySalary?.toLocaleString() || 0}/month
                </span>
              </div>
              <div>
                <span className="text-slate-500">Badge / Shift:</span>
                <span className="font-semibold text-slate-800 ml-1.5">
                  {mySalariesData?.employee?.designation}
                </span>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto">
              {mySalariesLoading ? (
                <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 mr-2 animate-spin text-emerald-600" />
                  Loading pay slips...
                </div>
              ) : !mySalariesData?.salaries || mySalariesData.salaries.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No salary records generated yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50">
                      <th className="py-2.5 px-3">Month</th>
                      <th className="py-2.5 px-3">Net Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Disbursement Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mySalariesData.salaries.map((s: any) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{s.month}</td>
                        <td className="py-2.5 px-3 font-extrabold text-slate-900">
                          Rs. {s.amount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              s.status === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[11px]">
                          {s.transactionRef ? (
                            <div>
                              <span className="font-mono text-emerald-700 font-semibold text-[10px]">
                                {s.transactionRef}
                              </span>
                              {s.paidAt && (
                                <p className="text-[10px] text-slate-400">
                                  Paid: {new Date(s.paidAt).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">Drafted by admin</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setMySalariesOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs hover:bg-slate-200 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
};
