import React, { useState, useEffect } from 'react';
import { Delete, RotateCcw, Banknote } from 'lucide-react';
import { formatCurrency } from '../db/cloudDatabase';

interface PosKeypadProps {
  value: string;
  onChange: (nextValue: string) => void;
  theme?: 'light' | 'dark';
  disabled?: boolean;
}

const QUICK_ADD_NOTES = [1, 2, 5, 10, 20] as const;
const KEYPAD_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'BACK'] as const;

export const PosKeypad: React.FC<PosKeypadProps> = ({
  value,
  onChange,
  theme = 'light',
  disabled = false,
}) => {
  const isDark = theme === 'dark';

  const handleDigit = (key: string) => {
    if (disabled) return;

    if (key === 'BACK') {
      onChange(value.slice(0, -1));
      return;
    }

    if (key === '.') {
      if (value.includes('.')) return;
      onChange(value === '' ? '0.' : `${value}.`);
      return;
    }

    // Cap at 2 decimal places
    const dotIndex = value.indexOf('.');
    if (dotIndex !== -1 && value.length - dotIndex > 2) {
      return;
    }

    // Cap total digits to avoid accidental runaway numbers
    if (value.replace('.', '').length >= 7) {
      return;
    }

    if (value === '0') {
      onChange(key === '0' ? '0' : key);
      return;
    }

    onChange(`${value}${key}`);
  };

  const handleQuickAdd = (addAmount: number) => {
    if (disabled) return;
    const current = parseFloat(value) || 0;
    const next = Math.round((current + addAmount) * 100) / 100;
    onChange(Number.isInteger(next) ? String(next) : next.toFixed(2));
  };

  const handleClear = () => {
    if (disabled) return;
    onChange('');
  };

  return (
    <div className="space-y-2 select-none" aria-label="POS numeric keypad">
      {/* Quick Denomination Add Strip */}
      <div className="grid grid-cols-6 gap-1.5">
        {QUICK_ADD_NOTES.map((note) => (
          <button
            key={note}
            type="button"
            disabled={disabled}
            onClick={() => handleQuickAdd(note)}
            className={`min-h-[38px] rounded-xl font-black text-xs tabular-nums transition-all active:scale-95 cursor-pointer border whitespace-nowrap ${
              isDark
                ? 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700/90 text-emerald-300'
                : 'bg-white hover:bg-emerald-50 border-zinc-300 hover:border-emerald-400 text-zinc-900'
            } disabled:opacity-40`}
          >
            +£{note}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || !value}
          onClick={handleClear}
          title="Clear amount"
          className={`min-h-[38px] rounded-xl font-black text-xs transition-all active:scale-95 cursor-pointer border flex items-center justify-center gap-1 whitespace-nowrap ${
            isDark
              ? 'bg-rose-950/60 hover:bg-rose-900/70 border-rose-500/40 text-rose-300 disabled:opacity-35'
              : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700 disabled:opacity-40'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">CLR</span>
        </button>
      </div>

      {/* 3x4 Hardware POS Key Grid */}
      <div className="grid grid-cols-3 gap-1.5">
        {KEYPAD_KEYS.map((key) => {
          const isBack = key === 'BACK';
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => handleDigit(key)}
              aria-label={isBack ? 'Backspace' : key === '.' ? 'Decimal point' : `Digit ${key}`}
              className={`min-h-[46px] sm:min-h-[50px] rounded-xl font-black text-lg tabular-nums transition-all active:scale-95 cursor-pointer border flex items-center justify-center touch-manipulation ${
                isBack
                  ? isDark
                    ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-amber-300'
                    : 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                  : isDark
                  ? 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700/80 text-white shadow-xs'
                  : 'bg-white hover:bg-zinc-100 border-zinc-300 text-zinc-950 shadow-2xs'
              } disabled:opacity-40`}
            >
              {isBack ? <Delete className="w-5 h-5" /> : key}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface PosCashTenderBarProps {
  totalDue: number;
}

const TENDER_NOTES = [5, 10, 20, 50] as const;

export const PosCashTenderBar: React.FC<PosCashTenderBarProps> = ({ totalDue }) => {
  const [tenderedInput, setTenderedInput] = useState('');

  useEffect(() => {
    if (totalDue <= 0) {
      setTenderedInput('');
    }
  }, [totalDue]);

  if (totalDue <= 0) return null;

  const tendered = parseFloat(tenderedInput) || 0;
  const hasTendered = tenderedInput.trim() !== '' && tendered > 0;
  const changeDue = Math.round((tendered - totalDue) * 100) / 100;

  return (
    <div className="rounded-xl bg-zinc-900/90 border border-emerald-500/35 p-2.5 space-y-2 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
          <Banknote className="w-3.5 h-3.5 shrink-0" />
          <span>Cash Tendered</span>
        </span>
        {hasTendered && (
          <button
            type="button"
            onClick={() => setTenderedInput('')}
            className="text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => setTenderedInput(totalDue.toFixed(2))}
          className={`min-h-[34px] rounded-lg text-[11px] font-black border transition-all cursor-pointer whitespace-nowrap ${
            hasTendered && Math.abs(changeDue) < 0.005
              ? 'bg-emerald-400 text-zinc-950 border-emerald-200'
              : 'bg-zinc-950 hover:bg-zinc-800 text-emerald-300 border-zinc-700'
          }`}
        >
          Exact
        </button>
        {TENDER_NOTES.map((note) => {
          const isActive = hasTendered && Math.abs(tendered - note) < 0.005;
          return (
            <button
              key={note}
              type="button"
              onClick={() => setTenderedInput(note.toFixed(2))}
              className={`min-h-[34px] rounded-lg text-[11px] font-black tabular-nums border transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-400 text-zinc-950 border-emerald-200'
                  : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-100 border-zinc-700'
              }`}
            >
              £{note}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative w-28 shrink-0">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400 pointer-events-none">
            £
          </span>
          <input
            type="number"
            step="0.01"
            min="0"
            value={tenderedInput}
            onChange={(e) => setTenderedInput(e.target.value)}
            placeholder="Given"
            aria-label="Cash given by customer"
            className="w-full pl-6 pr-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-black text-white tabular-nums focus:outline-hidden focus:border-emerald-400"
          />
        </div>

        <div
          className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
            !hasTendered
              ? 'bg-zinc-950/60 border-zinc-800 text-zinc-400'
              : changeDue >= -0.004
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
              : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
          }`}
        >
          <span className="text-[10px] font-black uppercase tracking-wider shrink-0">
            {!hasTendered ? 'Change' : changeDue >= -0.004 ? 'Change Due' : 'Short By'}
          </span>
          <span className="text-sm font-black tabular-nums truncate">
            {!hasTendered ? '£0.00' : formatCurrency(Math.abs(changeDue))}
          </span>
        </div>
      </div>
    </div>
  );
};
