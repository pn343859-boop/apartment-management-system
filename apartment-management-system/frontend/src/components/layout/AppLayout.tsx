import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { AIChatDrawer } from '../ai/AIChatDrawer';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { CommandPalette, SearchItem } from '../search/CommandPalette';
import { LanguageSelector } from './LanguageSelector';
import apiClient from '../../services/api.client';
import { 
  Building2, 
  Home, 
  Users, 
  CreditCard, 
  CalendarCheck, 
  Calendar,
  Package, 
  AlertCircle, 
  LogOut, 
  Bot, 
  Menu, 
  X, 
  Search, 
  ShieldCheck, 
  Wrench, 
  Clock, 
  Banknote, 
  Megaphone, 
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  Check
} from 'lucide-react';

interface AppLayoutProps {
  children: React.ReactNode;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'dashboard';

  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [emergencyNotice, setEmergencyNotice] = useState<any>(null);
  const [buildingName, setBuildingName] = useState<string>('');

  // Fetch building name & active emergency broadcast
  useEffect(() => {
    const fetchBuildingInfo = async () => {
      try {
        if (user?.buildingId) {
          const bldRes = await apiClient.get(`/buildings/${user.buildingId}`);
          if (bldRes.data?.success && bldRes.data?.data) {
            setBuildingName(bldRes.data.data.name);
          }
        }
      } catch (err) {
        // Fallback gracefully
      }
    };

    const fetchEmergencyNotice = async () => {
      try {
        const queryParam = user?.buildingId ? `?buildingId=${user.buildingId}` : '';
        const emRes = await apiClient.get(`/notices/emergency/active${queryParam}`);
        if (emRes.data?.success && emRes.data?.data?.hasActiveEmergency) {
          setEmergencyNotice(emRes.data.data.notice);
        } else {
          setEmergencyNotice(null);
        }
      } catch (err) {
        // Graceful silence
      }
    };

    fetchBuildingInfo();
    fetchEmergencyNotice();
    const interval = setInterval(fetchEmergencyNotice, 45000); // 45s poll for emergency broadcasts

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setIsAiOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearInterval(interval);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [user?.buildingId]);

  // Tab switching handler
  const handleTabClick = (tabId: string) => {
    setSearchParams({ tab: tabId });
    window.dispatchEvent(new CustomEvent('apartai-tab-change', { detail: { tab: tabId } }));
    setMobileMenuOpen(false);
  };

  const handleSearchResultSelect = (tab: string, _item: SearchItem) => {
    handleTabClick(tab);
  };

  // Define role-specific navigation items localized
  const getNavItems = (): NavItem[] => {
    switch (user?.role) {
      case 'ADMIN':
        return [
          { id: 'dashboard', label: t('nav.commandCenter'), icon: Home },
          { id: 'flats', label: t('nav.buildingsUnits'), icon: Building2 },
          { id: 'users', label: t('nav.residentsStaff'), icon: Users },
          { id: 'dues', label: t('nav.maintenanceDues'), icon: CreditCard },
          { id: 'payroll', label: t('nav.staffPayroll'), icon: Banknote },
          { id: 'attendance', label: t('nav.staffAttendance'), icon: CalendarCheck },
          { id: 'complaints', label: t('nav.complaintsHelpdesk'), icon: AlertCircle },
          { id: 'notices', label: t('nav.noticeBoard'), icon: Megaphone },
          { id: 'bookings', label: t('nav.amenityBookings'), icon: Calendar },
          { id: 'gate', label: t('nav.gatekeeperLogs'), icon: Package },
        ];
      case 'RESIDENT':
        return [
          { id: 'dashboard', label: t('nav.myHomeOverview'), icon: Home },
          { id: 'dues', label: t('nav.maintenanceDues'), icon: CreditCard },
          { id: 'deliveries', label: t('nav.packagesAtGate'), icon: Package },
          { id: 'complaints', label: t('nav.myComplaints'), icon: AlertCircle },
          { id: 'notices', label: t('nav.societyNotices'), icon: Megaphone },
          { id: 'amenities', label: t('nav.amenityBookings'), icon: CalendarCheck },
        ];
      case 'STAFF':
        return [
          { id: 'dashboard', label: t('nav.dutyOverview'), icon: Home },
          { id: 'clock', label: t('nav.shiftPunchCard'), icon: Clock },
          { id: 'workorders', label: t('nav.assignedWorkOrders'), icon: Wrench },
          { id: 'attendance', label: t('nav.monthlyAttendance'), icon: CalendarCheck },
          { id: 'announcements', label: t('nav.staffNotices'), icon: Megaphone },
        ];
      case 'SECURITY':
        return [
          { id: 'dashboard', label: t('nav.gatekeeperConsole'), icon: ShieldCheck },
          { id: 'visitors', label: t('nav.activeVisitors'), icon: Users },
          { id: 'deliveries', label: t('nav.courierPackages'), icon: Package },
          { id: 'events', label: t('nav.todaysEvents'), icon: CalendarCheck },
          { id: 'duty', label: t('nav.dutyPunchClock'), icon: Clock },
        ];
      default:
        return [{ id: 'dashboard', label: t('nav.commandCenter'), icon: Home }];
    }
  };

  const navItems = getNavItems();

  const getRoleBadgeClasses = (role?: string) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      case 'RESIDENT':
        return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
      case 'STAFF':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      case 'SECURITY':
        return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';
      default:
        return 'bg-slate-500/20 text-slate-300 border-slate-500/30';
    }
  };

  const userInitials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'U';

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 transition-transform duration-200 ease-in-out md:static md:translate-x-0 flex flex-col shadow-xl`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between h-16 px-6 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-md">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white block leading-tight">
                {t('common.appName')}
              </span>
              <span className="text-[10px] text-sky-400 font-medium tracking-wide">
                {t('common.smartSociety')}
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Active User & Role */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-sm text-sky-400 flex-shrink-0">
              {userInitials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-white truncate">{user?.name || 'User'}</div>
              <div className="flex items-center space-x-1.5 mt-0.5">
                <span
                  className={`px-2 py-0.2 text-[10px] font-bold rounded border uppercase tracking-wider ${getRoleBadgeClasses(
                    user?.role
                  )}`}
                >
                  {user?.role ? t(`roles.${user.role}`) : 'GUEST'}
                </span>
                {buildingName && (
                  <span className="text-[11px] text-slate-400 truncate max-w-[90px]">
                    • {buildingName}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Navigation Items */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleTabClick(item.id)}
                className={`w-full flex items-center px-3 py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  isActive
                    ? 'bg-sky-600 text-white shadow-sm font-bold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mr-3 flex-shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mobile Language Switcher Row */}
        <div className="md:hidden p-3 border-t border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">{t('common.language')}:</span>
            <LanguageSelector variant="compact" />
          </div>
        </div>

        {/* AI Assistant Quick Trigger */}
        <div className="p-3 border-t border-slate-800">
          <button
            onClick={() => setIsAiOpen(true)}
            className="w-full flex items-center justify-center px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 text-white font-semibold hover:opacity-95 shadow-md transition-all text-xs group cursor-pointer"
          >
            <Bot className="w-4 h-4 mr-2 text-sky-200 group-hover:scale-110 transition-transform" />
            <span>{t('ai.title')}</span>
            <Sparkles className="w-3 h-3 ml-1.5 text-amber-300 animate-pulse" />
          </button>
        </div>

        {/* User Profile & Sign Out Footer */}
        <div className="p-3 border-t border-slate-800 flex items-center space-x-2">
          <button
            onClick={() => setIsProfileModalOpen(true)}
            className="flex-1 flex items-center justify-center px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <UserIcon className="w-3.5 h-3.5 mr-2" />
            {t('common.profile')}
          </button>
          <button
            onClick={logout}
            className="flex items-center justify-center px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
            title={t('common.signOut')}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header Command Bar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 z-10 shadow-xs">
          {/* Left: Mobile trigger & Society Badge */}
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden text-slate-600 hover:text-slate-900 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="flex items-center space-x-2">
              <div className="hidden sm:flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
                <Building2 className="w-3.5 h-3.5 text-sky-600" />
                <span className="text-xs font-semibold">
                  {buildingName || 'ApartAI Smart Society'}
                </span>
                {user?.buildingId && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-100 text-sky-700 uppercase">
                    {t('header.societyLive')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center: Command Palette Trigger */}
          <div className="flex-1 max-w-md mx-4">
            <button
              onClick={() => setIsSearchOpen(true)}
              className="w-full flex items-center justify-between px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-sky-300 text-slate-400 hover:text-slate-600 text-xs transition-all shadow-2xs group cursor-pointer"
            >
              <div className="flex items-center space-x-2">
                <Search className="w-4 h-4 text-slate-400 group-hover:text-sky-500 transition-colors" />
                <span className="hidden sm:inline">{t('header.searchPlaceholder')}</span>
                <span className="sm:hidden">{t('header.searchShort')}</span>
              </div>
              <div className="flex items-center space-x-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-500 font-mono shadow-2xs">
                <span>Ctrl K</span>
              </div>
            </button>
          </div>

          {/* Right: Global Language Selector, Notifications, AI Button, User Profile */}
          <div className="flex items-center space-x-2 sm:space-x-2.5">
            {/* Global Language Translator Selector */}
            <LanguageSelector variant="header" />

            {/* Notification Center */}
            <NotificationCenter />

            {/* Quick Ask ApartAI Header Trigger */}
            <button
              onClick={() => setIsAiOpen(true)}
              className="hidden lg:flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-gradient-to-r from-sky-50 to-indigo-50 text-sky-700 border border-sky-200 hover:border-sky-300 hover:shadow-xs transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-600" />
              <span>{t('header.askAI')}</span>
            </button>

            {/* User Profile Pill */}
            <button
              onClick={() => setIsProfileModalOpen(true)}
              className="flex items-center space-x-2 p-1 pl-2 pr-2.5 rounded-full hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-sky-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                {userInitials}
              </div>
              <span className="text-xs font-semibold text-slate-700 hidden sm:inline truncate max-w-[100px]">
                {user?.name || t('header.account')}
              </span>
            </button>
          </div>
        </header>

        {/* Persistent Emergency Broadcast Banner */}
        {emergencyNotice && (
          <div className="bg-gradient-to-r from-rose-600 to-red-700 text-white px-4 py-2.5 shadow-md flex items-center justify-between text-xs animate-in slide-in-from-top duration-200 z-10">
            <div className="flex items-center space-x-2.5 min-w-0">
              <ShieldAlert className="w-4 h-4 flex-shrink-0 animate-bounce text-amber-300" />
              <span className="font-bold uppercase tracking-wider text-[11px] bg-white/20 px-1.5 py-0.5 rounded flex-shrink-0">
                {t('header.emergencyAlert')}
              </span>
              <span className="font-bold truncate">{emergencyNotice.title}:</span>
              <span className="truncate opacity-95 hidden sm:inline">
                {emergencyNotice.content}
              </span>
            </div>
            <button
              onClick={() => handleTabClick('notices')}
              className="ml-3 px-2.5 py-1 rounded bg-white text-rose-800 font-bold hover:bg-rose-50 transition-colors flex-shrink-0 text-[11px] cursor-pointer"
            >
              {t('header.viewNotice')}
            </button>
          </div>
        )}

        {/* Page Content Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50">
          {children}
        </main>
      </div>

      {/* Floating AI Assistant Trigger (Available on ALL Dashboards) */}
      <button
        onClick={() => setIsAiOpen(true)}
        title={`${t('ai.title')} (Ctrl + J)`}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 text-white font-semibold shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 border-2 border-white/20 group cursor-pointer"
      >
        <div className="relative">
          <Bot className="w-5 h-5 text-white" />
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 border-2 border-slate-900 rounded-full animate-ping" />
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 border-2 border-slate-900 rounded-full" />
        </div>
        <span className="text-sm tracking-wide hidden sm:inline font-bold">
          {t('ai.title')}
        </span>
        <span className="flex items-center text-[10px] bg-white/20 text-white px-2 py-0.5 rounded-full font-mono backdrop-blur-xs">
          Ctrl J
        </span>
      </button>

      {/* AI Assistant Chat Drawer */}
      <AIChatDrawer isOpen={isAiOpen} onClose={() => setIsAiOpen(false)} />

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectResult={handleSearchResultSelect}
      />

      {/* User Profile & Preferences Modal */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center">
                  <UserIcon className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm">{t('profile.modalTitle')}</h3>
              </div>
              <button
                onClick={() => setIsProfileModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {/* User Account Info */}
              <div className="flex items-center space-x-4 pb-4 border-b border-slate-100">
                <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 text-white font-bold text-xl flex items-center justify-center shadow-md flex-shrink-0">
                  {userInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-base font-bold text-slate-900 truncate">{user?.name}</h4>
                  <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                  <span
                    className={`mt-1 inline-block px-2.5 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider border ${
                      user?.role === 'ADMIN'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : user?.role === 'RESIDENT'
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : user?.role === 'STAFF'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    {user?.role ? t(`roles.${user.role}`) : 'User'}
                  </span>
                </div>
              </div>

              {/* Language Selection Grid */}
              <div className="pb-4 border-b border-slate-100">
                <LanguageSelector variant="modal" />
              </div>

              {/* Account Details */}
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">{t('common.building')}</span>
                  <span className="font-semibold text-slate-800">
                    {buildingName || 'ApartAI Core Society'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Account ID</span>
                  <span className="font-mono text-slate-700">{user?.id?.slice(0, 13)}...</span>
                </div>
                {user?.flatId && (
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">{t('common.flat')} ID</span>
                    <span className="font-mono text-slate-700">{user.flatId.slice(0, 13)}...</span>
                  </div>
                )}
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-500 font-medium">{t('common.status')}</span>
                  <span className="inline-flex items-center text-emerald-600 font-semibold">
                    <Check className="w-3.5 h-3.5 mr-1" /> Active & Verified
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center space-x-3">
                <button
                  onClick={() => setIsProfileModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  {t('common.close')}
                </button>
                <button
                  onClick={logout}
                  className="flex-1 py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-xs hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  {t('common.signOut')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default AppLayout;
