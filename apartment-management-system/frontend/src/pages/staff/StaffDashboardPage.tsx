import React, { useState, useEffect } from 'react';
import { AppLayout } from '../../components/layout/AppLayout';
import apiClient from '../../services/api.client';
import {
  Wrench,
  Clock,
  CheckCircle2,
  AlertCircle,
  Play,
  CalendarCheck,
  Building2,
  X,
  Loader2,
  Check,
  Phone,
  Calendar,
  ClipboardList,
  FileText,
  Banknote,
  Star,
  ShieldAlert,
  Megaphone
} from 'lucide-react';

interface StaffOverview {
  profile: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    designation: string;
    assignedShift: 'MORNING' | 'EVENING' | 'NIGHT';
    monthlySalary: number;
    joiningDate: string;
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
  tasks: {
    totalAssigned: number;
    activeCount: number;
    resolvedCount: number;
    assigned: Array<{
      id: string;
      title: string;
      description: string;
      category: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
      resolution?: string;
      resolvedAt?: string;
      rating?: number;
      feedback?: string;
      createdAt: string;
      flatNumber: string;
      reporterName: string;
      reporterPhone?: string;
    }>;
    unassigned: Array<{
      id: string;
      title: string;
      description: string;
      category: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
      resolution?: string;
      resolvedAt?: string;
      rating?: number;
      feedback?: string;
      createdAt: string;
      flatNumber: string;
      reporterName: string;
      reporterPhone?: string;
    }>;
  };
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

interface AttendanceHistoryItem {
  id: string;
  date: string;
  shift: string;
  checkIn?: string;
  checkOut?: string;
  totalHours?: number;
  status: string;
  notes?: string;
}

export const StaffDashboardPage: React.FC = () => {
  const [data, setData] = useState<StaffOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Live Digital Clock
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Attendance Punch State
  const [punchNotes, setPunchNotes] = useState<string>('');
  const [isPunching, setIsPunching] = useState<boolean>(false);
  const [punchFeedback, setPunchFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Tasks Filter Tab
  const [taskFilter, setTaskFilter] = useState<'ACTIVE' | 'ALL' | 'RESOLVED' | 'UNASSIGNED'>('ACTIVE');

  // Task Resolution Modal State
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [resolutionText, setResolutionText] = useState<string>('');
  const [isResolving, setIsResolving] = useState<boolean>(false);

  // Attendance History Modal State
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [historyList, setHistoryList] = useState<AttendanceHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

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

  // Live clock ticker
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get('/attendance/staff/overview');
      if (res.data?.success) {
        setData(res.data.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load staff dashboard');
    } finally {
      setLoading(false);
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
      console.error('Failed to load emergency broadcast', err);
    }
  };

  const handleAcknowledgeNotice = async (noticeId: string) => {
    try {
      setAckSubmittingId(noticeId);
      await apiClient.post(`/notices/${noticeId}/acknowledge`);
      await Promise.all([fetchOverview(), fetchEmergencyNotice()]);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to acknowledge announcement');
    } finally {
      setAckSubmittingId(null);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchEmergencyNotice();
  }, []);

  // Handle Punch In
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
          message: 'Punched in successfully! Have a productive shift.',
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

  // Handle Punch Out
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
          message: `Punched out! Total working hours: ${res.data.data?.totalHours || 0} hrs.`,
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

  // Handle Starting Task (Status -> IN_PROGRESS)
  const handleStartTask = async (task: any) => {
    try {
      const res = await apiClient.patch(`/issues/${task.id}/status`, {
        status: 'IN_PROGRESS',
      });
      if (res.data?.success) {
        await fetchOverview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to start work order');
    }
  };

  // Handle Resolving Task (Status -> RESOLVED)
  const handleConfirmResolve = async () => {
    if (!selectedTask) return;
    try {
      setIsResolving(true);
      const res = await apiClient.patch(`/issues/${selectedTask.id}/status`, {
        status: 'RESOLVED',
        resolution: resolutionText.trim() || 'Work completed as reported.',
      });
      if (res.data?.success) {
        setSelectedTask(null);
        setResolutionText('');
        await fetchOverview();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to resolve task');
    } finally {
      setIsResolving(false);
    }
  };

  // Fetch Attendance History
  const handleOpenHistory = async () => {
    setHistoryOpen(true);
    try {
      setHistoryLoading(true);
      const res = await apiClient.get('/attendance/history');
      if (res.data?.success) {
        setHistoryList(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load history', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Tab synchronization from URL (?tab=...) and apartai-tab-change event
  useEffect(() => {
    const syncTab = (tabName: string | null) => {
      if (!tabName) return;
      const lower = tabName.toLowerCase();
      if (lower === 'attendance') {
        handleOpenHistory();
      } else if (lower === 'workorders' || lower === 'tasks') {
        setHistoryOpen(false);
        setTaskFilter('ACTIVE');
      } else {
        setHistoryOpen(false);
      }
    };

    const params = new URLSearchParams(window.location.search);
    syncTab(params.get('tab'));

    const handleCustomTab = (e: any) => {
      syncTab(e.detail?.tab);
    };

    window.addEventListener('apartai-tab-change', handleCustomTab);
    return () => window.removeEventListener('apartai-tab-change', handleCustomTab);
  }, []);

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
          <h2 className="text-xl font-bold text-slate-800 mb-2">Error Loading Dashboard</h2>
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

  const { profile, attendance, tasks, notices } = data;

  // Filter tasks
  const displayedTasks =
    taskFilter === 'ACTIVE'
      ? tasks.assigned.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS')
      : taskFilter === 'RESOLVED'
      ? tasks.assigned.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED')
      : taskFilter === 'UNASSIGNED'
      ? tasks.unassigned
      : tasks.assigned;

  return (
    <AppLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Top Hero / Staff Profile Card */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center space-x-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shadow-inner">
                <Wrench className="w-8 h-8" />
              </div>
              <div>
                <div className="flex items-center space-x-3">
                  <h1 className="text-2xl font-bold">{profile.name}</h1>
                  <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    STAFF
                  </span>
                </div>
                <p className="text-slate-300 text-sm mt-0.5">{profile.designation}</p>
                <div className="flex items-center space-x-4 text-xs text-slate-400 mt-2">
                  <span className="flex items-center">
                    <Building2 className="w-3.5 h-3.5 mr-1 text-slate-400" />
                    {profile.building.name} ({profile.building.code})
                  </span>
                  {profile.phone && (
                    <span className="flex items-center">
                      <Phone className="w-3.5 h-3.5 mr-1 text-slate-400" />
                      {profile.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Shift & Time Widget */}
            <div className="flex items-center gap-4 bg-slate-800/60 backdrop-blur-sm border border-slate-700/50 rounded-xl p-4">
              <div className="text-right">
                <div className="text-xs text-slate-400 font-medium">Assigned Shift</div>
                <div className="text-sm font-bold text-sky-400 uppercase tracking-wide">
                  {profile.assignedShift} SHIFT
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {profile.assignedShift === 'MORNING'
                    ? '08:00 AM - 04:00 PM'
                    : profile.assignedShift === 'EVENING'
                    ? '04:00 PM - 12:00 AM'
                    : '12:00 AM - 08:00 AM'}
                </div>
              </div>
              <div className="h-10 w-px bg-slate-700" />
              <div className="text-right">
                <div className="text-xs text-slate-400 font-medium">Current Time</div>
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

        {/* Punch Clock & Daily Attendance Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Shift Punch Card */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <Clock className="w-5 h-5 text-indigo-600" />
                <h2 className="font-bold text-slate-900 text-lg">Daily Shift Attendance</h2>
              </div>
              <button
                onClick={handleOpenHistory}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center hover:underline"
              >
                <Calendar className="w-3.5 h-3.5 mr-1" />
                View Monthly Log
              </button>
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
              {/* Check-In State Card */}
              <div
                className={`p-4 rounded-xl border ${
                  attendance.isCheckedIn
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Punch-In Time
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
                      Recorded
                    </span>
                  ) : (
                    <span className="text-slate-400">Awaiting Punch-In</span>
                  )}
                </div>
              </div>

              {/* Check-Out State Card */}
              <div
                className={`p-4 rounded-xl border ${
                  attendance.isCheckedOut
                    ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Punch-Out Time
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
                    <span className="text-indigo-700 font-medium">Recorded</span>
                  ) : attendance.isCheckedIn ? (
                    <span className="text-amber-600 font-medium">Shift Ongoing</span>
                  ) : (
                    <span className="text-slate-400">Not Started</span>
                  )}
                </div>
              </div>

              {/* Total Hours Card */}
              <div className="p-4 rounded-xl border bg-slate-50 border-slate-200 text-slate-800">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Shift Duration
                </div>
                <div className="text-xl font-bold mt-1 text-slate-900">
                  {attendance.today?.totalHours ? `${attendance.today.totalHours} hrs` : '--'}
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  Status:{' '}
                  <span className="font-semibold text-slate-700">
                    {attendance.today?.status || 'PENDING'}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <input
                type="text"
                value={punchNotes}
                onChange={(e) => setPunchNotes(e.target.value)}
                placeholder="Optional shift notes / task summary..."
                className="w-full sm:w-80 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                    Punch In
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
                      <Clock className="w-4 h-4 mr-2" />
                    )}
                    Punch Out
                  </button>
                ) : (
                  <div className="flex items-center text-sm text-emerald-700 font-medium px-4 py-2 bg-emerald-50 rounded-lg border border-emerald-200">
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    Today's Duty Completed
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Monthly Performance Summary */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <div className="flex items-center space-x-2 pb-4 border-b border-slate-100">
                <CalendarCheck className="w-5 h-5 text-sky-600" />
                <h2 className="font-bold text-slate-900 text-lg">Month Overview</h2>
              </div>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-sm text-slate-600 font-medium">Days Present</span>
                  <span className="text-base font-bold text-emerald-600">
                    {attendance.monthSummary.daysPresent} days
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-sm text-slate-600 font-medium">Days Late</span>
                  <span className="text-base font-bold text-amber-600">
                    {attendance.monthSummary.daysLate} days
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-sm text-slate-600 font-medium">Hours Logged</span>
                  <span className="text-base font-bold text-indigo-600">
                    {attendance.monthSummary.totalHoursWorked} hrs
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-400 flex items-center justify-between">
              <span>Salary: Rs. {profile.monthlySalary.toLocaleString()}/mo</span>
              <span className="text-emerald-600 font-medium">Active Contract</span>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
              <button
                onClick={() => {
                  setLeaveFeedback(null);
                  setLeaveModalOpen(true);
                }}
                className="flex-1 py-2 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Calendar className="w-3.5 h-3.5" />
                Apply Leave
              </button>
              <button
                onClick={() => {
                  fetchMyLeaves();
                  setMyLeavesOpen(true);
                }}
                className="py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                Leaves
              </button>
              <button
                onClick={() => {
                  fetchMySalaries();
                  setMySalariesOpen(true);
                }}
                className="py-2 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1 border border-emerald-200"
              >
                <Banknote className="w-3.5 h-3.5" />
                Pay Slips
              </button>
            </div>
          </div>
        </div>

        {/* Assigned Maintenance Work Orders Section */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Header & Filter Tabs */}
          <div className="p-6 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <ClipboardList className="w-5 h-5 text-indigo-600" />
                <h2 className="font-bold text-slate-900 text-lg">Maintenance Work Orders</h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage assigned repair and inspection requests from residents
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              <button
                onClick={() => setTaskFilter('ACTIVE')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  taskFilter === 'ACTIVE'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active ({tasks.activeCount})
              </button>
              <button
                onClick={() => setTaskFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  taskFilter === 'ALL'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Assigned ({tasks.totalAssigned})
              </button>
              <button
                onClick={() => setTaskFilter('RESOLVED')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  taskFilter === 'RESOLVED'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Resolved ({tasks.resolvedCount})
              </button>
              <button
                onClick={() => setTaskFilter('UNASSIGNED')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  taskFilter === 'UNASSIGNED'
                    ? 'bg-white text-amber-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unassigned Pool ({tasks.unassigned.length})
              </button>
            </div>
          </div>

          {/* Tasks List */}
          <div className="divide-y divide-slate-100">
            {displayedTasks.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                <p className="text-sm font-medium">No tasks found in this section</p>
              </div>
            ) : (
              displayedTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-6 hover:bg-slate-50/70 transition flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                          task.priority === 'CRITICAL'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : task.priority === 'HIGH'
                            ? 'bg-orange-50 text-orange-700 border-orange-200'
                            : task.priority === 'MEDIUM'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {task.priority} PRIORITY
                      </span>

                      <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {task.category}
                      </span>

                      <span
                        className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                          task.status === 'RESOLVED' || task.status === 'CLOSED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : task.status === 'IN_PROGRESS'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {task.status}
                      </span>

                      <span className="text-xs text-slate-400">
                        Logged {new Date(task.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-bold text-slate-900 text-base">{task.title}</h3>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                        {task.description}
                      </p>
                    </div>

                    {/* Flat & Reporter Details */}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                      <span className="flex items-center font-medium text-slate-700">
                        <Building2 className="w-3.5 h-3.5 mr-1 text-slate-400" />
                        Unit: {task.flatNumber}
                      </span>
                      <span className="flex items-center">
                        Reported by: <strong className="ml-1 text-slate-700">{task.reporterName}</strong>
                      </span>
                      {task.reporterPhone && (
                        <span className="flex items-center text-slate-500">
                          <Phone className="w-3.5 h-3.5 mr-1 text-slate-400" />
                          {task.reporterPhone}
                        </span>
                      )}
                    </div>

                    {/* Resolution Note if available */}
                    {task.resolution && (
                      <div className="mt-2 p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs text-emerald-900">
                        <strong>Resolution Note:</strong> {task.resolution}
                      </div>
                    )}

                    {/* Resident Satisfaction Rating badge if rated */}
                    {task.rating && (
                      <div className="mt-2 p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
                        <span className="font-bold flex items-center gap-1 text-amber-700">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          Resident Rating: {task.rating} / 5
                        </span>
                        {task.feedback && <span className="italic text-slate-600">"{task.feedback}"</span>}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-3 shrink-0">
                    {task.status === 'OPEN' && (
                      <button
                        onClick={() => handleStartTask(task)}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 transition flex items-center shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5 mr-1 fill-current" />
                        Start Work
                      </button>
                    )}

                    {(task.status === 'OPEN' || task.status === 'IN_PROGRESS') && (
                      <button
                        onClick={() => {
                          setSelectedTask(task);
                          setResolutionText('');
                        }}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition flex items-center shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        Mark as Resolved
                      </button>
                    )}

                    {(task.status === 'RESOLVED' || task.status === 'CLOSED') && (
                      <div className="text-xs font-medium text-emerald-700 flex items-center px-3 py-1.5 bg-emerald-50 rounded-lg">
                        <CheckCircle2 className="w-4 h-4 mr-1" />
                        Completed
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Notices Section */}
        {notices.length > 0 && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <div className="flex items-center space-x-2 pb-4 border-b border-slate-100">
              <Megaphone className="w-5 h-5 text-indigo-600" />
              <h2 className="font-bold text-slate-900 text-lg">Staff Announcements & Circulars</h2>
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
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700 uppercase">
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
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Acknowledge</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Task Resolution Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mr-2" />
                Resolve Ticket #{selectedTask.id.slice(0, 8)}
              </h3>
              <button
                onClick={() => setSelectedTask(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-800">{selectedTask.title}</p>
              <p className="text-xs text-slate-500 mt-0.5">Unit {selectedTask.flatNumber}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Resolution Summary for Resident
              </label>
              <textarea
                rows={4}
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Explain the work done (e.g. 'Replaced faulty faucet washer in master bathroom. Pressure normal.')..."
                className="w-full text-sm p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setSelectedTask(null)}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmResolve}
                disabled={isResolving}
                className="px-5 py-2 text-sm bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 transition flex items-center shadow-sm disabled:opacity-50"
              >
                {isResolving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-2" />
                )}
                Confirm Resolution
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attendance History Drawer / Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <CalendarCheck className="w-5 h-5 text-indigo-600 mr-2" />
                Monthly Attendance Log
              </h3>
              <button
                onClick={() => setHistoryOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {historyLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                </div>
              ) : historyList.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <p>No historical attendance records found</p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Shift</th>
                      <th className="py-2.5 px-3">Punch-In</th>
                      <th className="py-2.5 px-3">Punch-Out</th>
                      <th className="py-2.5 px-3">Hours</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyList.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-slate-800">
                          {new Date(rec.date).toLocaleDateString([], {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{rec.shift}</td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {rec.checkIn
                            ? new Date(rec.checkIn).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {rec.checkOut
                            ? new Date(rec.checkOut).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {rec.totalHours ? `${rec.totalHours}h` : '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              rec.status === 'PRESENT'
                                ? 'bg-emerald-50 text-emerald-700'
                                : rec.status === 'LATE'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setHistoryOpen(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs hover:bg-slate-200 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave Application Modal */}
      {leaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <Calendar className="w-5 h-5 text-indigo-600 mr-2" />
                Apply for Leave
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
                  className="w-full text-sm p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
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
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                  className="px-5 py-2 text-xs bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition flex items-center shadow-sm disabled:opacity-50"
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
                <FileText className="w-5 h-5 text-indigo-600 mr-2" />
                My Leave History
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
                  <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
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
                  <h3 className="text-sm font-bold text-slate-900">My Salary & Pay Slips</h3>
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
                <span className="text-slate-500">Designation:</span>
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
