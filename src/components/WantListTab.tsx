import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardList,
  PlusCircle,
  Search,
  Download,
  Phone,
  CheckCircle2,
  Sparkles,
  Copy,
  Check,
  Trash2,
  Flame,
  Package,
  ArrowLeft,
  X,
  MessageSquare,
} from 'lucide-react';
import { cloudDb, getLocalDateKey, formatDisplayDate } from '../db/cloudDatabase';
import {
  WantListItem,
  WantListRequestType,
  WantListPriority,
  WantListStatus,
} from '../types';
import { VendorDropdown } from './VendorDropdown';

interface WantListTabProps {
  currentDateKey: string;
  knownVendors: string[];
  onNavigateToLedger?: () => void;
}

type StatusFilter = 'active' | 'hunting' | 'ready' | 'fulfilled' | 'all';
type TypeFilter = 'all' | 'want_list' | 'pre_order';

const STATUS_META: Record<
  WantListStatus,
  { label: string; badgeClass: string }
> = {
  hunting: {
    label: 'Hunting',
    badgeClass: 'bg-sky-100 text-sky-800 border border-sky-200',
  },
  found: {
    label: 'Found / In Stock',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
  },
  contacted: {
    label: 'Customer Messaged',
    badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200',
  },
  fulfilled: {
    label: 'Fulfilled',
    badgeClass: 'bg-zinc-200 text-zinc-700 border border-zinc-300',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-100 text-rose-700 border border-rose-200',
  },
};

export const WantListTab: React.FC<WantListTabProps> = ({
  currentDateKey,
  knownVendors,
  onNavigateToLedger,
}) => {
  const [items, setItems] = useState<WantListItem[]>(() => cloudDb.getWantListItems());
  const [overview, setOverview] = useState(() => cloudDb.getWantListOverview());

  // Add form state
  const [requestType, setRequestType] = useState<WantListRequestType>('want_list');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [setOrDetails, setSetOrDetails] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [depositPaid, setDepositPaid] = useState('');
  const [vendorName, setVendorName] = useState('all');
  const [priority, setPriority] = useState<WantListPriority>('normal');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      setItems(cloudDb.getWantListItems());
      setOverview(cloudDb.getWantListOverview());
    };
    refresh();
    return cloudDb.subscribe(refresh);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!customerName.trim()) {
      setFormError('Please enter the customer name.');
      return;
    }
    if (!itemDescription.trim()) {
      setFormError('Please enter the card or sealed item wanted.');
      return;
    }

    const parsedBudget = maxBudget.trim() ? parseFloat(maxBudget) : undefined;
    const parsedDeposit = depositPaid.trim() ? parseFloat(depositPaid) : undefined;

    await cloudDb.createWantListItem({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      requestType,
      itemDescription: itemDescription.trim(),
      setOrDetails: setOrDetails.trim() || undefined,
      maxBudget: parsedBudget && !isNaN(parsedBudget) ? parsedBudget : undefined,
      depositPaid: parsedDeposit && !isNaN(parsedDeposit) ? parsedDeposit : undefined,
      vendorName: vendorName !== 'all' ? vendorName : undefined,
      priority,
      notes: notes.trim() || undefined,
      dateKey: currentDateKey,
    });

    setCustomerName('');
    setCustomerPhone('');
    setItemDescription('');
    setSetOrDetails('');
    setMaxBudget('');
    setDepositPaid('');
    setVendorName('all');
    setPriority('normal');
    setNotes('');
    setFormSuccess(
      requestType === 'pre_order'
        ? 'Pre-order saved and synced across devices!'
        : 'Want list item saved and synced across devices!'
    );
    setTimeout(() => setFormSuccess(''), 3000);
  };

  const handleUpdateStatus = async (item: WantListItem, status: WantListStatus) => {
    await cloudDb.updateWantListItem(item.id, { status });
  };

  const handleCopyWhatsApp = async (item: WantListItem) => {
    const typePhrase =
      item.requestType === 'pre_order' ? 'pre-order' : 'want list item';
    const detailLine = item.setOrDetails ? ` (${item.setOrDetails})` : '';
    const depositLine =
      item.depositPaid && item.depositPaid > 0
        ? `\nDeposit already paid: £${item.depositPaid.toFixed(2)}`
        : '';
    const budgetLine =
      item.maxBudget && item.maxBudget > 0
        ? `\nAgreed / Target Price: £${item.maxBudget.toFixed(2)}`
        : '';

    const message =
      `Hi ${item.customerName}! Good news from NEWTONS COLLECTABLES 🎉\n` +
      `We've got your ${typePhrase} ready: *${item.itemDescription}*${detailLine}` +
      `${budgetLine}${depositLine}\n` +
      `Let us know when you'd like to pop in and grab it!`;

    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(item.id);
      if (item.status === 'found') {
        await cloudDb.updateWantListItem(item.id, { status: 'contacted' });
      }
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2500);
    } catch {
      // Fallback copy via textarea
      const ta = document.createElement('textarea');
      ta.value = message;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2500);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'active' && (item.status === 'fulfilled' || item.status === 'cancelled')) {
        return false;
      }
      if (statusFilter === 'hunting' && item.status !== 'hunting') return false;
      if (statusFilter === 'ready' && item.status !== 'found' && item.status !== 'contacted') {
        return false;
      }
      if (statusFilter === 'fulfilled' && item.status !== 'fulfilled') return false;

      if (typeFilter !== 'all' && item.requestType !== typeFilter) return false;

      if (q) {
        const hay = [
          item.customerName,
          item.customerPhone,
          item.itemDescription,
          item.setOrDetails,
          item.vendorName,
          item.notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, typeFilter, searchQuery]);

  const handleExportCsv = () => {
    const csv = cloudDb.exportWantListToCsv(filteredItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `newtons-want-list-${getLocalDateKey()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div id="want-list-tab" className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-zinc-950 text-cyan-400 flex items-center justify-center shadow-xs">
              <ClipboardList className="w-5 h-5" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-950">
              Pre-Orders &amp; Want List
            </h2>
          </div>
          <p className="text-xs font-medium text-zinc-500 mt-1.5">
            Log cards and sealed boxes customers are hunting for, track pre-order deposits, and copy WhatsApp alerts when stock arrives.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500" />
            <span>Export CSV</span>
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Active Requests
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-zinc-950 tabular-nums">
            {overview.activeCount}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
            {overview.fulfilledCount} fulfilled all-time
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200/80 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
            Active Pre-Orders
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-indigo-700 tabular-nums">
            {overview.preOrderCount}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
            Sealed &amp; upcoming drops
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Found / Ready
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-emerald-700 tabular-nums">
            {overview.foundReadyCount}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
            Ready to message or collect
          </p>
        </div>

        <div className="bg-zinc-950 text-white rounded-2xl border border-zinc-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
            Pre-Order Deposits
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-white tabular-nums">
            £{overview.totalDeposits.toFixed(2)}
          </div>
          <p className="text-[11px] font-semibold text-zinc-400 mt-0.5">
            Across active requests
          </p>
        </div>
      </div>

      {/* Add New Request Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-zinc-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-black tracking-tight">Add Customer Request</h3>
          </div>

          <div className="inline-flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setRequestType('want_list')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                requestType === 'want_list'
                  ? 'bg-cyan-400 text-zinc-950 font-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Card Want List
            </button>
            <button
              type="button"
              onClick={() => setRequestType('pre_order')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                requestType === 'pre_order'
                  ? 'bg-indigo-400 text-zinc-950 font-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Pre-Order
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Jake Smith"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                Phone / WhatsApp
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 07700 900123"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                {requestType === 'pre_order' ? 'Pre-Order Product *' : 'Card / Item Wanted *'}
              </label>
              <input
                type="text"
                value={itemDescription}
                onChange={(e) => setItemDescription(e.target.value)}
                placeholder={
                  requestType === 'pre_order'
                    ? 'e.g. Prismatic Evolutions ETB x2'
                    : 'e.g. Umbreon VMAX Alt Art (Raw NM or ACE 10)'
                }
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                Set / Condition / Language
              </label>
              <input
                type="text"
                value={setOrDetails}
                onChange={(e) => setSetOrDetails(e.target.value)}
                placeholder="e.g. English, NM+, 151"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                {requestType === 'pre_order' ? 'Agreed Price (£)' : 'Max Budget (£)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                Deposit Paid (£)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={depositPaid}
                onChange={(e) => setDepositPaid(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                Assigned Vendor (Optional)
              </label>
              <VendorDropdown
                id="want-list-vendor"
                value={vendorName}
                onChange={setVendorName}
                vendors={knownVendors}
                includeAllOption={true}
                allOptionLabel="Any Vendor / Shop"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes (e.g. wants WhatsApp photo first, collecting Saturday)..."
              className="flex-1 px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
            />

            <button
              type="button"
              onClick={() => setPriority((p) => (p === 'high' ? 'normal' : 'high'))}
              className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                priority === 'high'
                  ? 'bg-orange-100 text-orange-800 border-orange-300'
                  : 'bg-zinc-50 text-zinc-600 border-zinc-300 hover:bg-zinc-100'
              }`}
            >
              <Flame className={`w-3.5 h-3.5 ${priority === 'high' ? 'text-orange-600' : 'text-zinc-400'}`} />
              <span>{priority === 'high' ? 'High Priority' : 'Normal Priority'}</span>
            </button>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <PlusCircle className="w-4 h-4 text-cyan-400" />
              <span>{requestType === 'pre_order' ? 'Save Pre-Order' : 'Add to Want List'}</span>
            </button>
          </div>

          {formError && (
            <div className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}
        </div>
      </form>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'active', label: `Active (${overview.activeCount})` },
              { id: 'hunting', label: 'Hunting' },
              { id: 'ready', label: `Found / Ready (${overview.foundReadyCount})` },
              { id: 'fulfilled', label: 'Fulfilled' },
              { id: 'all', label: 'All' },
            ] as { id: StatusFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="inline-flex bg-zinc-100 p-1 rounded-xl border border-zinc-200 self-start">
          {(
            [
              { id: 'all', label: 'All Types' },
              { id: 'want_list', label: 'Want List' },
              { id: 'pre_order', label: 'Pre-Orders' },
            ] as { id: TypeFilter; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                typeFilter === t.id
                  ? 'bg-white text-zinc-950 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 lg:max-w-xs lg:ml-auto">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer, card, phone..."
            className="w-full pl-8 pr-8 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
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

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-10 text-center shadow-2xs">
          <ClipboardList className="w-8 h-8 text-zinc-300 mx-auto mb-2.5" />
          <h3 className="text-base font-black text-zinc-900">No Requests Found</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Add a customer want list request or sealed pre-order above to start tracking.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const statusMeta = STATUS_META[item.status];
            const isCopied = copiedId === item.id;
            const vendorColor = item.vendorName ? cloudDb.getVendorColor(item.vendorName) : null;

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden ${
                  item.status === 'found'
                    ? 'border-emerald-300'
                    : item.priority === 'high' && item.status === 'hunting'
                    ? 'border-orange-300'
                    : 'border-zinc-200'
                }`}
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left Info */}
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                          item.requestType === 'pre_order'
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-cyan-100 text-cyan-800 border border-cyan-200'
                        }`}
                      >
                        {item.requestType === 'pre_order' ? (
                          <Package className="w-3 h-3" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{item.requestType === 'pre_order' ? 'Pre-Order' : 'Want List'}</span>
                      </span>

                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>

                      {item.priority === 'high' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-orange-100 text-orange-800 border border-orange-200">
                          <Flame className="w-3 h-3" />
                          <span>Hot</span>
                        </span>
                      )}

                      <span className="text-[11px] font-semibold text-zinc-400">
                        Added {formatDisplayDate(item.dateKey)}
                      </span>
                    </div>

                    <div className="text-base font-black text-zinc-950 leading-snug">
                      {item.itemDescription}
                      {item.setOrDetails && (
                        <span className="ml-2 text-xs font-bold text-zinc-500">
                          ({item.setOrDetails})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                      <span className="font-extrabold text-zinc-900">{item.customerName}</span>
                      {item.customerPhone && (
                        <span className="inline-flex items-center gap-1 font-semibold text-zinc-700">
                          <Phone className="w-3 h-3 text-emerald-600" />
                          <span>{item.customerPhone}</span>
                        </span>
                      )}
                      {item.maxBudget !== undefined && (
                        <span className="font-bold text-zinc-800 tabular-nums">
                          {item.requestType === 'pre_order' ? 'Price:' : 'Budget:'} £{item.maxBudget.toFixed(2)}
                        </span>
                      )}
                      {item.depositPaid !== undefined && item.depositPaid > 0 && (
                        <span className="font-extrabold text-emerald-700 tabular-nums">
                          Deposit Paid: £{item.depositPaid.toFixed(2)}
                        </span>
                      )}
                      {item.vendorName && (
                        <span className="inline-flex items-center gap-1.5 font-bold text-zinc-700">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: vendorColor || '#2563eb' }}
                          />
                          <span>{item.vendorName}</span>
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <p className="text-xs text-zinc-500 italic">{item.notes}</p>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === 'hunting' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item, 'found')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors cursor-pointer"
                      >
                        Mark Found
                      </button>
                    )}

                    {(item.status === 'found' || item.status === 'hunting' || item.status === 'contacted') && (
                      <button
                        type="button"
                        onClick={() => handleCopyWhatsApp(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isCopied
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied for WhatsApp!</span>
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5" />
                            <Copy className="w-3 h-3" />
                            <span>WhatsApp Alert</span>
                          </>
                        )}
                      </button>
                    )}

                    {item.status !== 'fulfilled' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item, 'fulfilled')}
                        className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        Fulfilled
                      </button>
                    )}

                    {item.status === 'fulfilled' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item, 'hunting')}
                        className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Reopen
                      </button>
                    )}

                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await cloudDb.deleteWantListItem(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-black cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-xl bg-zinc-100 text-zinc-600 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-2 rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
