import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient from '../../services/api.client';
import {
  AlertCircle,
  Wrench,
  CheckCircle2,
  Star,
  UserCheck,
  Search,
  Loader2,
  X,
  Check,
  AlertTriangle,
  Home
} from 'lucide-react';

interface AdminComplaintsTabProps {
  buildingId: string;
  onRefreshParent?: () => void;
}

interface IssueItem {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  buildingId: string;
  flatId?: string | null;
  reporterId: string;
  assignedToId?: string | null;
  resolution?: string | null;
  resolvedAt?: string | null;
  rating?: number | null;
  feedback?: string | null;
  closedAt?: string | null;
  createdAt: string;
  flat?: {
    id: string;
    flatNumber: string;
    floor: number;
    block?: string;
  } | null;
  reporter?: {
    id: string;
    name: string;
    email: string;
    phone?: string;
  } | null;
  assignedTo?: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    staffProfile?: {
      designation: string;
      assignedShift: string;
    };
  } | null;
}

interface ComplaintsStats {
  overview: {
    totalTickets: number;
    activeTickets: number;
    openCount: number;
    inProgressCount: number;
    resolvedCount: number;
    closedCount: number;
    criticalCount: number;
    highCount: number;
    averageRating: number;
    totalFeedbackCount: number;
  };
  categoryBreakdown: Record<string, number>;
  priorityBreakdown: Record<string, number>;
  technicianWorkload: Array<{
    id: string;
    name: string;
    designation: string;
    assignedShift: string;
    totalAssigned: number;
    activeCount: number;
    completedCount: number;
  }>;
}

export const AdminComplaintsTab: React.FC<AdminComplaintsTabProps> = ({
  buildingId,
  onRefreshParent,
}) => {
  const { t, i18n } = useTranslation();

  const translateIssueTitle = (title: string) => {
    if (!title) return '';
    const trimmed = title.trim();
    if (i18n.language === 'kn') {
      const map: Record<string, string> = {
        'elevator humming noise in tower a': 'ಟವರ್ ಎ ನಲ್ಲಿ ಲಿಫ್ಟ್ ಶಬ್ದ ಸಮಸ್ಯೆ',
        'water not coming': 'ನೀರು ಬರುತ್ತಿಲ್ಲ',
        'master bathroom mixer tap leaking': 'ಮುಖ್ಯ ಬಾತ್‌ರೂಮ್‌ನಲ್ಲಿ ಸೋರುತ್ತಿರುವ ನಲ್ಲಿ',
        'water pressure low in bathroom': 'ಬಾತ್‌ರೂಮ್‌ನಲ್ಲಿ ಕಡಿಮೆ ನೀರಿನ ಒತ್ತಡ',
        'main water supply valve maintenance': 'ಮುಖ್ಯ ನೀರಿನ ಕವಾಟ ನಿರ್ವಹಣೆ',
        'critical: main water pipeline burst': 'ತುರ್ತು: ಮುಖ್ಯ ನೀರಿನ ಪೈಪ್‌ಲೈನ್ ಒಡೆದಿದೆ',
        'swimming pool maintenance': 'ಈಜುಕೊಳ ನಿರ್ವಹಣೆ',
        'corridor lights not working': 'ಕಾರಿಡಾರ್ ದೀಪಗಳು ಬೆಳಗುತ್ತಿಲ್ಲ',
        'gym ac not working': 'ಜಿಮ್ ಎಸಿ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ',
        'intercom not working': 'ಇಂಟರ್‌ಕಾಮ್ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ',
        'garbage not collected': 'ಕಸ ಸಂಗ್ರಹಿಸಿಲ್ಲ',
      };
      return map[trimmed.toLowerCase()] || title;
    }
    if (i18n.language === 'hi') {
      const map: Record<string, string> = {
        'elevator humming noise in tower a': 'टावर ए में लिफ्ट से आवाज की समस्या',
        'water not coming': 'पानी नहीं आ रहा है',
        'master bathroom mixer tap leaking': 'मुख्य बाथरूम में नल से रिसाव',
        'water pressure low in bathroom': 'बाथरूम में पानी का दबाव कम',
        'main water supply valve maintenance': 'मुख्य जल आपूर्ति वाल्व रखरखाव',
        'critical: main water pipeline burst': 'गंभीर: मुख्य जल पाइपलाइन फट गई',
        'swimming pool maintenance': 'स्विमिंग पूल रखरखाव',
        'corridor lights not working': 'गलियारे की लाइट काम नहीं कर रही है',
        'gym ac not working': 'जिम एसी काम नहीं कर रहा है',
      };
      return map[trimmed.toLowerCase()] || title;
    }
    return title;
  };
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [stats, setStats] = useState<ComplaintsStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');

  // Assign Technician Modal
  const [assignModalIssue, setAssignModalIssue] = useState<IssueItem | null>(null);
  const [selectedTechnicianId, setSelectedTechnicianId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Ticket Detail Modal
  const [detailModalIssue, setDetailModalIssue] = useState<IssueItem | null>(null);
  const [statusOverrideSubmitting, setStatusOverrideSubmitting] = useState(false);

  const fetchComplaintsData = async () => {
    if (!buildingId) return;
    try {
      setLoading(true);
      let url = `/issues?buildingId=${buildingId}`;
      if (statusFilter !== 'ALL') url += `&status=${statusFilter}`;
      if (categoryFilter !== 'ALL') url += `&category=${categoryFilter}`;
      if (priorityFilter !== 'ALL') url += `&priority=${priorityFilter}`;
      if (searchQuery.trim()) url += `&search=${encodeURIComponent(searchQuery.trim())}`;

      const [issuesRes, statsRes] = await Promise.all([
        apiClient.get(url),
        apiClient.get(`/issues/stats?buildingId=${buildingId}`),
      ]);

      if (issuesRes.data?.success) {
        setIssues(issuesRes.data.data);
      }
      if (statsRes.data?.success) {
        setStats(statsRes.data.data);
      }
    } catch (err) {
      console.error('Failed to load complaints data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaintsData();
  }, [buildingId, statusFilter, categoryFilter, priorityFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchComplaintsData();
  };

  const handleOpenAssignModal = (issue: IssueItem) => {
    setAssignModalIssue(issue);
    setSelectedTechnicianId(issue.assignedToId || stats?.technicianWorkload[0]?.id || '');
    setAssignNotes('');
  };

  const handleConfirmAssign = async () => {
    if (!assignModalIssue || !selectedTechnicianId) return;
    try {
      setAssigning(true);
      await apiClient.patch(`/issues/${assignModalIssue.id}/assign`, {
        technicianId: selectedTechnicianId,
        notes: assignNotes.trim() || undefined,
      });
      setAssignModalIssue(null);
      await fetchComplaintsData();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to assign technician');
    } finally {
      setAssigning(false);
    }
  };

  const handleStatusOverride = async (newStatus: string) => {
    if (!detailModalIssue) return;
    try {
      setStatusOverrideSubmitting(true);
      await apiClient.patch(`/issues/${detailModalIssue.id}/status`, {
        status: newStatus,
        resolution: newStatus === 'RESOLVED' ? 'Resolved by Administration inspection' : undefined,
      });
      const updatedRes = await apiClient.get(`/issues/${detailModalIssue.id}`);
      setDetailModalIssue(updatedRes.data.data);
      await fetchComplaintsData();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update issue status');
    } finally {
      setStatusOverrideSubmitting(false);
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'CRITICAL':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      case 'HIGH':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'MEDIUM':
        return 'bg-sky-100 text-sky-800 border-sky-300';
      case 'LOW':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'IN_PROGRESS':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'RESOLVED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'CLOSED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 SLA & Complaints Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Work Orders */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t('complaints.activeWorkOrders')}
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900">
              {stats?.overview?.activeTickets ?? 0}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              <span className="font-semibold text-amber-600">{stats?.overview?.openCount ?? 0} {t('complaints.open')}</span>
              {' · '}
              <span className="font-semibold text-blue-600">{stats?.overview?.inProgressCount ?? 0} {t('complaints.inProgress')}</span>
            </p>
          </div>
        </div>

        {/* Critical & Urgent */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t('complaints.criticalHighPriority')}
            </span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-rose-600">
              {(stats?.overview?.criticalCount ?? 0) + (stats?.overview?.highCount ?? 0)}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {stats?.overview?.criticalCount ?? 0} {t('complaints.criticalPriorityTickets')}
            </p>
          </div>
        </div>

        {/* Resolved & Closed */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t('complaints.resolvedVerified')}
            </span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-emerald-700">
              {(stats?.overview?.resolvedCount ?? 0) + (stats?.overview?.closedCount ?? 0)}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {stats?.overview?.closedCount ?? 0} {t('complaints.verifiedByResidents')}
            </p>
          </div>
        </div>

        {/* Resident Satisfaction Rating */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {t('complaints.satisfactionScore')}
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-500 rounded-xl">
              <Star className="w-5 h-5 fill-amber-400" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 flex items-center gap-1.5">
              <span>{stats?.overview?.averageRating?.toFixed(1) || '5.0'}</span>
              <span className="text-xs text-slate-400 font-normal">/ 5.0</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {t('complaints.ratingScore')}
            </p>
          </div>
        </div>
      </div>

      {/* Filter and Control Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('complaints.searchComplaintsPlaceholder')}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-sky-500"
          />
        </form>

        {/* Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="ALL">{t('admin.allStatuses')}</option>
            <option value="OPEN">{t('statuses.OPEN')}</option>
            <option value="IN_PROGRESS">{t('statuses.IN_PROGRESS')}</option>
            <option value="RESOLVED">{t('statuses.RESOLVED')}</option>
            <option value="CLOSED">{t('statuses.CLOSED')}</option>
          </select>

          {/* Category */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="ALL">{t('complaints.allCategories')}</option>
            <option value="PLUMBING">Plumbing</option>
            <option value="ELECTRICITY">Electricity</option>
            <option value="WATER_LEAKAGE">Water Leakage</option>
            <option value="LIFT_PROBLEM">Lift / Elevator</option>
            <option value="CLEANING">Cleaning & Waste</option>
            <option value="SECURITY">Security</option>
            <option value="OTHER">Other</option>
          </select>

          {/* Priority */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <option value="ALL">{t('complaints.allPriorities')}</option>
            <option value="CRITICAL">{t('admin.priority.CRITICAL')}</option>
            <option value="HIGH">{t('admin.priority.HIGH')}</option>
            <option value="MEDIUM">{t('admin.priority.MEDIUM')}</option>
            <option value="LOW">{t('admin.priority.LOW')}</option>
          </select>
        </div>
      </div>

      {/* Complaints Work Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t('complaints.activeWorkOrders')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live complaint tickets, on-duty technician assignments, and SLA resolution tracking
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1 bg-slate-100 text-slate-700 rounded-full">
            {issues.length} {issues.length === 1 ? 'ticket' : 'tickets'}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-sky-600" />
            <p className="text-xs">{t('common.loading')}</p>
          </div>
        ) : issues.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">{t('admin.noActiveIssues')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">{t('common.title')}</th>
                  <th className="py-3 px-4">{t('admin.colUnitNumber')}</th>
                  <th className="py-3 px-4">{t('complaints.category')} & {t('complaints.priority')}</th>
                  <th className="py-3 px-4">{t('admin.reportedBy')}</th>
                  <th className="py-3 px-4">{t('complaints.assignedTo')}</th>
                  <th className="py-3 px-4">{t('common.status')}</th>
                  <th className="py-3 px-4 text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {issues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-slate-50/70 transition">
                    {/* Ticket */}
                    <td className="py-3.5 px-4 font-medium text-slate-900">
                      <div className="font-bold text-slate-800 line-clamp-1">{translateIssueTitle(issue.title)}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        #{issue.id.slice(0, 8)} · {new Date(issue.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>

                    {/* Unit */}
                    <td className="py-3.5 px-4 text-slate-700">
                      {issue.flat ? (
                        <div className="flex items-center gap-1.5 font-bold text-slate-800">
                          <Home className="w-3.5 h-3.5 text-sky-600" />
                          <span>{t('admin.unit')} {issue.flat.flatNumber}</span>
                          <span className="text-[10px] font-normal text-slate-400">({t('admin.floor')} {issue.flat.floor})</span>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">{t('admin.commonArea', 'Society Common Area')}</span>
                      )}
                    </td>

                    {/* Category & Priority */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {issue.category.replace('_', ' ')}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getPriorityBadge(
                            issue.priority
                          )}`}
                        >
                          {String(t(`admin.priority.${issue.priority}`, issue.priority))}
                        </span>
                      </div>
                    </td>

                    {/* Reporter */}
                    <td className="py-3.5 px-4 text-slate-700">
                      <div className="font-semibold text-slate-800">{issue.reporter?.name || t('admin.occupant')}</div>
                      <div className="text-[10px] text-slate-400">{issue.reporter?.phone || issue.reporter?.email}</div>
                    </td>

                    {/* Assigned Technician */}
                    <td className="py-3.5 px-4">
                      {issue.assignedTo ? (
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-xs">
                            {issue.assignedTo.name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800">{issue.assignedTo.name}</p>
                            <p className="text-[10px] text-slate-500">
                              {issue.assignedTo.staffProfile?.designation || 'Staff'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-semibold border border-amber-200">
                          <AlertCircle className="w-3 h-3" />
                          {t('complaints.unassigned')}
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${getStatusBadge(
                          issue.status
                        )}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                        {String(t(`statuses.${issue.status}`, issue.status))}
                      </span>
                      {issue.rating && (
                        <div className="flex items-center gap-1 text-[10px] text-amber-600 font-bold mt-1">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span>{issue.rating} / 5</span>
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {issue.status !== 'CLOSED' && (
                          <button
                            onClick={() => handleOpenAssignModal(issue)}
                            className="px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg border border-sky-200 transition"
                          >
                            {issue.assignedTo ? t('complaints.reassign') : t('complaints.assignTechnician')}
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setDetailModalIssue(issue);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition"
                        >
                          {t('common.details')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assign Technician Modal */}
      {assignModalIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-slate-800">
                <UserCheck className="w-5 h-5 text-sky-600" />
                <h3 className="font-bold text-base">Assign Maintenance Technician</h3>
              </div>
              <button
                onClick={() => setAssignModalIssue(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span>Ticket:</span>
                <span className="font-mono text-slate-800">#{assignModalIssue.id.slice(0, 8)}</span>
              </div>
              <p className="font-bold text-slate-900">{assignModalIssue.title}</p>
              <p className="text-slate-600">{assignModalIssue.flat ? `Unit ${assignModalIssue.flat.flatNumber}` : 'Common Area'}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Available Technician
              </label>
              <select
                value={selectedTechnicianId}
                onChange={(e) => setSelectedTechnicianId(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-semibold text-slate-800"
              >
                <option value="">-- Choose on-duty staff member --</option>
                {stats?.technicianWorkload.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name} ({tech.designation} · {tech.assignedShift} Shift · {tech.activeCount} active tasks)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Instruction / Assignment Note (Optional)
              </label>
              <textarea
                rows={2}
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="e.g. Inspect leak by 11:00 AM, spare parts available in society store..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setAssignModalIssue(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAssign}
                disabled={assigning || !selectedTechnicianId}
                className="px-5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition shadow-sm disabled:opacity-50 flex items-center gap-1.5"
              >
                {assigning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Dispatch Work Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Details & Lifecycle Modal */}
      {detailModalIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4 animate-in fade-in duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-slate-800">
                <AlertCircle className="w-5 h-5 text-sky-600" />
                <h3 className="font-bold text-base">Work Order Details</h3>
              </div>
              <button
                onClick={() => setDetailModalIssue(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stepper */}
            <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-bold py-2 border-b border-slate-100">
              <div className={`p-1.5 rounded-lg ${detailModalIssue.status ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-400'}`}>
                1. OPEN
              </div>
              <div className={`p-1.5 rounded-lg ${['IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(detailModalIssue.status) ? 'bg-blue-100 text-blue-900' : 'bg-slate-100 text-slate-400'}`}>
                2. IN PROGRESS
              </div>
              <div className={`p-1.5 rounded-lg ${['RESOLVED', 'CLOSED'].includes(detailModalIssue.status) ? 'bg-purple-100 text-purple-900' : 'bg-slate-100 text-slate-400'}`}>
                3. RESOLVED
              </div>
              <div className={`p-1.5 rounded-lg ${detailModalIssue.status === 'CLOSED' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-400'}`}>
                4. CLOSED
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">{detailModalIssue.title}</h4>
                <p className="text-slate-600 mt-1 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                  {detailModalIssue.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 font-semibold uppercase">Location:</span>
                  <p className="font-bold text-slate-800 mt-0.5">
                    {detailModalIssue.flat ? `Unit ${detailModalIssue.flat.flatNumber} (Floor ${detailModalIssue.flat.floor})` : 'Common Area'}
                  </p>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <span className="text-slate-400 font-semibold uppercase">Category / Priority:</span>
                  <p className="font-bold text-slate-800 mt-0.5">
                    {detailModalIssue.category} · {detailModalIssue.priority}
                  </p>
                </div>
              </div>

              {/* Technician Info */}
              <div className="p-3 bg-sky-50/60 rounded-xl border border-sky-100 space-y-1">
                <span className="text-[10px] text-sky-700 font-bold uppercase tracking-wider">Assigned Staff</span>
                {detailModalIssue.assignedTo ? (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900">{detailModalIssue.assignedTo.name}</p>
                      <p className="text-slate-500 text-[10px]">{detailModalIssue.assignedTo.staffProfile?.designation || 'Staff'} · {detailModalIssue.assignedTo.phone}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-amber-700 font-medium">No technician assigned yet.</p>
                )}
              </div>

              {/* Resolution Notes */}
              {detailModalIssue.resolution && (
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1">
                  <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Technician Resolution Summary
                  </span>
                  <p className="text-emerald-950 font-medium leading-relaxed">
                    {detailModalIssue.resolution}
                  </p>
                  {detailModalIssue.resolvedAt && (
                    <p className="text-[10px] text-emerald-600">
                      Resolved on: {new Date(detailModalIssue.resolvedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {/* Resident Verification & Satisfaction Rating */}
              {detailModalIssue.rating && (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wider">
                      Resident Satisfaction Rating
                    </span>
                    <div className="flex items-center gap-1 text-amber-500 font-bold text-xs">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= (detailModalIssue.rating || 0)
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      ))}
                      <span className="text-amber-900 ml-1">{detailModalIssue.rating} / 5</span>
                    </div>
                  </div>
                  {detailModalIssue.feedback && (
                    <p className="text-xs text-amber-900 italic bg-white/70 p-2 rounded-lg border border-amber-200">
                      "{detailModalIssue.feedback}"
                    </p>
                  )}
                  {detailModalIssue.closedAt && (
                    <p className="text-[10px] text-amber-700">
                      Closed on: {new Date(detailModalIssue.closedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {/* Status Override / Reopen Actions */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Admin Status Controls:</span>
                <div className="flex items-center gap-2">
                  {detailModalIssue.status === 'CLOSED' ? (
                    <button
                      onClick={() => handleStatusOverride('IN_PROGRESS')}
                      disabled={statusOverrideSubmitting}
                      className="px-3 py-1.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-200"
                    >
                      Reopen Ticket
                    </button>
                  ) : detailModalIssue.status === 'RESOLVED' ? (
                    <button
                      onClick={() => handleStatusOverride('CLOSED')}
                      disabled={statusOverrideSubmitting}
                      className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200"
                    >
                      Close & Verify
                    </button>
                  ) : (
                    <button
                      onClick={() => handleStatusOverride('RESOLVED')}
                      disabled={statusOverrideSubmitting}
                      className="px-3 py-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
