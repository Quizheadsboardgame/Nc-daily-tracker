import React, { useState, useRef, useEffect } from 'react';
import {
  Lock,
  KeyRound,
  Database,
  PlusCircle,
  Tag,
  Banknote,
  CreditCard,
  ArrowLeftRight,
  CheckCircle2,
  AlertCircle,
  Calendar,
  X,
  Plus,
  Volume2,
  VolumeX,
  Ticket,
  User,
  ShoppingCart,
  Trash2,
  Split,
  Building2,
  EyeOff,
  Check,
  Receipt,
} from 'lucide-react';
import { PaymentMethod, TradeType, BasketItemInput, SplitPaymentBreakdown } from '../types';
import {
  cloudDb,
  formatCurrency,
  getLocalDateKey,
  formatDisplayDate,
  isConnorVendor,
  isValidFourDigitItemNumber,
} from '../db/cloudDatabase';
import { PasscodeModal } from './PasscodeModal';
import { VendorDayCheck } from './VendorDayCheck';
import { playSaleBeep, useCheckoutSound, useAudioUnlockStatus, testMarioSound } from '../utils/sound';
import { getVendorBoxPresentation, getVendorSwatchStyle } from '../utils/vendorColors';
import { getDeviceOperator } from '../utils/deviceOperator';
import { CustomerReceiptModal } from './CustomerReceiptModal';
import { PosKeypad, PosCashTenderBar } from './PosKeypad';
import { PWAInstallButton } from './PWAInstallButton';
import {
  CustomerReceiptData,
  formatPaymentMethodLabel,
  generateReceiptRef,
} from '../utils/receiptGenerator';

interface LockedRegisterScreenProps {
  onSaleRecorded?: () => void;
  knownVendors: string[];
}

export const LockedRegisterScreen: React.FC<LockedRegisterScreenProps> = ({
  onSaleRecorded,
  knownVendors,
}) => {
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState(false);
  const { soundEnabled, toggle: toggleSound } = useCheckoutSound();
  const { isUnlocked: isAudioActive, unlock: unlockAudio } = useAudioUnlockStatus();
  const currentDateKey = getLocalDateKey();

  // Terminal Mode: 'sale' (Counter Sale) vs 'trade' (Trade In) vs 'vendor-sales' (5-tap Pokéball Vendor Portal)
  const [terminalMode, setTerminalMode] = useState<'sale' | 'trade' | 'vendor-sales'>('sale');
  const [isVendorSalesUnlocked, setIsVendorSalesUnlocked] = useState<boolean>(false);
  const [activePortalVendor, setActivePortalVendor] = useState<'issac' | 'ollie'>('issac');
  const [dbTick, setDbTick] = useState<number>(0);
  const [pokeballTapCount, setPokeballTapCount] = useState<number>(0);
  const pokeballTapTimestampsRef = useRef<number[]>([]);
  const pokeballResetTimerRef = useRef<number | null>(null);

  // Sale form states
  const [selectedVendor, setSelectedVendor] = useState<string>('');
  const [itemDescription, setItemDescription] = useState<string>('Miscellaneous');
  const [isMiscellaneous, setIsMiscellaneous] = useState<boolean>(true);
  const [amount, setAmount] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMethod | 'split'>('card');
  const [splitAmounts, setSplitAmounts] = useState<{
    cash: string;
    card: string;
    online: string;
    traded_out: string;
  }>({ cash: '', card: '', online: '', traded_out: '' });
  const [basketItems, setBasketItems] = useState<BasketItemInput[]>([]);

  // Trade-In form states
  const [tradeVendor, setTradeVendor] = useState<string>('');
  const [tradeItemDescription, setTradeItemDescription] = useState<string>('');
  const [tradeValue, setTradeValue] = useState<string>('');
  const [tradeType, setTradeType] = useState<TradeType>('credit');
  const [tradeCustomerName, setTradeCustomerName] = useState<string>('');
  const [tradeCustomerPhone, setTradeCustomerPhone] = useState<string>('');
  const [tradeNotes, setTradeNotes] = useState<string>('');
  const [isAddingTradeVendor, setIsAddingTradeVendor] = useState(false);
  const [newTradeVendorName, setNewTradeVendorName] = useState('');

  // Quick Add Vendor modal/inline state
  const [isAddingVendor, setIsAddingVendor] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');

  // UI Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<{
    vendor: string;
    item: string;
    amount: number;
    methodLabel: string;
  } | null>(null);
  const [tradeSuccessNotice, setTradeSuccessNotice] = useState<{
    vendor: string;
    item: string;
    value: number;
    tradeType: TradeType;
  } | null>(null);
  const [lastReceipt, setLastReceipt] = useState<CustomerReceiptData | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Form input refs
  const itemInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const tradeItemInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncDbState = () => {
      setDbTick((prev) => prev + 1);
    };
    syncDbState();
    return cloudDb.subscribe(syncDbState);
  }, [knownVendors]);

  useEffect(() => {
    return () => {
      if (pokeballResetTimerRef.current !== null) {
        window.clearTimeout(pokeballResetTimerRef.current);
      }
    };
  }, []);

  const resolvedIssacVendor = cloudDb.resolveVendorName(['issac', 'isaac'], 'Issac');
  const resolvedOllieVendor = cloudDb.resolveVendorName(['ollie', 'olly'], 'Ollie');
  const activeResolvedPortalVendor =
    activePortalVendor === 'issac' ? resolvedIssacVendor : resolvedOllieVendor;

  const handlePokeballTap = () => {
    const now = Date.now();
    const recentTaps = [
      ...pokeballTapTimestampsRef.current.filter((t) => now - t <= 2500),
      now,
    ];
    pokeballTapTimestampsRef.current = recentTaps;

    if (pokeballResetTimerRef.current !== null) {
      window.clearTimeout(pokeballResetTimerRef.current);
    }

    if (recentTaps.length >= 5) {
      pokeballTapTimestampsRef.current = [];
      setPokeballTapCount(0);
      setIsVendorSalesUnlocked(true);
      setTerminalMode('vendor-sales');
      setFormError(null);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(35);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setPokeballTapCount(recentTaps.length);
    pokeballResetTimerRef.current = window.setTimeout(() => {
      pokeballTapTimestampsRef.current = [];
      setPokeballTapCount(0);
    }, 2500);
  };

  const handleHideVendorPortal = () => {
    setIsVendorSalesUnlocked(false);
    setTerminalMode('sale');
    pokeballTapTimestampsRef.current = [];
    setPokeballTapCount(0);
  };

  const handleToggleMisc = (checked: boolean) => {
    if (isConnorVendor(selectedVendor)) {
      setIsMiscellaneous(false);
      return;
    }
    setIsMiscellaneous(checked);
    if (checked) {
      setItemDescription('Miscellaneous');
      setTimeout(() => amountInputRef.current?.focus(), 50);
    } else {
      if (itemDescription === 'Miscellaneous') {
        setItemDescription('');
      }
      setTimeout(() => itemInputRef.current?.focus(), 50);
    }
  };

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newVendorName.trim();
    if (!clean) return;

    await cloudDb.addVendor(clean);
    setNewVendorName('');
    setIsAddingVendor(false);
    handleSelectVendor(clean);
  };

  const basketSubtotal = Math.round(basketItems.reduce((sum, i) => sum + i.amount, 0) * 100) / 100;
  const currentFieldAmount = parseFloat(amount) || 0;
  const checkoutTargetTotal = basketItems.length > 0 ? basketSubtotal : currentFieldAmount;

  const splitSum = (() => {
    const c = parseFloat(splitAmounts.cash) || 0;
    const d = parseFloat(splitAmounts.card) || 0;
    const o = parseFloat(splitAmounts.online) || 0;
    const t = parseFloat(splitAmounts.traded_out) || 0;
    return Math.round((c + d + o + t) * 100) / 100;
  })();

  const splitRemaining = Math.round((checkoutTargetTotal - splitSum) * 100) / 100;
  const isSplitBalanced = Math.abs(splitRemaining) < 0.005 && checkoutTargetTotal > 0;

  const isConnorSelected = isConnorVendor(selectedVendor);
  const isConnorCodeValid = isValidFourDigitItemNumber(itemDescription);

  const handleSelectVendor = (vendor: string) => {
    setSelectedVendor(vendor);
    setFormError(null);

    if (isConnorVendor(vendor)) {
      setIsMiscellaneous(false);
      if (!isValidFourDigitItemNumber(itemDescription)) {
        setItemDescription('');
      }
      setTimeout(() => itemInputRef.current?.focus(), 50);
      return;
    }

    setTimeout(() => {
      if (isMiscellaneous || itemDescription.trim()) {
        amountInputRef.current?.focus();
      } else {
        itemInputRef.current?.focus();
      }
    }, 50);
  };

  const handleAddToBasket = () => {
    setFormError(null);

    if (!selectedVendor.trim()) {
      setFormError('Please select a vendor before adding to basket.');
      return;
    }

    if (isConnorVendor(selectedVendor)) {
      if (isMiscellaneous || !isValidFourDigitItemNumber(itemDescription)) {
        playSaleBeep(false);
        setFormError('For Connor, Miscellaneous cannot be used — enter a 4-digit number (e.g. 1234).');
        return;
      }
    }

    const finalItemDesc = !isConnorVendor(selectedVendor) && isMiscellaneous ? 'Miscellaneous' : itemDescription.trim();
    if (!finalItemDesc) {
      setFormError('Please enter an item description or tick Miscellaneous.');
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid amount greater than £0.00.');
      return;
    }

    const newItem: BasketItemInput = {
      id: 'bkt_' + Math.random().toString(36).substring(2, 9),
      salesmanName: selectedVendor.trim(),
      itemDescription: finalItemDesc,
      isMiscellaneous: !isConnorVendor(selectedVendor) && isMiscellaneous,
      amount: Math.round(parsedAmount * 100) / 100,
    };

    setBasketItems((prev) => [...prev, newItem]);
    if (!isMiscellaneous || isConnorVendor(selectedVendor)) setItemDescription('');
    setAmount('');

    setTimeout(() => {
      if (!isConnorVendor(selectedVendor) && isMiscellaneous) amountInputRef.current?.focus();
      else itemInputRef.current?.focus();
    }, 50);
  };

  const handleRemoveBasketItem = (id: string) => {
    setBasketItems((prev) => prev.filter((item) => item.id !== id));
    setFormError(null);
  };

  const handleFillRemainder = (target: PaymentMethod) => {
    const currentOther =
      (target === 'cash' ? 0 : parseFloat(splitAmounts.cash) || 0) +
      (target === 'card' ? 0 : parseFloat(splitAmounts.card) || 0) +
      (target === 'online' ? 0 : parseFloat(splitAmounts.online) || 0) +
      (target === 'traded_out' ? 0 : parseFloat(splitAmounts.traded_out) || 0);
    const rem = Math.max(0, Math.round((checkoutTargetTotal - currentOther) * 100) / 100);
    setSplitAmounts((prev) => ({
      ...prev,
      [target]: rem > 0 ? rem.toFixed(2) : '',
    }));
    setFormError(null);
  };

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    let itemsToCheckout: BasketItemInput[] = [...basketItems];

    if (itemsToCheckout.length === 0) {
      if (!selectedVendor.trim()) {
        setFormError('Please select a vendor.');
        return;
      }

      if (isConnorVendor(selectedVendor)) {
        if (isMiscellaneous || !isValidFourDigitItemNumber(itemDescription)) {
          playSaleBeep(false);
          setFormError('For Connor, Miscellaneous cannot be used — enter a 4-digit number (e.g. 1234).');
          return;
        }
      }

      const finalItemDesc = !isConnorVendor(selectedVendor) && isMiscellaneous ? 'Miscellaneous' : itemDescription.trim();
      if (!finalItemDesc) {
        setFormError('Please enter an item description or tick Miscellaneous.');
        return;
      }

      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        setFormError('Please enter a valid amount greater than £0.00.');
        return;
      }

      itemsToCheckout = [
        {
          id: 'single_' + Date.now(),
          salesmanName: selectedVendor.trim(),
          itemDescription: finalItemDesc,
          isMiscellaneous: !isConnorVendor(selectedVendor) && isMiscellaneous,
          amount: Math.round(parsedAmount * 100) / 100,
        },
      ];
    }

    const totalVal = Math.round(itemsToCheckout.reduce((s, i) => s + i.amount, 0) * 100) / 100;

    let payments: SplitPaymentBreakdown;
    if (paymentMode === 'split') {
      const c = Math.max(0, Math.round((parseFloat(splitAmounts.cash) || 0) * 100) / 100);
      const d = Math.max(0, Math.round((parseFloat(splitAmounts.card) || 0) * 100) / 100);
      const o = Math.max(0, Math.round((parseFloat(splitAmounts.online) || 0) * 100) / 100);
      const t = Math.max(0, Math.round((parseFloat(splitAmounts.traded_out) || 0) * 100) / 100);
      const enteredSum = Math.round((c + d + o + t) * 100) / 100;

      if (Math.abs(enteredSum - totalVal) >= 0.005) {
        playSaleBeep(false);
        setFormError(
          `Split payment amounts (£${enteredSum.toFixed(2)}) must equal the checkout total (£${totalVal.toFixed(2)}).`
        );
        return;
      }
      payments = { cash: c, card: d, online: o, traded_out: t };
    } else {
      payments = { [paymentMode]: totalVal };
    }

    setIsSubmitting(true);
    try {
      const isSinglePurePayment = itemsToCheckout.length === 1 && paymentMode !== 'split';

      if (isSinglePurePayment) {
        await cloudDb.insertSale({
          salesmanName: itemsToCheckout[0].salesmanName,
          itemDescription: itemsToCheckout[0].itemDescription,
          isMiscellaneous: itemsToCheckout[0].isMiscellaneous,
          amount: itemsToCheckout[0].amount,
          paymentMethod: paymentMode as PaymentMethod,
          dateKey: currentDateKey,
        });
      } else {
        await cloudDb.insertBasketCheckout({
          items: itemsToCheckout,
          payments,
          dateKey: currentDateKey,
        });
      }

      const uniqueVendors = Array.from(new Set(itemsToCheckout.map((i) => i.salesmanName)));
      const methodLabel =
        paymentMode === 'split'
          ? 'SPLIT PAYMENT'
          : paymentMode === 'cash'
          ? 'CASH'
          : paymentMode === 'card'
          ? 'CARD'
          : paymentMode === 'traded_out'
          ? 'TRADE OUT'
          : 'ONLINE';

      const receiptTimestamp = Date.now();
      const paymentParts = (['cash', 'card', 'online', 'traded_out'] as PaymentMethod[])
        .filter((m) => (payments[m] || 0) > 0)
        .map((m) => `${formatPaymentMethodLabel(m)} ${formatCurrency(payments[m] || 0)}`);
      const receiptPaymentLabel =
        paymentParts.length > 1
          ? paymentParts.join(' + ')
          : formatPaymentMethodLabel(paymentMode === 'split' ? 'card' : paymentMode);

      setLastReceipt({
        receiptNumber: generateReceiptRef(itemsToCheckout[0]?.id || 'pos', receiptTimestamp),
        timestamp: receiptTimestamp,
        dateKey: currentDateKey,
        items: itemsToCheckout.map((i) => ({
          description: i.itemDescription,
          vendorName: i.salesmanName,
          amount: i.amount,
        })),
        subtotal: totalVal,
        discountAmount: 0,
        storeCreditUsed: 0,
        giftCardUsed: 0,
        totalPaid: totalVal,
        paymentLabel: receiptPaymentLabel,
        operatorName: getDeviceOperator() || undefined,
      });

      setSuccessNotice({
        vendor: uniqueVendors.join(' & '),
        item:
          itemsToCheckout.length > 1
            ? `Basket (${itemsToCheckout.length} items): ${itemsToCheckout[0].itemDescription} + ${itemsToCheckout.length - 1} more`
            : itemsToCheckout[0].itemDescription,
        amount: totalVal,
        methodLabel,
      });

      setBasketItems([]);
      if (isConnorVendor(selectedVendor)) {
        setIsMiscellaneous(false);
        setItemDescription('');
      } else {
        setIsMiscellaneous(true);
        setItemDescription('Miscellaneous');
      }
      setAmount('');
      setSplitAmounts({ cash: '', card: '', online: '', traded_out: '' });
      if (paymentMode === 'split') setPaymentMode('card');

      onSaleRecorded?.();

      setTimeout(() => {
        setSuccessNotice(null);
      }, 7000);

      setTimeout(() => {
        if (isConnorVendor(selectedVendor)) {
          itemInputRef.current?.focus();
        } else {
          amountInputRef.current?.focus();
        }
      }, 100);
    } catch (err: any) {
      playSaleBeep(false);
      setFormError(err.message || 'Error recording sale.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateTradeVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTradeVendorName.trim();
    if (!clean) return;

    await cloudDb.addVendor(clean);
    setTradeVendor(clean);
    setNewTradeVendorName('');
    setIsAddingTradeVendor(false);
    tradeItemInputRef.current?.focus();
  };

  const handleQuickAddTradeValue = (inc: number) => {
    const current = parseFloat(tradeValue) || 0;
    setTradeValue((current + inc).toFixed(2));
  };

  const handleSubmitTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!tradeVendor.trim()) {
      setFormError('Please select the vendor taking in the cards.');
      return;
    }

    if (!tradeItemDescription.trim()) {
      setFormError('Please describe the cards or item traded in.');
      return;
    }

    const parsedValue = parseFloat(tradeValue);
    if (isNaN(parsedValue) || parsedValue <= 0) {
      setFormError('Please enter a valid trade valuation greater than £0.00.');
      return;
    }

    setIsSubmitting(true);
    try {
      await cloudDb.insertTrade({
        vendorName: tradeVendor.trim(),
        itemDescription: tradeItemDescription.trim(),
        tradeValue: parsedValue,
        tradeType,
        dateKey: currentDateKey,
        customerName: tradeCustomerName.trim() || undefined,
        customerPhone: tradeCustomerPhone.trim() || undefined,
        notes: tradeNotes.trim() || undefined,
      });

      setTradeSuccessNotice({
        vendor: tradeVendor.trim(),
        item: tradeItemDescription.trim(),
        value: parsedValue,
        tradeType,
      });

      // Retain vendor for quick back-to-back trade entries
      setTradeItemDescription('');
      setTradeValue('');
      setTradeCustomerName('');
      setTradeCustomerPhone('');
      setTradeNotes('');

      onSaleRecorded?.();

      setTimeout(() => {
        setTradeSuccessNotice(null);
      }, 5000);

      setTimeout(() => {
        tradeItemInputRef.current?.focus();
      }, 100);
    } catch (err: any) {
      setFormError(err.message || 'Error recording trade-in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col font-sans selection:bg-emerald-500 selection:text-zinc-950">
      {/* Top Bar - Compact POS Terminal Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/95 backdrop-blur-md sticky top-0 z-30 shadow-sm">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2">
          {/* Brand & Locked Badge */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-emerald-500/35 to-teal-500/25 border border-emerald-400/70 text-white flex items-center justify-center shrink-0">
              <Database className="w-3.5 h-3.5 text-emerald-300" />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-sm font-black tracking-tight text-white truncate">
                Daily Sales
              </h1>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-zinc-950 whitespace-nowrap shrink-0">
                <Lock className="w-2.5 h-2.5 text-zinc-950" />
                <span>Locked</span>
              </span>
            </div>
          </div>

          {/* Right Status & Compact Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-cyan-200 font-semibold whitespace-nowrap mr-1">
              <Calendar className="w-3 h-3 text-cyan-400" />
              <span>{formatDisplayDate(currentDateKey)}</span>
            </div>

            {!isAudioActive && soundEnabled && (
              <button
                type="button"
                id="btn-pos-activate-audio"
                onClick={unlockAudio}
                className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-black rounded-lg bg-amber-400 text-zinc-950 border border-amber-200 hover:bg-amber-300 transition animate-pulse cursor-pointer whitespace-nowrap"
                title="Browser requires 1 tap to allow sound on this device. Click to activate!"
              >
                <Volume2 className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
                <span className="hidden sm:inline">Enable Sound</span>
              </button>
            )}

            {/* Checkout Sound Effect Toggle */}
            <button
              type="button"
              id="btn-pos-sound-toggle"
              onClick={toggleSound}
              className={`inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-extrabold rounded-lg border transition-all cursor-pointer whitespace-nowrap ${
                soundEnabled
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white'
              }`}
              title={soundEnabled ? 'Checkout sound is ON (click to mute)' : 'Checkout sound is OFF (click to turn on)'}
              aria-label="Toggle checkout chime sound"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {/* Test Sound Button */}
            {soundEnabled && isAudioActive && (
              <button
                type="button"
                id="btn-pos-test-sound"
                onClick={testMarioSound}
                className="inline-flex items-center justify-center px-2 h-8 text-xs font-extrabold rounded-lg border border-cyan-400/60 bg-cyan-500/20 text-cyan-200 hover:text-white hover:bg-cyan-500/30 transition cursor-pointer whitespace-nowrap shrink-0"
                title="Test Mario Coin sound effect on this device"
              >
                🪙
              </button>
            )}

            <PWAInstallButton compact />

            <button
              type="button"
              id="btn-login-full-experience"
              onClick={() => setIsPasscodeModalOpen(true)}
              className="inline-flex items-center justify-center gap-1 px-2.5 h-8 text-[11px] font-black text-zinc-950 bg-gradient-to-r from-emerald-400 via-green-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 active:scale-98 rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
              title="Enter passcode to unlock full dashboard and tabs"
            >
              <KeyRound className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
              <span>Log In</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Terminal Body */}
      <main
        className={`flex-1 w-full mx-auto px-3 sm:px-5 py-3 sm:py-4 space-y-3 transition-[max-width] duration-200 ${
          terminalMode === 'sale'
            ? 'max-w-6xl'
            : terminalMode === 'vendor-sales' && isVendorSalesUnlocked
            ? 'max-w-5xl'
            : 'max-w-3xl'
        }`}
      >
        {/* Terminal Mode Switcher: Record Sale vs Trade In (+ Vendor Sales when unlocked via 5-tap Pokéball) */}
        <div
          className={`grid gap-2 p-1.5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-inner ${
            isVendorSalesUnlocked ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            id="btn-lockscreen-mode-sale"
            onClick={() => {
              setTerminalMode('sale');
              setFormError(null);
            }}
            className={`min-h-[44px] py-2.5 px-1.5 sm:px-4 rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
              terminalMode === 'sale'
                ? 'bg-gradient-to-r from-emerald-400 to-green-400 text-zinc-950 shadow-lg shadow-emerald-500/30'
                : 'text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/15 border border-emerald-500/25'
            }`}
          >
            <PlusCircle className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${terminalMode === 'sale' ? 'text-zinc-950' : 'text-emerald-400'}`} />
            <span className="truncate">Record Sale</span>
          </button>

          <button
            type="button"
            id="btn-lockscreen-mode-trade"
            onClick={() => {
              setTerminalMode('trade');
              setFormError(null);
            }}
            className={`min-h-[44px] py-2.5 px-1.5 sm:px-4 rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
              terminalMode === 'trade'
                ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-zinc-950 shadow-lg shadow-amber-500/30'
                : 'text-amber-300 hover:text-amber-200 hover:bg-amber-500/15 border border-amber-500/25'
            }`}
          >
            <ArrowLeftRight className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${terminalMode === 'trade' ? 'text-zinc-950' : 'text-amber-400'}`} />
            <span className="truncate">Trade In</span>
          </button>

          {isVendorSalesUnlocked && (
            <button
              type="button"
              id="btn-lockscreen-mode-vendor-sales"
              onClick={() => {
                setTerminalMode('vendor-sales');
                setFormError(null);
              }}
              className={`min-h-[44px] py-2.5 px-1.5 sm:px-4 rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                terminalMode === 'vendor-sales'
                  ? 'bg-gradient-to-r from-indigo-400 to-sky-400 text-zinc-950 shadow-lg shadow-indigo-500/30'
                  : 'text-sky-300 hover:text-sky-200 hover:bg-sky-500/15 border border-sky-500/25'
              }`}
            >
              <Building2 className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${terminalMode === 'vendor-sales' ? 'text-zinc-950' : 'text-sky-400'}`} />
              <span className="truncate">Vendor Sales</span>
            </button>
          )}
        </div>

        {/* Success Notice Toast Banner (Sale) */}
        {successNotice && terminalMode === 'sale' && (
          <div className="p-4 rounded-2xl bg-emerald-950/90 border-2 border-emerald-500/80 text-white shadow-xl animate-scale-up space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm text-emerald-300">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span>Sale Recorded & Added to Sales Ledger!</span>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-300 bg-emerald-900/60 px-2.5 py-0.5 rounded-lg border border-emerald-500/40">
                {successNotice.methodLabel}
              </span>
            </div>
            <div className="text-base font-extrabold text-white flex items-center justify-between pt-1">
              <span>{successNotice.item}</span>
              <span className="text-xl text-emerald-300 tabular-nums font-black">
                {formatCurrency(successNotice.amount)}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-emerald-200/80 font-medium">
                Vendor credited: <strong className="text-white">{successNotice.vendor}</strong> • Ready for next sale.
              </p>
              {lastReceipt && (
                <button
                  type="button"
                  id="btn-pos-send-receipt-toast"
                  onClick={() => setIsReceiptModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-zinc-950 text-xs font-black shadow-sm transition-colors cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Send Receipt (WhatsApp / Text)</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Success Notice Toast Banner (Trade In) */}
        {tradeSuccessNotice && terminalMode === 'trade' && (
          <div className="p-4 rounded-2xl bg-amber-950/90 border-2 border-amber-500/80 text-white shadow-xl animate-scale-up space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm text-amber-300">
                <CheckCircle2 className="w-5 h-5 text-amber-400" />
                <span>Trade-In Recorded & Added to Trade Ledger!</span>
              </div>
              <span className="text-xs font-mono font-bold text-amber-300 bg-amber-900/60 px-2.5 py-0.5 rounded-lg border border-amber-500/40">
                {tradeSuccessNotice.tradeType === 'cash' ? 'CASH PAYOUT' : "VENDOR'S CREDIT"}
              </span>
            </div>
            <div className="text-base font-extrabold text-white flex items-center justify-between pt-1">
              <span>{tradeSuccessNotice.item}</span>
              <span className="text-xl text-amber-300 tabular-nums font-black">
                {formatCurrency(tradeSuccessNotice.value)}
              </span>
            </div>
            <p className="text-xs text-amber-200/80 font-medium">
              Vendor taking trade: <strong className="text-white">{tradeSuccessNotice.vendor}</strong> • Ready for next trade.
            </p>
          </div>
        )}

        {/* Error Notice */}
        {formError && (
          <div className="p-4 rounded-2xl bg-rose-950/90 border border-rose-500 text-rose-200 shadow-md flex items-center gap-2.5 animate-fade-in text-xs font-bold">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            <span className="flex-1">{formError}</span>
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="text-rose-400 hover:text-white p-1 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Sale Entry Terminal Card — Two-Pane Hardware POS Layout */}
        {terminalMode === 'sale' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl relative overflow-hidden ring-1 ring-white/5">
          <form onSubmit={handleSubmitSale} className="grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT PANE: Vendor Tile Bank, Item Entry & Tactile POS Keypad */}
            <div className="lg:col-span-7 p-3.5 sm:p-5 lg:border-r border-zinc-800 space-y-4">
              {/* 1. Vendor Selection */}
              <div>
                <div className="flex items-center justify-between mb-2 gap-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-300">
                    1. Vendor <span className="text-emerald-400">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {lastReceipt && (
                      <button
                        type="button"
                        id="btn-pos-last-receipt"
                        onClick={() => setIsReceiptModalOpen(true)}
                        className="text-[11px] font-black text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Last Receipt</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAddingVendor((prev) => !prev)}
                      className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Vendor</span>
                    </button>
                  </div>
                </div>

                {/* Inline Vendor Quick Creator */}
                {isAddingVendor && (
                  <div className="mb-2.5 p-2.5 rounded-xl bg-zinc-950 border border-emerald-500/50 flex flex-wrap sm:flex-nowrap items-center gap-2 animate-fade-in">
                    <input
                      type="text"
                      value={newVendorName}
                      onChange={(e) => setNewVendorName(e.target.value)}
                      placeholder="New vendor name..."
                      className="flex-1 min-w-[140px] px-3 py-2 text-xs rounded-lg bg-zinc-900 border border-zinc-700 text-white focus:outline-hidden focus:border-emerald-500"
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCreateVendor}
                        disabled={!newVendorName.trim()}
                        className="px-3.5 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-black text-xs rounded-lg cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingVendor(false);
                          setNewVendorName('');
                        }}
                        className="px-2.5 min-h-[36px] text-zinc-400 hover:text-white text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Full Grid of All Vendors (ALL CAPS, full-color boxes, top-seller order, Newtons Singles 1st) */}
                <div
                  role="radiogroup"
                  aria-label="Select vendor"
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 w-full"
                >
                  {knownVendors.length === 0 ? (
                    <div className="col-span-full p-4 rounded-xl border border-dashed border-zinc-700 text-center text-xs text-zinc-400">
                      No vendors available — tap Add Vendor above.
                    </div>
                  ) : (
                    knownVendors.map((vendor) => {
                      const isSelected = selectedVendor.toLowerCase() === vendor.toLowerCase();
                      const color = cloudDb.getVendorColor(vendor);
                      const box = getVendorBoxPresentation(color, isSelected, 'dark', 'emerald');
                      return (
                        <button
                          key={vendor}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          id={`btn-pos-vendor-quick-${vendor.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                          onClick={() => handleSelectVendor(vendor)}
                          style={box.style}
                          title={vendor}
                          className={`relative min-w-0 min-h-[48px] px-2 py-2 rounded-xl border-2 text-xs font-black uppercase tracking-wide flex items-center justify-center gap-1.5 text-center leading-tight transition-all active:scale-[0.98] cursor-pointer ${box.className}`}
                        >
                          {isSelected && (
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${box.checkBgClass}`}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                            </span>
                          )}
                          <span className="line-clamp-2 break-words uppercase">{vendor}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 2. Item Description & Misc Toggle */}
              <div className="pt-2 border-t border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-zinc-300">
                    <span>2. {isConnorSelected ? '4-Digit Item Number (Connor)' : 'Item Description'}</span>
                    <span className="text-emerald-400">*</span>
                  </label>
                  <label
                    title={
                      isConnorSelected
                        ? 'Miscellaneous cannot be used when Connor is selected — enter a 4-digit number'
                        : 'Tick to record as Miscellaneous'
                    }
                    className={`flex items-center gap-1.5 text-xs font-bold select-none ${
                      isConnorSelected
                        ? 'text-zinc-500 cursor-not-allowed line-through opacity-70'
                        : 'text-zinc-300 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isConnorSelected ? false : isMiscellaneous}
                      disabled={isConnorSelected}
                      onChange={(e) => {
                        if (isConnorSelected) return;
                        handleToggleMisc(e.target.checked);
                      }}
                      className="w-4 h-4 rounded border-zinc-700 bg-zinc-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer disabled:cursor-not-allowed"
                    />
                    <span>Miscellaneous</span>
                  </label>
                </div>

                <div className="relative">
                  <Tag className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
                  <input
                    ref={itemInputRef}
                    type="text"
                    inputMode={isConnorSelected ? 'numeric' : undefined}
                    maxLength={isConnorSelected ? 4 : undefined}
                    pattern={isConnorSelected ? '[0-9]{4}' : undefined}
                    disabled={!isConnorSelected && isMiscellaneous}
                    value={itemDescription}
                    onChange={(e) => {
                      const nextVal = isConnorSelected
                        ? e.target.value.replace(/\D/g, '').slice(0, 4)
                        : e.target.value;
                      setItemDescription(nextVal);
                      if (formError) setFormError(null);
                    }}
                    placeholder={
                      isConnorSelected
                        ? 'Enter 4-digit number (e.g. 1234)'
                        : isMiscellaneous
                        ? 'Miscellaneous'
                        : 'e.g. Charizard Base Set, Boosters, Slab...'
                    }
                    className={`w-full pl-10 ${isConnorSelected ? 'pr-20 font-mono tracking-widest' : 'pr-4'} py-2.5 text-sm font-bold rounded-xl border transition-all ${
                      !isConnorSelected && isMiscellaneous
                        ? 'bg-zinc-800 text-zinc-400 border-zinc-700 cursor-not-allowed'
                        : isConnorSelected && isConnorCodeValid
                        ? 'bg-zinc-950 border-emerald-400 text-white placeholder-zinc-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500'
                        : 'bg-zinc-950 border-zinc-700 text-white placeholder-zinc-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500'
                    }`}
                  />
                  {isConnorSelected && (
                    <span
                      className={`absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-black px-2 py-0.5 rounded-md tabular-nums ${
                        isConnorCodeValid
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      {itemDescription.trim().length}/4{isConnorCodeValid ? ' ✓' : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* 3. LCD Price Display + Add to Ticket + Built-in POS Keypad */}
              <div className="pt-2 border-t border-zinc-800 space-y-2.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-300">
                  3. Price Keypad (£) <span className="text-emerald-400">*</span>
                </label>

                <div className="flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black font-mono text-emerald-400 pointer-events-none">
                      £
                    </span>
                    <input
                      ref={amountInputRef}
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full pl-10 pr-4 py-3 text-right text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-tight rounded-xl border-2 border-zinc-700 bg-zinc-950 text-emerald-400 placeholder-zinc-600 focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="button"
                    id="btn-pos-add-to-basket"
                    onClick={handleAddToBasket}
                    className="min-h-[54px] px-4 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 active:scale-[0.98] text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
                    title="Add item to multi-item ticket before checkout"
                  >
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    <span>+ Add Item</span>
                  </button>
                </div>

                <PosKeypad
                  value={amount}
                  onChange={(nextVal) => {
                    setAmount(nextVal);
                    if (formError) setFormError(null);
                  }}
                  theme="dark"
                />
              </div>
            </div>

            {/* RIGHT PANE: Live Order Ticket, Tender Pad & Giant Charge Button */}
            <div className="lg:col-span-5 bg-zinc-950 p-3.5 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3.5">
                {/* Ticket Total Display */}
                <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <span className="flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        Current Ticket
                        {basketItems.length > 0
                          ? ` · ${basketItems.length} ${basketItems.length === 1 ? 'item' : 'items'}`
                          : ''}
                      </span>
                    </span>
                    {basketItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setBasketItems([])}
                        className="text-rose-400 hover:text-rose-300 font-black cursor-pointer"
                      >
                        Clear Ticket
                      </button>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Total Due
                    </span>
                    <span className="text-3xl sm:text-4xl font-black font-mono tabular-nums text-emerald-400 tracking-tight">
                      {formatCurrency(checkoutTargetTotal)}
                    </span>
                  </div>
                </div>

                {/* Live Ticket Tape (Basket OR Single-Item Preview) */}
                <div
                  id="panel-pos-basket"
                  className="rounded-xl bg-zinc-900/75 border border-zinc-800 overflow-hidden"
                >
                  {basketItems.length > 0 ? (
                    <div className="max-h-44 overflow-y-auto divide-y divide-zinc-800/80">
                      {basketItems.map((item, idx) => (
                        <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-mono font-bold text-zinc-500">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={getVendorSwatchStyle(cloudDb.getVendorColor(item.salesmanName))}
                            />
                            <div className="min-w-0">
                              <div className="font-black text-white uppercase truncate text-[11px]">
                                {item.salesmanName}
                              </div>
                              <div className="text-zinc-400 truncate text-[11px]">
                                {item.itemDescription}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-black font-mono text-emerald-300 tabular-nums">
                              {formatCurrency(item.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBasketItem(item.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 cursor-pointer"
                              aria-label={`Remove ${item.itemDescription}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3">
                      {selectedVendor || currentFieldAmount > 0 ? (
                        <>
                          <div className="flex items-center gap-2.5 min-w-0">
                            {selectedVendor && (
                              <span
                                className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                                style={getVendorSwatchStyle(cloudDb.getVendorColor(selectedVendor))}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-black uppercase text-white truncate">
                                {selectedVendor || 'Select a vendor'}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {isMiscellaneous
                                  ? 'Miscellaneous'
                                  : itemDescription.trim() ||
                                    (isConnorSelected ? '4-digit code needed' : 'Item description')}
                              </div>
                            </div>
                          </div>
                          <span className="text-sm font-black font-mono tabular-nums text-emerald-300 shrink-0">
                            {formatCurrency(currentFieldAmount)}
                          </span>
                        </>
                      ) : (
                        <div className="w-full text-center py-2 text-xs font-medium text-zinc-500">
                          Tap a vendor &amp; punch price on the left pad
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Payment Tender 2x2 Pad */}
                <div className="space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                    Payment Tender
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      id="btn-pos-method-cash"
                      onClick={() => setPaymentMode('cash')}
                      className={`min-h-[52px] px-3 py-2.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                        paymentMode === 'cash'
                          ? 'bg-emerald-400 border-emerald-200 text-zinc-950 shadow-md shadow-emerald-500/20'
                          : 'bg-zinc-900 border-zinc-800 text-emerald-300 hover:border-emerald-500/50 hover:bg-zinc-800'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider">Cash</div>
                        <div className={`text-[10px] font-bold ${paymentMode === 'cash' ? 'text-zinc-900' : 'text-zinc-400'}`}>
                          Till / Notes
                        </div>
                      </div>
                      <Banknote className="w-5 h-5 shrink-0" />
                    </button>

                    <button
                      type="button"
                      id="btn-pos-method-card"
                      onClick={() => setPaymentMode('card')}
                      className={`min-h-[52px] px-3 py-2.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                        paymentMode === 'card'
                          ? 'bg-sky-400 border-sky-200 text-zinc-950 shadow-md shadow-sky-500/20'
                          : 'bg-zinc-900 border-zinc-800 text-sky-300 hover:border-sky-500/50 hover:bg-zinc-800'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider">Card</div>
                        <div className={`text-[10px] font-bold ${paymentMode === 'card' ? 'text-zinc-900' : 'text-zinc-400'}`}>
                          PDQ Reader
                        </div>
                      </div>
                      <CreditCard className="w-5 h-5 shrink-0" />
                    </button>

                    <button
                      type="button"
                      id="btn-pos-method-traded-out"
                      onClick={() => setPaymentMode('traded_out')}
                      className={`min-h-[52px] px-3 py-2.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                        paymentMode === 'traded_out'
                          ? 'bg-amber-400 border-amber-200 text-zinc-950 shadow-md shadow-amber-500/20'
                          : 'bg-zinc-900 border-zinc-800 text-amber-300 hover:border-amber-500/50 hover:bg-zinc-800'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider">Trade Out</div>
                        <div className={`text-[10px] font-bold ${paymentMode === 'traded_out' ? 'text-zinc-900' : 'text-zinc-400'}`}>
                          Card deal trade
                        </div>
                      </div>
                      <ArrowLeftRight className="w-5 h-5 shrink-0" />
                    </button>

                    <button
                      type="button"
                      id="btn-pos-method-split"
                      onClick={() => setPaymentMode('split')}
                      className={`min-h-[52px] px-3 py-2.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                        paymentMode === 'split'
                          ? 'bg-cyan-400 border-cyan-200 text-zinc-950 shadow-md shadow-cyan-500/20'
                          : 'bg-zinc-900 border-zinc-800 text-cyan-300 hover:border-cyan-500/50 hover:bg-zinc-800'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider">Split Pay</div>
                        <div className={`text-[10px] font-bold ${paymentMode === 'split' ? 'text-zinc-900' : 'text-zinc-400'}`}>
                          Mixed Tender
                        </div>
                      </div>
                      <Split className="w-5 h-5 shrink-0" />
                    </button>
                  </div>
                </div>

                {/* Cash Change Calculator (when Cash is active) */}
                {paymentMode === 'cash' && <PosCashTenderBar totalDue={checkoutTargetTotal} />}

                {/* Split Payment Breakdown Box (POS Terminal) */}
                {paymentMode === 'split' && (
                  <div
                    id="panel-pos-split-payment"
                    className="rounded-xl bg-zinc-900 border border-cyan-400/50 p-3 space-y-2.5 animate-fade-in"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-black uppercase tracking-wider text-cyan-300">
                        Split Breakdown
                      </span>
                      {checkoutTargetTotal > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-md font-black text-[11px] tabular-nums ${
                            isSplitBalanced
                              ? 'bg-emerald-400 text-zinc-950'
                              : splitRemaining > 0
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-rose-500 text-white'
                          }`}
                        >
                          {isSplitBalanced
                            ? 'Balanced ✓'
                            : splitRemaining > 0
                            ? `Rem: ${formatCurrency(splitRemaining)}`
                            : `Over: ${formatCurrency(Math.abs(splitRemaining))}`}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { key: 'cash', label: 'Cash' },
                          { key: 'card', label: 'Card' },
                          { key: 'traded_out', label: 'Trade' },
                        ] as const
                      ).map(({ key, label }) => (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <label className="text-[10px] font-bold uppercase text-zinc-400">
                              {label}
                            </label>
                            {checkoutTargetTotal > 0 && (
                              <button
                                type="button"
                                onClick={() => handleFillRemainder(key)}
                                className="text-[10px] font-black text-zinc-950 bg-cyan-400 hover:bg-cyan-300 px-1.5 py-0.5 rounded cursor-pointer"
                              >
                                Rem
                              </button>
                            )}
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={splitAmounts[key]}
                            onChange={(e) => setSplitAmounts((prev) => ({ ...prev, [key]: e.target.value }))}
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 text-xs font-black font-mono tabular-nums rounded-lg border border-zinc-700 focus:border-cyan-400 bg-zinc-950 text-white focus:outline-hidden"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Giant POS CHARGE Button + Discreet 5-Tap Pokéball Trigger */}
              <div className="pt-2 border-t border-zinc-800 space-y-2.5">
                <button
                  type="submit"
                  id="btn-terminal-submit-sale"
                  disabled={isSubmitting}
                  className="w-full min-h-[58px] px-4 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] disabled:opacity-50 text-zinc-950 font-black text-base sm:text-lg tracking-tight shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <PlusCircle className="w-5 h-5 text-zinc-950 shrink-0 stroke-[2.5]" />
                  <span className="truncate font-mono tabular-nums">
                    {isSubmitting
                      ? 'PROCESSING...'
                      : basketItems.length > 0
                      ? `CHARGE BASKET (${basketItems.length}) · ${formatCurrency(basketSubtotal)}`
                      : paymentMode === 'split'
                      ? `CHARGE SPLIT · ${formatCurrency(currentFieldAmount)}`
                      : `CHARGE ${formatCurrency(currentFieldAmount)}`}
                  </span>
                </button>

                {/* Discreet Pokéball 5-Quick-Tap Trigger for Private Vendor Portal */}
                <div className="flex justify-center">
                  <button
                    type="button"
                    id="btn-pokeball-vendor-portal"
                    onClick={handlePokeballTap}
                    aria-label="Pokéball"
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform duration-150 cursor-pointer touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 active:scale-90 ${
                      pokeballTapCount === 0
                        ? 'opacity-65 hover:opacity-100'
                        : pokeballTapCount % 2 === 1
                        ? 'opacity-100 -rotate-12 scale-105'
                        : 'opacity-100 rotate-12 scale-105'
                    }`}
                  >
                    <svg
                      viewBox="0 0 32 32"
                      className="w-6 h-6 drop-shadow-sm"
                      aria-hidden="true"
                    >
                      <path
                        d="M 3 16 A 13 13 0 0 1 29 16 Z"
                        fill="#ef4444"
                        stroke="#18181b"
                        strokeWidth="2"
                      />
                      <path
                        d="M 29 16 A 13 13 0 0 1 3 16 Z"
                        fill="#f4f4f5"
                        stroke="#18181b"
                        strokeWidth="2"
                      />
                      <line
                        x1="3"
                        y1="16"
                        x2="29"
                        y2="16"
                        stroke="#18181b"
                        strokeWidth="2.6"
                      />
                      <circle
                        cx="16"
                        cy="16"
                        r="4.4"
                        fill="#f4f4f5"
                        stroke="#18181b"
                        strokeWidth="2.2"
                      />
                      <circle
                        cx="16"
                        cy="16"
                        r="2"
                        fill={pokeballTapCount > 0 ? '#f87171' : '#d4d4d8'}
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
        )}

        {/* Trade-In Entry Terminal Card (Accessible on Lock Screen without showing totals) */}
        {terminalMode === 'trade' && (
        <div
          id="card-lockscreen-trade-form"
          className="bg-zinc-900 border border-zinc-800 rounded-3xl p-4 sm:p-7 shadow-2xl relative overflow-hidden ring-1 ring-white/5 space-y-5"
        >
          {/* Trade-In Banner */}
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/60 flex items-start gap-2.5">
            <ArrowLeftRight className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-100 leading-relaxed">
              <strong className="text-amber-300">Cards Trade-In Entry:</strong> Log cards traded in for <strong>Cash Payout</strong> or <strong>Vendor&apos;s Credit</strong>. All valuations are gross amounts before commission reductions.
            </div>
          </div>

          <form onSubmit={handleSubmitTrade} className="space-y-5">
            {/* 1. Vendor Taking In Cards */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Vendor Taking In Cards <span className="text-amber-400">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsAddingTradeVendor(true)}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Vendor</span>
                </button>
              </div>

              {/* Full Grid of All Vendors (Trade-In) */}
              <div
                id="btn-lockscreen-trade-vendor-select"
                role="radiogroup"
                aria-label="Select vendor taking trade"
                className="grid grid-cols-2 sm:grid-cols-3 gap-2 w-full"
              >
                {knownVendors.length === 0 ? (
                  <div className="col-span-full p-4 rounded-2xl border border-dashed border-zinc-700 text-center text-xs text-zinc-400">
                    No vendors available — tap &ldquo;Add New Vendor&rdquo; above.
                  </div>
                ) : (
                  knownVendors.map((vendor) => {
                    const isSelected = tradeVendor.toLowerCase() === vendor.toLowerCase();
                    const color = cloudDb.getVendorColor(vendor);
                    const box = getVendorBoxPresentation(color, isSelected, 'dark', 'amber');
                    return (
                      <button
                        key={`trade-${vendor}`}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        id={`btn-pos-trade-vendor-quick-${vendor.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                        onClick={() => {
                          setTradeVendor(vendor);
                          setFormError(null);
                          tradeItemInputRef.current?.focus();
                        }}
                        style={box.style}
                        title={vendor}
                        className={`relative min-w-0 min-h-[48px] px-2.5 py-2 rounded-xl border-2 text-xs sm:text-sm font-black uppercase tracking-wide flex items-center justify-center gap-1.5 text-center leading-tight transition-all cursor-pointer ${box.className}`}
                      >
                        {isSelected && (
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${box.checkBgClass}`}
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                          </span>
                        )}
                        <span className="line-clamp-2 break-words uppercase">{vendor}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {isAddingTradeVendor && (
                <div className="mt-2.5 p-3 rounded-2xl bg-zinc-950 border border-amber-500/50 flex flex-wrap sm:flex-nowrap items-center gap-2 animate-fade-in">
                  <input
                    type="text"
                    value={newTradeVendorName}
                    onChange={(e) => setNewTradeVendorName(e.target.value)}
                    placeholder="New vendor name..."
                    className="flex-1 min-w-[140px] px-3 py-2 text-xs rounded-xl bg-zinc-900 border border-zinc-700 text-white focus:outline-hidden focus:border-amber-500"
                    autoFocus
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCreateTradeVendor}
                      disabled={!newTradeVendorName.trim()}
                      className="px-3.5 min-h-[38px] bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 font-bold text-xs rounded-xl cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingTradeVendor(false);
                        setNewTradeVendorName('');
                      }}
                      className="px-2.5 min-h-[38px] text-zinc-400 hover:text-white text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Cards / Item Traded In */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300 mb-2">
                Cards / Item Traded In <span className="text-amber-400">*</span>
              </label>
              <div className="relative">
                <Tag className="w-4 h-4 absolute left-3.5 top-3.5 text-zinc-500 pointer-events-none" />
                <input
                  ref={tradeItemInputRef}
                  id="input-lockscreen-trade-desc"
                  type="text"
                  value={tradeItemDescription}
                  onChange={(e) => setTradeItemDescription(e.target.value)}
                  placeholder="e.g. Charizard Base Set Holo, Singles Binder, PSA 9 Slab..."
                  className="w-full pl-10 pr-4 py-3 text-sm font-bold rounded-2xl border border-zinc-700 bg-zinc-950 text-white placeholder-zinc-500 focus:outline-hidden focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>
            </div>

            {/* 3. Trade Valuation (£) */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Trade Valuation (£) <span className="text-amber-400">*</span>
                </label>
                <div className="grid grid-cols-4 sm:flex items-center gap-1.5 w-full sm:w-auto">
                  {[5, 10, 20, 50].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() => handleQuickAddTradeValue(inc)}
                      className="text-[11px] font-black px-2.5 py-1.5 sm:py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/50 transition-colors cursor-pointer text-center"
                    >
                      +£{inc}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative">
                <span className="absolute left-4 top-3 text-xl font-black text-amber-400 pointer-events-none">
                  £
                </span>
                <input
                  id="input-lockscreen-trade-value"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={tradeValue}
                  onChange={(e) => setTradeValue(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-9 pr-4 py-3 text-2xl font-black tabular-nums tracking-tight rounded-2xl border border-zinc-700 bg-zinc-950 text-white placeholder-zinc-600 focus:outline-hidden focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>
            </div>

            {/* 4. Traded In For: Cash Payout vs Vendor's Credit */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-200 mb-2">
                Cards Traded In For <span className="text-amber-400">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  id="btn-lockscreen-trade-cash"
                  onClick={() => setTradeType('cash')}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                    tradeType === 'cash'
                      ? 'bg-gradient-to-br from-emerald-400 to-green-500 border-emerald-200 ring-2 ring-emerald-400/40 text-zinc-950 shadow-lg shadow-emerald-500/30'
                      : 'bg-emerald-500/15 border-emerald-400/60 text-emerald-100 hover:bg-emerald-500/25 hover:border-emerald-300'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    tradeType === 'cash' ? 'bg-zinc-950 text-emerald-300' : 'bg-emerald-500/25 text-emerald-300'
                  }`}>
                    <Banknote className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="block text-sm font-black">Cash Payout</span>
                    <span className={`text-[11px] font-semibold ${tradeType === 'cash' ? 'text-zinc-900' : 'text-emerald-300'}`}>Cash paid out to customer</span>
                  </div>
                </button>

                <button
                  type="button"
                  id="btn-lockscreen-trade-credit"
                  onClick={() => setTradeType('credit')}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                    tradeType === 'credit'
                      ? 'bg-gradient-to-br from-fuchsia-500 to-purple-500 border-fuchsia-300 ring-2 ring-fuchsia-400/40 text-white shadow-lg shadow-fuchsia-500/30'
                      : 'bg-fuchsia-500/15 border-fuchsia-400/60 text-fuchsia-100 hover:bg-fuchsia-500/25 hover:border-fuchsia-300'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    tradeType === 'credit' ? 'bg-zinc-950 text-fuchsia-300' : 'bg-fuchsia-500/25 text-fuchsia-300'
                  }`}>
                    <Ticket className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="block text-sm font-black">Vendor&apos;s Credit</span>
                    <span className={`text-[11px] font-semibold ${tradeType === 'credit' ? 'text-fuchsia-100' : 'text-fuchsia-300'}`}>Store / vendor credit issued</span>
                  </div>
                </button>
              </div>
            </div>

            {/* 5. Customer Name (Linked to Store Credit) & Condition Memo */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Customer Name{' '}
                    <span className="text-zinc-500 font-normal">
                      {tradeType === 'credit' ? '(Saves Store Credit)' : '(Optional)'}
                    </span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-2.5 text-zinc-500 pointer-events-none" />
                    <input
                      id="input-lockscreen-trade-customer"
                      type="text"
                      list="lockscreen-store-credit-customers"
                      value={tradeCustomerName}
                      onChange={(e) => setTradeCustomerName(e.target.value)}
                      placeholder="e.g. Alex, Sam..."
                      className="w-full pl-10 pr-3 py-2.5 text-xs rounded-xl border border-zinc-700 bg-zinc-950 text-white placeholder-zinc-500 focus:outline-hidden focus:border-amber-500"
                    />
                    <datalist id="lockscreen-store-credit-customers">
                      {cloudDb.getStoreCreditCustomers().map((c) => (
                        <option key={c.id} value={c.name} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {tradeType === 'credit' ? (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                      Customer Phone / Handle <span className="text-zinc-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="input-lockscreen-trade-phone"
                      type="text"
                      value={tradeCustomerPhone}
                      onChange={(e) => setTradeCustomerPhone(e.target.value)}
                      placeholder="e.g. 07700 900123 or @handle"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-700 bg-zinc-950 text-white placeholder-zinc-500 focus:outline-hidden focus:border-purple-400"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                      Notes / Condition Memo <span className="text-zinc-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="input-lockscreen-trade-notes"
                      type="text"
                      value={tradeNotes}
                      onChange={(e) => setTradeNotes(e.target.value)}
                      placeholder="e.g. NM, toploader, credit slip #41..."
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-700 bg-zinc-950 text-white placeholder-zinc-500 focus:outline-hidden focus:border-amber-500"
                    />
                  </div>
                )}
              </div>

              {tradeType === 'credit' && (
                <>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                      Notes / Condition Memo <span className="text-zinc-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="input-lockscreen-trade-notes"
                      type="text"
                      value={tradeNotes}
                      onChange={(e) => setTradeNotes(e.target.value)}
                      placeholder="e.g. NM, toploader, credit slip #41..."
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-700 bg-zinc-950 text-white placeholder-zinc-500 focus:outline-hidden focus:border-amber-500"
                    />
                  </div>

                  {tradeCustomerName.trim() && (
                    <div className="px-3.5 py-2 rounded-xl bg-purple-950/60 border border-purple-500/40 text-xs text-purple-200 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Ticket className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span>
                          Store Credit for <strong className="text-white">{tradeCustomerName.trim()}</strong>
                          {(() => {
                            const existing = cloudDb.findStoreCreditCustomerByExactName(tradeCustomerName);
                            return existing
                              ? ` (Current balance: ${formatCurrency(existing.balance)})`
                              : ' (New customer account)';
                          })()}
                        </span>
                      </div>
                      {parseFloat(tradeValue) > 0 && (
                        <span className="font-black text-purple-300 tabular-nums">
                          +{formatCurrency(parseFloat(tradeValue))} credit
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 6. Big Submit Trade Button */}
            <button
              type="submit"
              id="btn-terminal-submit-trade"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-4 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 hover:from-amber-300 hover:to-orange-300 disabled:opacity-50 text-zinc-950 font-black text-sm sm:text-base shadow-xl shadow-amber-500/30 transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
            >
              <ArrowLeftRight className="w-5 h-5 text-zinc-950 shrink-0" />
              <span className="truncate">
                {isSubmitting
                  ? 'Logging Trade-In...'
                  : `Log Cards Trade (${formatCurrency(parseFloat(tradeValue) || 0)})`}
              </span>
            </button>
          </form>
        </div>
        )}

        {/* Private Vendor Sales Portal (Unlocked via 5 Quick Taps on Pokéball — Scoped Only to Issac & Ollie) */}
        {terminalMode === 'vendor-sales' && isVendorSalesUnlocked && (
          <div id="panel-locked-vendor-sales-portal" className="space-y-4 animate-fade-in">
            {/* Portal Switcher Header Card: Issac & Ollie Tabs + Hide Portal Action */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    Vendor Sales Portal
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Private vendor view · Only selected vendor&apos;s own sales &amp; trade-ins are shown
                  </p>
                </div>

                <button
                  type="button"
                  id="btn-hide-vendor-sales-portal"
                  onClick={handleHideVendorPortal}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 hover:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <EyeOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Hide Portal</span>
                </button>
              </div>

              {/* 2 Dedicated Vendor Tabs: Issac & Ollie */}
              <div
                className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-zinc-950 border border-zinc-800"
                role="tablist"
                aria-label="Vendor portals"
              >
                {(
                  [
                    { id: 'issac', label: 'Issac', resolved: resolvedIssacVendor },
                    { id: 'ollie', label: 'Ollie', resolved: resolvedOllieVendor },
                  ] as const
                ).map((tab) => {
                  const isActive = activePortalVendor === tab.id;
                  const dotColor = cloudDb.getVendorColor(tab.resolved);
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      id={`btn-locked-portal-${tab.id}`}
                      onClick={() => setActivePortalVendor(tab.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-white text-zinc-950 shadow-sm'
                          : 'text-zinc-300 hover:text-white hover:bg-zinc-900'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/25"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span>{tab.label}&apos;s Portal</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scoped Single-Vendor Portal View */}
            <div className="text-zinc-900">
              <VendorDayCheck
                key={activePortalVendor}
                currentDateKey={currentDateKey}
                allVendors={[activeResolvedPortalVendor]}
                sales={cloudDb.getSalesForDay(currentDateKey)}
                summary={cloudDb.getDailySummary(currentDateKey)}
                lockedVendorName={activeResolvedPortalVendor}
                refreshKey={dbTick}
              />
            </div>
          </div>
        )}
      </main>

      {/* Footer Info */}
      <footer className="py-4 border-t border-zinc-900 text-center text-xs text-zinc-500">
        <span>Locked POS Mode • Sales &amp; trade-ins sync live across all store devices</span>
      </footer>

      {/* Manager Passcode Modal */}
      <PasscodeModal
        isOpen={isPasscodeModalOpen}
        onClose={() => setIsPasscodeModalOpen(false)}
        title="Manager Sign In"
        subtitle="Enter authorization code to unlock the full app experience."
      />

      {/* Branded Customer Receipt Modal */}
      <CustomerReceiptModal
        isOpen={isReceiptModalOpen}
        receipt={lastReceipt}
        onClose={() => setIsReceiptModalOpen(false)}
      />
    </div>
  );
};
