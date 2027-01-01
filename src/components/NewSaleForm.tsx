import React, { useState, useRef, useMemo } from 'react';
import {
  Tag,
  Banknote,
  CreditCard,
  ArrowLeftRight,
  CheckCircle2,
  Plus,
  Users,
  X,
  Sparkles,
  Volume2,
  VolumeX,
  ShoppingCart,
  Trash2,
  Split,
  Percent,
  ChevronDown,
  Check,
  Receipt,
  StickyNote,
  Wallet,
} from 'lucide-react';
import { PaymentMethod, BasketItemInput, SplitPaymentBreakdown, StoreCreditCustomer, GiftCardRecord } from '../types';
import { cloudDb, formatCurrency, isConnorVendor, isValidFourDigitItemNumber } from '../db/cloudDatabase';
import { useCheckoutSound } from '../utils/sound';
import { getVendorBoxPresentation, getVendorSwatchStyle } from '../utils/vendorColors';
import { getDeviceOperator } from '../utils/deviceOperator';
import { CustomerReceiptModal } from './CustomerReceiptModal';
import {
  CustomerReceiptData,
  formatPaymentMethodLabel,
  generateReceiptRef,
} from '../utils/receiptGenerator';
import { StoreCreditCheckoutPicker } from './StoreCreditCheckoutPicker';
import { GiftCardCheckoutPicker } from './GiftCardCheckoutPicker';
import { PosKeypad, PosCashTenderBar } from './PosKeypad';
import {
  DiscountSelection,
  QUICK_DISCOUNT_PERCENTS,
  QUICK_DISCOUNT_FLATS,
  QUICK_BUNDLE_PRESETS,
  calculateCheckoutPricing,
} from '../utils/checkoutDiscount';

interface NewSaleFormProps {
  currentDateKey: string;
  knownVendors?: string[];
  knownSalesmen?: string[];
  onSubmitSale: (sale: {
    salesmanName: string;
    itemDescription: string;
    isMiscellaneous?: boolean;
    amount: number;
    originalAmount?: number;
    discountAmount?: number;
    discountLabel?: string;
    paymentMethod: PaymentMethod;
    notes?: string;
    storeCredit?: { customerId: string; amount: number };
    giftCard?: { cardId: string; amount: number };
  }) => void;
  onCheckoutBasket?: (payload: {
    items: BasketItemInput[];
    payments: SplitPaymentBreakdown;
    notes?: string;
    discount?: {
      label: string;
      amount: number;
      originalSubtotal: number;
    };
    storeCredit?: { customerId: string; amount: number };
    giftCard?: { cardId: string; amount: number };
  }) => Promise<void> | void;
  onAddVendor?: (name: string) => void;
  onAddSalesman?: (name: string) => void;
  onOpenManageVendors?: () => void;
  onOpenManageSalesmen?: () => void;
  onNavigateToTrades?: () => void;
  onOpenGiftCardsTab?: () => void;
}

export const NewSaleForm: React.FC<NewSaleFormProps> = ({
  currentDateKey,
  knownVendors: propKnownVendors,
  knownSalesmen: propKnownSalesmen,
  onSubmitSale,
  onCheckoutBasket,
  onAddVendor,
  onAddSalesman,
  onOpenManageVendors,
  onOpenManageSalesmen,
  onNavigateToTrades,
  onOpenGiftCardsTab,
}) => {
  const knownVendors = propKnownVendors || propKnownSalesmen || [];
  const handleAddVendor = onAddVendor || onAddSalesman;
  const handleOpenManageVendors = onOpenManageVendors || onOpenManageSalesmen;
  const { soundEnabled, toggle: toggleSound } = useCheckoutSound();

  const [vendorName, setVendorName] = useState('');
  const [itemDescription, setItemDescription] = useState('Miscellaneous');
  const [isMiscellaneous, setIsMiscellaneous] = useState(true);
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMethod | 'split'>('card');
  const [splitAmounts, setSplitAmounts] = useState<{
    cash: string;
    card: string;
    online: string;
    traded_out: string;
  }>({ cash: '', card: '', online: '', traded_out: '' });
  const [notes, setNotes] = useState('');
  const [basketItems, setBasketItems] = useState<BasketItemInput[]>([]);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [storeCreditSelection, setStoreCreditSelection] = useState<{
    customer: StoreCreditCustomer;
    amountToUse: number;
  } | null>(null);
  const [giftCardSelection, setGiftCardSelection] = useState<{
    card: GiftCardRecord;
    amountToUse: number;
  } | null>(null);
  const [activeDiscount, setActiveDiscount] = useState<DiscountSelection>(null);
  const [customDealMode, setCustomDealMode] = useState<'none' | 'flat' | 'bundle'>('none');
  const [customDealInput, setCustomDealInput] = useState('');

  const [showSuccessBadge, setShowSuccessBadge] = useState(false);
  const [lastRecordedInfo, setLastRecordedInfo] = useState('');
  const [lastReceipt, setLastReceipt] = useState<CustomerReceiptData | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  // Inline Quick Add Vendor State
  const [isAddingInline, setIsAddingInline] = useState(false);
  const [inlineVendorName, setInlineVendorName] = useState('');
  const [activeTicketDrawer, setActiveTicketDrawer] = useState<'none' | 'discount' | 'credit' | 'note'>('none');

  const itemInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const basketSubtotal = useMemo(
    () => Math.round(basketItems.reduce((sum, item) => sum + item.amount, 0) * 100) / 100,
    [basketItems]
  );

  const currentFieldAmount = parseFloat(amount) || 0;
  const rawCheckoutSubtotal = basketItems.length > 0 ? basketSubtotal : currentFieldAmount;
  const pricing = useMemo(
    () => calculateCheckoutPricing(rawCheckoutSubtotal, activeDiscount),
    [rawCheckoutSubtotal, activeDiscount]
  );
  const checkoutTargetTotal = pricing.finalTotal;

  const splitSum = useMemo(() => {
    const c = parseFloat(splitAmounts.cash) || 0;
    const d = parseFloat(splitAmounts.card) || 0;
    const o = parseFloat(splitAmounts.online) || 0;
    const t = parseFloat(splitAmounts.traded_out) || 0;
    return Math.round((c + d + o + t) * 100) / 100;
  }, [splitAmounts]);

  const splitRemaining = Math.round((checkoutTargetTotal - splitSum) * 100) / 100;
  const isSplitBalanced = Math.abs(splitRemaining) < 0.005 && checkoutTargetTotal > 0;

  const isConnorSelected = isConnorVendor(vendorName);
  const isConnorCodeValid = isValidFourDigitItemNumber(itemDescription);

  const handleSelectVendor = (val: string, focusAfter = false) => {
    setVendorName(val);
    if (errors.vendor) setErrors((prev) => ({ ...prev, vendor: '' }));

    if (isConnorVendor(val)) {
      setIsMiscellaneous(false);
      if (!isValidFourDigitItemNumber(itemDescription)) {
        setItemDescription('');
      }
      if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
      setTimeout(() => {
        itemInputRef.current?.focus();
      }, 50);
      return;
    }

    if (focusAfter) {
      if (isMiscellaneous || itemDescription.trim()) {
        amountInputRef.current?.focus();
      } else {
        itemInputRef.current?.focus();
      }
    }
  };

  const handleToggleMisc = (checked: boolean) => {
    if (isConnorSelected && checked) {
      setIsMiscellaneous(false);
      setErrors((prev) => ({
        ...prev,
        item: 'For Connor, Miscellaneous cannot be used — enter a 4-digit number (e.g. 1234).',
      }));
      setTimeout(() => itemInputRef.current?.focus(), 50);
      return;
    }

    setIsMiscellaneous(checked);
    if (checked) {
      setItemDescription('Miscellaneous');
      if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
      setTimeout(() => {
        amountInputRef.current?.focus();
      }, 50);
    } else {
      if (itemDescription === 'Miscellaneous') {
        setItemDescription('');
      }
      setTimeout(() => {
        itemInputRef.current?.focus();
      }, 50);
    }
  };

  const resolveTargetVendor = (target: 'Kieron' | 'Newtons'): string => {
    if (target === 'Kieron') {
      const found = knownVendors.find((v) => v.toLowerCase() === 'kieron');
      return found || '';
    }
    if (target === 'Newtons') {
      const otherFound = knownVendors.find((v) => v.toLowerCase() === 'newtons other');
      if (otherFound) return otherFound;
      const found = knownVendors.find((v) => v.toLowerCase().startsWith('newton'));
      return found || '';
    }
    return '';
  };

  const handleSelectQuickCategory = (category: 'misc' | 'comics' | 'accessories' | 'packs' | 'custom') => {
    if (category === 'misc') {
      if (isConnorSelected) {
        setErrors((prev) => ({
          ...prev,
          item: 'For Connor, Miscellaneous cannot be used — enter a 4-digit number (e.g. 1234).',
        }));
        setTimeout(() => itemInputRef.current?.focus(), 50);
        return;
      }
      setIsMiscellaneous(true);
      setItemDescription('Miscellaneous');
      if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
      setTimeout(() => amountInputRef.current?.focus(), 50);
      return;
    }

    if (category === 'packs' && isConnorSelected) {
      setErrors((prev) => ({
        ...prev,
        item: 'For Connor, enter a 4-digit item number (e.g. 1234).',
      }));
      setTimeout(() => itemInputRef.current?.focus(), 50);
      return;
    }

    if (category === 'custom') {
      setIsMiscellaneous(false);
      if (
        itemDescription === 'Miscellaneous' ||
        itemDescription === 'Comics' ||
        itemDescription === 'Accessories' ||
        itemDescription === 'Packs'
      ) {
        setItemDescription('');
      }
      setTimeout(() => itemInputRef.current?.focus(), 50);
      return;
    }

    setIsMiscellaneous(false);

    if (category === 'comics') {
      setItemDescription('Comics');
      const vendor = resolveTargetVendor('Kieron');
      setVendorName(vendor);
      if (errors.vendor) setErrors((prev) => ({ ...prev, vendor: '' }));
      if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
      setTimeout(() => amountInputRef.current?.focus(), 50);
    } else if (category === 'accessories') {
      setItemDescription('Accessories');
      const vendor = resolveTargetVendor('Newtons');
      setVendorName(vendor);
      if (errors.vendor) setErrors((prev) => ({ ...prev, vendor: '' }));
      if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
      setTimeout(() => amountInputRef.current?.focus(), 50);
    } else if (category === 'packs') {
      setItemDescription('Packs');
      if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
      setTimeout(() => amountInputRef.current?.focus(), 50);
    }
  };

  const selectedQuickCategoryValue: 'misc' | 'comics' | 'accessories' | 'packs' | 'custom' = isMiscellaneous
    ? 'misc'
    : itemDescription.toLowerCase() === 'comics'
    ? 'comics'
    : itemDescription.toLowerCase() === 'accessories'
    ? 'accessories'
    : itemDescription.toLowerCase() === 'packs'
    ? 'packs'
    : 'custom';

  const selectedDiscountDropdownValue = (() => {
    if (customDealMode === 'flat') return 'custom-flat';
    if (customDealMode === 'bundle') return 'custom-bundle';
    if (!activeDiscount) return 'none';
    if (activeDiscount.kind === 'percent') return `pct-${activeDiscount.value}`;
    if (activeDiscount.kind === 'flat') {
      const isPreset = (QUICK_DISCOUNT_FLATS as readonly number[]).includes(activeDiscount.value);
      return isPreset ? `flat-${activeDiscount.value}` : 'custom-flat';
    }
    if (activeDiscount.kind === 'bundle') {
      const match = QUICK_BUNDLE_PRESETS.find((b) => b.price === activeDiscount.targetPrice);
      return match ? `bundle-${match.price}` : 'custom-bundle';
    }
    return 'none';
  })();

  const handleSelectQuickDiscount = (value: string) => {
    if (value === 'none') {
      setActiveDiscount(null);
      setCustomDealMode('none');
      setCustomDealInput('');
      return;
    }

    if (value === 'custom-flat') {
      setCustomDealMode('flat');
      return;
    }

    if (value === 'custom-bundle') {
      setCustomDealMode('bundle');
      return;
    }

    setCustomDealMode('none');
    setCustomDealInput('');

    if (value.startsWith('pct-')) {
      const pct = Number(value.replace('pct-', ''));
      if (pct > 0) {
        setActiveDiscount({ kind: 'percent', value: pct, label: `${pct}% Off` });
      }
      return;
    }

    if (value.startsWith('flat-')) {
      const amt = Number(value.replace('flat-', ''));
      if (amt > 0) {
        setActiveDiscount({ kind: 'flat', value: amt, label: `-£${amt} Off` });
      }
      return;
    }

    if (value.startsWith('bundle-')) {
      const targetPrice = Number(value.replace('bundle-', ''));
      const bundle = QUICK_BUNDLE_PRESETS.find((b) => b.price === targetPrice);
      if (!bundle) return;

      if (basketItems.length === 0 && currentFieldAmount <= 0) {
        if (!itemDescription.trim() && !isMiscellaneous) {
          setItemDescription(`Bundle (${bundle.label})`);
        }
        setAmount(bundle.price.toFixed(2));
        setActiveDiscount(null);
        if (errors.item || errors.amount) {
          setErrors((prev) => ({ ...prev, item: '', amount: '' }));
        }
      } else {
        setActiveDiscount({
          kind: 'bundle',
          targetPrice: bundle.price,
          label: `Bundle: ${bundle.label}`,
        });
      }
    }
  };

  const validateCurrentItemFields = (): boolean => {
    const errs: { [key: string]: string } = {};

    if (!vendorName.trim()) {
      errs.vendor = 'Please select a vendor from the dropdown';
    }

    if (isConnorVendor(vendorName)) {
      if (isMiscellaneous || !isValidFourDigitItemNumber(itemDescription)) {
        errs.item = 'For Connor, Miscellaneous cannot be used — enter a 4-digit number (e.g. 1234).';
      }
    } else if (!isMiscellaneous && !itemDescription.trim()) {
      errs.item = 'Item description is required (or tick Miscellaneous)';
    }

    const numAmount = parseFloat(amount);
    if (!amount || isNaN(numAmount) || numAmount <= 0) {
      errs.amount = 'Valid sale amount greater than £0 is required';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAddCurrentToBasket = () => {
    if (!validateCurrentItemFields()) return;

    const numAmount = Math.round(parseFloat(amount) * 100) / 100;
    const finalItemDesc = isMiscellaneous ? 'Miscellaneous' : itemDescription.trim();

    const newItem: BasketItemInput = {
      id: 'bkt_' + Math.random().toString(36).substring(2, 9),
      salesmanName: vendorName.trim(),
      itemDescription: finalItemDesc,
      isMiscellaneous,
      amount: numAmount,
    };

    setBasketItems((prev) => [...prev, newItem]);
    if (!isMiscellaneous) {
      setItemDescription('');
    }
    setAmount('');
    setErrors({});
    setTimeout(() => {
      if (isMiscellaneous) amountInputRef.current?.focus();
      else itemInputRef.current?.focus();
    }, 50);
  };

  const handleRemoveBasketItem = (id: string) => {
    setBasketItems((prev) => prev.filter((item) => item.id !== id));
    setErrors((prev) => ({ ...prev, split: '', checkout: '' }));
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
    if (errors.split) setErrors((prev) => ({ ...prev, split: '' }));
  };

  const syncNonTillPaymentMode = (nextCreditAmt: number, nextGiftAmt: number) => {
    const totalApplied = Math.round((nextCreditAmt + nextGiftAmt) * 100) / 100;
    if (totalApplied <= 0) {
      if (paymentMode === 'traded_out') setPaymentMode('card');
      if (paymentMode === 'split') {
        setSplitAmounts((prev) => ({ ...prev, traded_out: '' }));
      }
      return;
    }

    const total = checkoutTargetTotal;
    if (total > 0 && totalApplied >= total - 0.004) {
      setPaymentMode('traded_out');
    } else {
      setPaymentMode('split');
      setSplitAmounts((prev) => ({
        ...prev,
        traded_out: totalApplied.toFixed(2),
      }));
    }
  };

  const handleApplyStoreCredit = (
    selection: { customer: StoreCreditCustomer; amountToUse: number } | null
  ) => {
    setStoreCreditSelection(selection);
    setErrors((prev) => ({ ...prev, split: '', checkout: '' }));
    syncNonTillPaymentMode(selection?.amountToUse || 0, giftCardSelection?.amountToUse || 0);
  };

  const handleApplyGiftCard = (
    selection: { card: GiftCardRecord; amountToUse: number } | null
  ) => {
    setGiftCardSelection(selection);
    setErrors((prev) => ({ ...prev, split: '', checkout: '' }));
    syncNonTillPaymentMode(storeCreditSelection?.amountToUse || 0, selection?.amountToUse || 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Determine items to check out:
    // If basket has items, check out the basket; if basket is empty, validate & use single item form.
    let itemsToCheckout: BasketItemInput[] = [...basketItems];

    if (itemsToCheckout.length === 0) {
      if (!validateCurrentItemFields()) return;
      const numAmount = Math.round(parseFloat(amount) * 100) / 100;
      const finalItemDesc = isMiscellaneous ? 'Miscellaneous' : itemDescription.trim();
      itemsToCheckout = [
        {
          id: 'single_' + Date.now(),
          salesmanName: vendorName.trim(),
          itemDescription: finalItemDesc,
          isMiscellaneous,
          amount: numAmount,
        },
      ];
    }

    const rawTotalVal = Math.round(itemsToCheckout.reduce((s, i) => s + i.amount, 0) * 100) / 100;
    const submitPricing = calculateCheckoutPricing(rawTotalVal, activeDiscount);
    const totalVal = submitPricing.finalTotal;
    const discountPayload =
      submitPricing.discountAmount > 0 && submitPricing.discountLabel
        ? {
            label: submitPricing.discountLabel,
            amount: submitPricing.discountAmount,
            originalSubtotal: submitPricing.rawSubtotal,
          }
        : undefined;

    // Validate Store Credit if applied
    let storeCreditPayload: { customerId: string; amount: number } | undefined;
    if (storeCreditSelection && storeCreditSelection.amountToUse > 0) {
      const creditUsed = Math.round(Math.min(storeCreditSelection.amountToUse, totalVal) * 100) / 100;
      if (creditUsed > 0) {
        storeCreditPayload = {
          customerId: storeCreditSelection.customer.id,
          amount: creditUsed,
        };
      }
    }

    // Validate Gift Card if applied
    let giftCardPayload: { cardId: string; amount: number } | undefined;
    if (giftCardSelection && giftCardSelection.amountToUse > 0) {
      const remainingAfterCredit = Math.max(
        0,
        Math.round((totalVal - (storeCreditPayload?.amount || 0)) * 100) / 100
      );
      const giftUsed = Math.round(Math.min(giftCardSelection.amountToUse, remainingAfterCredit) * 100) / 100;
      if (giftUsed > 0) {
        giftCardPayload = {
          cardId: giftCardSelection.card.id,
          amount: giftUsed,
        };
      }
    }

    const totalNonTillCredit =
      Math.round(((storeCreditPayload?.amount || 0) + (giftCardPayload?.amount || 0)) * 100) / 100;

    // Validate Split Payments if split mode selected
    let payments: SplitPaymentBreakdown;
    if (paymentMode === 'split') {
      const c = Math.max(0, Math.round((parseFloat(splitAmounts.cash) || 0) * 100) / 100);
      const d = Math.max(0, Math.round((parseFloat(splitAmounts.card) || 0) * 100) / 100);
      const o = Math.max(0, Math.round((parseFloat(splitAmounts.online) || 0) * 100) / 100);
      const t = Math.max(0, Math.round((parseFloat(splitAmounts.traded_out) || 0) * 100) / 100);
      const enteredSum = Math.round((c + d + o + t) * 100) / 100;

      if (Math.abs(enteredSum - totalVal) >= 0.005) {
        setErrors((prev) => ({
          ...prev,
          split: `Split amounts (£${enteredSum.toFixed(2)}) must equal checkout total (£${totalVal.toFixed(2)}).`,
        }));
        return;
      }

      if (totalNonTillCredit > 0 && t < totalNonTillCredit - 0.004) {
        const appliedLabels = [
          storeCreditPayload ? 'store credit' : null,
          giftCardPayload ? 'gift card' : null,
        ]
          .filter(Boolean)
          .join(' + ');
        setErrors((prev) => ({
          ...prev,
          split: `Trade Out / Credit / Gift leg (£${t.toFixed(2)}) must be at least £${totalNonTillCredit.toFixed(2)} to match applied ${appliedLabels}.`,
        }));
        return;
      }

      payments = { cash: c, card: d, online: o, traded_out: t };
    } else {
      if (totalNonTillCredit > 0 && paymentMode !== 'traded_out') {
        // Ensure non-till credit/gift card leg is tracked properly when partial/full credit or gift card was applied
        if (totalNonTillCredit >= totalVal - 0.004) {
          payments = { traded_out: totalVal };
        } else {
          const rem = Math.round((totalVal - totalNonTillCredit) * 100) / 100;
          payments = { traded_out: totalNonTillCredit, [paymentMode]: rem };
        }
      } else {
        payments = { [paymentMode]: totalVal };
      }
    }

    setIsCheckingOut(true);
    try {
      const isSinglePurePayment =
        itemsToCheckout.length === 1 &&
        paymentMode !== 'split' &&
        (totalNonTillCredit <= 0 || (paymentMode === 'traded_out' && totalNonTillCredit >= totalVal - 0.004));

      if (isSinglePurePayment) {
        const single = itemsToCheckout[0];
        onSubmitSale({
          salesmanName: single.salesmanName,
          itemDescription: single.itemDescription,
          isMiscellaneous: single.isMiscellaneous,
          amount: totalVal,
          originalAmount: discountPayload ? discountPayload.originalSubtotal : undefined,
          discountAmount: discountPayload ? discountPayload.amount : undefined,
          discountLabel: discountPayload ? discountPayload.label : undefined,
          paymentMethod: paymentMode as PaymentMethod,
          notes: notes.trim() || undefined,
          storeCredit: storeCreditPayload,
          giftCard: giftCardPayload,
        });
      } else if (onCheckoutBasket) {
        await onCheckoutBasket({
          items: itemsToCheckout,
          payments,
          notes: notes.trim() || undefined,
          discount: discountPayload,
          storeCredit: storeCreditPayload,
          giftCard: giftCardPayload,
        });
      } else {
        await cloudDb.insertBasketCheckout({
          items: itemsToCheckout,
          payments,
          dateKey: currentDateKey,
          notes: notes.trim() || undefined,
          discount: discountPayload,
          storeCredit: storeCreditPayload,
          giftCard: giftCardPayload,
        });
      }

      const methodSummary =
        storeCreditPayload && giftCardPayload
          ? `GIFT CARD (#${giftCardSelection!.card.barcode}) + CREDIT`
          : giftCardPayload
          ? `GIFT CARD (#${giftCardSelection!.card.barcode})`
          : storeCreditPayload
          ? `STORE CREDIT (${storeCreditSelection!.customer.name})`
          : paymentMode === 'split'
          ? 'SPLIT PAYMENT'
          : paymentMode === 'traded_out'
          ? 'TRADE OUT'
          : paymentMode.toUpperCase();

      const itemSummaryText =
        itemsToCheckout.length > 1
          ? `Basket (${itemsToCheckout.length} items)`
          : `${itemsToCheckout[0].salesmanName} • ${itemsToCheckout[0].itemDescription}`;

      const receiptTimestamp = Date.now();
      const paymentParts = (['cash', 'card', 'online', 'traded_out'] as PaymentMethod[])
        .filter((m) => (payments[m] || 0) > 0)
        .map((m) => `${formatPaymentMethodLabel(m)} ${formatCurrency(payments[m] || 0)}`);
      const receiptPaymentLabel =
        paymentParts.length > 1
          ? paymentParts.join(' + ')
          : formatPaymentMethodLabel(paymentMode === 'split' ? 'card' : paymentMode);

      const rawSubtotalVal = Math.round(itemsToCheckout.reduce((s, i) => s + i.amount, 0) * 100) / 100;
      setLastReceipt({
        receiptNumber: generateReceiptRef(itemsToCheckout[0]?.id || 'sale', receiptTimestamp),
        timestamp: receiptTimestamp,
        dateKey: currentDateKey,
        items: itemsToCheckout.map((i) => ({
          description: i.itemDescription,
          vendorName: i.salesmanName,
          amount: i.amount,
        })),
        subtotal: discountPayload ? discountPayload.originalSubtotal : rawSubtotalVal,
        discountAmount: discountPayload ? discountPayload.amount : 0,
        discountLabel: discountPayload?.label,
        storeCreditUsed: storeCreditPayload ? storeCreditPayload.amount : 0,
        storeCreditCustomerName: storeCreditSelection?.customer.name,
        giftCardUsed: giftCardPayload ? giftCardPayload.amount : 0,
        giftCardBarcode: giftCardSelection?.card.barcode,
        totalPaid: totalVal,
        paymentLabel: receiptPaymentLabel,
        operatorName: getDeviceOperator() || undefined,
        notes: notes.trim() || undefined,
      });

      setLastRecordedInfo(`${itemSummaryText} • £${totalVal.toFixed(2)} (${methodSummary})`);
      setShowSuccessBadge(true);
      setTimeout(() => {
        setShowSuccessBadge(false);
      }, 6000);

      // Reset form & basket (keep 4-digit prompt if Connor remains selected; otherwise default back to Miscellaneous)
      setBasketItems([]);
      setStoreCreditSelection(null);
      setGiftCardSelection(null);
      setActiveDiscount(null);
      setCustomDealMode('none');
      setCustomDealInput('');
      if (isConnorVendor(vendorName)) {
        setIsMiscellaneous(false);
        setItemDescription('');
      } else {
        setIsMiscellaneous(true);
        setItemDescription('Miscellaneous');
      }
      setAmount('');
      setNotes('');
      setSplitAmounts({ cash: '', card: '', online: '', traded_out: '' });
      if (paymentMode === 'split' || (paymentMode === 'traded_out' && totalNonTillCredit > 0)) {
        setPaymentMode('card');
      }
      setErrors({});

      setTimeout(() => {
        if (isConnorVendor(vendorName)) {
          itemInputRef.current?.focus();
        } else {
          amountInputRef.current?.focus();
        }
      }, 50);
    } catch (err: any) {
      setErrors((prev) => ({ ...prev, checkout: err?.message || 'Failed to complete checkout.' }));
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleCreateInlineVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineVendorName.trim()) return;
    const clean = inlineVendorName.trim();
    if (handleAddVendor) {
      handleAddVendor(clean);
    } else {
      cloudDb.addVendor(clean);
    }
    handleSelectVendor(clean, false);
    setInlineVendorName('');
    setIsAddingInline(false);
  };

  const hasUnsavedItemInput =
    basketItems.length > 0 && (Boolean(itemDescription.trim() && !isMiscellaneous) || currentFieldAmount > 0);

  const nonTillCreditApplied =
    Math.round(
      ((storeCreditSelection?.amountToUse || 0) + (giftCardSelection?.amountToUse || 0)) * 100
    ) / 100;

  const toggleTicketDrawer = (drawer: 'discount' | 'credit' | 'note') => {
    setActiveTicketDrawer((prev) => (prev === drawer ? 'none' : drawer));
  };

  const quickCategoryButtons: Array<{
    id: 'misc' | 'packs' | 'accessories' | 'comics' | 'custom';
    label: string;
    disabled?: boolean;
  }> = [
    { id: 'misc', label: 'MISC', disabled: isConnorSelected },
    { id: 'packs', label: 'PACKS', disabled: isConnorSelected },
    { id: 'accessories', label: 'ACCESSORIES' },
    { id: 'comics', label: 'COMICS' },
    { id: 'custom', label: isConnorSelected ? '4-DIGIT CODE' : 'CUSTOM' },
  ];

  return (
    <div
      className="bg-white rounded-2xl border border-zinc-300 shadow-sm overflow-hidden relative"
      id="card-new-sale-form"
    >
      {/* Slim Dark POS Terminal Bezel Header */}
      <div className="bg-zinc-950 text-white px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b border-zinc-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs sm:text-sm font-black tracking-tight uppercase text-white whitespace-nowrap">
            POS Register
          </span>
          <span className="text-zinc-600 hidden sm:inline">·</span>
          <span className="text-[11px] font-semibold text-zinc-400 truncate hidden sm:inline">
            {vendorName ? (
              <>
                Active vendor: <strong className="text-emerald-400 uppercase">{vendorName}</strong>
              </>
            ) : (
              'Tap vendor, enter price, charge'
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {lastReceipt && (
            <button
              type="button"
              id="btn-form-open-last-receipt"
              onClick={() => setIsReceiptModalOpen(true)}
              className="h-8 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[11px] font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Send WhatsApp or SMS receipt for the last sale"
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>{showSuccessBadge ? 'Send Receipt' : 'Last Receipt'}</span>
            </button>
          )}

          {onNavigateToTrades && (
            <button
              type="button"
              id="btn-jump-to-trades"
              onClick={onNavigateToTrades}
              className="h-8 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Trade In</span>
            </button>
          )}

          {handleOpenManageVendors && (
            <button
              type="button"
              id="btn-open-manage-vendors-top"
              onClick={handleOpenManageVendors}
              className="h-8 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Manage vendor names and assigned colors"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Vendors</span>
            </button>
          )}

          <button
            type="button"
            id="btn-form-sound-toggle"
            onClick={toggleSound}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-zinc-900 border-emerald-500/50 text-emerald-300 hover:bg-zinc-800'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
            title={soundEnabled ? 'Checkout sound is ON (click to mute)' : 'Checkout sound is OFF (click to turn on)'}
            aria-label="Toggle checkout chime sound"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Instant Checkout Success Strip */}
      {showSuccessBadge && (
        <div
          id="banner-sale-recorded-success"
          className="bg-emerald-950 text-white px-4 py-2.5 border-b border-emerald-500/40 flex flex-wrap items-center justify-between gap-2 animate-fade-in"
        >
          <div className="flex items-center gap-2 min-w-0 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Logged: {lastRecordedInfo}</span>
          </div>
          {lastReceipt && (
            <button
              type="button"
              id="btn-new-sale-send-receipt"
              onClick={() => setIsReceiptModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-black transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>Send Receipt (WhatsApp / Text)</span>
            </button>
          )}
        </div>
      )}

      {/* Two-Pane POS Register Body */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: Vendor Tile Bank, Item Category Bar & Tactile Price Keypad */}
        <div className="lg:col-span-7 p-3.5 sm:p-5 bg-zinc-50/75 lg:border-r border-zinc-200 space-y-4">
          {/* 1. Vendor Tile Grid (Full-color ALL CAPS boxes, top-seller order, Owen( NO STICKER) locked 1st) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="select-vendor-name" className="text-[11px] font-black uppercase tracking-wider text-zinc-700">
                1. Vendor <span className="text-rose-600">*</span>
              </label>
              {!isAddingInline ? (
                <button
                  type="button"
                  id="btn-inline-add-vendor"
                  onClick={() => setIsAddingInline(true)}
                  className="text-[11px] font-extrabold text-zinc-700 hover:text-zinc-950 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Vendor</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingInline(false);
                    setInlineVendorName('');
                  }}
                  className="text-[11px] font-bold text-zinc-500 hover:text-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            {isAddingInline && (
              <div className="p-2.5 rounded-xl bg-white border border-zinc-300 flex items-center gap-2 animate-fade-in">
                <input
                  type="text"
                  id="input-inline-vendor-name"
                  value={inlineVendorName}
                  onChange={(e) => setInlineVendorName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateInlineVendor(e);
                    }
                  }}
                  placeholder="Enter vendor name..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-bold rounded-lg border border-zinc-300 focus:outline-hidden focus:border-zinc-900"
                  autoFocus
                />
                <button
                  type="button"
                  id="btn-save-inline-vendor"
                  onClick={handleCreateInlineVendor}
                  disabled={!inlineVendorName.trim()}
                  className="px-3 min-h-[36px] rounded-lg bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-black cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}

            <div
              id="select-vendor-name"
              role="radiogroup"
              aria-label="Select vendor"
              className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 w-full rounded-xl transition-all ${
                errors.vendor ? 'p-1.5 bg-rose-50/70 ring-1 ring-rose-400' : ''
              }`}
            >
              {knownVendors.length === 0 ? (
                <div className="col-span-full p-4 rounded-xl border border-dashed border-zinc-300 text-center text-xs text-zinc-500">
                  No vendors yet — click New Vendor above.
                </div>
              ) : (
                knownVendors.map((vendor) => {
                  const isSelected = vendorName.toLowerCase() === vendor.toLowerCase();
                  const color = cloudDb.getVendorColor(vendor);
                  const box = getVendorBoxPresentation(color, isSelected, 'light');
                  return (
                    <button
                      key={vendor}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      id={`btn-form-vendor-quick-${vendor.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                      onClick={() => handleSelectVendor(vendor, true)}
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
            {errors.vendor && <p className="text-xs font-bold text-rose-600">{errors.vendor}</p>}
          </div>

          {/* 2. Quick Category Segmented Bar + Item Input */}
          <div className="space-y-2 pt-2 border-t border-zinc-200/80">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label
                htmlFor="input-item-sold"
                className="text-[11px] font-black uppercase tracking-wider text-zinc-700"
              >
                2. {isConnorSelected ? '4-Digit Item Number (Connor)' : 'Item / Category'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              {isConnorSelected && (
                <span
                  className={`text-[11px] font-black tabular-nums ${
                    isConnorCodeValid ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  Connor rule: {itemDescription.trim().length}/4 digits
                </span>
              )}
            </div>

            {/* Tactile POS Category Buttons */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {quickCategoryButtons.map((cat) => {
                const isActive = selectedQuickCategoryValue === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    id={`btn-quick-category-${cat.id}`}
                    disabled={cat.disabled}
                    onClick={() => handleSelectQuickCategory(cat.id)}
                    className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wide border transition-all cursor-pointer whitespace-nowrap truncate ${
                      isActive
                        ? 'bg-zinc-950 text-white border-zinc-950 shadow-xs'
                        : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-500 hover:text-zinc-950'
                    } disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Item / Connor 4-Digit Field */}
            <div className="relative">
              <Tag className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
              <input
                ref={itemInputRef}
                id="input-item-sold"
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
                  if (errors.item) setErrors((prev) => ({ ...prev, item: '' }));
                }}
                placeholder={
                  isConnorSelected
                    ? 'Enter 4-digit code (e.g. 1234)'
                    : isMiscellaneous
                    ? 'Miscellaneous'
                    : 'e.g. 151 Booster Pack, PSA 10 Pikachu, Binder...'
                }
                className={`w-full pl-9 ${isConnorSelected ? 'pr-20 font-mono font-black tracking-widest' : 'pr-16'} py-2.5 text-sm font-bold rounded-xl border transition-all ${
                  !isConnorSelected && isMiscellaneous
                    ? 'bg-zinc-100 text-zinc-500 border-zinc-200 cursor-not-allowed'
                    : isConnorSelected && isConnorCodeValid
                    ? 'bg-white border-emerald-500 text-zinc-950 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30'
                    : errors.item
                    ? 'bg-white border-rose-400 text-zinc-950 focus:outline-hidden focus:ring-2 focus:ring-rose-500/20'
                    : 'bg-white border-zinc-300 text-zinc-950 focus:outline-hidden focus:border-zinc-900'
                }`}
              />
              {!isConnorSelected && (
                <button
                  type="button"
                  onClick={() => handleToggleMisc(!isMiscellaneous)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg text-[10px] font-black uppercase bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border border-zinc-300 cursor-pointer"
                >
                  {isMiscellaneous ? 'Edit' : 'Misc'}
                </button>
              )}
              {isConnorSelected && (
                <span
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-black px-2 py-0.5 rounded-md tabular-nums ${
                    isConnorCodeValid
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {itemDescription.trim().length}/4{isConnorCodeValid ? ' ✓' : ''}
                </span>
              )}
            </div>
            {errors.item && <p className="text-xs font-bold text-rose-600">{errors.item}</p>}
          </div>

          {/* 3. POS LCD Price Screen + Built-in Tactile Keypad */}
          <div className="space-y-2.5 pt-2 border-t border-zinc-200/80">
            <label
              htmlFor="input-sale-amount"
              className="block text-[11px] font-black uppercase tracking-wider text-zinc-700"
            >
              3. Price Keypad (£) <span className="text-rose-600">*</span>
            </label>

            {/* Dark LCD Price Display + Add to Ticket Button */}
            <div className="flex items-stretch gap-2">
              <div className="relative flex-1 min-w-0">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-2xl font-black text-emerald-400 font-mono pointer-events-none">
                  £
                </span>
                <input
                  ref={amountInputRef}
                  id="input-sale-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                  }}
                  placeholder="0.00"
                  className={`w-full pl-9 pr-3.5 py-3 text-right text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-tight rounded-xl border-2 bg-zinc-950 text-emerald-400 placeholder-zinc-600 focus:outline-hidden ${
                    errors.amount
                      ? 'border-rose-500'
                      : 'border-zinc-800 focus:border-emerald-500'
                  }`}
                />
              </div>

              <button
                type="button"
                id="btn-add-to-basket"
                onClick={handleAddCurrentToBasket}
                className="min-h-[54px] px-3.5 sm:px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                title="Add item to multi-item customer ticket"
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>+ Add Item</span>
              </button>
            </div>
            {errors.amount && <p className="text-xs font-bold text-rose-600">{errors.amount}</p>}

            {/* Tactile POS Numeric Keypad */}
            <PosKeypad
              value={amount}
              onChange={(nextVal) => {
                setAmount(nextVal);
                if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
              }}
              theme="light"
            />
          </div>
        </div>

        {/* RIGHT PANE: Dark Hardware POS Order Ticket & Payment Tender Pad */}
        <div className="lg:col-span-5 bg-zinc-950 text-white p-3.5 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            {/* Ticket Total LCD Readout */}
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
                    onClick={() => {
                      setBasketItems([]);
                      setActiveDiscount(null);
                    }}
                    className="text-rose-400 hover:text-rose-300 font-black cursor-pointer"
                  >
                    Clear Ticket
                  </button>
                )}
              </div>

              <div className="flex items-baseline justify-between gap-2 pt-0.5">
                <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                  Total Due
                </span>
                <div className="flex items-baseline gap-2 min-w-0">
                  {pricing.discountAmount > 0 && (
                    <span className="text-sm font-bold text-zinc-500 line-through tabular-nums">
                      {formatCurrency(pricing.rawSubtotal)}
                    </span>
                  )}
                  <span className="text-3xl sm:text-4xl font-black font-mono tabular-nums text-emerald-400 tracking-tight">
                    {formatCurrency(checkoutTargetTotal)}
                  </span>
                </div>
              </div>

              {(pricing.discountAmount > 0 || nonTillCreditApplied > 0) && (
                <div className="pt-1.5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                  {pricing.discountAmount > 0 && (
                    <span className="text-amber-300 tabular-nums">
                      {pricing.discountLabel}: -{formatCurrency(pricing.discountAmount)}
                    </span>
                  )}
                  {nonTillCreditApplied > 0 && (
                    <span className="text-cyan-300 tabular-nums">
                      Credit / Gift Applied: -{formatCurrency(nonTillCreditApplied)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Live Ticket Tape (Basket Items OR Single-Item Live Preview) */}
            <div
              id="panel-sale-basket"
              className="rounded-xl bg-zinc-900/70 border border-zinc-800 overflow-hidden"
            >
              {basketItems.length > 0 ? (
                <div className="max-h-44 overflow-y-auto divide-y divide-zinc-800/80">
                  {basketItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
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
                  {hasUnsavedItemInput && (
                    <div className="px-3 py-2 bg-amber-950/60 text-[11px] font-semibold text-amber-200 flex items-center justify-between gap-2">
                      <span>Unsaved item on pad</span>
                      <button
                        type="button"
                        onClick={handleAddCurrentToBasket}
                        className="font-black text-amber-300 underline cursor-pointer shrink-0"
                      >
                        + Add Now
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-3.5 py-3 flex items-center justify-between gap-3">
                  {vendorName || currentFieldAmount > 0 ? (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        {vendorName && (
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                            style={getVendorSwatchStyle(cloudDb.getVendorColor(vendorName))}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-black uppercase text-white truncate">
                            {vendorName || 'Select a vendor'}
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
                      Select a vendor &amp; punch price on the left pad
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Compact Ticket Adjustment Drawer Triggers (Discount, Credit/Gift, Note) */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  id="btn-pos-drawer-discount"
                  onClick={() => toggleTicketDrawer('discount')}
                  className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    activeTicketDrawer === 'discount' || activeDiscount
                      ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  }`}
                >
                  <Percent className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{activeDiscount ? activeDiscount.label : 'Discount'}</span>
                </button>

                <button
                  type="button"
                  id="btn-pos-drawer-credit"
                  onClick={() => toggleTicketDrawer('credit')}
                  className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    activeTicketDrawer === 'credit' || nonTillCreditApplied > 0
                      ? 'bg-cyan-400/20 border-cyan-400/70 text-cyan-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {nonTillCreditApplied > 0 ? `-£${nonTillCreditApplied.toFixed(0)}` : 'Credit/Gift'}
                  </span>
                </button>

                <button
                  type="button"
                  id="btn-pos-drawer-note"
                  onClick={() => toggleTicketDrawer('note')}
                  className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    activeTicketDrawer === 'note' || notes.trim()
                      ? 'bg-indigo-400/20 border-indigo-400/70 text-indigo-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{notes.trim() ? 'Note Added' : 'Note'}</span>
                </button>
              </div>

              {/* Drawer: Discounts & Bundle Deals */}
              {activeTicketDrawer === 'discount' && (
                <div className="p-3 rounded-xl bg-zinc-900 border border-amber-500/40 space-y-2.5 animate-fade-in">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Discount or Bundle Deal</span>
                    </span>
                    {activeDiscount && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDiscount(null);
                          setCustomDealMode('none');
                          setCustomDealInput('');
                        }}
                        className="text-[11px] font-bold text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <select
                      id="select-quick-discount"
                      value={selectedDiscountDropdownValue}
                      onChange={(e) => handleSelectQuickDiscount(e.target.value)}
                      className="w-full appearance-none pl-3 pr-8 py-2 rounded-lg border border-zinc-700 bg-zinc-950 text-xs font-bold text-white focus:outline-hidden focus:border-amber-400 cursor-pointer"
                    >
                      <option value="none">No discount / Standard price</option>
                      <optgroup label="Percentage Off">
                        {QUICK_DISCOUNT_PERCENTS.map((pct) => (
                          <option key={`pct-${pct}`} value={`pct-${pct}`} disabled={rawCheckoutSubtotal <= 0}>
                            -{pct}% Off
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Flat £ Off">
                        {QUICK_DISCOUNT_FLATS.map((amt) => (
                          <option key={`flat-${amt}`} value={`flat-${amt}`} disabled={rawCheckoutSubtotal <= amt}>
                            -£{amt} Off
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Bundle Deals">
                        {QUICK_BUNDLE_PRESETS.map((bundle) => (
                          <option key={`bundle-${bundle.price}`} value={`bundle-${bundle.price}`}>
                            Bundle: {bundle.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Custom Deal">
                        <option value="custom-flat">Custom -£ Off...</option>
                        <option value="custom-bundle">Custom Bundle Price £...</option>
                      </optgroup>
                    </select>
                    <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {customDealMode !== 'none' && (
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">
                          £
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={customDealInput}
                          onChange={(e) => setCustomDealInput(e.target.value)}
                          placeholder={customDealMode === 'flat' ? 'Amount off...' : 'Bundle total...'}
                          className="w-full pl-6 pr-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-bold text-white tabular-nums"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!parseFloat(customDealInput) || parseFloat(customDealInput) <= 0}
                        onClick={() => {
                          const val = parseFloat(customDealInput);
                          if (!val || val <= 0) return;
                          if (customDealMode === 'flat') {
                            setActiveDiscount({ kind: 'flat', value: val, label: `-£${val.toFixed(2)} Off` });
                          } else if (basketItems.length === 0 && currentFieldAmount <= 0) {
                            if (!itemDescription.trim() && !isMiscellaneous) {
                              setItemDescription(`Custom Bundle (£${val.toFixed(2)})`);
                            }
                            setAmount(val.toFixed(2));
                            setActiveDiscount(null);
                          } else {
                            setActiveDiscount({
                              kind: 'bundle',
                              targetPrice: val,
                              label: `Bundle: £${val.toFixed(2)}`,
                            });
                          }
                          setCustomDealInput('');
                          setCustomDealMode('none');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 text-xs font-black cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Drawer: Store Credit & Gift Card */}
              {activeTicketDrawer === 'credit' && (
                <div className="p-2.5 rounded-xl bg-white text-zinc-900 space-y-2.5 animate-fade-in">
                  <StoreCreditCheckoutPicker
                    theme="light"
                    checkoutTotal={checkoutTargetTotal}
                    selectedCustomerId={storeCreditSelection?.customer.id || null}
                    appliedAmount={storeCreditSelection?.amountToUse || 0}
                    onApplyStoreCredit={handleApplyStoreCredit}
                  />
                  <GiftCardCheckoutPicker
                    theme="light"
                    checkoutTotal={checkoutTargetTotal}
                    maxAllowedAmount={Math.max(0, checkoutTargetTotal - (storeCreditSelection?.amountToUse || 0))}
                    selectedCardId={giftCardSelection?.card.id || null}
                    appliedAmount={giftCardSelection?.amountToUse || 0}
                    onApplyGiftCard={handleApplyGiftCard}
                    onOpenGiftCardsTab={onOpenGiftCardsTab}
                  />
                </div>
              )}

              {/* Drawer: Sale Note */}
              {activeTicketDrawer === 'note' && (
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-indigo-500/40 animate-fade-in">
                  <input
                    id="input-sale-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional notes or receipt memo..."
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-medium text-white placeholder-zinc-500 focus:outline-hidden focus:border-indigo-400"
                    autoFocus
                  />
                </div>
              )}
            </div>

            {/* 4. Tactile 2x2 Payment Tender Pad */}
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                Payment Tender
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  id="btn-payment-cash"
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
                  id="btn-payment-card"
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
                  id="btn-payment-traded-out"
                  onClick={() => setPaymentMode('traded_out')}
                  className={`min-h-[52px] px-3 py-2.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                    paymentMode === 'traded_out'
                      ? 'bg-amber-400 border-amber-200 text-zinc-950 shadow-md shadow-amber-500/20'
                      : 'bg-zinc-900 border-zinc-800 text-amber-300 hover:border-amber-500/50 hover:bg-zinc-800'
                  }`}
                  title="Item traded out from vendor's inventory/till"
                >
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider">Trade Out</div>
                    <div className={`text-[10px] font-bold ${paymentMode === 'traded_out' ? 'text-zinc-900' : 'text-zinc-400'}`}>
                      Trade / Credit
                    </div>
                  </div>
                  <ArrowLeftRight className="w-5 h-5 shrink-0" />
                </button>

                <button
                  type="button"
                  id="btn-payment-split"
                  onClick={() => setPaymentMode('split')}
                  className={`min-h-[52px] px-3 py-2.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 ${
                    paymentMode === 'split'
                      ? 'bg-cyan-400 border-cyan-200 text-zinc-950 shadow-md shadow-cyan-500/20'
                      : 'bg-zinc-900 border-zinc-800 text-cyan-300 hover:border-cyan-500/50 hover:bg-zinc-800'
                  }`}
                  title="Split payment across Cash, Card, or Trade Out"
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

            {/* Split Payment Breakdown (when Split Pay is active) */}
            {paymentMode === 'split' && (
              <div
                id="panel-split-payment"
                className="rounded-xl bg-zinc-900 border border-cyan-500/45 p-3 space-y-2.5 animate-fade-in"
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
                      {
                        key: 'traded_out',
                        label: giftCardSelection || storeCreditSelection ? 'Credit/Trade' : 'Trade',
                      },
                    ] as const
                  ).map(({ key, label }) => (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold uppercase text-zinc-400">{label}</label>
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
                        onChange={(e) => {
                          setSplitAmounts((prev) => ({ ...prev, [key]: e.target.value }));
                          if (errors.split) setErrors((prev) => ({ ...prev, split: '' }));
                        }}
                        placeholder="0.00"
                        className="w-full px-2 py-1.5 text-xs font-black font-mono tabular-nums rounded-lg border border-zinc-700 bg-zinc-950 text-white focus:outline-hidden focus:border-cyan-400"
                      />
                    </div>
                  ))}
                </div>

                {errors.split && <p className="text-xs font-bold text-rose-400">{errors.split}</p>}
              </div>
            )}

            {errors.checkout && (
              <div className="p-2.5 rounded-xl bg-rose-950 border border-rose-500/60 text-xs font-bold text-rose-200">
                {errors.checkout}
              </div>
            )}
          </div>

          {/* Dominant Hardware POS CHARGE Button */}
          <div className="pt-2 border-t border-zinc-800">
            <button
              type="submit"
              id="btn-submit-new-sale"
              disabled={isCheckingOut}
              className="w-full min-h-[58px] px-4 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] disabled:opacity-50 text-zinc-950 font-black text-base sm:text-lg tracking-tight shadow-lg shadow-emerald-500/20 transition-all cursor-pointer flex items-center justify-center gap-2.5 whitespace-nowrap"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 stroke-[2.75]" />
              <span className="truncate font-mono tabular-nums">
                {isCheckingOut
                  ? 'PROCESSING...'
                  : basketItems.length > 0
                  ? `CHARGE BASKET (${basketItems.length}) · ${formatCurrency(checkoutTargetTotal)}`
                  : paymentMode === 'split'
                  ? `CHARGE SPLIT · ${formatCurrency(checkoutTargetTotal)}`
                  : `CHARGE ${formatCurrency(checkoutTargetTotal)}`}
              </span>
            </button>
          </div>
        </div>
      </form>

      <CustomerReceiptModal
        isOpen={isReceiptModalOpen}
        receipt={lastReceipt}
        onClose={() => setIsReceiptModalOpen(false)}
      />
    </div>
  );
};
