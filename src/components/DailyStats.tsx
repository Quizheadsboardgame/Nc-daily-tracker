import React, { useState } from 'react';
import { Banknote, CreditCard, Receipt, TrendingUp, ArrowLeftRight, Lock, Unlock, KeyRound } from 'lucide-react';
import { DaySummary } from '../types';
import { formatCurrency } from '../db/cloudDatabase';
import { useTotalSalesAuth } from '../utils/auth';
import { PasscodeModal } from './PasscodeModal';

interface DailyStatsProps {
  summary: DaySummary;
  selectedPaymentFilter: string;
  onSelectPaymentFilter: (filter: 'all' | 'cash' | 'card' | 'traded_out' | 'online') => void;
}

export const DailyStats: React.FC<DailyStatsProps> = ({
  summary,
  selectedPaymentFilter,
  onSelectPaymentFilter,
}) => {
  const { isUnlocked, lock } = useTotalSalesAuth();
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState(false);

  const cashPct = summary.totalRevenue > 0 ? (summary.cashRevenue / summary.totalRevenue) * 100 : 0;
  const cardPct = summary.totalRevenue > 0 ? (summary.cardRevenue / summary.totalRevenue) * 100 : 0;
  const tradedOutPct = summary.totalRevenue > 0 ? (summary.tradedOutRevenue / summary.totalRevenue) * 100 : 0;

  return (
    <div className="space-y-4" id="section-daily-stats">
      {/* 5 POS Register Summary Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 w-full max-w-full">
        {/* Total Day Gross Sales Revenue - Protected behind passcode */}
        <div
          id="card-total-sales-gross"
          className="col-span-2 sm:col-span-1 bg-zinc-950 text-white rounded-xl border border-zinc-800 p-3.5 sm:p-4 relative overflow-hidden flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
              Total Sales
            </span>
            {isUnlocked ? (
              <button
                type="button"
                id="btn-lock-total-sales"
                onClick={lock}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-emerald-400 border border-zinc-700 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                title="Lock Total Sales"
              >
                <Unlock className="w-3 h-3 shrink-0" />
                <span>Lock</span>
              </button>
            ) : (
              <button
                type="button"
                id="btn-unlock-total-sales"
                onClick={() => setIsPasscodeModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-amber-400 hover:text-amber-300 border border-zinc-700 transition-colors text-[10px] font-black uppercase tracking-wider cursor-pointer"
                title="Sign in to unlock total sales"
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>Locked</span>
              </button>
            )}
          </div>

          <div className="mt-2">
            {isUnlocked ? (
              <div className="text-xl sm:text-2xl font-black font-mono tracking-tight text-emerald-400 tabular-nums break-words animate-fade-in">
                {formatCurrency(summary.totalRevenue)}
              </div>
            ) : (
              <div
                onClick={() => setIsPasscodeModalOpen(true)}
                className="cursor-pointer group"
                title="Sign in with authorization code to view total sales"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xl sm:text-2xl font-mono tracking-widest text-zinc-500 font-bold select-none group-hover:text-zinc-300 transition-colors">
                    ••••••••
                  </span>
                  <span className="text-[10px] font-black uppercase text-emerald-400 inline-flex items-center gap-1">
                    <KeyRound className="w-3 h-3" /> Unlock
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-zinc-400 font-medium">
              <Receipt className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="tabular-nums">
                <strong className="text-white font-bold">{summary.totalCount}</strong>{' '}
                {summary.totalCount === 1 ? 'sale' : 'sales'} today
              </span>
            </div>
          </div>
        </div>

        {/* Cash Sales Tile (Clickable Filter) */}
        <button
          type="button"
          id="btn-stat-filter-cash"
          onClick={() => onSelectPaymentFilter(selectedPaymentFilter === 'cash' ? 'all' : 'cash')}
          className={`text-left rounded-xl border p-3.5 sm:p-4 transition-all cursor-pointer flex flex-col justify-between ${
            selectedPaymentFilter === 'cash'
              ? 'bg-emerald-950 text-white border-emerald-500 ring-2 ring-emerald-500/40'
              : 'bg-white border-zinc-300 hover:border-emerald-500'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={`text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
                selectedPaymentFilter === 'cash' ? 'text-emerald-300' : 'text-emerald-800'
              }`}
            >
              <Banknote className="w-3.5 h-3.5 shrink-0" /> Cash
            </span>
            <span
              className={`text-[11px] font-black font-mono tabular-nums ${
                selectedPaymentFilter === 'cash' ? 'text-emerald-300' : 'text-zinc-500'
              }`}
            >
              {summary.cashCount} tx
            </span>
          </div>
          <div className="mt-2">
            <div
              className={`text-xl sm:text-2xl font-black font-mono tracking-tight tabular-nums break-words ${
                selectedPaymentFilter === 'cash' ? 'text-white' : 'text-zinc-950'
              }`}
            >
              {isUnlocked ? (
                formatCurrency(summary.cashRevenue)
              ) : (
                <span className="tracking-widest text-zinc-400 select-none">••••••••</span>
              )}
            </div>
            <div
              className={`text-[11px] font-bold mt-1 tabular-nums ${
                selectedPaymentFilter === 'cash' ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            >
              {isUnlocked ? `${cashPct.toFixed(1)}% of till` : '••% of till'}
            </div>
          </div>
        </button>

        {/* Card Sales Tile (Clickable Filter) */}
        <button
          type="button"
          id="btn-stat-filter-card"
          onClick={() => onSelectPaymentFilter(selectedPaymentFilter === 'card' ? 'all' : 'card')}
          className={`text-left rounded-xl border p-3.5 sm:p-4 transition-all cursor-pointer flex flex-col justify-between ${
            selectedPaymentFilter === 'card'
              ? 'bg-blue-950 text-white border-blue-500 ring-2 ring-blue-500/40'
              : 'bg-white border-zinc-300 hover:border-blue-500'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={`text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
                selectedPaymentFilter === 'card' ? 'text-sky-300' : 'text-blue-800'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" /> Card
            </span>
            <span
              className={`text-[11px] font-black font-mono tabular-nums ${
                selectedPaymentFilter === 'card' ? 'text-sky-300' : 'text-zinc-500'
              }`}
            >
              {summary.cardCount} tx
            </span>
          </div>
          <div className="mt-2">
            <div
              className={`text-xl sm:text-2xl font-black font-mono tracking-tight tabular-nums break-words ${
                selectedPaymentFilter === 'card' ? 'text-white' : 'text-zinc-950'
              }`}
            >
              {isUnlocked ? (
                formatCurrency(summary.cardRevenue)
              ) : (
                <span className="tracking-widest text-zinc-400 select-none">••••••••</span>
              )}
            </div>
            <div
              className={`text-[11px] font-bold mt-1 tabular-nums ${
                selectedPaymentFilter === 'card' ? 'text-sky-300' : 'text-blue-700'
              }`}
            >
              {isUnlocked ? `${cardPct.toFixed(1)}% of till` : '••% of till'}
            </div>
          </div>
        </button>

        {/* Trade Out Sales Tile (Clickable Filter) */}
        <button
          type="button"
          id="btn-stat-filter-traded-out"
          onClick={() => onSelectPaymentFilter(selectedPaymentFilter === 'traded_out' ? 'all' : 'traded_out')}
          className={`text-left rounded-xl border p-3.5 sm:p-4 transition-all cursor-pointer flex flex-col justify-between ${
            selectedPaymentFilter === 'traded_out'
              ? 'bg-amber-950 text-white border-amber-500 ring-2 ring-amber-500/40'
              : 'bg-white border-zinc-300 hover:border-amber-500'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={`text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
                selectedPaymentFilter === 'traded_out' ? 'text-amber-300' : 'text-amber-900'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> Trade Out
            </span>
            <span
              className={`text-[11px] font-black font-mono tabular-nums ${
                selectedPaymentFilter === 'traded_out' ? 'text-amber-300' : 'text-zinc-500'
              }`}
            >
              {summary.tradedOutCount} tx
            </span>
          </div>
          <div className="mt-2">
            <div
              className={`text-xl sm:text-2xl font-black font-mono tracking-tight tabular-nums break-words ${
                selectedPaymentFilter === 'traded_out' ? 'text-white' : 'text-zinc-950'
              }`}
            >
              {isUnlocked ? (
                formatCurrency(summary.tradedOutRevenue)
              ) : (
                <span className="tracking-widest text-zinc-400 select-none">••••••••</span>
              )}
            </div>
            <div
              className={`text-[11px] font-bold mt-1 tabular-nums ${
                selectedPaymentFilter === 'traded_out' ? 'text-amber-300' : 'text-amber-700'
              }`}
            >
              {isUnlocked ? `${tradedOutPct.toFixed(1)}% of till` : '••% of till'}
            </div>
          </div>
        </button>

        {/* Average Ticket Tile */}
        <div className="bg-white rounded-xl border border-zinc-300 p-3.5 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-600 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              Avg Ticket
            </span>
          </div>
          <div className="mt-2">
            {isUnlocked ? (
              <>
                <div className="text-xl sm:text-2xl font-black font-mono tracking-tight text-zinc-950 tabular-nums break-words animate-fade-in">
                  {formatCurrency(summary.averageTicket)}
                </div>
                <div className="text-[11px] text-zinc-500 font-semibold mt-1">
                  Per recorded sale
                </div>
              </>
            ) : (
              <div
                onClick={() => setIsPasscodeModalOpen(true)}
                className="cursor-pointer group"
                title="Sign in with authorization code to view"
              >
                <div className="text-xl sm:text-2xl font-mono tracking-widest text-zinc-400 select-none group-hover:text-zinc-600 transition-colors">
                  ••••••••
                </div>
                <div className="flex items-center gap-1 text-[11px] text-zinc-400 mt-1 font-medium group-hover:text-emerald-700 transition-colors">
                  <Lock className="w-3 h-3" />
                  <span>Requires code</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Manager Passcode Modal */}
      <PasscodeModal
        isOpen={isPasscodeModalOpen}
        onClose={() => setIsPasscodeModalOpen(false)}
      />
    </div>
  );
};
