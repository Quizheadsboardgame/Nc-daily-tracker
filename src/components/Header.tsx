import React, { useState, useRef, useEffect } from 'react';
import { Calendar, Download, Database, PlusCircle, Users, Cloud, ArrowLeftRight, FileSpreadsheet, Building2, RefreshCw, Lock, Volume2, VolumeX, Search, Trophy, Vault, Ticket, Gift, ChevronDown, Check, BookmarkCheck, Flame, UserCheck, ShieldAlert, Landmark, ClipboardList, Award } from 'lucide-react';
import { getLocalDateKey, cloudDb } from '../db/cloudDatabase';
import { useTotalSalesAuth, useCashDrawerAuth, useAuditLogAuth, useHmrcAccountsAuth } from '../utils/auth';
import { PasscodeModal } from './PasscodeModal';
import { useCheckoutSound, useAudioUnlockStatus, testMarioSound, testFanfareSound } from '../utils/sound';
import { PWAInstallButton } from './PWAInstallButton';

export type AppTab = 'ledger' | 'trades' | 'holds' | 'want-list' | 'ace-grading' | 'cash-drawer' | 'hmrc-accounts' | 'audit-log' | 'store-credit' | 'gift-cards' | 'search' | 'leaderboard' | 'heatmap' | 'vendor-check' | 'manage-vendors';

interface HeaderProps {
  currentDateKey: string;
  onDateChange: (dateKey: string) => void;
  availableDates: string[];
  totalSalesCount: number;
  onExportCsv: () => void;
  onOpenNewSale: () => void;
  activeTab?: AppTab;
  onTabChange?: (tab: AppTab) => void;
  onOpenManageVendors?: () => void;
  onOpenManageSalesmen?: () => void;
  operatorName?: string;
  onOpenOperatorModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentDateKey,
  onDateChange,
  availableDates: _availableDates,
  totalSalesCount,
  onExportCsv,
  onOpenNewSale,
  activeTab = 'ledger',
  onTabChange,
  operatorName,
  onOpenOperatorModal,
}) => {
  const { isUnlocked, lock } = useTotalSalesAuth();
  const { isUnlocked: isCashDrawerUnlocked } = useCashDrawerAuth();
  const { isUnlocked: isAuditLogUnlocked } = useAuditLogAuth();
  const { isUnlocked: isHmrcAccountsUnlocked } = useHmrcAccountsAuth();
  const { soundEnabled, toggle: toggleSound } = useCheckoutSound();
  const { isUnlocked: isAudioActive, unlock: unlockAudio } = useAudioUnlockStatus();
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState(false);

  // Dropdown state for tabs
  const [isTabMenuOpen, setIsTabMenuOpen] = useState(false);
  const tabMenuRef = useRef<HTMLDivElement>(null);

  // Reactive badge counts from cloudDb
  const [, setSyncTick] = useState(0);
  useEffect(() => {
    return cloudDb.subscribe(() => setSyncTick((t) => t + 1));
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (tabMenuRef.current && !tabMenuRef.current.contains(e.target as Node)) {
        setIsTabMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTabMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const todayKey = getLocalDateKey();
  const isToday = currentDateKey === todayKey;
  const [isHeaderSyncing, setIsHeaderSyncing] = useState(false);
  const [syncLabel, setSyncLabel] = useState<string | null>(null);

  const handleHeaderSync = async () => {
    if (isHeaderSyncing) return;
    setIsHeaderSyncing(true);
    try {
      const res = await cloudDb.syncNow();
      setSyncLabel(`Synced (${res.sales} sales)!`);
      setTimeout(() => setSyncLabel(null), 3000);
    } catch {
      setSyncLabel('Sync failed');
      setTimeout(() => setSyncLabel(null), 3000);
    } finally {
      setIsHeaderSyncing(false);
    }
  };

  const dayTradesCount = cloudDb.getTradesForDay(currentDateKey).length;
  const activeHoldsCount = cloudDb.getHoldsOverview().activeCount;
  const activeCreditCustomers = cloudDb.getStoreCreditOverview().activeCustomersCount;
  const activeGiftCardsCount = cloudDb.getGiftCardsOverview().activeCardsCount;
  const activeWantListCount = cloudDb.getWantListOverview().activeCount;
  const activeAceGradingCount =
    cloudDb.getAceGradingOverview().totalSubmissions -
    cloudDb.getAceGradingOverview().collectedCount;
  const auditLogsCount = cloudDb.getSaleAuditLogs().length;

  const tabItems: {
    id: AppTab;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
    badgeClass?: string;
    locked?: boolean;
  }[] = [
    {
      id: 'ledger',
      label: 'Sales Ledger',
      icon: <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
    {
      id: 'trades',
      label: 'Trade In',
      icon: <ArrowLeftRight className="w-4 h-4 text-amber-400 shrink-0" />,
      badge: dayTradesCount > 0 ? dayTradesCount : undefined,
      badgeClass: 'bg-amber-400/20 text-amber-300 border border-amber-500/40',
    },
    {
      id: 'holds',
      label: 'Holds & Layaway',
      icon: <BookmarkCheck className="w-4 h-4 text-sky-400 shrink-0" />,
      badge: activeHoldsCount > 0 ? activeHoldsCount : undefined,
      badgeClass: 'bg-sky-400/20 text-sky-300 border border-sky-500/40',
    },
    {
      id: 'want-list',
      label: 'Pre-Orders & Wants',
      icon: <ClipboardList className="w-4 h-4 text-cyan-400 shrink-0" />,
      badge: activeWantListCount > 0 ? activeWantListCount : undefined,
      badgeClass: 'bg-cyan-400/20 text-cyan-300 border border-cyan-500/40',
    },
    {
      id: 'ace-grading',
      label: 'ACE Grading',
      icon: <Award className="w-4 h-4 text-violet-400 shrink-0" />,
      badge: activeAceGradingCount > 0 ? activeAceGradingCount : undefined,
      badgeClass: 'bg-violet-400/20 text-violet-300 border border-violet-500/40',
    },
    {
      id: 'cash-drawer',
      label: 'Cash Drawer',
      icon: <Vault className="w-4 h-4 text-emerald-400 shrink-0" />,
      locked: !isCashDrawerUnlocked,
    },
    {
      id: 'hmrc-accounts',
      label: 'HMRC Accounts',
      icon: <Landmark className="w-4 h-4 text-indigo-400 shrink-0" />,
      badge: '10%',
      badgeClass: 'bg-indigo-400/20 text-indigo-300 border border-indigo-500/40',
      locked: !isHmrcAccountsUnlocked,
    },
    {
      id: 'audit-log',
      label: 'Audit Log',
      icon: <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />,
      badge: auditLogsCount > 0 ? auditLogsCount : undefined,
      badgeClass: 'bg-rose-400/20 text-rose-300 border border-rose-500/40',
      locked: !isAuditLogUnlocked,
    },
    {
      id: 'store-credit',
      label: 'Store Credit',
      icon: <Ticket className="w-4 h-4 text-purple-400 shrink-0" />,
      badge: activeCreditCustomers > 0 ? activeCreditCustomers : undefined,
      badgeClass: 'bg-purple-400/20 text-purple-300 border border-purple-500/40',
    },
    {
      id: 'gift-cards',
      label: 'Gift Cards',
      icon: <Gift className="w-4 h-4 text-rose-400 shrink-0" />,
      badge: activeGiftCardsCount > 0 ? activeGiftCardsCount : undefined,
      badgeClass: 'bg-rose-400/20 text-rose-300 border border-rose-500/40',
    },
    {
      id: 'search',
      label: 'Search Sales',
      icon: <Search className="w-4 h-4 text-sky-400 shrink-0" />,
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard',
      icon: <Trophy className="w-4 h-4 text-amber-400 shrink-0" />,
    },
    {
      id: 'heatmap',
      label: 'Peak Hours',
      icon: <Flame className="w-4 h-4 text-orange-400 shrink-0" />,
      badge: 'Owner',
      badgeClass: 'bg-orange-400/20 text-orange-300 border border-orange-500/40',
    },
    {
      id: 'vendor-check',
      label: 'Vendor Portal',
      icon: <Building2 className="w-4 h-4 text-amber-400 shrink-0" />,
      badge: 'Weekly',
      badgeClass: 'bg-amber-400/15 text-amber-300 border border-amber-500/30',
    },
    {
      id: 'manage-vendors',
      label: 'Manage Vendors',
      icon: <Users className="w-4 h-4 text-emerald-400 shrink-0" />,
      badge: 'Colors',
      badgeClass: 'bg-emerald-400/15 text-emerald-300 border border-emerald-500/30',
    },
  ];

  const currentTabItem = tabItems.find((t) => t.id === activeTab) || tabItems[0];

  return (
    <header className="bg-zinc-950 text-white border-b border-zinc-850 sticky top-0 z-30 shadow-sm" id="app-header">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-4 lg:px-6 py-1.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1.5 lg:gap-2">
          {/* Top Row on Mobile / Left Cluster on Desktop: Brand + Menu + Primary Sale CTA (mobile) */}
          <div className="flex items-center justify-between lg:justify-start gap-2 min-w-0">
            {/* Brand & Sync */}
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-zinc-800 to-zinc-900 border border-zinc-700/80 text-white flex items-center justify-center shrink-0">
                <Database className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <h1 className="text-sm font-extrabold text-white tracking-tight truncate">
                Daily Sales
              </h1>
              <button
                type="button"
                id="btn-header-cloud-sync"
                onClick={handleHeaderSync}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/80 hover:bg-emerald-900/90 text-emerald-300 border border-emerald-500/40 cursor-pointer transition-all whitespace-nowrap shrink-0"
                title="Synchronized in real-time across all devices via Cloud Firestore. Click to force instant sync."
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isHeaderSyncing ? 'bg-amber-400 animate-spin' : 'bg-emerald-400 animate-pulse'}`} />
                {isHeaderSyncing ? (
                  <RefreshCw className="w-2.5 h-2.5 text-emerald-400 animate-spin" />
                ) : (
                  <Cloud className="w-2.5 h-2.5 text-emerald-400" />
                )}
                <span className={syncLabel ? 'inline' : 'hidden xl:inline'}>
                  {syncLabel || (isHeaderSyncing ? 'Syncing...' : 'Synced')}
                </span>
              </button>
            </div>

            {/* Section Tabs Dropdown Menu */}
            {onTabChange && (
              <div className="relative flex-1 sm:flex-none lg:ml-1" ref={tabMenuRef}>
                <button
                  type="button"
                  id="btn-tabs-dropdown"
                  aria-haspopup="listbox"
                  aria-expanded={isTabMenuOpen}
                  onClick={() => setIsTabMenuOpen((prev) => !prev)}
                  className="w-full sm:w-48 lg:w-44 xl:w-52 h-8 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-700 hover:border-zinc-500 text-xs font-bold text-white flex items-center justify-between gap-1.5 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {currentTabItem.icon}
                    <span className="truncate font-extrabold text-xs">{currentTabItem.label}</span>
                    {currentTabItem.locked && (
                      <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                    )}
                    {currentTabItem.badge !== undefined && (
                      <span
                        className={`text-[10px] px-1 py-0 rounded font-extrabold shrink-0 ${
                          currentTabItem.badgeClass || 'bg-zinc-800 text-zinc-200'
                        }`}
                      >
                        {currentTabItem.badge}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
                      isTabMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isTabMenuOpen && (
                  <div
                    id="menu-tabs-dropdown"
                    role="listbox"
                    aria-label="Select section"
                    className="absolute right-0 lg:left-0 lg:right-auto w-64 sm:w-72 top-full mt-1.5 z-50 bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl p-1.5 space-y-0.5 max-h-[75vh] overflow-y-auto animate-scale-up"
                  >
                    {tabItems.map((tab) => {
                      const isSelected = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          id={`nav-tab-${tab.id}`}
                          onClick={() => {
                            onTabChange(tab.id);
                            setIsTabMenuOpen(false);
                          }}
                          className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-white text-zinc-950 font-black shadow-xs'
                              : 'text-zinc-200 hover:text-white hover:bg-zinc-800/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={isSelected ? 'brightness-90' : ''}>{tab.icon}</span>
                            <span className="truncate">{tab.label}</span>
                            {tab.locked && (
                              <Lock
                                className={`w-3 h-3 shrink-0 ${
                                  isSelected ? 'text-amber-600' : 'text-amber-400'
                                }`}
                              />
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {tab.badge !== undefined && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-md font-extrabold ${
                                  isSelected
                                    ? 'bg-zinc-900 text-white'
                                    : tab.badgeClass || 'bg-zinc-800 text-zinc-300'
                                }`}
                              >
                                {tab.badge}
                              </span>
                            )}
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Mobile-only compact Sale CTA right on top row */}
            <button
              type="button"
              onClick={onOpenNewSale}
              className="lg:hidden inline-flex items-center justify-center gap-1 px-2.5 h-8 text-[11px] font-black text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Jump to Record Sale"
            >
              <PlusCircle className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
              <span>Sale</span>
            </button>
          </div>

          {/* Second Row on Mobile / Right Cluster on Desktop: Date + Compact Actions */}
          <div className="flex items-center justify-between lg:justify-end gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Compact Date Selector */}
            <div className="flex items-center bg-zinc-900 rounded-lg p-0.5 border border-zinc-800 shrink-0">
              <button
                type="button"
                id="btn-select-today"
                onClick={() => onDateChange(todayKey)}
                className={`px-2 h-7 text-[11px] font-bold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isToday
                    ? 'bg-white text-zinc-950 font-black'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                }`}
              >
                Today
              </button>

              <div className="flex items-center gap-1 px-1.5 border-l border-zinc-800 ml-0.5">
                <Calendar className="w-3 h-3 text-zinc-400 shrink-0 hidden sm:block" />
                <input
                  type="date"
                  id="date-picker-input"
                  value={currentDateKey}
                  onChange={(e) => {
                    if (e.target.value) onDateChange(e.target.value);
                  }}
                  className="text-[11px] font-bold text-white bg-transparent border-none focus:outline-none cursor-pointer [color-scheme:dark] w-auto sm:w-[108px]"
                />
              </div>
            </div>

            {/* Compact Action Buttons */}
            <div className="flex items-center gap-1 shrink-0">
              {!isAudioActive && soundEnabled && (
                <button
                  type="button"
                  id="btn-activate-audio-header"
                  onClick={unlockAudio}
                  className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-black rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/50 hover:bg-amber-500/30 transition animate-pulse cursor-pointer whitespace-nowrap"
                  title="Browser requires 1 tap to allow sound on this device. Click to activate!"
                >
                  <Volume2 className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>Enable Sound</span>
                </button>
              )}

              {/* Sound On / Off Toggle */}
              <button
                type="button"
                id="btn-header-sound-toggle"
                onClick={toggleSound}
                className={`inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap ${
                  soundEnabled
                    ? 'bg-zinc-900 border-emerald-500/50 text-emerald-300 hover:bg-zinc-800'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
                title={soundEnabled ? 'Checkout sound is ON (click to mute)' : 'Checkout sound is OFF (click to turn on)'}
                aria-label="Toggle checkout chime sound"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                )}
                <span className="hidden xl:inline">{soundEnabled ? 'ON' : 'OFF'}</span>
              </button>

              {/* Compact Test Sound Buttons */}
              {soundEnabled && isAudioActive && (
                <>
                  <button
                    type="button"
                    id="btn-test-sound-header"
                    onClick={testMarioSound}
                    className="inline-flex items-center justify-center px-2 h-8 text-xs font-bold rounded-lg border border-zinc-800 bg-zinc-900/90 text-zinc-300 hover:text-white hover:bg-zinc-800 transition cursor-pointer whitespace-nowrap"
                    title="Test Mario Coin sound effect on this device"
                  >
                    🪙
                  </button>
                  <button
                    type="button"
                    id="btn-test-fanfare-header"
                    onClick={testFanfareSound}
                    className="inline-flex items-center justify-center px-2 h-8 text-xs font-bold rounded-lg border border-amber-500/40 bg-amber-950/50 text-amber-300 hover:text-amber-200 hover:bg-amber-900/60 transition cursor-pointer whitespace-nowrap"
                    title="Test escalating £100+ / £250+ / £500+ / £1,000+ Nuclear / £1,500+ Cash Tsunami celebrations"
                  >
                    🎉
                  </button>
                </>
              )}

              {onOpenOperatorModal && (
                <button
                  type="button"
                  id="btn-header-operator-switch"
                  onClick={onOpenOperatorModal}
                  className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-bold text-sky-200 bg-zinc-900 border border-sky-500/40 hover:border-sky-400 rounded-lg hover:bg-zinc-800 transition-all cursor-pointer whitespace-nowrap"
                  title="Switch counter operator on this device (who rang up the sale)"
                >
                  <UserCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="max-w-[72px] truncate">{operatorName || 'Till'}</span>
                </button>
              )}

              {isUnlocked && (
                <button
                  type="button"
                  id="btn-header-lock-sales"
                  onClick={lock}
                  className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-bold text-amber-300 bg-zinc-900 border border-zinc-800 hover:border-amber-500/60 rounded-lg hover:bg-zinc-800 transition-all cursor-pointer whitespace-nowrap"
                  title="Lock screen and return to clerk register terminal"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              )}

              <PWAInstallButton compact />

              <button
                type="button"
                id="btn-export-csv"
                onClick={onExportCsv}
                disabled={totalSalesCount === 0}
                className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-bold text-zinc-200 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
                title="Download day sales as CSV"
              >
                <Download className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="hidden xl:inline">CSV</span>
              </button>

              <button
                type="button"
                id="btn-header-new-sale"
                onClick={onOpenNewSale}
                className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3 h-8 text-xs font-black text-zinc-950 bg-emerald-400 hover:bg-emerald-300 active:scale-98 rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
                <span>Record Sale</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Header Passcode Modal */}
      <PasscodeModal
        isOpen={isPasscodeModalOpen}
        onClose={() => setIsPasscodeModalOpen(false)}
      />
    </header>
  );
};
