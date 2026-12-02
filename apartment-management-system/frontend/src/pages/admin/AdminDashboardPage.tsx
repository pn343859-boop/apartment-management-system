import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLayout } from '../../components/layout/AppLayout';
import apiClient from '../../services/api.client';
import { 
  Building2, 
  Home, 
  TrendingUp, 
  ShieldCheck, 
  AlertTriangle, 
  Plus, 
  Search, 
  Filter, 
  Copy, 
  Check, 
  X, 
  Loader2, 
  Package, 
  CreditCard,
  KeyRound,
  CalendarCheck,
  CheckCircle2,
  Receipt,
  AlertCircle,
  Ban,
  Banknote,
  Megaphone,
  Sparkles,
} from 'lucide-react';
import { AdminComplaintsTab } from './AdminComplaintsTab';
import { AdminNoticesTab } from './AdminNoticesTab';
import { AdminBookingsTab } from './AdminBookingsTab';

interface Building {
  id: string;
  name: string;
  code: string;
  location?: string | null;
  address: string;
  city: string;
  totalFloors: number;
}

interface DashboardStats {
  buildingId: string;
  totalFlats: number;
  occupiedFlats: number;
  vacantFlats: number;
  occupancyRate: number;
  totalBilled: number;
  totalPaid: number;
  totalPending: number;
  totalStaff: number;
  activeOnDuty: number;
  activeComplaints: number;
  criticalComplaints: number;
  activeVisitors: number;
  pendingDeliveries: number;
  recentComplaints: Array<{
    id: string;
    title: string;
    category: string;
    priority: string;
    status: string;
    flatNumber: string;
    reporterName: string;
    createdAt: string;
  }>;
  recentCharges: Array<{
    id: string;
    title: string;
    amount: number;
    status: string;
    dueDate: string;
    flatNumber: string;
    residentName: string;
  }>;
}

interface FlatItem {
  id: string;
  flatNumber: string;
  floor: number;
  block?: string;
  bhkType?: string;
  areaSqFt?: number;
  isOccupied: boolean;
  totalResidents: number;
  primaryOwner?: string;
  pendingChargesCount: number;
  activeIssuesCount: number;
}

export const AdminDashboardPage: React.FC = () => {
  const { t, i18n } = useTranslation();

  const translateChargeTitle = (title: string) => {
    if (!title) return '';
    if (i18n.language === 'kn') {
      return title
        .replace(/Society Maintenance Assessment/gi, 'ಸೊಸೈಟಿ ನಿರ್ವಹಣಾ ಶುಲ್ಕ')
        .replace(/Phase 8 Test Society Maintenance/gi, 'ಹಂತ 8 ಸೊಸೈಟಿ ನಿರ್ವಹಣೆ')
        .replace(/Late Fee:/gi, 'ತಡ ಶುಲ್ಕ:')
        .replace(/Late Fee/gi, 'ತಡ ಶುಲ್ಕ')
        .replace(/Monthly Society Maintenance/gi, 'ಮಾಸಿಕ ಸೊಸೈಟಿ ನಿರ್ವಹಣೆ')
        .replace(/E2E Assessment/gi, 'ಅಂತಿಮ ಮೌಲ್ಯಮಾಪನ')
        .replace(/Assessment/gi, 'ಮೌಲ್ಯಮಾಪನ')
        .replace(/August/gi, 'ಆಗಸ್ಟ್')
        .replace(/September/gi, 'ಸೆಪ್ಟೆಂಬರ್')
        .replace(/October/gi, 'ಅಕ್ಟೋಬರ್')
        .replace(/November/gi, 'ನವೆಂಬರ್')
        .replace(/December/gi, 'ಡಿಸೆಂಬರ್')
        .replace(/January/gi, 'ಜನವರಿ')
        .replace(/February/gi, 'ಫೆಬ್ರವರಿ')
        .replace(/March/gi, 'ಮಾರ್ಚ್')
        .replace(/April/gi, 'ಏಪ್ರಿಲ್')
        .replace(/May/gi, 'ಮೇ')
        .replace(/June/gi, 'ಜೂನ್')
        .replace(/July/gi, 'ಜುಲೈ');
    }
    if (i18n.language === 'hi') {
      return title
        .replace(/Society Maintenance Assessment/gi, 'सोसाइटी मेंटेनेंस मूल्यांकन')
        .replace(/Phase 8 Test Society Maintenance/gi, 'चरण 8 टेस्ट सोसाइटी मेंटेनेंस')
        .replace(/Late Fee:/gi, 'विलंब शुल्क:')
        .replace(/Late Fee/gi, 'विलंब शुल्क')
        .replace(/Monthly Society Maintenance/gi, 'मासिक सोसाइटी मेंटेनेंस')
        .replace(/E2E Assessment/gi, 'ई2ई मूल्यांकन')
        .replace(/Assessment/gi, 'मूल्यांकन')
        .replace(/August/gi, 'अगस्त')
        .replace(/September/gi, 'सितंबर')
        .replace(/October/gi, 'अक्टूबर')
        .replace(/November/gi, 'नवंबर')
        .replace(/December/gi, 'दिसंबर')
        .replace(/January/gi, 'जनवरी')
        .replace(/February/gi, 'फरवरी')
        .replace(/March/gi, 'मार्च')
        .replace(/April/gi, 'अप्रैल')
        .replace(/May/gi, 'मई')
        .replace(/June/gi, 'जून')
        .replace(/July/gi, 'जुलाई');
    }
    return title;
  };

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

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [flats, setFlats] = useState<FlatItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [tableLoading, setTableLoading] = useState<boolean>(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [occupancyFilter, setOccupancyFilter] = useState<'ALL' | 'OCCUPIED' | 'VACANT'>('ALL');

  // Add Flat Modal State
  const [addFlatModalOpen, setAddFlatModalOpen] = useState(false);
  const [flatForm, setFlatForm] = useState({
    flatNumber: '',
    floor: 1,
    block: '',
    bhkType: '2BHK',
    areaSqFt: 1200,
  });
  const [flatSubmitting, setFlatSubmitting] = useState(false);
  const [flatError, setFlatError] = useState<string | null>(null);

  // Modal State for Generating Invitation Passkey
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalRole, setModalRole] = useState<'RESIDENT' | 'STAFF' | 'SECURITY'>('RESIDENT');
  const [modalFlatId, setModalFlatId] = useState('');
  const [modalEmail, setModalEmail] = useState('');
  const [modalExpiresDays, setModalExpiresDays] = useState(7);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [generatedPasskey, setGeneratedPasskey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Main Tabs: Flats Directory vs Staff Attendance & Leaves vs Society Billing & Ledger vs Payroll vs Complaints vs Notices vs Bookings
  const [activeMainTab, setActiveMainTab] = useState<'FLATS' | 'ATTENDANCE_LEAVES' | 'BILLING_LEDGER' | 'PAYROLL' | 'COMPLAINTS' | 'NOTICES' | 'BOOKINGS'>('FLATS');
  const [attendanceOverview, setAttendanceOverview] = useState<any | null>(null);
  const [attendanceLoading, setAttendanceLoading] = useState<boolean>(false);
  const [reviewModalLeave, setReviewModalLeave] = useState<any | null>(null);

  // Staff & Security Payroll State (Phase 13)
  const [payrollOverview, setPayrollOverview] = useState<any | null>(null);
  const [payrollLoading, setPayrollLoading] = useState<boolean>(false);
  const [payrollMonth, setPayrollMonth] = useState<string>(new Date().toISOString().slice(0, 7));

  // Generate Payroll Modal State
  const [generatePayrollModalOpen, setGeneratePayrollModalOpen] = useState(false);
  const [generatePayrollMonth, setGeneratePayrollMonth] = useState(new Date().toISOString().slice(0, 7));
  const [forceRecalculate, setForceRecalculate] = useState(false);
  const [generatePayrollSubmitting, setGeneratePayrollSubmitting] = useState(false);
  const [generatePayrollFeedback, setGeneratePayrollFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Payout Modal State
  const [payoutModalSalary, setPayoutModalSalary] = useState<any | null>(null);
  const [payoutMethod, setPayoutMethod] = useState('BANK_TRANSFER');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);

  // Adjust Salary Modal State
  const [adjustModalSalary, setAdjustModalSalary] = useState<any | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(0);
  const [adjustBonus, setAdjustBonus] = useState<number>(0);
  const [adjustDeductions, setAdjustDeductions] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);

  // Society Billing & Financial Ledger State (Phase 12)
  const [billingOverview, setBillingOverview] = useState<any | null>(null);
  const [billingLoading, setBillingLoading] = useState<boolean>(false);
  const [billingStatusFilter, setBillingStatusFilter] = useState<string>('ALL');
  const [billingTypeFilter, setBillingTypeFilter] = useState<string>('ALL');
  const [billingSearchQuery, setBillingSearchQuery] = useState<string>('');

  // Bulk Maintenance Modal State
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    type: 'MAINTENANCE',
    title: 'Monthly Society Maintenance',
    description: 'Standard monthly maintenance assessment for society upkeep',
    billingMode: 'FIXED' as 'FIXED' | 'PER_SQFT',
    amount: 2500,
    dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    targetFilter: 'ALL' as 'ALL' | 'OCCUPIED_ONLY',
  });
  const [bulkFeedback, setBulkFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Scan Overdue Modal State
  const [overdueModalOpen, setOverdueModalOpen] = useState(false);
  const [overdueSubmitting, setOverdueSubmitting] = useState(false);
  const [overdueForm, setOverdueForm] = useState({
    applyLateFee: true,
    lateFeeAmount: 250,
  });
  const [overdueFeedback, setOverdueFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Waive Charge Modal State
  const [waiveModalCharge, setWaiveModalCharge] = useState<any | null>(null);
  const [waiveReason, setWaiveReason] = useState('');
  const [waiveSubmitting, setWaiveSubmitting] = useState(false);

  // Fetch Billing & Financial Ledger for current building
  const fetchBillingOverview = async (bldId: string) => {
    try {
      setBillingLoading(true);
      const res = await apiClient.get(`/payments/admin/overview?buildingId=${bldId}`);
      if (res.data?.success) {
        setBillingOverview(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load financial overview:', err);
    } finally {
      setBillingLoading(false);
    }
  };

  const handleGenerateBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkForm.dueDate || !bulkForm.title.trim()) {
      alert('Please fill out all required fields');
      return;
    }
    try {
      setBulkSubmitting(true);
      setBulkFeedback(null);
      const res = await apiClient.post('/payments/admin/bulk-generate', {
        buildingId: selectedBuildingId,
        type: bulkForm.type,
        title: bulkForm.title.trim(),
        description: bulkForm.description?.trim() || undefined,
        billingMode: bulkForm.billingMode,
        amount: Number(bulkForm.amount),
        dueDate: bulkForm.dueDate,
        targetFilter: bulkForm.targetFilter,
      });
      if (res.data?.success) {
        setBulkFeedback({
          type: 'success',
          message: res.data.message || `Successfully billed ${res.data.data.count} units.`,
        });
        await fetchBillingOverview(selectedBuildingId);
        const dashRes = await apiClient.get(`/buildings/${selectedBuildingId}/dashboard`);
        setStats(dashRes.data.data);
      }
    } catch (err: any) {
      setBulkFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to generate bulk charges',
      });
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleScanOverdue = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setOverdueSubmitting(true);
      setOverdueFeedback(null);
      const res = await apiClient.post('/payments/admin/scan-overdue', {
        buildingId: selectedBuildingId,
        applyLateFee: overdueForm.applyLateFee,
        lateFeeAmount: overdueForm.applyLateFee ? Number(overdueForm.lateFeeAmount) : undefined,
      });
      if (res.data?.success) {
        setOverdueFeedback({
          type: 'success',
          message: res.data.message || 'Overdue scan completed.',
        });
        await fetchBillingOverview(selectedBuildingId);
        const dashRes = await apiClient.get(`/buildings/${selectedBuildingId}/dashboard`);
        setStats(dashRes.data.data);
      }
    } catch (err: any) {
      setOverdueFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to scan overdue charges',
      });
    } finally {
      setOverdueSubmitting(false);
    }
  };

  const handleConfirmWaive = async () => {
    if (!waiveModalCharge) return;
    if (!waiveReason.trim()) {
      alert('Please enter a reason for waiving this charge');
      return;
    }
    try {
      setWaiveSubmitting(true);
      await apiClient.patch(`/payments/admin/charges/${waiveModalCharge.id}/waive`, {
        reason: waiveReason.trim(),
      });
      setWaiveModalCharge(null);
      setWaiveReason('');
      await fetchBillingOverview(selectedBuildingId);
      const dashRes = await apiClient.get(`/buildings/${selectedBuildingId}/dashboard`);
      setStats(dashRes.data.data);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to waive charge');
    } finally {
      setWaiveSubmitting(false);
    }
  };


  // Fetch Attendance & Leave overview for current building
  const fetchAttendanceOverview = async (bldId: string) => {
    try {
      setAttendanceLoading(true);
      const res = await apiClient.get(`/attendance/admin/overview?buildingId=${bldId}`);
      if (res.data?.success) {
        setAttendanceOverview(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load attendance overview:', err);
    } finally {
      setAttendanceLoading(false);
    }
  };

  const handleOpenReviewModal = (leave: any, status: 'APPROVED' | 'REJECTED') => {
    setReviewModalLeave(leave);
    setReviewStatus(status);
    setReviewNotes('');
  };

  const handleConfirmReview = async () => {
    if (!reviewModalLeave) return;
    try {
      setReviewSubmitting(true);
      await apiClient.patch(`/attendance/leaves/${reviewModalLeave.id}/review`, {
        status: reviewStatus,
        reviewNotes: reviewNotes.trim() || undefined,
      });
      setReviewModalLeave(null);
      await fetchAttendanceOverview(selectedBuildingId);
      // Reload stats as well
      const dashRes = await apiClient.get(`/buildings/${selectedBuildingId}/dashboard`);
      setStats(dashRes.data.data);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit review');
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Fetch Payroll overview for current building and month (Phase 13)
  const fetchPayrollOverview = async (bldId: string, monthVal?: string) => {
    try {
      setPayrollLoading(true);
      const targetMonth = monthVal || payrollMonth;
      const res = await apiClient.get(`/payroll/admin/overview?buildingId=${bldId}&month=${targetMonth}`);
      if (res.data?.success) {
        setPayrollOverview(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load payroll overview:', err);
    } finally {
      setPayrollLoading(false);
    }
  };

  const handleMonthChange = (newMonth: string) => {
    setPayrollMonth(newMonth);
    if (selectedBuildingId) {
      fetchPayrollOverview(selectedBuildingId, newMonth);
    }
  };

  const handleGeneratePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setGeneratePayrollSubmitting(true);
      setGeneratePayrollFeedback(null);
      const res = await apiClient.post('/payroll/admin/generate', {
        buildingId: selectedBuildingId,
        month: generatePayrollMonth,
        forceRecalculate,
      });
      if (res.data?.success) {
        setGeneratePayrollFeedback({
          type: 'success',
          message: res.data.message || 'Payroll generated successfully',
        });
        setPayrollMonth(generatePayrollMonth);
        await fetchPayrollOverview(selectedBuildingId, generatePayrollMonth);
      }
    } catch (err: any) {
      setGeneratePayrollFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to generate payroll',
      });
    } finally {
      setGeneratePayrollSubmitting(false);
    }
  };

  const handleConfirmPayout = async () => {
    if (!payoutModalSalary) return;
    try {
      setPayoutSubmitting(true);
      await apiClient.post(`/payroll/admin/salaries/${payoutModalSalary.id}/payout`, {
        paymentMethod: payoutMethod,
        notes: payoutNotes.trim() || undefined,
      });
      setPayoutModalSalary(null);
      setPayoutNotes('');
      await fetchPayrollOverview(selectedBuildingId, payrollMonth);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to disburse salary');
    } finally {
      setPayoutSubmitting(false);
    }
  };

  const handleOpenAdjustModal = (emp: any) => {
    if (!emp.salary) return;
    setAdjustModalSalary(emp);
    setAdjustAmount(emp.salary.amount);
    setAdjustBonus(0);
    setAdjustDeductions(0);
    setAdjustReason('');
  };

  const handleConfirmAdjust = async () => {
    if (!adjustModalSalary || !adjustModalSalary.salary) return;
    if (!adjustReason.trim()) {
      alert('Please provide a reason or note for this salary adjustment');
      return;
    }
    try {
      setAdjustSubmitting(true);
      await apiClient.patch(`/payroll/admin/salaries/${adjustModalSalary.salary.id}/adjust`, {
        amount: Number(adjustAmount),
        bonus: adjustBonus ? Number(adjustBonus) : undefined,
        deductions: adjustDeductions ? Number(adjustDeductions) : undefined,
        notes: adjustReason.trim(),
      });
      setAdjustModalSalary(null);
      await fetchPayrollOverview(selectedBuildingId, payrollMonth);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to adjust salary');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  // 1. Fetch available buildings on load
  useEffect(() => {
    async function loadBuildings() {
      try {
        const res = await apiClient.get('/buildings');
        const bldgs: Building[] = res.data.data || [];
        setBuildings(bldgs);
        if (bldgs.length > 0) {
          setSelectedBuildingId(bldgs[0].id);
        }
      } catch (err) {
        console.error('Failed to load buildings:', err);
      } finally {
        setLoading(false);
      }
    }
    loadBuildings();
  }, []);

  // 2. Fetch stats and flats when building changes
  useEffect(() => {
    if (!selectedBuildingId) return;

    async function loadBuildingData() {
      setTableLoading(true);
      try {
        const [dashRes, flatsRes] = await Promise.all([
          apiClient.get(`/buildings/${selectedBuildingId}/dashboard`),
          apiClient.get(`/flats/building/${selectedBuildingId}`),
        ]);
        setStats(dashRes.data.data);
        setFlats(flatsRes.data.data || []);
        await fetchAttendanceOverview(selectedBuildingId);
        await fetchBillingOverview(selectedBuildingId);
        await fetchPayrollOverview(selectedBuildingId, payrollMonth);
      } catch (err) {
        console.error('Failed to load building dashboard data:', err);
      } finally {
        setTableLoading(false);
      }
    }

    loadBuildingData();
  }, [selectedBuildingId]);

  // Tab synchronization from URL (?tab=...) and apartai-tab-change event
  useEffect(() => {
    const syncTab = (tabName: string | null) => {
      if (!tabName) return;
      const lower = tabName.toLowerCase();
      if (lower === 'attendance') setActiveMainTab('ATTENDANCE_LEAVES');
      else if (lower === 'dues' || lower === 'billing') setActiveMainTab('BILLING_LEDGER');
      else if (lower === 'payroll') setActiveMainTab('PAYROLL');
      else if (lower === 'complaints') setActiveMainTab('COMPLAINTS');
      else if (lower === 'notices') setActiveMainTab('NOTICES');
      else if (lower === 'bookings') setActiveMainTab('BOOKINGS');
      else if (lower === 'flats' || lower === 'dashboard' || lower === 'users' || lower === 'gate') setActiveMainTab('FLATS');
    };

    const params = new URLSearchParams(window.location.search);
    syncTab(params.get('tab'));

    const handleCustomTab = (e: any) => {
      syncTab(e.detail?.tab);
    };

    window.addEventListener('apartai-tab-change', handleCustomTab);
    return () => window.removeEventListener('apartai-tab-change', handleCustomTab);
  }, []);

  // Filtered flats list
  const filteredFlats = useMemo(() => {
    return flats.filter((f) => {
      const matchesSearch =
        f.flatNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (f.primaryOwner && f.primaryOwner.toLowerCase().includes(searchQuery.toLowerCase()));

      if (occupancyFilter === 'OCCUPIED') {
        return matchesSearch && f.isOccupied;
      }
      if (occupancyFilter === 'VACANT') {
        return matchesSearch && !f.isOccupied;
      }
      return matchesSearch;
    });
  }, [flats, searchQuery, occupancyFilter]);

  const handleOpenModal = () => {
    setModalRole('RESIDENT');
    setModalFlatId(flats[0]?.id || '');
    setModalEmail('');
    setModalExpiresDays(7);
    setGeneratedPasskey(null);
    setModalError(null);
    setCopied(false);
    setIsModalOpen(true);
  };

  const handleGeneratePasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalSubmitting(true);
    setModalError(null);

    try {
      const payload: any = {
        buildingId: selectedBuildingId,
        role: modalRole,
        expiresInDays: modalExpiresDays,
        email: modalEmail.trim() || undefined,
      };

      if (modalRole === 'RESIDENT') {
        if (!modalFlatId) {
          setModalError('Please select a flat for the resident');
          setModalSubmitting(false);
          return;
        }
        payload.flatId = modalFlatId;
      }

      const res = await apiClient.post('/invitations', payload);
      setGeneratedPasskey(res.data.data.token);
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to generate invitation passkey');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCopyPasskey = () => {
    if (generatedPasskey) {
      navigator.clipboard.writeText(generatedPasskey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId) || null,
    [buildings, selectedBuildingId]
  );

  const handleCreateFlat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuildingId || !flatForm.flatNumber.trim()) return;
    setFlatSubmitting(true);
    setFlatError(null);
    try {
      await apiClient.post('/flats', {
        buildingId: selectedBuildingId,
        flatNumber: flatForm.flatNumber.trim().toUpperCase(),
        floor: Number(flatForm.floor),
        block: flatForm.block.trim() || undefined,
        bhkType: flatForm.bhkType.trim() || undefined,
        areaSqFt: flatForm.areaSqFt ? Number(flatForm.areaSqFt) : undefined,
      });
      setAddFlatModalOpen(false);
      setFlatForm({ flatNumber: '', floor: 1, block: '', bhkType: '2BHK', areaSqFt: 1200 });
      const [dashRes, flatsRes] = await Promise.all([
        apiClient.get(`/buildings/${selectedBuildingId}/dashboard`),
        apiClient.get(`/flats/building/${selectedBuildingId}`),
      ]);
      setStats(dashRes.data.data);
      setFlats(flatsRes.data.data || []);
    } catch (err: any) {
      setFlatError(err.response?.data?.message || 'Failed to add flat');
    } finally {
      setFlatSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-7xl mx-auto pb-10">
        {/* Top Control Bar with Building Selector */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <span>{t('admin.hubTitle')}</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold border border-sky-200">
                {t('admin.isolationActive')}
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {t('admin.hubSubtitle')}
            </p>
            {selectedBuilding && (
              <p className="text-xs text-slate-600 font-medium mt-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-sky-600" />
                <span className="font-bold text-slate-800">{selectedBuilding.name}</span>
                <span className="text-slate-400">•</span>
                <span>{selectedBuilding.location || selectedBuilding.address || selectedBuilding.city}</span>
              </p>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {/* Building Selector Dropdown */}
            <div className="flex items-center space-x-2 bg-slate-50 border border-slate-300 px-3.5 py-2 rounded-xl shadow-sm focus-within:ring-2 focus-within:ring-sky-500">
              <Building2 className="w-4 h-4 text-sky-600 flex-shrink-0" />
              <label htmlFor="building-selector" className="text-xs font-semibold text-slate-600">
                {t('admin.tower')}
              </label>
              <select
                id="building-selector"
                value={selectedBuildingId}
                onChange={(e) => setSelectedBuildingId(e.target.value)}
                disabled={loading}
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Generate Passkey Button */}
            <button
              onClick={handleOpenModal}
              className="flex items-center space-x-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('admin.generatePasskey')}</span>
            </button>
          </div>
        </div>

        {/* Operational Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Occupancy Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm transition-hover hover:border-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('admin.occupancyRate')}
              </span>
              <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
                <Home className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-black text-slate-900">
                  {stats ? `${stats.occupiedFlats} / ${stats.totalFlats}` : '—'}
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  {stats ? `${stats.occupancyRate}%` : '0%'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {stats ? `${stats.vacantFlats} ${t('admin.flatsAvailable')}` : t('common.loading')}
              </p>
            </div>
          </div>

          {/* Dues & Financials Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm transition-hover hover:border-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('admin.maintenanceDues')}
              </span>
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-black text-slate-900">
                ₹{stats ? stats.totalPaid.toLocaleString() : '0'}
              </div>
              <p className="text-xs text-rose-600 font-semibold mt-1">
                ₹{stats ? stats.totalPending.toLocaleString() : '0'} {t('admin.pendingCollection')}
              </p>
            </div>
          </div>

          {/* Personnel On-Duty Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm transition-hover hover:border-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('admin.personnelOnDuty')}
              </span>
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-black text-slate-900">
                  {stats ? stats.activeOnDuty : 0}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {t('admin.of')} {stats ? stats.totalStaff : 0} {t('admin.registeredStaff')}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">{t('admin.securityMaintenanceActive')}</p>
            </div>
          </div>

          {/* Open Complaints Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm transition-hover hover:border-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('admin.openComplaints')}
              </span>
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-black text-slate-900">
                  {stats ? stats.activeComplaints : 0}
                </span>
                {stats && stats.criticalComplaints > 0 && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                    {stats.criticalComplaints} {t('admin.critical')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">{t('admin.pendingResolution')}</p>
            </div>
          </div>
        </div>

        {/* Main Tab Controls: Flats vs Staff Attendance & Leaves */}
        <div className="flex items-center space-x-2 border-b border-slate-200 pb-2 overflow-x-auto">
          <button
            onClick={() => setActiveMainTab('FLATS')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex-shrink-0 cursor-pointer ${
              activeMainTab === 'FLATS'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            {t('admin.tabs.flats')} ({flats.length})
          </button>

          <button
            onClick={() => setActiveMainTab('ATTENDANCE_LEAVES')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center flex-shrink-0 cursor-pointer ${
              activeMainTab === 'ATTENDANCE_LEAVES'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 mr-1.5" />
            {t('admin.tabs.attendance')}
            {attendanceOverview?.pendingLeavesCount > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold">
                {attendanceOverview.pendingLeavesCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveMainTab('BILLING_LEDGER')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center flex-shrink-0 cursor-pointer ${
              activeMainTab === 'BILLING_LEDGER'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 mr-1.5" />
            {t('admin.tabs.billing')}
            {billingOverview?.metrics?.overdueCount > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold">
                {billingOverview.metrics.overdueCount} {t('statuses.OVERDUE', 'Overdue')}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveMainTab('PAYROLL')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center flex-shrink-0 cursor-pointer ${
              activeMainTab === 'PAYROLL'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Banknote className="w-3.5 h-3.5 mr-1.5" />
            {t('admin.tabs.payroll')}
            {payrollOverview?.metrics?.pendingCount > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-white font-bold">
                {payrollOverview.metrics.pendingCount} {t('statuses.PENDING', 'Pending')}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveMainTab('COMPLAINTS')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center flex-shrink-0 cursor-pointer ${
              activeMainTab === 'COMPLAINTS'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 mr-1.5" />
            {t('admin.tabs.complaints')}
            {stats && stats.activeComplaints > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold">
                {stats.activeComplaints} {t('common.active', 'Active')}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveMainTab('NOTICES')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center flex-shrink-0 cursor-pointer ${
              activeMainTab === 'NOTICES'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 mr-1.5" />
            {t('admin.tabs.notices')}
          </button>

          <button
            onClick={() => setActiveMainTab('BOOKINGS')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center flex-shrink-0 cursor-pointer ${
              activeMainTab === 'BOOKINGS'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5" />
            {t('admin.tabs.bookings')}
          </button>
        </div>

        {/* Tab 1: Flats Directory Table Section */}
        {activeMainTab === 'FLATS' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Table Header Controls */}
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('admin.flatsDirectoryTitle')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('admin.flatsDirectorySubtitle')}
              </p>
            </div>

            <div className="flex items-center space-x-3">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={t('admin.searchFlatPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-3.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 w-48 sm:w-56"
                />
              </div>

              {/* Occupancy Filter */}
              <div className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={occupancyFilter}
                  onChange={(e) => setOccupancyFilter(e.target.value as any)}
                  className="bg-transparent font-medium text-slate-700 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">{t('admin.filterAllUnits')}</option>
                  <option value="OCCUPIED">{t('admin.filterOccupiedOnly')}</option>
                  <option value="VACANT">{t('admin.filterVacantOnly')}</option>
                </select>
              </div>

              {/* Add Unit / Flat Button */}
              <button
                type="button"
                onClick={() => {
                  setFlatError(null);
                  setAddFlatModalOpen(true);
                }}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Unit</span>
              </button>
            </div>
          </div>

          {/* Table Content */}
          <div className="overflow-x-auto">
            {tableLoading ? (
              <div className="p-12 text-center text-slate-500 text-xs flex items-center justify-center space-x-2">
                <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                <span>{t('admin.loadingUnits')}</span>
              </div>
            ) : filteredFlats.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                {t('admin.noUnitsMatch')}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-5">{t('admin.colUnitNumber')}</th>
                    <th className="py-3 px-5">{t('admin.colFloor')}</th>
                    <th className="py-3 px-5">{t('admin.colConfiguration')}</th>
                    <th className="py-3 px-5">{t('admin.colOccupancyStatus')}</th>
                    <th className="py-3 px-5">{t('admin.colPrimaryResident')}</th>
                    <th className="py-3 px-5 text-right">{t('admin.colDuesStatus')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFlats.map((flat) => (
                    <tr key={flat.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 font-bold text-slate-900">{flat.flatNumber}</td>
                      <td className="py-3.5 px-5 text-slate-600">{t('admin.floor')} {flat.floor}</td>
                      <td className="py-3.5 px-5 text-slate-600 font-medium">
                        {flat.bhkType || t('admin.standard')}
                      </td>
                      <td className="py-3.5 px-5">
                        {flat.isOccupied ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t('admin.occupied')} ({flat.totalResidents})
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            {t('admin.vacant')}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-slate-700 font-medium">
                        {flat.primaryOwner || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {flat.pendingChargesCount > 0 ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            {flat.pendingChargesCount} {t('admin.duesPending')}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t('admin.upToDate')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        )}

        {/* Tab 2: Staff Attendance & Leave Management Section */}
        {activeMainTab === 'ATTENDANCE_LEAVES' && (
          <div className="space-y-6">
            {/* Pending Leave Applications Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center space-x-2.5">
                  <CalendarCheck className="w-5 h-5 text-sky-600" />
                  <h3 className="font-bold text-slate-900 text-base">{t('admin.pendingLeavesTitle')}</h3>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  {attendanceOverview?.pendingLeavesCount || 0} {t('statuses.PENDING')}
                </span>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {!attendanceOverview || attendanceOverview.pendingLeaves?.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    {t('admin.noPendingLeaves')}
                  </div>
                ) : (
                  attendanceOverview.pendingLeaves.map((leave: any) => (
                    <div
                      key={leave.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {leave.employeeName}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {leave.role}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {leave.leaveType}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          <strong>{t('common.date')}:</strong>{' '}
                          {new Date(leave.startDate).toLocaleDateString()} to{' '}
                          {new Date(leave.endDate).toLocaleDateString()}
                        </p>
                        <p className="text-xs text-slate-500">
                          <strong>{t('common.description', 'Reason')}:</strong> {leave.reason}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        <button
                          onClick={() => handleOpenReviewModal(leave, 'APPROVED')}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-sm"
                        >
                          {t('admin.approve')}
                        </button>
                        <button
                          onClick={() => handleOpenReviewModal(leave, 'REJECTED')}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
                        >
                          {t('admin.reject')}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Employee Monthly Attendance Overview Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {t('admin.employeeAttendanceTitle')} ({attendanceOverview?.month || t('common.today')})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t('admin.employeeAttendanceSubtitle')}
                  </p>
                </div>
                <span className="text-xs text-slate-500">
                  {attendanceOverview?.totalEmployees || 0} {t('admin.registeredEmployees')}
                </span>
              </div>

              <div className="overflow-x-auto">
                {attendanceLoading ? (
                  <div className="p-12 text-center text-slate-500 text-xs flex items-center justify-center space-x-2">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                    <span>{t('admin.loadingAttendance')}</span>
                  </div>
                ) : !attendanceOverview || attendanceOverview.employees?.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 text-xs">
                    {t('admin.noAttendance')}
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-5">{t('admin.colEmployee')}</th>
                        <th className="py-3 px-5">{t('admin.colDesignationRole')}</th>
                        <th className="py-3 px-5">{t('admin.colAssignedShift')}</th>
                        <th className="py-3 px-5">{t('admin.colDaysPresent')}</th>
                        <th className="py-3 px-5">{t('admin.colDaysLate')}</th>
                        <th className="py-3 px-5">{t('admin.colDaysOnLeave')}</th>
                        <th className="py-3 px-5">{t('admin.colHoursLogged')}</th>
                        <th className="py-3 px-5 text-right">{t('admin.colBaseSalary')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attendanceOverview.employees.map((emp: any) => (
                        <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-5 font-bold text-slate-900">
                            {emp.name}
                            <div className="text-[11px] font-normal text-slate-400">{emp.email}</div>
                          </td>
                          <td className="py-3.5 px-5 text-slate-700 font-medium">
                            {emp.title}
                          </td>
                          <td className="py-3.5 px-5">
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-sky-50 text-sky-700 border border-sky-200 uppercase">
                              {emp.assignedShift}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 font-bold text-emerald-600">
                            {emp.stats.daysPresent} days
                          </td>
                          <td className="py-3.5 px-5 font-medium text-amber-600">
                            {emp.stats.daysLate} days
                          </td>
                          <td className="py-3.5 px-5 font-medium text-indigo-600">
                            {emp.stats.daysOnLeave} days
                          </td>
                          <td className="py-3.5 px-5 font-black text-slate-900">
                            {emp.stats.totalHoursLogged} hrs
                          </td>
                          <td className="py-3.5 px-5 text-right font-semibold text-slate-800">
                            Rs. {emp.monthlySalary.toLocaleString()}/mo
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Leave Review Modal */}
        {reviewModalLeave && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-bold text-slate-900 text-base">
                  {reviewStatus === 'APPROVED' ? 'Approve Leave Request' : 'Reject Leave Request'}
                </h3>
                <button
                  onClick={() => setReviewModalLeave(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <p>
                  <strong>Employee:</strong> {reviewModalLeave.employeeName} ({reviewModalLeave.role})
                </p>
                <p>
                  <strong>Leave Type:</strong> {reviewModalLeave.leaveType}
                </p>
                <p>
                  <strong>Dates:</strong>{' '}
                  {new Date(reviewModalLeave.startDate).toLocaleDateString()} to{' '}
                  {new Date(reviewModalLeave.endDate).toLocaleDateString()}
                </p>
                <p>
                  <strong>Reason:</strong> {reviewModalLeave.reason}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Manager Review Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder={
                    reviewStatus === 'APPROVED'
                      ? 'Approved as per society policy...'
                      : 'State reason for rejection...'
                  }
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  onClick={() => setReviewModalLeave(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmReview}
                  disabled={reviewSubmitting}
                  className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-sm transition disabled:opacity-50 ${
                    reviewStatus === 'APPROVED'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {reviewSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    `Confirm ${reviewStatus === 'APPROVED' ? 'Approval' : 'Rejection'}`
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Society Billing & Financial Ledger (Phase 12) */}
        {activeMainTab === 'BILLING_LEDGER' && (
          <div className="space-y-6">
            {/* Financial Overview Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">{t('admin.totalInvoiced')}</div>
                <div className="text-lg font-bold text-slate-900 mt-1">
                  ₹{(billingOverview?.metrics?.totalBilledAmount || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {billingOverview?.metrics?.totalChargesCount || 0} active charges
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">{t('admin.collectionsRealized')}</div>
                <div className="text-lg font-bold text-emerald-600 mt-1">
                  ₹{(billingOverview?.metrics?.totalCollectedAmount || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium mt-1">
                  {billingOverview?.metrics?.paidCount || 0} invoices settled
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">{t('dashboard.pendingDues')}</div>
                <div className="text-lg font-bold text-amber-600 mt-1">
                  ₹{(billingOverview?.metrics?.totalPendingAmount || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {billingOverview?.metrics?.pendingCount || 0} awaiting payment
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">{t('statuses.OVERDUE')}</div>
                <div className="text-lg font-bold text-rose-600 mt-1">
                  ₹{(billingOverview?.metrics?.totalOverdueAmount || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-rose-700 font-medium mt-1">
                  {billingOverview?.metrics?.overdueCount || 0} past due date
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">{t('admin.collectionEfficiency')}</div>
                <div className="text-lg font-bold text-sky-600 mt-1">
                  {billingOverview?.metrics?.collectionRate || 0}%
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Settled vs billed ratio
                </div>
              </div>
            </div>

            {/* Financial Ledger Section */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Header and Action Triggers */}
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-sky-600" />
                    <span>{t('admin.billingLedgerTitle')}</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t('admin.billingLedgerSubtitle')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setOverdueFeedback(null);
                      setOverdueModalOpen(true);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    {t('admin.scanOverdue')}
                  </button>

                  <button
                    onClick={() => {
                      setBulkFeedback(null);
                      setBulkModalOpen(true);
                    }}
                    className="px-3.5 py-2 text-xs font-bold rounded-xl bg-sky-600 text-white hover:bg-sky-700 shadow-sm transition flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t('admin.generateBulk')}
                  </button>
                </div>
              </div>

              {/* Filter controls */}
              <div className="p-4 bg-slate-50/50 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder={t('admin.searchBillingPlaceholder')}
                    value={billingSearchQuery}
                    onChange={(e) => setBillingSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 text-xs"
                  />
                </div>

                <div className="flex items-center space-x-2 w-full sm:w-auto">
                  <select
                    value={billingStatusFilter}
                    onChange={(e) => setBillingStatusFilter(e.target.value)}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">{t('admin.allStatuses')}</option>
                    <option value="PENDING">{t('admin.pendingOnly')}</option>
                    <option value="PAID">{t('admin.paidOnly')}</option>
                    <option value="OVERDUE">{t('admin.overdueOnly')}</option>
                    <option value="CANCELLED">{t('admin.waivedCancelled')}</option>
                  </select>

                  <select
                    value={billingTypeFilter}
                    onChange={(e) => setBillingTypeFilter(e.target.value)}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">{t('admin.allChargeTypes')}</option>
                    <option value="MAINTENANCE">{t('admin.maintenance')}</option>
                    <option value="WATER">{t('admin.water')}</option>
                    <option value="ELECTRICITY">{t('admin.electricity')}</option>
                    <option value="PARKING">{t('admin.parking')}</option>
                    <option value="LATE_FEE">{t('admin.lateFee')}</option>
                    <option value="REPAIR">{t('admin.repair')}</option>
                  </select>
                </div>
              </div>

              {/* Ledger Table */}
              <div className="overflow-x-auto">
                {billingLoading ? (
                  <div className="p-12 text-center text-slate-500 text-xs flex items-center justify-center space-x-2">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                    <span>{t('admin.loadingBilling')}</span>
                  </div>
                ) : !billingOverview || billingOverview.charges?.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 text-xs">
                    {t('admin.noCharges')}
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-4">{t('admin.unit')}</th>
                        <th className="py-3 px-4">{t('admin.colPrimaryResident')}</th>
                        <th className="py-3 px-4">{t('admin.colInvoiceTitle')}</th>
                        <th className="py-3 px-4">{t('common.amount')}</th>
                        <th className="py-3 px-4">{t('admin.colDueDate')}</th>
                        <th className="py-3 px-4">{t('common.status')}</th>
                        <th className="py-3 px-4">Settlement Info</th>
                        <th className="py-3 px-4 text-right">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {billingOverview.charges
                        .filter((c: any) => {
                          if (billingStatusFilter !== 'ALL' && c.status !== billingStatusFilter) return false;
                          if (billingTypeFilter !== 'ALL' && c.type !== billingTypeFilter) return false;
                          if (billingSearchQuery.trim()) {
                            const q = billingSearchQuery.toLowerCase();
                            return (
                              c.flatNumber.toLowerCase().includes(q) ||
                              c.title.toLowerCase().includes(q) ||
                              (c.primaryResident && c.primaryResident.toLowerCase().includes(q))
                            );
                          }
                          return true;
                        })
                        .map((charge: any) => (
                          <tr key={charge.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4 font-bold text-slate-900">
                              {charge.flatNumber}
                              {charge.bhkType && (
                                <span className="ml-1.5 text-[10px] text-slate-400 font-normal">
                                  ({charge.bhkType})
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              {charge.primaryResident ? (
                                <div>
                                  <div className="font-medium">{charge.primaryResident}</div>
                                  {charge.primaryPhone && (
                                    <div className="text-[10px] text-slate-400">{charge.primaryPhone}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">Unoccupied</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-800">{translateChargeTitle(charge.title)}</div>
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-slate-600 border border-slate-200">
                                {charge.type}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-900">
                              ₹{charge.amount.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {new Date(charge.dueDate).toLocaleDateString()}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                  charge.status === 'PAID'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : charge.status === 'PENDING'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : charge.status === 'OVERDUE'
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-slate-100 text-slate-500 line-through'
                                }`}
                              >
                                {String(t(`statuses.${charge.status}`, charge.status))}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600 text-[11px]">
                              {charge.payment ? (
                                <div>
                                  <span className="font-semibold text-emerald-700">Paid via {charge.payment.paymentMethod}</span>
                                  <div className="text-slate-400 text-[10px]">Ref: {charge.payment.transactionRef}</div>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {(charge.status === 'PENDING' || charge.status === 'OVERDUE') && (
                                <button
                                  onClick={() => {
                                    setWaiveModalCharge(charge);
                                    setWaiveReason('');
                                  }}
                                  className="px-2.5 py-1 rounded text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition"
                                >
                                  Waive
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Staff & Security Payroll (Phase 13) */}
        {activeMainTab === 'PAYROLL' && (
          <div className="space-y-6">
            {/* Payroll Control Bar: Month Picker & Generate Trigger */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Monthly Society Payroll</h2>
                  <p className="text-xs text-slate-500">
                    Salary calculation integrated with staff shifts, punch attendance, and approved leaves
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                {/* Month Picker */}
                <div className="flex items-center space-x-2 bg-slate-50 border border-slate-300 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700">
                  <span>Month:</span>
                  <input
                    type="month"
                    value={payrollMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
                  />
                </div>

                {/* Generate Payroll Button */}
                <button
                  onClick={() => {
                    setGeneratePayrollMonth(payrollMonth);
                    setForceRecalculate(false);
                    setGeneratePayrollFeedback(null);
                    setGeneratePayrollModalOpen(true);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition shadow-sm flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Generate Monthly Payroll
                </button>
              </div>
            </div>

            {/* Payroll Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">Monthly Payroll Budget</div>
                <div className="text-lg font-bold text-slate-900 mt-1">
                  Rs. {(payrollOverview?.metrics?.totalBudget || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {payrollOverview?.metrics?.totalEmployees || 0} registered personnel
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">Total Payable</div>
                <div className="text-lg font-bold text-sky-700 mt-1">
                  Rs. {(payrollOverview?.metrics?.totalPayable || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {payrollOverview?.metrics?.salariesGeneratedCount || 0} drafts calculated
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">Total Disbursed</div>
                <div className="text-lg font-bold text-emerald-600 mt-1">
                  Rs. {(payrollOverview?.metrics?.totalDisbursed || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium mt-1">
                  {payrollOverview?.metrics?.paidCount || 0} employees paid
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">Pending Disbursement</div>
                <div className="text-lg font-bold text-amber-600 mt-1">
                  Rs. {(payrollOverview?.metrics?.totalPending || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {payrollOverview?.metrics?.pendingCount || 0} awaiting payout
                </div>
              </div>
            </div>

            {/* Employee Payroll Roster Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>{t('admin.payrollRosterTitle')} ({payrollMonth})</span>
                </h3>
              </div>

              <div className="overflow-x-auto">
                {payrollLoading ? (
                  <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 mr-2 animate-spin text-sky-600" />
                    {t('common.loading')}
                  </div>
                ) : !payrollOverview?.roster || payrollOverview.roster.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    {t('admin.noAttendance')}
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500 font-bold bg-slate-50">
                        <th className="py-3 px-4">{t('admin.colEmployee')}</th>
                        <th className="py-3 px-4">{t('admin.colRoleShift')}</th>
                        <th className="py-3 px-4">{t('admin.colAttendanceStats')}</th>
                        <th className="py-3 px-4 text-right">{t('admin.colBaseSalary')}</th>
                        <th className="py-3 px-4 text-right">{t('admin.colNetPayable')}</th>
                        <th className="py-3 px-4 text-center">{t('common.status')}</th>
                        <th className="py-3 px-4 text-right">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {payrollOverview.roster.map((emp: any) => (
                        <tr key={emp.userId} className="hover:bg-slate-50 transition">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{emp.name}</p>
                            <p className="text-[11px] text-slate-400">{emp.phone || emp.email}</p>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                                emp.role === 'STAFF'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                            >
                              {String(t(`roles.${emp.role}`, emp.role))}
                            </span>
                            <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                              {emp.designation} • {emp.shift}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[11px]">
                            <div className="text-slate-700">
                              <span className="font-bold text-emerald-600">{emp.attendanceStats.daysPresent}</span> {t('admin.colDaysPresent')},{' '}
                              <span className="font-bold text-sky-600">{emp.attendanceStats.daysOnLeave}</span> {t('admin.colDaysOnLeave')}
                            </div>
                            <div className="text-slate-400 text-[10px]">
                              {emp.attendanceStats.totalHoursLogged} hrs / {emp.attendanceStats.totalDaysInMonth} days
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-slate-600">
                            ₹{emp.baseMonthlySalary.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-extrabold text-slate-900">
                            {emp.salary ? `₹${emp.salary.amount.toLocaleString()}` : <span className="text-slate-400 font-normal">—</span>}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {emp.salary ? (
                              <span
                                className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full uppercase border ${
                                  emp.salary.status === 'PAID'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {String(t(`statuses.${emp.salary.status}`, emp.salary.status))}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {emp.salary ? (
                              emp.salary.status === 'PENDING' ? (
                                <div className="flex items-center justify-end space-x-2">
                                  <button
                                    onClick={() => handleOpenAdjustModal(emp)}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded transition"
                                  >
                                    {t('admin.adjust')}
                                  </button>
                                  <button
                                    onClick={() => {
                                      setPayoutModalSalary(emp.salary);
                                      setPayoutMethod('BANK_TRANSFER');
                                      setPayoutNotes('');
                                    }}
                                    className="px-3 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition shadow-sm"
                                  >
                                    {t('admin.disburse')}
                                  </button>
                                </div>
                              ) : (
                                <div className="text-[11px] text-right">
                                  <span className="text-emerald-700 font-semibold flex items-center justify-end gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> {t('admin.disbursed')}
                                  </span>
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    {emp.salary.transactionRef}
                                  </div>
                                </div>
                              )
                            ) : (
                              <button
                                onClick={() => {
                                  setGeneratePayrollMonth(payrollMonth);
                                  setForceRecalculate(false);
                                  setGeneratePayrollModalOpen(true);
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-sky-600 hover:bg-sky-50 border border-sky-200 rounded transition"
                              >
                                {t('admin.generate')}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Lower Grid: Recent Dues & Active Gate Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Maintenance Charges */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-sky-600" />
                <span>{t('admin.recentChargesTitle')}</span>
              </h3>
            </div>
            <div className="space-y-3">
              {stats?.recentCharges && stats.recentCharges.length > 0 ? (
                stats.recentCharges.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        {ch.flatNumber} • {ch.residentName === 'Occupant' ? t('admin.occupant') : ch.residentName}
                      </p>
                      <p className="text-slate-500 text-[11px] mt-0.5">{translateChargeTitle(ch.title)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-slate-900">₹{ch.amount.toLocaleString()}</p>
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[9px] font-bold rounded uppercase mt-0.5 ${
                          ch.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ch.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-800'
                            : ch.status === 'CANCELLED'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {String(t(`statuses.${ch.status}`, ch.status))}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">{t('admin.noRecentCharges')}</p>
              )}
            </div>
          </div>

          {/* Recent Complaints & Gatekeeper Overview */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>{t('admin.activeComplaintsTitle')}</span>
              </h3>
              <div className="flex items-center space-x-2 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-sky-600" />
                  <strong>{stats ? stats.pendingDeliveries : 0}</strong> {t('admin.atGate')}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              {stats?.recentComplaints && stats.recentComplaints.length > 0 ? (
                stats.recentComplaints.map((issue) => (
                  <div
                    key={issue.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-800">{translateIssueTitle(issue.title)}</p>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        {issue.flatNumber === 'Common Area'
                          ? t('admin.commonArea', 'Common Area')
                          : `${t('admin.unit')} ${issue.flatNumber}`} • {t('admin.reportedBy')} {issue.reporterName}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                          issue.priority === 'CRITICAL'
                            ? 'bg-rose-100 text-rose-800'
                            : issue.priority === 'HIGH'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {String(t(`admin.priority.${issue.priority}`, issue.priority))}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase font-semibold">
                        {String(t(`statuses.${issue.status}`, issue.status))}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">{t('admin.noActiveIssues')}</p>
              )}
            </div>
          </div>
        </div>

        {/* Tab 5: Complaints & Maintenance Work Orders */}
        {activeMainTab === 'COMPLAINTS' && (
          <AdminComplaintsTab
            buildingId={selectedBuildingId}
            onRefreshParent={async () => {
              const dashRes = await apiClient.get(`/buildings/${selectedBuildingId}/dashboard`);
              setStats(dashRes.data.data);
            }}
          />
        )}

        {/* Tab 6: Notice Board & Broadcasts */}
        {activeMainTab === 'NOTICES' && (
          <AdminNoticesTab selectedBuildingId={selectedBuildingId} />
        )}

        {/* Tab 7: Amenity & Facility Bookings */}
        {activeMainTab === 'BOOKINGS' && (
          <AdminBookingsTab selectedBuildingId={selectedBuildingId} />
        )}
      </div>

      {/* Generate Invitation Passkey Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-sky-50 text-sky-600">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Generate Passkey Invitation</h3>
                  <p className="text-xs text-slate-500">Single-use expirable onboarding token</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!generatedPasskey ? (
              <form onSubmit={handleGeneratePasskey} className="mt-4 space-y-4">
                {modalError && (
                  <div className="p-3 text-xs bg-red-50 text-red-700 rounded-lg border border-red-200">
                    {modalError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Role Category
                  </label>
                  <select
                    value={modalRole}
                    onChange={(e) => setModalRole(e.target.value as any)}
                    className="mt-1 block w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="RESIDENT">Resident (Unit Allocated)</option>
                    <option value="STAFF">Maintenance & Facility Staff</option>
                    <option value="SECURITY">Security Gatekeeper</option>
                  </select>
                </div>

                {modalRole === 'RESIDENT' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Select Flat / Unit
                    </label>
                    {flats.length === 0 ? (
                      <div className="mt-1 p-2.5 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg">
                        No flats added yet in this apartment. Please add a unit in the Flats Directory first, or choose Staff / Security.
                      </div>
                    ) : (
                      <select
                        value={modalFlatId}
                        onChange={(e) => setModalFlatId(e.target.value)}
                        required
                        className="mt-1 block w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                      >
                        {flats.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.flatNumber} (Floor {f.floor}, {f.bhkType || 'Standard'}) -{' '}
                            {f.isOccupied ? 'Occupied' : 'Vacant'}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Recipient Email (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="user@example.com"
                    value={modalEmail}
                    onChange={(e) => setModalEmail(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Validity Period
                  </label>
                  <select
                    value={modalExpiresDays}
                    onChange={(e) => setModalExpiresDays(Number(e.target.value))}
                    className="mt-1 block w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value={1}>1 Day</option>
                    <option value={3}>3 Days</option>
                    <option value={7}>7 Days (Recommended)</option>
                    <option value={14}>14 Days</option>
                    <option value={30}>30 Days</option>
                  </select>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={modalSubmitting || (modalRole === 'RESIDENT' && flats.length === 0)}
                    className="w-full flex items-center justify-center py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 transition-colors shadow-md"
                  >
                    {modalSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      'Generate Invitation Token'
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                  <p className="text-xs font-semibold text-emerald-800">
                    Invitation Passkey Generated!
                  </p>
                  <div className="mt-2 p-3 bg-white border border-emerald-300 rounded-lg font-mono text-base font-extrabold tracking-widest text-slate-900 select-all">
                    {generatedPasskey}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Hand this passkey to the resident or staff member. When entered at{' '}
                    <code className="text-sky-600 font-semibold">/accept-invitation</code>, the system will
                    automatically bind their building, unit, and role.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleCopyPasskey}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Copied to Clipboard!' : 'Copy Passkey'}</span>
                  </button>
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="py-2 px-4 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Maintenance Generation Modal */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <Receipt className="w-5 h-5 text-sky-600 mr-2" />
                Generate Bulk Society Maintenance
              </h3>
              <button
                onClick={() => setBulkModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bulkFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center justify-between ${
                  bulkFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                <span>{bulkFeedback.message}</span>
                <button onClick={() => setBulkFeedback(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleGenerateBulk} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Charge Type
                  </label>
                  <select
                    value={bulkForm.type}
                    onChange={(e) => setBulkForm({ ...bulkForm, type: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
                  >
                    <option value="MAINTENANCE">Maintenance Assessment</option>
                    <option value="WATER">Water Utility</option>
                    <option value="ELECTRICITY">Electricity Common</option>
                    <option value="PARKING">Parking Fee</option>
                    <option value="SECURITY_CHARGE">Security Guard Levy</option>
                    <option value="SPECIAL_MAINTENANCE">Special Project / Sinking Fund</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Target Units
                  </label>
                  <select
                    value={bulkForm.targetFilter}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        targetFilter: e.target.value as 'ALL' | 'OCCUPIED_ONLY',
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
                  >
                    <option value="ALL">All Units in Building ({flats.length})</option>
                    <option value="OCCUPIED_ONLY">
                      Occupied Units Only ({flats.filter((f) => f.isOccupied).length})
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Invoice Title
                </label>
                <input
                  type="text"
                  required
                  value={bulkForm.title}
                  onChange={(e) => setBulkForm({ ...bulkForm, title: e.target.value })}
                  placeholder="e.g. Monthly Society Maintenance - November 2026"
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Calculation Mode
                  </label>
                  <select
                    value={bulkForm.billingMode}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        billingMode: e.target.value as 'FIXED' | 'PER_SQFT',
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white"
                  >
                    <option value="FIXED">Fixed Amount (per flat)</option>
                    <option value="PER_SQFT">Rate per Sq. Ft. (carpet area)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {bulkForm.billingMode === 'PER_SQFT' ? 'Rate (Rs. / sq.ft.)' : 'Amount (Rs. per flat)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={bulkForm.amount}
                    onChange={(e) =>
                      setBulkForm({ ...bulkForm, amount: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Due Date for Payment
                </label>
                <input
                  type="date"
                  required
                  value={bulkForm.dueDate}
                  onChange={(e) => setBulkForm({ ...bulkForm, dueDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={bulkForm.description}
                  onChange={(e) => setBulkForm({ ...bulkForm, description: e.target.value })}
                  placeholder="e.g. Society lift servicing and diesel generator maintenance"
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* Projection Box */}
              <div className="p-3 bg-sky-50 border border-sky-100 rounded-xl text-slate-700">
                <div className="font-semibold text-sky-950">Billing Projection</div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
                  <span>
                    Target Units:{' '}
                    <strong>
                      {bulkForm.targetFilter === 'OCCUPIED_ONLY'
                        ? flats.filter((f) => f.isOccupied).length
                        : flats.length}
                    </strong>
                  </span>
                  <span>
                    Estimated Total:{' '}
                    <strong className="text-sky-900">
                      Rs.{' '}
                      {(bulkForm.billingMode === 'FIXED'
                        ? (bulkForm.targetFilter === 'OCCUPIED_ONLY'
                            ? flats.filter((f) => f.isOccupied).length
                            : flats.length) * Number(bulkForm.amount)
                        : (bulkForm.targetFilter === 'OCCUPIED_ONLY'
                            ? flats.filter((f) => f.isOccupied)
                            : flats
                          ).reduce(
                            (acc, f) => acc + (f.areaSqFt || 1000) * Number(bulkForm.amount),
                            0
                          )
                      ).toLocaleString()}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting}
                  className="px-5 py-2 bg-sky-600 text-white rounded-xl font-bold hover:bg-sky-700 transition flex items-center shadow-sm disabled:opacity-50"
                >
                  {bulkSubmitting ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Receipt className="w-4 h-4 mr-2" />
                  )}
                  Generate & Notify Residents
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Scan Overdue Charges Modal */}
      {overdueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <AlertCircle className="w-5 h-5 text-amber-600 mr-2" />
                Scan Overdue Invoices
              </h3>
              <button
                onClick={() => setOverdueModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {overdueFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center justify-between ${
                  overdueFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                <span>{overdueFeedback.message}</span>
                <button onClick={() => setOverdueFeedback(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleScanOverdue} className="space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                This process identifies all pending charges where the due date has elapsed, marks their status as{' '}
                <strong className="text-rose-600">OVERDUE</strong>, and dispatches urgent payment alerts to residents.
              </p>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={overdueForm.applyLateFee}
                    onChange={(e) =>
                      setOverdueForm({ ...overdueForm, applyLateFee: e.target.checked })
                    }
                    className="w-4 h-4 text-sky-600 rounded border-slate-300 focus:ring-sky-500"
                  />
                  <span>Automatically Assess Late Fee Penalty</span>
                </label>

                {overdueForm.applyLateFee && (
                  <div className="pt-2 border-t border-slate-200">
                    <label className="block text-slate-700 font-medium mb-1">
                      Fixed Penalty Amount (Rs.)
                    </label>
                    <input
                      type="number"
                      min="10"
                      value={overdueForm.lateFeeAmount}
                      onChange={(e) =>
                        setOverdueForm({
                          ...overdueForm,
                          lateFeeAmount: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOverdueModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={overdueSubmitting}
                  className="px-5 py-2 bg-amber-600 text-white rounded-xl font-bold hover:bg-amber-700 transition flex items-center shadow-sm disabled:opacity-50"
                >
                  {overdueSubmitting ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <AlertCircle className="w-4 h-4 mr-2" />
                  )}
                  Execute Overdue Scan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Waive / Cancel Charge Modal */}
      {waiveModalCharge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center">
                <Ban className="w-5 h-5 text-rose-600 mr-2" />
                Waive Society Charge
              </h3>
              <button
                onClick={() => setWaiveModalCharge(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs space-y-1">
              <div>
                <strong>Unit:</strong> {waiveModalCharge.flatNumber}
              </div>
              <div>
                <strong>Charge:</strong> {waiveModalCharge.title}
              </div>
              <div>
                <strong>Amount:</strong> Rs. {waiveModalCharge.amount.toLocaleString()}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Management Waiver (Mandatory)
              </label>
              <textarea
                rows={3}
                required
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="e.g. Disputed calculation resolved during committee meeting..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setWaiveModalCharge(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmWaive}
                disabled={waiveSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition shadow-sm disabled:opacity-50 flex items-center"
              >
                {waiveSubmitting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Ban className="w-4 h-4 mr-1.5" />
                )}
                Confirm Charge Waiver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generate Monthly Payroll Modal */}
      {generatePayrollModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-sky-50 text-sky-600">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Generate Monthly Payroll</h3>
                  <p className="text-xs text-slate-500">Attendance-driven salary calculations</p>
                </div>
              </div>
              <button
                onClick={() => setGeneratePayrollModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {generatePayrollFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                  generatePayrollFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {generatePayrollFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                )}
                <span>{generatePayrollFeedback.message}</span>
              </div>
            )}

            <form onSubmit={handleGeneratePayroll} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payroll Month (YYYY-MM)
                </label>
                <input
                  type="month"
                  required
                  value={generatePayrollMonth}
                  onChange={(e) => setGeneratePayrollMonth(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-bold"
                />
              </div>

              <div className="p-3 bg-sky-50 border border-sky-100 rounded-xl text-xs text-sky-900 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <CalendarCheck className="w-3.5 h-3.5 text-sky-600" />
                  Automatic Attendance Integration:
                </p>
                <p className="text-[11px] text-sky-800">
                  The system will calculate effective paid days (<span className="font-bold">Present + Approved Leave + 0.5 * Half Day</span>) across all registered staff technicians and security officers in this tower.
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="forceRecalc"
                  checked={forceRecalculate}
                  onChange={(e) => setForceRecalculate(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500"
                />
                <label htmlFor="forceRecalc" className="text-xs text-slate-700 font-medium cursor-pointer">
                  Recalculate existing draft records if attendance changed
                </label>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setGeneratePayrollModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={generatePayrollSubmitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition shadow-sm disabled:opacity-50 flex items-center"
                >
                  {generatePayrollSubmitting ? (
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4 mr-1.5" />
                  )}
                  Calculate & Draft Payroll
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Disburse Salary Modal */}
      {payoutModalSalary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Disburse Employee Salary</h3>
                  <p className="text-xs text-slate-500">Instant banking disbursement & employee alert</p>
                </div>
              </div>
              <button
                onClick={() => setPayoutModalSalary(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs space-y-1">
              <div>
                <strong>Month:</strong> {payoutModalSalary.month}
              </div>
              <div>
                <strong>Amount to Disburse:</strong>{' '}
                <span className="text-emerald-700 font-extrabold text-sm">
                  Rs. {Number(payoutModalSalary.amount).toLocaleString()}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="BANK_TRANSFER">Direct Bank Transfer / NEFT</option>
                <option value="UPI">UPI Automated Payout</option>
                <option value="CHEQUE">Society Cheque</option>
                <option value="CASH">Cash Voucher</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Disbursement Notes / Transaction Memo (Optional)
              </label>
              <input
                type="text"
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                placeholder="e.g. Approved in monthly society committee review..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setPayoutModalSalary(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmPayout}
                disabled={payoutSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-sm disabled:opacity-50 flex items-center"
              >
                {payoutSubmitting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                )}
                Confirm Payout Disbursement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Salary Modal */}
      {adjustModalSalary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Adjust Salary Calculation</h3>
                <p className="text-xs text-slate-500">
                  {adjustModalSalary.name} ({adjustModalSalary.designation})
                </p>
              </div>
              <button
                onClick={() => setAdjustModalSalary(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-500">Base Salary:</span>
                <p className="font-bold text-slate-900">
                  Rs. {adjustModalSalary.baseMonthlySalary.toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Current Draft:</span>
                <p className="font-bold text-slate-900">
                  Rs. {Number(adjustModalSalary.salary?.amount || 0).toLocaleString()}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Net Adjusted Payable Amount (Rs.)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500 font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bonus Item (Rs.)
                </label>
                <input
                  type="number"
                  min="0"
                  value={adjustBonus}
                  onChange={(e) => setAdjustBonus(Number(e.target.value))}
                  placeholder="0"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deductions (Rs.)
                </label>
                <input
                  type="number"
                  min="0"
                  value={adjustDeductions}
                  onChange={(e) => setAdjustDeductions(Number(e.target.value))}
                  placeholder="0"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason / Note for Adjustment (Mandatory)
              </label>
              <textarea
                rows={2}
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g. Festive performance bonus or penalty deduction..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setAdjustModalSalary(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAdjust}
                disabled={adjustSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition shadow-sm disabled:opacity-50 flex items-center"
              >
                {adjustSubmitting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-1.5" />
                )}
                Save Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Unit / Flat Modal */}
      {addFlatModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-sky-50 text-sky-600">
                  <Home className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Flat / Apartment Unit</h3>
                  <p className="text-xs text-slate-500">{selectedBuilding?.name}</p>
                </div>
              </div>
              <button
                onClick={() => setAddFlatModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateFlat} className="mt-4 space-y-4 text-xs">
              {flatError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-lg border border-red-200">
                  {flatError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Flat / Unit Number
                  </label>
                  <input
                    type="text"
                    required
                    value={flatForm.flatNumber}
                    onChange={(e) => setFlatForm({ ...flatForm, flatNumber: e.target.value })}
                    placeholder="e.g. 101 or A-101"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Floor
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={flatForm.floor}
                    onChange={(e) => setFlatForm({ ...flatForm, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Configuration (BHK)
                  </label>
                  <input
                    type="text"
                    value={flatForm.bhkType}
                    onChange={(e) => setFlatForm({ ...flatForm, bhkType: e.target.value })}
                    placeholder="e.g. 2BHK, 3BHK"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Area (Sq. Ft.)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={flatForm.areaSqFt}
                    onChange={(e) => setFlatForm({ ...flatForm, areaSqFt: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Block / Wing (Optional)
                </label>
                <input
                  type="text"
                  value={flatForm.block}
                  onChange={(e) => setFlatForm({ ...flatForm, block: e.target.value })}
                  placeholder="e.g. North Wing"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddFlatModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={flatSubmitting}
                  className="px-5 py-2 font-bold text-white bg-sky-600 hover:bg-sky-500 rounded-xl transition shadow-sm disabled:opacity-50 flex items-center"
                >
                  {flatSubmitting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                  Save Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
};
