import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Landmark,
  Lock,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Delete,
  ArrowLeft,
  Download,
  Banknote,
  CreditCard,
  Percent,
  Wallet,
  Calendar,
  FileSpreadsheet,
  Users,
  Info,
  TrendingUp,
} from 'lucide-react';
import { useHmrcAccountsAuth } from '../utils/auth';
import { cloudDb, getLocalDateKey, formatDisplayDate } from '../db/cloudDatabase';
import { SaleRecord } from '../types';

interface HmrcAccountsTabProps {
  currentDateKey: string;
  onNavigateToLedger?: () => void;
}

type PeriodPreset =
  | 'current-tax-year'
  | 'prev-tax-year'
  | 'this-month'
  | 'last-month'
  | 'all-time'
  | 'custom';

function isNewtonsVendor(name: string): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return normalized === 'newtons' || normalized === 'newtons collectables';
}

function getUkTaxYearBounds(referenceDate: Date, offsetYears = 0): { start: string; end: string; label: string } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1; // 1..12
  const day = referenceDate.getDate();
  // UK tax year runs 6 April to 5 April
  const startYearBase = month > 4 || (month === 4 && day >= 6) ? year : year - 1;
  const startYear = startYearBase + offsetYears;
  const endYear = startYear + 1;
  return {
    start: `${startYear}-04-06`,
    end: `${endYear}-04-05`,
    label: `${startYear}/${String(endYear).slice(-2)}`,
  };
}

function getMonthBounds(referenceDate: Date, offsetMonths = 0): { start: string; end: string; label: string } {
  const first = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + offsetMonths, 1);
  const last = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + offsetMonths + 1, 0);
  return {
    start: getLocalDateKey(first),
    end: getLocalDateKey(last),
    label: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
  };
}

function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

function formatGBP(amount: number): string {
  return `£${amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function downloadCsvFile(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface VendorAccountRow {
  vendorName: string;
  isNewtons: boolean;
  color: string;
  cashPence: number;
  cashCount: number;
  cardPence: number;
  cardCount: number;
  totalPence: number;
  totalCount: number;
  keptPence: number; // 100% for Newtons, 10% for others
  payoutPence: number; // 0% for Newtons, 90% for others
}

interface MonthAccountRow {
  monthKey: string;
  label: string;
  cashPence: number;
  cardPence: number;
  totalPence: number;
  count: number;
  newtonsOwnPence: number;
  otherGrossPence: number;
  commissionPence: number;
  payoutPence: number;
  netProfitPence: number;
}

export const HmrcAccountsTab: React.FC<HmrcAccountsTabProps> = ({
  currentDateKey,
  onNavigateToLedger,
}) => {
  const { isUnlocked, unlock, lock } = useHmrcAccountsAuth();

  // Passcode keypad state
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [justUnlocked, setJustUnlocked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reactive sales state
  const [allSales, setAllSales] = useState<SaleRecord[]>(() => cloudDb.getAllSales());

  // Period selector state (default to Current UK Tax Year)
  const nowRef = useMemo(() => new Date(), []);
  const currentTaxYear = useMemo(() => getUkTaxYearBounds(nowRef, 0), [nowRef]);
  const prevTaxYear = useMemo(() => getUkTaxYearBounds(nowRef, -1), [nowRef]);
  const thisMonth = useMemo(() => getMonthBounds(nowRef, 0), [nowRef]);
  const lastMonth = useMemo(() => getMonthBounds(nowRef, -1), [nowRef]);

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('current-tax-year');
  const [customStart, setCustomStart] = useState<string>(currentTaxYear.start);
  const [customEnd, setCustomEnd] = useState<string>(getLocalDateKey());

  useEffect(() => {
    const refresh = () => setAllSales(cloudDb.getAllSales());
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
      setError('Please enter the HMRC Accounts passcode.');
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

  const activeRange = useMemo(() => {
    if (periodPreset === 'current-tax-year') {
      return {
        start: currentTaxYear.start,
        end: currentTaxYear.end,
        label: `UK Tax Year ${currentTaxYear.label} (6 Apr – 5 Apr)`,
        fileSlug: `tax-year-${currentTaxYear.label.replace('/', '-')}`,
      };
    }
    if (periodPreset === 'prev-tax-year') {
      return {
        start: prevTaxYear.start,
        end: prevTaxYear.end,
        label: `UK Tax Year ${prevTaxYear.label} (6 Apr – 5 Apr)`,
        fileSlug: `tax-year-${prevTaxYear.label.replace('/', '-')}`,
      };
    }
    if (periodPreset === 'this-month') {
      return {
        start: thisMonth.start,
        end: thisMonth.end,
        label: thisMonth.label,
        fileSlug: thisMonth.start.slice(0, 7),
      };
    }
    if (periodPreset === 'last-month') {
      return {
        start: lastMonth.start,
        end: lastMonth.end,
        label: lastMonth.label,
        fileSlug: lastMonth.start.slice(0, 7),
      };
    }
    if (periodPreset === 'all-time') {
      return {
        start: '',
        end: '',
        label: 'All Time',
        fileSlug: 'all-time',
      };
    }
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    return {
      start,
      end,
      label: `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`,
      fileSlug: `${start}_to_${end}`,
    };
  }, [periodPreset, currentTaxYear, prevTaxYear, thisMonth, lastMonth, customStart, customEnd]);

  // Core HMRC accounting calculation (Cash & Card ONLY — Trade Out excluded as non-income)
  const report = useMemo(() => {
    const inPeriod = allSales.filter((sale) => {
      if (!sale.dateKey) return false;
      if (activeRange.start && sale.dateKey < activeRange.start) return false;
      if (activeRange.end && sale.dateKey > activeRange.end) return false;
      return true;
    });

    const cashAndCardSales: SaleRecord[] = [];
    let excludedTradeCount = 0;
    let excludedTradePence = 0;
    let excludedOtherCount = 0;
    let excludedOtherPence = 0;

    let cashPence = 0;
    let cashCount = 0;
    let cardPence = 0;
    let cardCount = 0;

    const vendorMap = new Map<string, VendorAccountRow>();
    const monthMap = new Map<string, MonthAccountRow>();

    for (const sale of inPeriod) {
      const pence = Math.round((Number(sale.amount) || 0) * 100);

      if (sale.paymentMethod === 'traded_out') {
        excludedTradeCount += 1;
        excludedTradePence += pence;
        continue;
      }

      if (sale.paymentMethod !== 'cash' && sale.paymentMethod !== 'card') {
        excludedOtherCount += 1;
        excludedOtherPence += pence;
        continue;
      }

      cashAndCardSales.push(sale);

      if (sale.paymentMethod === 'cash') {
        cashPence += pence;
        cashCount += 1;
      } else {
        cardPence += pence;
        cardCount += 1;
      }

      const vendorName = (sale.salesmanName || 'Unknown').trim() || 'Unknown';
      const vendorKey = vendorName.toLowerCase();
      const newtons = isNewtonsVendor(vendorName);

      let vRow = vendorMap.get(vendorKey);
      if (!vRow) {
        vRow = {
          vendorName,
          isNewtons: newtons,
          color: cloudDb.getVendorColor(vendorName),
          cashPence: 0,
          cashCount: 0,
          cardPence: 0,
          cardCount: 0,
          totalPence: 0,
          totalCount: 0,
          keptPence: 0,
          payoutPence: 0,
        };
        vendorMap.set(vendorKey, vRow);
      }

      if (sale.paymentMethod === 'cash') {
        vRow.cashPence += pence;
        vRow.cashCount += 1;
      } else {
        vRow.cardPence += pence;
        vRow.cardCount += 1;
      }
      vRow.totalPence += pence;
      vRow.totalCount += 1;

      // Month bucket
      const monthKey = sale.dateKey.slice(0, 7);
      let mRow = monthMap.get(monthKey);
      if (!mRow) {
        mRow = {
          monthKey,
          label: formatMonthHeading(monthKey),
          cashPence: 0,
          cardPence: 0,
          totalPence: 0,
          count: 0,
          newtonsOwnPence: 0,
          otherGrossPence: 0,
          commissionPence: 0,
          payoutPence: 0,
          netProfitPence: 0,
        };
        monthMap.set(monthKey, mRow);
      }

      if (sale.paymentMethod === 'cash') {
        mRow.cashPence += pence;
      } else {
        mRow.cardPence += pence;
      }
      mRow.totalPence += pence;
      mRow.count += 1;
      if (newtons) {
        mRow.newtonsOwnPence += pence;
      } else {
        mRow.otherGrossPence += pence;
      }
    }

    // Finalize exact penny commission/payout per vendor so commission + payout === total
    let newtonsOwnPence = 0;
    let newtonsOwnCount = 0;
    let newtonsCashPence = 0;
    let newtonsCardPence = 0;
    let otherVendorsGrossPence = 0;
    let otherVendorsCount = 0;
    let totalCommissionPence = 0;
    let totalVendorPayoutPence = 0;

    const vendorRows: VendorAccountRow[] = Array.from(vendorMap.values()).map((row) => {
      if (row.isNewtons) {
        row.keptPence = row.totalPence;
        row.payoutPence = 0;
        newtonsOwnPence += row.totalPence;
        newtonsOwnCount += row.totalCount;
        newtonsCashPence += row.cashPence;
        newtonsCardPence += row.cardPence;
      } else {
        const comm = Math.round(row.totalPence * 0.1);
        const payout = row.totalPence - comm;
        row.keptPence = comm;
        row.payoutPence = payout;
        otherVendorsGrossPence += row.totalPence;
        otherVendorsCount += row.totalCount;
        totalCommissionPence += comm;
        totalVendorPayoutPence += payout;
      }
      return row;
    });

    // Pin Newtons at top, then other vendors by gross sales descending
    vendorRows.sort((a, b) => {
      if (a.isNewtons && !b.isNewtons) return -1;
      if (!a.isNewtons && b.isNewtons) return 1;
      return b.totalPence - a.totalPence;
    });

    // Finalize monthly rows
    const monthRows: MonthAccountRow[] = Array.from(monthMap.values())
      .map((m) => {
        const comm = Math.round(m.otherGrossPence * 0.1);
        const payout = m.otherGrossPence - comm;
        return {
          ...m,
          commissionPence: comm,
          payoutPence: payout,
          netProfitPence: m.newtonsOwnPence + comm,
        };
      })
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));

    const totalTakenPence = cashPence + cardPence;
    const totalTransactions = cashCount + cardCount;
    const netProfitPence = newtonsOwnPence + totalCommissionPence;

    return {
      cashAndCardSales,
      cashPence,
      cashCount,
      cardPence,
      cardCount,
      totalTakenPence,
      totalTransactions,
      newtonsOwnPence,
      newtonsOwnCount,
      newtonsCashPence,
      newtonsCardPence,
      otherVendorsGrossPence,
      otherVendorsCount,
      totalCommissionPence,
      totalVendorPayoutPence,
      netProfitPence,
      excludedTradeCount,
      excludedTradePence,
      excludedOtherCount,
      excludedOtherPence,
      vendorRows,
      monthRows,
    };
  }, [allSales, activeRange]);

  const cashPct =
    report.totalTakenPence > 0
      ? Math.round((report.cashPence / report.totalTakenPence) * 100)
      : 0;
  const cardPct = report.totalTakenPence > 0 ? 100 - cashPct : 0;

  const handleExportSummaryCsv = () => {
    const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const lines: string[] = [];

    lines.push('NEWTONS COLLECTABLES - HMRC ACCOUNTS SUMMARY (CASH & CARD ONLY)');
    lines.push(`Period,${esc(activeRange.label)}`);
    lines.push(`Generated,${esc(new Date().toLocaleString('en-GB'))}`);
    lines.push('');

    lines.push('PAYMENTS TAKEN & NET PROFIT SUMMARY');
    lines.push('Line Item,Transactions,Amount (£)');
    lines.push(`Cash Payments Taken,${report.cashCount},${(report.cashPence / 100).toFixed(2)}`);
    lines.push(`Card Payments Taken,${report.cardCount},${(report.cardPence / 100).toFixed(2)}`);
    lines.push(`Total Gross Payments Taken (Cash + Card),${report.totalTransactions},${(report.totalTakenPence / 100).toFixed(2)}`);
    lines.push(`Newtons Own Sales (100% Kept),${report.newtonsOwnCount},${(report.newtonsOwnPence / 100).toFixed(2)}`);
    lines.push(`Other Vendors Gross Sales (Cash + Card),${report.otherVendorsCount},${(report.otherVendorsGrossPence / 100).toFixed(2)}`);
    lines.push(`Less: 90% Owed/Paid to Other Vendors,,${(-report.totalVendorPayoutPence / 100).toFixed(2)}`);
    lines.push(`Newtons 10% Commission on Other Vendors,,${(report.totalCommissionPence / 100).toFixed(2)}`);
    lines.push(`NET PROFIT / INCOME KEPT (Newtons 100% + 10% Commission),${report.totalTransactions},${(report.netProfitPence / 100).toFixed(2)}`);
    lines.push(`Excluded Non-Income Trade Outs,${report.excludedTradeCount},${(report.excludedTradePence / 100).toFixed(2)}`);
    lines.push('');

    lines.push('VENDOR BREAKDOWN (CASH & CARD)');
    lines.push('Vendor,Keep Rate,Cash (£),Card (£),Total Taken (£),Sales Count,Vendor Payout 90% (£),Newtons Kept (£)');
    for (const v of report.vendorRows) {
      lines.push(
        [
          esc(v.vendorName),
          v.isNewtons ? '100%' : '10%',
          (v.cashPence / 100).toFixed(2),
          (v.cardPence / 100).toFixed(2),
          (v.totalPence / 100).toFixed(2),
          String(v.totalCount),
          (v.payoutPence / 100).toFixed(2),
          (v.keptPence / 100).toFixed(2),
        ].join(',')
      );
    }
    lines.push('');

    lines.push('MONTHLY BREAKDOWN (CASH & CARD)');
    lines.push('Month,Sales Count,Cash (£),Card (£),Total Taken (£),Newtons Own (£),Other Vendors Gross (£),Vendor Payout 90% (£),Commission 10% (£),Net Profit Kept (£)');
    for (const m of report.monthRows) {
      lines.push(
        [
          esc(m.label),
          String(m.count),
          (m.cashPence / 100).toFixed(2),
          (m.cardPence / 100).toFixed(2),
          (m.totalPence / 100).toFixed(2),
          (m.newtonsOwnPence / 100).toFixed(2),
          (m.otherGrossPence / 100).toFixed(2),
          (m.payoutPence / 100).toFixed(2),
          (m.commissionPence / 100).toFixed(2),
          (m.netProfitPence / 100).toFixed(2),
        ].join(',')
      );
    }

    downloadCsvFile(`newtons-hmrc-summary-${activeRange.fileSlug}.csv`, lines.join('\n'));
  };

  const handleExportItemisedCsv = () => {
    const esc = (v: string | undefined) => `"${(v || '').replace(/"/g, '""')}"`;
    const headers = [
      'Date',
      'Time',
      'Vendor',
      'Item Description',
      'Payment Method',
      'Gross Amount (£)',
      'Newtons Keep Rate',
      'Newtons Kept (£)',
      'Vendor Payout 90% (£)',
      'Till User',
      'Notes',
    ];

    const sorted = [...report.cashAndCardSales].sort((a, b) => a.timestamp - b.timestamp);
    const rows = sorted.map((s) => {
      const pence = Math.round((Number(s.amount) || 0) * 100);
      const newtons = isNewtonsVendor(s.salesmanName);
      const keptPence = newtons ? pence : Math.round(pence * 0.1);
      const payoutPence = pence - keptPence;
      return [
        s.dateKey,
        new Date(s.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        esc(s.salesmanName),
        esc(s.itemDescription),
        s.paymentMethod.toUpperCase(),
        (pence / 100).toFixed(2),
        newtons ? '100%' : '10%',
        (keptPence / 100).toFixed(2),
        (payoutPence / 100).toFixed(2),
        esc(s.operatorName),
        esc(s.notes),
      ].join(',');
    });

    downloadCsvFile(
      `newtons-hmrc-transactions-${activeRange.fileSlug}.csv`,
      [headers.join(','), ...rows].join('\n')
    );
  };

  // --- LOCKED PASSCODE VIEW ---
  if (!isUnlocked) {
    return (
      <div
        id="hmrc-accounts-locked-view"
        className="max-w-md mx-auto py-4 sm:py-8 px-1 animate-fade-in"
      >
        <div className="bg-white rounded-3xl border border-zinc-200 shadow-lg overflow-hidden">
          <div className="bg-zinc-950 text-white p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-indigo-400/40 mx-auto flex items-center justify-center shadow-inner mb-3.5">
              {justUnlocked ? (
                <CheckCircle2 className="w-7 h-7 text-emerald-400 animate-bounce" />
              ) : (
                <Landmark className="w-7 h-7 text-indigo-400" />
              )}
            </div>
            <h2 className="text-xl font-black tracking-tight text-white">
              HMRC Accounts Locked
            </h2>
            <p className="text-xs text-zinc-400 mt-1.5 max-w-xs mx-auto leading-relaxed">
              Enter your passcode to view Cash &amp; Card takings, 10% vendor commissions, and net profit reports for HMRC.
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
              className="space-y-4"
            >
              <div className="flex justify-center items-center gap-3 py-1">
                {[0, 1, 2, 3].map((idx) => {
                  const filled = pin.length > idx;
                  return (
                    <div
                      key={idx}
                      className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-black transition-all ${
                        filled
                          ? 'border-indigo-500 bg-indigo-50 text-zinc-900 ring-2 ring-indigo-500/20'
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
                id="input-hmrc-accounts-passcode"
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
                className="w-full text-center tracking-widest text-lg font-bold py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-zinc-900"
                autoComplete="off"
              />

              {error && (
                <div
                  id="hmrc-accounts-passcode-error"
                  className="flex items-center justify-center gap-1.5 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 py-2 px-3 rounded-xl animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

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
                id="btn-unlock-hmrc-accounts"
                className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white font-black text-sm shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-indigo-400" />
                <span>Unlock HMRC Accounts</span>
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

  // --- UNLOCKED HMRC ACCOUNTS REPORT VIEW ---
  return (
    <div id="hmrc-accounts-unlocked-view" className="space-y-6 animate-fade-in">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-zinc-950 text-indigo-400 flex items-center justify-center shadow-xs">
              <Landmark className="w-5 h-5" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-950">
              HMRC Accounts &amp; Net Profit
            </h2>
          </div>
          <p className="text-xs font-medium text-zinc-500 mt-1.5">
            Cash &amp; Card income only (trade-ins/outs excluded) • 100% of Newtons + 10% commission on all other vendors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            id="btn-hmrc-export-summary"
            onClick={handleExportSummaryCsv}
            disabled={report.totalTransactions === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>HMRC Summary CSV</span>
          </button>

          <button
            type="button"
            id="btn-hmrc-export-transactions"
            onClick={handleExportItemisedCsv}
            disabled={report.totalTransactions === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-500" />
            <span>All Cash &amp; Card CSV</span>
          </button>

          <button
            type="button"
            id="btn-lock-hmrc-accounts"
            onClick={lock}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-950 hover:bg-zinc-800 text-indigo-300 border border-zinc-800 shadow-2xs transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-indigo-400" />
            <span>Lock Tab</span>
          </button>

          {onNavigateToLedger && (
            <button
              type="button"
              onClick={onNavigateToLedger}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-zinc-600 hover:text-zinc-950 bg-zinc-100 hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ledger</span>
            </button>
          )}
        </div>
      </div>

      {/* Period Selector Bar */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Calendar className="w-4 h-4 text-zinc-400 mr-1 shrink-0" />
            {(
              [
                { id: 'current-tax-year', label: `Tax Year ${currentTaxYear.label}` },
                { id: 'prev-tax-year', label: `Tax Year ${prevTaxYear.label}` },
                { id: 'this-month', label: 'This Month' },
                { id: 'last-month', label: 'Last Month' },
                { id: 'all-time', label: 'All Time' },
                { id: 'custom', label: 'Custom Dates' },
              ] as { id: PeriodPreset; label: string }[]
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPeriodPreset(preset.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  periodPreset === preset.id
                    ? 'bg-zinc-950 text-white border-zinc-950 shadow-2xs'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {periodPreset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 font-bold text-zinc-600">
                <span>From:</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => e.target.value && setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-zinc-50 font-bold text-zinc-900"
                />
              </label>
              <label className="flex items-center gap-1.5 font-bold text-zinc-600">
                <span>To:</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => e.target.value && setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-zinc-50 font-bold text-zinc-900"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setCustomStart(currentDateKey);
                  setCustomEnd(currentDateKey);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold cursor-pointer"
              >
                Selected Day ({currentDateKey})
              </button>
            </div>
          ) : (
            <div className="text-xs font-bold text-zinc-500">
              Reporting Period: <span className="text-zinc-900">{activeRange.label}</span>
            </div>
          )}
        </div>

        {/* Non-income exclusion notice */}
        {(report.excludedTradeCount > 0 || report.excludedOtherCount > 0) && (
          <div className="flex items-center gap-2 text-xs text-zinc-600 bg-zinc-50 border border-zinc-200/80 rounded-xl px-3 py-2">
            <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>
              Excluded non-income records in this period:{' '}
              <strong className="text-zinc-900">
                {report.excludedTradeCount} Trade Out{report.excludedTradeCount === 1 ? '' : 's'} ({formatGBP(report.excludedTradePence / 100)})
              </strong>
              {report.excludedOtherCount > 0 && (
                <>
                  {' '}and{' '}
                  <strong className="text-zinc-900">
                    {report.excludedOtherCount} legacy online ({formatGBP(report.excludedOtherPence / 100)})
                  </strong>
                </>
              )}
              . Only Cash &amp; Card payments are counted below.
            </span>
          </div>
        )}
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* 1. Total Cash & Card Taken */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              All Payments Taken
            </span>
            <Wallet className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-zinc-950 tabular-nums">
            {formatGBP(report.totalTakenPence / 100)}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-1">
            {report.totalTransactions} Cash &amp; Card sales
          </p>
        </div>

        {/* 2. Cash vs Card Split */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Cash / Card Split
            </span>
            <div className="flex items-center gap-1">
              <Banknote className="w-3.5 h-3.5 text-emerald-600" />
              <CreditCard className="w-3.5 h-3.5 text-sky-600" />
            </div>
          </div>
          <div className="mt-2 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-700">Cash ({report.cashCount})</span>
              <span className="font-black text-zinc-950 tabular-nums">
                {formatGBP(report.cashPence / 100)} <span className="text-zinc-400 font-semibold">({cashPct}%)</span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-sky-700">Card ({report.cardCount})</span>
              <span className="font-black text-zinc-950 tabular-nums">
                {formatGBP(report.cardPence / 100)} <span className="text-zinc-400 font-semibold">({cardPct}%)</span>
              </span>
            </div>
          </div>
          <div className="mt-2.5 h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden flex">
            <div className="bg-emerald-500 h-full" style={{ width: `${cashPct}%` }} />
            <div className="bg-sky-500 h-full" style={{ width: `${cardPct}%` }} />
          </div>
        </div>

        {/* 3. Vendor Payouts (90% of Non-Newtons) */}
        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Paid to Other Vendors (90%)
            </span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-amber-700 tabular-nums">
            -{formatGBP(report.totalVendorPayoutPence / 100)}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-1 tabular-nums">
            From {formatGBP(report.otherVendorsGrossPence / 100)} non-Newtons sales
          </p>
        </div>

        {/* 4. Net Profit / Kept Income */}
        <div className="bg-zinc-950 text-white rounded-2xl border border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Net Profit Kept
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-white tabular-nums">
            {formatGBP(report.netProfitPence / 100)}
          </div>
          <p className="text-[11px] font-semibold text-zinc-400 mt-1 tabular-nums">
            Newtons {formatGBP(report.newtonsOwnPence / 100)} + 10% Comm {formatGBP(report.totalCommissionPence / 100)}
          </p>
        </div>
      </div>

      {/* Profit Reconciliation Waterfall Card */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Percent className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-black text-zinc-950">
              HMRC Income &amp; Commission Reconciliation
            </h3>
          </div>
          <span className="text-[11px] font-bold text-zinc-500">{activeRange.label}</span>
        </div>

        <div className="divide-y divide-zinc-100 text-xs sm:text-sm">
          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div>
              <span className="font-bold text-zinc-900">1. Cash Payments Taken</span>
              <span className="ml-2 text-xs text-zinc-500">({report.cashCount} sales)</span>
            </div>
            <span className="font-bold text-zinc-900 tabular-nums">{formatGBP(report.cashPence / 100)}</span>
          </div>

          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div>
              <span className="font-bold text-zinc-900">2. Card Payments Taken</span>
              <span className="ml-2 text-xs text-zinc-500">({report.cardCount} sales)</span>
            </div>
            <span className="font-bold text-zinc-900 tabular-nums">{formatGBP(report.cardPence / 100)}</span>
          </div>

          <div className="px-5 py-3 flex items-center justify-between gap-4 bg-zinc-50/80">
            <span className="font-black text-zinc-950">Total Gross Payments Taken (Cash + Card)</span>
            <span className="font-black text-zinc-950 tabular-nums">{formatGBP(report.totalTakenPence / 100)}</span>
          </div>

          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div>
              <span className="font-bold text-zinc-800">Newtons Own Sales (100% Kept)</span>
              <span className="ml-2 text-xs text-zinc-500">
                Cash {formatGBP(report.newtonsCashPence / 100)} • Card {formatGBP(report.newtonsCardPence / 100)}
              </span>
            </div>
            <span className="font-extrabold text-emerald-700 tabular-nums">
              {formatGBP(report.newtonsOwnPence / 100)}
            </span>
          </div>

          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div>
              <span className="font-bold text-zinc-800">Other Vendors Gross Sales (Cash + Card)</span>
              <span className="ml-2 text-xs text-zinc-500">({report.otherVendorsCount} sales)</span>
            </div>
            <span className="font-bold text-zinc-700 tabular-nums">
              {formatGBP(report.otherVendorsGrossPence / 100)}
            </span>
          </div>

          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div>
              <span className="font-bold text-amber-800">Less: 90% Owed / Paid Out to Other Vendors</span>
            </div>
            <span className="font-extrabold text-amber-700 tabular-nums">
              -{formatGBP(report.totalVendorPayoutPence / 100)}
            </span>
          </div>

          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div>
              <span className="font-bold text-indigo-800">Newtons 10% Commission Earned on Other Vendors</span>
            </div>
            <span className="font-extrabold text-indigo-700 tabular-nums">
              +{formatGBP(report.totalCommissionPence / 100)}
            </span>
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-4 bg-emerald-50/80 border-t-2 border-emerald-200">
            <div>
              <span className="font-black text-emerald-950 text-sm sm:text-base">
                Net Profit / Income Kept After Vendor Payouts
              </span>
              <div className="text-[11px] font-semibold text-emerald-800/80 mt-0.5">
                Newtons 100% ({formatGBP(report.newtonsOwnPence / 100)}) + Other Vendors 10% ({formatGBP(report.totalCommissionPence / 100)})
              </div>
            </div>
            <span className="font-black text-emerald-800 text-lg sm:text-xl tabular-nums">
              {formatGBP(report.netProfitPence / 100)}
            </span>
          </div>
        </div>
      </div>

      {/* Vendor-by-Vendor Commission & Payout Table */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-zinc-950">
            Vendor Breakdown (Newtons 100% vs Other Vendors 10% / 90%)
          </h3>
          <span className="text-[11px] font-bold text-zinc-500">
            {report.vendorRows.length} active vendor{report.vendorRows.length === 1 ? '' : 's'}
          </span>
        </div>

        {report.vendorRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No Cash or Card sales recorded for {activeRange.label}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">Card</th>
                  <th className="py-3 px-3 text-right">Total Taken</th>
                  <th className="py-3 px-3 text-center">Keep Rate</th>
                  <th className="py-3 px-3 text-right">Vendor Payout (90%)</th>
                  <th className="py-3 px-4 text-right">Newtons Kept</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {report.vendorRows.map((v) => (
                  <tr
                    key={v.vendorName}
                    className={v.isNewtons ? 'bg-indigo-50/40 font-semibold' : 'hover:bg-zinc-50/80'}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: v.color }}
                        />
                        <span className="font-extrabold text-zinc-950">{v.vendorName}</span>
                        <span className="text-[11px] text-zinc-400 font-semibold">({v.totalCount})</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-700 font-semibold">
                      {formatGBP(v.cashPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-700 font-semibold">
                      {formatGBP(v.cardPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-black text-zinc-950">
                      {formatGBP(v.totalPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                          v.isNewtons
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-zinc-100 text-zinc-700 border border-zinc-200'
                        }`}
                      >
                        {v.isNewtons ? '100% Own' : '10% Comm'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold text-amber-700">
                      {v.isNewtons ? '—' : formatGBP(v.payoutPence / 100)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-black text-emerald-700">
                      {formatGBP(v.keptPence / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-950 text-white font-black">
                  <td className="py-3 px-4">TOTAL ({report.totalTransactions} sales)</td>
                  <td className="py-3 px-3 text-right tabular-nums">{formatGBP(report.cashPence / 100)}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{formatGBP(report.cardPence / 100)}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{formatGBP(report.totalTakenPence / 100)}</td>
                  <td className="py-3 px-3 text-center text-zinc-400 text-[10px]">—</td>
                  <td className="py-3 px-3 text-right tabular-nums text-amber-300">
                    {formatGBP(report.totalVendorPayoutPence / 100)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-emerald-400">
                    {formatGBP(report.netProfitPence / 100)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Monthly Breakdown Table */}
      {report.monthRows.length > 0 && (
        <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden">
          <div className="px-5 py-3.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-zinc-950">
              Monthly HMRC Breakdown (Cash &amp; Card)
            </h3>
            <span className="text-[11px] font-bold text-zinc-500">
              {report.monthRows.length} month{report.monthRows.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-3 text-right">Cash</th>
                  <th className="py-3 px-3 text-right">Card</th>
                  <th className="py-3 px-3 text-right">Total Taken</th>
                  <th className="py-3 px-3 text-right">Newtons (100%)</th>
                  <th className="py-3 px-3 text-right">10% Comm</th>
                  <th className="py-3 px-3 text-right">90% Payout</th>
                  <th className="py-3 px-4 text-right">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {report.monthRows.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-zinc-50/80">
                    <td className="py-3 px-4 font-extrabold text-zinc-900">
                      {m.label} <span className="text-[11px] font-semibold text-zinc-400">({m.count})</span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-700 font-semibold">
                      {formatGBP(m.cashPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-700 font-semibold">
                      {formatGBP(m.cardPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold text-zinc-950">
                      {formatGBP(m.totalPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-indigo-700">
                      {formatGBP(m.newtonsOwnPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-indigo-700">
                      {formatGBP(m.commissionPence / 100)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-amber-700">
                      {formatGBP(m.payoutPence / 100)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-black text-emerald-700">
                      {formatGBP(m.netProfitPence / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
