import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  Lock,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Delete,
  ArrowLeft,
  Download,
  Search,
  Trash2,
  PencilLine,
  ArrowRight,
  Calendar,
  Clock,
  UserCheck,
  Filter,
  X,
  TrendingDown,
  TrendingUp,
  FileText,
} from 'lucide-react';
import { useAuditLogAuth } from '../utils/auth';
import { cloudDb, formatDisplayDate, getLocalDateKey } from '../db/cloudDatabase';
import { SaleAuditLogEntry, PaymentMethod } from '../types';
import { VendorDropdown } from './VendorDropdown';

interface SalesAuditTabProps {
  currentDateKey: string;
  knownVendors: string[];
  onNavigateToLedger?: () => void;
}

type ActionFilter = 'all' | 'deleted' | 'edited';
type TimeframeFilter = 'all' | 'today' | '7d' | 'selected';

function formatPaymentLabel(method: PaymentMethod): string {
  if (method === 'cash') return 'Cash';
  if (method === 'card') return 'Card';
  if (method === 'traded_out') return 'Trade Out';
  if (method === 'online') return 'Online';
  return String(method).toUpperCase();
}

function formatSignedCurrency(amount: number): string {
  const abs = Math.abs(amount).toFixed(2);
  if (amount > 0.004) return `+£${abs}`;
  if (amount < -0.004) return `-£${abs}`;
  return '£0.00';
}

function formatAuditTime(timestamp: number): { dateStr: string; timeStr: string } {
  const d = new Date(timestamp);
  return {
    dateStr: d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    timeStr: d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}

export const SalesAuditTab: React.FC<SalesAuditTabProps> = ({
  currentDateKey,
  knownVendors,
  onNavigateToLedger,
}) => {
  const { isUnlocked, unlock, lock } = useAuditLogAuth();

  // Passcode keypad state
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [justUnlocked, setJustUnlocked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Live audit logs subscription
  const [allLogs, setAllLogs] = useState<SaleAuditLogEntry[]>(() => cloudDb.getSaleAuditLogs());

  // Filter states
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [timeframeFilter, setTimeframeFilter] = useState<TimeframeFilter>('all');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    const refresh = () => setAllLogs(cloudDb.getSaleAuditLogs());
    refresh();
    return cloudDb.subscribe(refresh);
  }, []);

  useEffect(() => {
    if (!isUnlocked) {
      setPin('');
      setError('');
      setJustUnlocked(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [isUnlocked]);

  const handleSubmit = (codeToVerify?: string) => {
    const code = codeToVerify !== undefined ? codeToVerify : pin;
    if (!code) {
      setError('Please enter the Audit Log passcode.');
      return;
    }
    const ok = unlock(code);
    if (ok) {
      setJustUnlocked(true);
      setError('');
    } else {
      setError('Incorrect passcode. Please try again.');
      setPin('');
      inputRef.current?.focus();
    }
  };

  const handleKeyPress = (digit: string) => {
    if (pin.length < 6) {
      const nextPin = pin + digit;
      setPin(nextPin);
      setError('');
      if (nextPin.length === 4) {
        handleSubmit(nextPin);
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  const handleClear = () => {
    setPin('');
    setError('');
  };

  const todayKey = getLocalDateKey();

  const filteredLogs = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const q = searchQuery.trim().toLowerCase();

    return allLogs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) {
        return false;
      }

      if (timeframeFilter === 'today' && entry.dateKey !== todayKey) {
        return false;
      }
      if (timeframeFilter === '7d' && entry.timestamp < sevenDaysAgo) {
        return false;
      }
      if (
        timeframeFilter === 'selected' &&
        entry.dateKey !== currentDateKey &&
        entry.saleDateKey !== currentDateKey
      ) {
        return false;
      }

      if (vendorFilter !== 'all') {
        const lowerV = vendorFilter.toLowerCase();
        const matchesBefore = (entry.before.salesmanName || '').toLowerCase() === lowerV;
        const matchesAfter = (entry.after?.salesmanName || '').toLowerCase() === lowerV;
        if (!matchesBefore && !matchesAfter) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          entry.before.salesmanName,
          entry.before.itemDescription,
          entry.before.notes,
          entry.before.operatorName,
          entry.after?.salesmanName,
          entry.after?.itemDescription,
          entry.after?.notes,
          entry.performedBy,
          entry.saleId,
          entry.saleDateKey,
          entry.dateKey,
          ...(entry.changes || []).flatMap((c) => [c.field, c.from, c.to]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [allLogs, actionFilter, timeframeFilter, vendorFilter, searchQuery, todayKey, currentDateKey]);

  const summary = useMemo(() => cloudDb.getSaleAuditSummary(filteredLogs), [filteredLogs]);

  const hasActiveFilters =
    actionFilter !== 'all' ||
    timeframeFilter !== 'all' ||
    vendorFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setActionFilter('all');
    setTimeframeFilter('all');
    setVendorFilter('all');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    const csvContent = cloudDb.exportSaleAuditLogsToCsv(filteredLogs);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `sales-audit-log-${todayKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // --- LOCKED PASSCODE VIEW ---
  if (!isUnlocked) {
    return (
      <div
        id="audit-log-locked-view"
        className="max-w-md mx-auto py-4 sm:py-8 px-1 animate-fade-in"
      >
        <div className="bg-white rounded-3xl border border-zinc-200 shadow-lg overflow-hidden">
          {/* Dark Header */}
          <div className="bg-zinc-950 text-white p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-rose-500/40 mx-auto flex items-center justify-center shadow-inner mb-3.5">
              {justUnlocked ? (
                <CheckCircle2 className="w-7 h-7 text-emerald-400 animate-bounce" />
              ) : (
                <ShieldAlert className="w-7 h-7 text-rose-400" />
              )}
            </div>
            <h2 className="text-xl font-black tracking-tight text-white">
              Sales Audit Log Locked
            </h2>
            <p className="text-xs text-zinc-400 mt-1.5 max-w-xs mx-auto leading-relaxed">
              Enter your passcode to inspect the report of deleted and edited sales across all till devices.
            </p>
          </div>

          {/* PIN Keypad Form */}
          <div className="p-5 sm:p-6 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
              className="space-y-4"
            >
              {/* 4-dot PIN indicator */}
              <div className="flex justify-center items-center gap-3 py-1">
                {[0, 1, 2, 3].map((idx) => {
                  const filled = pin.length > idx;
                  return (
                    <div
                      key={idx}
                      className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-black transition-all ${
                        filled
                          ? 'border-rose-500 bg-rose-50 text-zinc-900 ring-2 ring-rose-500/20'
                          : 'border-zinc-300 bg-zinc-50 text-zinc-400'
                      }`}
                    >
                      {filled ? '•' : ''}
                    </div>
                  );
                })}
              </div>

              <input
                ref={inputRef}
                id="input-audit-log-passcode"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={pin}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '');
                  setPin(val);
                  setError('');
                  if (val.length === 4) {
                    handleSubmit(val);
                  }
                }}
                placeholder="Enter passcode..."
                className="w-full text-center tracking-widest text-lg font-bold py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-rose-500 focus:border-rose-500 text-zinc-900"
                autoComplete="off"
              />

              {error && (
                <div
                  id="audit-log-passcode-error"
                  className="flex items-center justify-center gap-1.5 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 py-2 px-3 rounded-xl animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Touch Keypad */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => handleKeyPress(digit)}
                    className="py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 active:bg-zinc-300 text-zinc-900 font-black text-lg transition-colors cursor-pointer"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleClear}
                  className="py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 active:bg-zinc-300 text-zinc-600 font-bold text-xs transition-colors cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => handleKeyPress('0')}
                  className="py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 active:bg-zinc-300 text-zinc-900 font-black text-lg transition-colors cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 active:bg-zinc-300 text-zinc-600 font-bold flex items-center justify-center transition-colors cursor-pointer"
                  title="Backspace"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>

              <button
                type="submit"
                id="btn-unlock-audit-log"
                className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-rose-400" />
                <span>Unlock Audit Report</span>
              </button>
            </form>

            {onNavigateToLedger && (
              <div className="pt-2 border-t border-zinc-100 text-center">
                <button
                  type="button"
                  onClick={onNavigateToLedger}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sales Ledger</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- UNLOCKED AUDIT LOG REPORT VIEW ---
  return (
    <div id="audit-log-unlocked-view" className="space-y-6 animate-fade-in">
      {/* Top Action Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-zinc-950 text-rose-400 flex items-center justify-center shadow-xs">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-950">
              Deleted &amp; Edited Sales Report
            </h2>
          </div>
          <p className="text-xs font-medium text-zinc-500 mt-1.5">
            Permanent tamper-resistant audit trail capturing every edited field and deleted sale across all devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            id="btn-audit-export-csv"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            id="btn-lock-audit-log"
            onClick={lock}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-950 hover:bg-zinc-800 text-rose-300 border border-zinc-800 shadow-2xs transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-rose-400" />
            <span>Lock Tab</span>
          </button>

          {onNavigateToLedger && (
            <button
              type="button"
              onClick={onNavigateToLedger}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:text-zinc-950 bg-zinc-100 hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Sales Ledger</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Logged Events
            </span>
            <FileText className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-zinc-950 tabular-nums">
            {summary.totalEvents}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-1">
            {summary.todayEventsCount} recorded today
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
              Deleted Sales
            </span>
            <Trash2 className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-rose-700 tabular-nums">
            {summary.deletedCount}
          </div>
          <p className="text-[11px] font-bold text-rose-600/90 mt-1 tabular-nums">
            -£{summary.deletedValueTotal.toFixed(2)} removed
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Edited Sales
            </span>
            <PencilLine className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-amber-700 tabular-nums">
            {summary.editedCount}
          </div>
          <p className="text-[11px] font-bold text-zinc-600 mt-1 tabular-nums">
            Net edit delta: {formatSignedCurrency(summary.editedNetDelta)}
          </p>
        </div>

        <div className="bg-zinc-950 text-white rounded-2xl border border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Net Revenue Impact
            </span>
            {summary.netRevenueImpact < 0 ? (
              <TrendingDown className="w-4 h-4 text-rose-400" />
            ) : (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl sm:text-3xl font-black tabular-nums ${
              summary.netRevenueImpact < -0.004
                ? 'text-rose-400'
                : summary.netRevenueImpact > 0.004
                ? 'text-emerald-400'
                : 'text-white'
            }`}
          >
            {formatSignedCurrency(summary.netRevenueImpact)}
          </div>
          <p className="text-[11px] font-medium text-zinc-400 mt-1">
            Combined deletes &amp; price edits
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Action Filter */}
          <div className="inline-flex bg-zinc-100 p-1 rounded-xl border border-zinc-200 self-start">
            {(
              [
                { id: 'all', label: `All (${allLogs.length})` },
                { id: 'deleted', label: 'Deleted' },
                { id: 'edited', label: 'Edited' },
              ] as { id: ActionFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActionFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  actionFilter === opt.id
                    ? opt.id === 'deleted'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : opt.id === 'edited'
                      ? 'bg-amber-500 text-zinc-950 shadow-2xs'
                      : 'bg-zinc-950 text-white shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Timeframe Filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <Filter className="w-3.5 h-3.5 text-zinc-400 shrink-0 hidden sm:block" />
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: 'selected', label: `Date: ${currentDateKey}` },
              ] as { id: TimeframeFilter; label: string }[]
            ).map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframeFilter(tf.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  timeframeFilter === tf.id
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Vendor & Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 lg:ml-auto flex-1 lg:max-w-lg">
            <div className="w-full sm:w-48 shrink-0">
              <VendorDropdown
                id="audit-filter-vendor"
                value={vendorFilter}
                onChange={setVendorFilter}
                vendors={knownVendors}
                includeAllOption={true}
                allOptionLabel="All Vendors"
              />
            </div>

            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                id="input-audit-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, vendor, till user..."
                className="w-full pl-8 pr-8 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 text-zinc-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-xs">
            <span className="text-zinc-500 font-medium">
              Showing <strong className="text-zinc-900">{filteredLogs.length}</strong> of{' '}
              <strong className="text-zinc-900">{allLogs.length}</strong> audit events
            </span>
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Audit Entries List */}
      {filteredLogs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-10 text-center shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 border border-zinc-200 mx-auto flex items-center justify-center mb-3">
            <ShieldAlert className="w-6 h-6 text-zinc-400" />
          </div>
          <h3 className="text-base font-black text-zinc-900">
            {allLogs.length === 0
              ? 'No Deleted or Edited Sales Yet'
              : 'No Audit Entries Match Your Filters'}
          </h3>
          <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto leading-relaxed">
            {allLogs.length === 0
              ? 'Any future edits or deletions made to sales in the ledger or search tab will automatically be logged here with full before and after details.'
              : 'Try broadening your timeframe, vendor, or search query to inspect other audit events.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3" id="audit-log-entries-list">
          {filteredLogs.map((entry) => {
            const isDeleted = entry.action === 'deleted';
            const { dateStr, timeStr } = formatAuditTime(entry.timestamp);
            const vendorColor = cloudDb.getVendorColor(entry.before.salesmanName);

            return (
              <article
                key={entry.id}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden transition-colors ${
                  isDeleted
                    ? 'border-rose-200/90 hover:border-rose-300'
                    : 'border-amber-200/90 hover:border-amber-300'
                }`}
              >
                {/* Entry Header Bar */}
                <div
                  className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b ${
                    isDeleted
                      ? 'bg-rose-50/70 border-rose-100'
                      : 'bg-amber-50/60 border-amber-100'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider ${
                        isDeleted
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-500 text-zinc-950'
                      }`}
                    >
                      {isDeleted ? (
                        <Trash2 className="w-3 h-3" />
                      ) : (
                        <PencilLine className="w-3 h-3" />
                      )}
                      <span>{isDeleted ? 'Deleted' : 'Edited'}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-xs font-bold text-zinc-800">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{dateStr}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{timeStr}</span>
                    </span>

                    {entry.performedBy && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-zinc-200 text-[11px] font-bold text-zinc-700">
                        <UserCheck className="w-3 h-3 text-sky-600" />
                        <span>By: {entry.performedBy}</span>
                      </span>
                    )}

                    <span className="text-[11px] font-semibold text-zinc-500">
                      Sale Date: <strong className="text-zinc-700">{formatDisplayDate(entry.saleDateKey)}</strong>
                    </span>
                  </div>

                  {/* Signed Financial Delta */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-black tabular-nums border ${
                        entry.amountDelta < -0.004
                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                          : entry.amountDelta > 0.004
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      }`}
                    >
                      {formatSignedCurrency(entry.amountDelta)}
                    </span>
                  </div>
                </div>

                {/* Entry Body */}
                <div className="p-4">
                  {isDeleted ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="bg-zinc-50 rounded-xl p-3 border border-zinc-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Vendor
                        </div>
                        <div className="mt-1 flex items-center gap-2 font-extrabold text-zinc-900">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: vendorColor }}
                          />
                          <span className="truncate">{entry.before.salesmanName}</span>
                        </div>
                      </div>

                      <div className="bg-zinc-50 rounded-xl p-3 border border-zinc-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Item Removed
                        </div>
                        <div className="mt-1 font-bold text-zinc-900 line-through decoration-rose-400">
                          {entry.before.itemDescription || '—'}
                        </div>
                      </div>

                      <div className="bg-rose-50/60 rounded-xl p-3 border border-rose-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-rose-500">
                          Deleted Value &amp; Channel
                        </div>
                        <div className="mt-1 font-black text-rose-800 tabular-nums">
                          £{entry.before.amount.toFixed(2)}{' '}
                          <span className="font-bold text-rose-600">
                            • {formatPaymentLabel(entry.before.paymentMethod)}
                          </span>
                        </div>
                      </div>

                      <div className="bg-zinc-50 rounded-xl p-3 border border-zinc-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Original Details
                        </div>
                        <div className="mt-1 font-semibold text-zinc-700 space-y-0.5">
                          {entry.before.operatorName ? (
                            <div>Rang by: {entry.before.operatorName}</div>
                          ) : (
                            <div className="text-zinc-400">Operator not recorded</div>
                          )}
                          {entry.before.notes && (
                            <div className="text-zinc-500 truncate" title={entry.before.notes}>
                              Note: {entry.before.notes}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Context line for edited sale */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-zinc-900">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: vendorColor }}
                          />
                          <span>{entry.after?.salesmanName || entry.before.salesmanName}</span>
                        </span>
                        <span className="font-semibold text-zinc-800">
                          {entry.after?.itemDescription || entry.before.itemDescription}
                        </span>
                        <span className="font-bold text-zinc-900 tabular-nums">
                          £{(entry.after?.amount ?? entry.before.amount).toFixed(2)} (
                          {formatPaymentLabel(entry.after?.paymentMethod || entry.before.paymentMethod)})
                        </span>
                        {entry.before.operatorName && (
                          <span className="text-zinc-500">
                            Originally rang by <strong className="text-zinc-700">{entry.before.operatorName}</strong>
                          </span>
                        )}
                      </div>

                      {/* Field-by-field Before -> After Diffs */}
                      {entry.changes && entry.changes.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {entry.changes.map((chg, idx) => (
                            <div
                              key={`${entry.id}-chg-${idx}`}
                              className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200/80 text-xs"
                            >
                              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 min-w-[68px]">
                                {chg.field}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200/80 line-through font-semibold break-all">
                                {chg.from || '—'}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold break-all">
                                {chg.to || '—'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
