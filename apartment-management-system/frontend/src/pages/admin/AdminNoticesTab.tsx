import React, { useState, useEffect } from 'react';
import apiClient from '../../services/api.client';
import {
  Megaphone,
  AlertTriangle,
  Pin,
  Users,
  Eye,
  Plus,
  Search,
  Trash2,
  Edit2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  X,
  ShieldAlert,
  Send,
} from 'lucide-react';

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  audience: 'ALL' | 'RESIDENTS' | 'STAFF' | 'SECURITY';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  category: 'GENERAL' | 'MAINTENANCE' | 'SECURITY_ALERT' | 'EVENT' | 'FINANCIAL' | 'EMERGENCY' | 'RULES_REGULATIONS';
  isPinned: boolean;
  isEmergency: boolean;
  attachmentUrl?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  author: {
    id: string;
    name: string;
    role: string;
  };
  acknowledgmentCount: number;
}

interface NoticeStats {
  totalNotices: number;
  activeNotices: number;
  emergencyNotices: number;
  pinnedNotices: number;
  totalBuildingUsers: number;
  totalAcknowledgments: number;
  avgAcknowledgmentsPerNotice: number;
  overallReadershipRate: number;
  byCategory: Record<string, number>;
  byAudience: Record<string, number>;
}

interface AdminNoticesTabProps {
  selectedBuildingId: string;
}

export const AdminNoticesTab: React.FC<AdminNoticesTabProps> = ({ selectedBuildingId }) => {
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [stats, setStats] = useState<NoticeStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [audienceFilter, setAudienceFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [isEmergencyModal, setIsEmergencyModal] = useState<boolean>(false);
  const [selectedNoticeForReadership, setSelectedNoticeForReadership] = useState<any | null>(null);
  const [readershipLoading, setReadershipLoading] = useState<boolean>(false);
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);

  // Form State
  const [formTitle, setFormTitle] = useState<string>('');
  const [formContent, setFormContent] = useState<string>('');
  const [formAudience, setFormAudience] = useState<'ALL' | 'RESIDENTS' | 'STAFF' | 'SECURITY'>('ALL');
  const [formPriority, setFormPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [formCategory, setFormCategory] = useState<string>('GENERAL');
  const [formIsPinned, setFormIsPinned] = useState<boolean>(false);
  const [formAttachmentUrl, setFormAttachmentUrl] = useState<string>('');
  const [formExpiresAt, setFormExpiresAt] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchNoticesAndStats = async () => {
    if (!selectedBuildingId) return;
    try {
      setLoading(true);
      const [noticesRes, statsRes] = await Promise.all([
        apiClient.get('/notices', {
          params: { buildingId: selectedBuildingId, activeOnly: 'false' },
        }),
        apiClient.get('/notices/stats', {
          params: { buildingId: selectedBuildingId },
        }),
      ]);

      if (noticesRes.data?.success) {
        setNotices(noticesRes.data.data);
      }
      if (statsRes.data?.success) {
        setStats(statsRes.data.data);
      }
    } catch (err) {
      console.error('Failed to load notices or stats', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNoticesAndStats();
  }, [selectedBuildingId]);

  const openCreateModal = (emergency = false) => {
    setIsEmergencyModal(emergency);
    setFormTitle(emergency ? 'CRITICAL ALERT: ' : '');
    setFormContent('');
    setFormAudience('ALL');
    setFormPriority(emergency ? 'URGENT' : 'NORMAL');
    setFormCategory(emergency ? 'EMERGENCY' : 'GENERAL');
    setFormIsPinned(emergency);
    setFormAttachmentUrl('');
    setFormExpiresAt('');
    setFormError(null);
    setCreateModalOpen(true);
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) {
      setFormError('Please enter both title and announcement content');
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);

      const payload: any = {
        title: formTitle.trim(),
        content: formContent.trim(),
        audience: formAudience,
        priority: isEmergencyModal ? 'URGENT' : formPriority,
        category: isEmergencyModal ? 'EMERGENCY' : formCategory,
        isPinned: formIsPinned,
        isEmergency: isEmergencyModal,
        buildingId: selectedBuildingId,
        attachmentUrl: formAttachmentUrl.trim() || undefined,
        expiresAt: formExpiresAt ? new Date(formExpiresAt).toISOString() : undefined,
      };

      await apiClient.post('/notices', payload);
      setCreateModalOpen(false);
      await fetchNoticesAndStats();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Failed to publish announcement');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (notice: NoticeItem) => {
    setEditingNotice(notice);
    setFormTitle(notice.title);
    setFormContent(notice.content);
    setFormAudience(notice.audience);
    setFormPriority(notice.priority);
    setFormCategory(notice.category);
    setFormIsPinned(notice.isPinned);
    setFormAttachmentUrl(notice.attachmentUrl || '');
    setFormExpiresAt(notice.expiresAt ? notice.expiresAt.slice(0, 16) : '');
    setFormError(null);
  };

  const handleUpdateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNotice) return;

    try {
      setSubmitting(true);
      setFormError(null);

      const payload: any = {
        title: formTitle.trim(),
        content: formContent.trim(),
        audience: formAudience,
        priority: formPriority,
        category: formCategory,
        isPinned: formIsPinned,
        attachmentUrl: formAttachmentUrl.trim() || null,
        expiresAt: formExpiresAt ? new Date(formExpiresAt).toISOString() : null,
      };

      await apiClient.patch(`/notices/${editingNotice.id}`, payload);
      setEditingNotice(null);
      await fetchNoticesAndStats();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Failed to update notice');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteNotice = async (noticeId: string, title: string) => {
    if (!window.confirm(`Are you sure you want to delete the notice "${title}"?`)) {
      return;
    }
    try {
      await apiClient.delete(`/notices/${noticeId}`);
      await fetchNoticesAndStats();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete notice');
    }
  };

  const openReadershipModal = async (noticeId: string) => {
    try {
      setReadershipLoading(true);
      setSelectedNoticeForReadership({ id: noticeId, title: 'Loading...', acknowledgments: [] });
      const res = await apiClient.get(`/notices/${noticeId}`);
      if (res.data?.success) {
        setSelectedNoticeForReadership(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load readership details', err);
      alert('Failed to load notice readership breakdown');
    } finally {
      setReadershipLoading(false);
    }
  };

  // Filtered roster
  const filteredNotices = notices.filter((n) => {
    if (audienceFilter !== 'ALL' && n.audience !== audienceFilter) return false;
    if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
    if (priorityFilter !== 'ALL' && n.priority !== priorityFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchTitle = n.title.toLowerCase().includes(q);
      const matchContent = n.content.toLowerCase().includes(q);
      if (!matchTitle && !matchContent) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 4 SLA & Operational KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Notices */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Published Notices
            </span>
            <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
              <Megaphone className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900">
              {stats ? stats.totalNotices : 0}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {stats ? `${stats.activeNotices} active announcements` : '—'}
            </p>
          </div>
        </div>

        {/* Emergency Broadcasts */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Emergency Alerts
            </span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline space-x-2">
              <span className="text-2xl font-black text-rose-600">
                {stats ? stats.emergencyNotices : 0}
              </span>
              {stats && stats.emergencyNotices > 0 && (
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800 animate-pulse">
                  High Alert
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">Fanned out to all residents & staff</p>
          </div>
        </div>

        {/* Pinned & Priority */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Pinned Announcements
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
              <Pin className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900">
              {stats ? stats.pinnedNotices : 0}
            </div>
            <p className="text-xs text-slate-500 mt-1">Highlighted at top of notice boards</p>
          </div>
        </div>

        {/* Readership Rate */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Community Readership
            </span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline space-x-2">
              <span className="text-2xl font-black text-emerald-600">
                {stats ? `${stats.overallReadershipRate}%` : '0%'}
              </span>
              <span className="text-xs font-bold text-slate-500">
                ({stats ? stats.totalAcknowledgments : 0} total acks)
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">Resident & staff acknowledgment rate</p>
          </div>
        </div>
      </div>

      {/* Action Header & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements by title or content..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Audience Filter */}
          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Audiences</option>
            <option value="RESIDENTS">Residents Only</option>
            <option value="STAFF">Staff Only</option>
            <option value="SECURITY">Security Only</option>
          </select>

          {/* Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            <option value="GENERAL">General</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="SECURITY_ALERT">Security Alert</option>
            <option value="EVENT">Event</option>
            <option value="FINANCIAL">Financial</option>
            <option value="EMERGENCY">Emergency</option>
            <option value="RULES_REGULATIONS">Rules & Regs</option>
          </select>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="NORMAL">Normal</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>

          {/* Emergency Broadcast Button */}
          <button
            onClick={() => openCreateModal(true)}
            className="px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition flex items-center gap-1.5"
          >
            <ShieldAlert className="w-4 h-4 animate-bounce" />
            <span>Emergency Broadcast</span>
          </button>

          {/* New Notice Button */}
          <button
            onClick={() => openCreateModal(false)}
            className="px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow-sm transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Publish Notice</span>
          </button>
        </div>
      </div>

      {/* Notices Roster */}
      {loading ? (
        <div className="flex h-64 items-center justify-center space-x-2 text-slate-500 text-xs">
          <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
          <span>Loading announcements & broadcasts...</span>
        </div>
      ) : filteredNotices.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNotices.map((notice) => (
            <div
              key={notice.id}
              className={`p-5 rounded-2xl border transition shadow-sm hover:shadow-md flex flex-col justify-between ${
                notice.isEmergency
                  ? 'bg-rose-50/40 border-rose-300 ring-1 ring-rose-200'
                  : notice.isPinned
                  ? 'bg-amber-50/30 border-amber-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div>
                {/* Header Tags */}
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
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                      Audience: {notice.audience}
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

                {/* Title & Content */}
                <div className="mt-3">
                  <h3 className="font-bold text-sm text-slate-900 leading-snug">
                    {notice.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-3 leading-relaxed whitespace-pre-wrap">
                    {notice.content}
                  </p>
                </div>

                {/* Metadata */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-400 gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Published {new Date(notice.createdAt).toLocaleDateString()}</span>
                    <span>by {notice.author?.name || 'Administrator'}</span>
                  </div>

                  {notice.expiresAt && (
                    <div className="flex items-center gap-1 text-slate-500">
                      <Calendar className="w-3 h-3" />
                      <span>Expires: {new Date(notice.expiresAt).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                {/* Readership Pill Button */}
                <button
                  onClick={() => openReadershipModal(notice.id)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 text-sky-600" />
                  <span>{notice.acknowledgmentCount} Acknowledged</span>
                </button>

                <div className="flex items-center gap-1.5">
                  {notice.attachmentUrl && (
                    <a
                      href={notice.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-sky-600 hover:bg-sky-50 rounded-lg transition"
                      title="Open attachment"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  <button
                    onClick={() => openEditModal(notice)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                    title="Edit Notice"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleDeleteNotice(notice.id, notice.title)}
                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                    title="Delete Notice"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 space-y-2">
          <Megaphone className="w-8 h-8 mx-auto text-slate-300" />
          <p className="font-semibold text-sm">No announcements matching criteria</p>
          <p className="text-xs">Publish your first community notice or broadcast to keep residents informed.</p>
        </div>
      )}

      {/* Modal: Publish Notice / Emergency Broadcast */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                {isEmergencyModal ? (
                  <>
                    <ShieldAlert className="w-5 h-5 text-rose-600" />
                    <h3 className="font-bold text-base text-rose-700">Publish Emergency Broadcast</h3>
                  </>
                ) : (
                  <>
                    <Megaphone className="w-5 h-5 text-sky-600" />
                    <h3 className="font-bold text-base text-slate-900">Publish Community Notice</h3>
                  </>
                )}
              </div>
              <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {isEmergencyModal && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-1">
                <p className="font-bold uppercase tracking-wider text-[10px] text-rose-800">
                  🚨 High Urgency Broadcast Protocol
                </p>
                <p>
                  This alert will display a flashing broadcast banner at the top of all Resident, Staff, and Security dashboards, and trigger immediate high-priority notifications.
                </p>
              </div>
            )}

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateNotice} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase">Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Scheduled Lift Maintenance on Saturday"
                  className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase">Target Audience</label>
                  <select
                    value={formAudience}
                    onChange={(e: any) => setFormAudience(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="ALL">Everyone in Building</option>
                    <option value="RESIDENTS">Residents Only</option>
                    <option value="STAFF">Staff Only</option>
                    <option value="SECURITY">Security Officers Only</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    disabled={isEmergencyModal}
                    className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs disabled:opacity-60"
                  >
                    <option value="GENERAL">General</option>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="SECURITY_ALERT">Security Alert</option>
                    <option value="EVENT">Event & Community</option>
                    <option value="FINANCIAL">Financial & Dues</option>
                    <option value="RULES_REGULATIONS">Rules & Regulations</option>
                    <option value="EMERGENCY">Emergency</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e: any) => setFormPriority(e.target.value)}
                    disabled={isEmergencyModal}
                    className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs disabled:opacity-60"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase">Expires At (Optional)</label>
                  <input
                    type="datetime-local"
                    value={formExpiresAt}
                    onChange={(e) => setFormExpiresAt(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase">Announcement Content</label>
                <textarea
                  required
                  rows={4}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Provide comprehensive details, instructions, action items, or emergency procedures..."
                  className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase">Attachment URL (Optional)</label>
                <input
                  type="url"
                  value={formAttachmentUrl}
                  onChange={(e) => setFormAttachmentUrl(e.target.value)}
                  placeholder="https://example.com/circular.pdf"
                  className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <input
                  type="checkbox"
                  id="pin-notice"
                  checked={formIsPinned}
                  onChange={(e) => setFormIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 border-slate-300"
                />
                <label htmlFor="pin-notice" className="font-semibold text-slate-700 cursor-pointer">
                  Pin announcement to top of Notice Board
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-5 py-2 rounded-xl text-white font-bold shadow-md transition flex items-center gap-1.5 ${
                    isEmergencyModal
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-sky-600 hover:bg-sky-500'
                  }`}
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{isEmergencyModal ? 'Broadcast Emergency Alert' : 'Publish Announcement'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Notice */}
      {editingNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">Edit Announcement</h3>
              <button onClick={() => setEditingNotice(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleUpdateNotice} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase">Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase">Target Audience</label>
                  <select
                    value={formAudience}
                    onChange={(e: any) => setFormAudience(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="ALL">Everyone</option>
                    <option value="RESIDENTS">Residents Only</option>
                    <option value="STAFF">Staff Only</option>
                    <option value="SECURITY">Security Only</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="GENERAL">General</option>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="SECURITY_ALERT">Security Alert</option>
                    <option value="EVENT">Event</option>
                    <option value="FINANCIAL">Financial</option>
                    <option value="RULES_REGULATIONS">Rules & Regs</option>
                    <option value="EMERGENCY">Emergency</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase">Content</label>
                <textarea
                  required
                  rows={4}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  className="mt-1 w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <input
                  type="checkbox"
                  id="edit-pin-notice"
                  checked={formIsPinned}
                  onChange={(e) => setFormIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 border-slate-300"
                />
                <label htmlFor="edit-pin-notice" className="font-semibold text-slate-700 cursor-pointer">
                  Pin announcement to top
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setEditingNotice(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl shadow-md transition"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Notice Readership Breakdown */}
      {selectedNoticeForReadership && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-sky-600" />
                <h3 className="font-bold text-base text-slate-900">Notice Readership Breakdown</h3>
              </div>
              <button onClick={() => setSelectedNoticeForReadership(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <p className="font-bold text-slate-800">{selectedNoticeForReadership.title}</p>
              <p className="text-slate-500 mt-0.5">
                Total Acknowledged: <strong>{selectedNoticeForReadership.acknowledgments?.length || 0}</strong> users
              </p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 text-xs">
              {readershipLoading ? (
                <div className="py-8 text-center text-slate-400 flex items-center justify-center space-x-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading readership logs...</span>
                </div>
              ) : selectedNoticeForReadership.acknowledgments && selectedNoticeForReadership.acknowledgments.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {selectedNoticeForReadership.acknowledgments.map((ack: any) => (
                    <div key={ack.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-800">
                          {ack.user?.name}{' '}
                          {ack.user?.residentProfile?.flat?.flatNumber && (
                            <span className="font-normal text-slate-500">
                              (Flat {ack.user.residentProfile.flat.flatNumber})
                            </span>
                          )}
                          {ack.user?.staffProfile?.designation && (
                            <span className="font-normal text-indigo-600">
                              ({ack.user.staffProfile.designation})
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400">{ack.user?.email}</p>
                      </div>
                      <div className="text-right">
                        <span className="inline-flex items-center text-emerald-700 font-semibold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Acknowledged
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(ack.readAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-slate-400">
                  <p>No residents or staff have acknowledged this announcement yet.</p>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSelectedNoticeForReadership(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
