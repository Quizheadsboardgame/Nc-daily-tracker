import React, { useState, useMemo } from 'react';
import {
  Search,
  Banknote,
  CreditCard,
  ArrowLeftRight,
  Globe,
  Edit2,
  Trash2,
  Clock,
  SlidersHorizontal,
  Ticket,
  Gift,
  UserCheck,
  Tag,
  Receipt,
} from 'lucide-react';
import { SaleRecord, PaymentMethod } from '../types';
import { formatCurrency, cloudDb } from '../db/cloudDatabase';
import { VendorDropdown } from './VendorDropdown';
import { getVendorSwatchStyle } from '../utils/vendorColors';
import { CustomerReceiptModal } from './CustomerReceiptModal';
import { buildReceiptFromSale, CustomerReceiptData } from '../utils/receiptGenerator';

interface SalesListProps {
  sales: SaleRecord[];
  allVendors?: string[];
  allSalesmen?: string[];
  selectedPaymentFilter: string;
  onSelectPaymentFilter: (filter: 'all' | 'cash' | 'card' | 'traded_out' | 'online') => void;
  selectedVendor?: string;
  selectedSalesman?: string;
  onSelectVendor?: (name: string) => void;
  onSelectSalesman?: (name: string) => void;
  onEditSale: (sale: SaleRecord) => void;
  onDeleteSale: (id: string) => void;
}

export const SalesList: React.FC<SalesListProps> = ({
  sales,
  allVendors: propAllVendors,
  allSalesmen: propAllSalesmen,
  selectedPaymentFilter,
  onSelectPaymentFilter,
  selectedVendor: propSelectedVendor,
  selectedSalesman: propSelectedSalesman,
  onSelectVendor,
  onSelectSalesman,
  onEditSale,
  onDeleteSale,
}) => {
  const allVendors = propAllVendors || propAllSalesmen || [];
  const selectedVendor = propSelectedVendor ?? propSelectedSalesman ?? 'all';
  const handleSelectVendor = onSelectVendor || onSelectSalesman || (() => {});

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount-high' | 'amount-low'>('newest');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<CustomerReceiptData | null>(null);

  // Filter and sort sales
  const filteredSales = useMemo(() => {
    let result = [...sales];

    // Filter by payment method
    if (selectedPaymentFilter !== 'all') {
      result = result.filter((s) => s.paymentMethod === selectedPaymentFilter);
    }

    // Filter by vendor
    if (selectedVendor !== 'all') {
      result = result.filter((s) => s.salesmanName === selectedVendor);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (s) =>
          s.itemDescription.toLowerCase().includes(q) ||
          s.salesmanName.toLowerCase().includes(q) ||
          (s.operatorName && s.operatorName.toLowerCase().includes(q)) ||
          (s.discountLabel && s.discountLabel.toLowerCase().includes(q)) ||
          (s.notes && s.notes.toLowerCase().includes(q)) ||
          (s.onlineBarcode && s.onlineBarcode.toLowerCase().includes(q)) ||
          (s.giftCardBarcode && s.giftCardBarcode.toLowerCase().includes(q)) ||
          (Boolean(s.giftCardBarcode) && ('gift'.includes(q) || 'gift card'.includes(q))) ||
          (s.storeCreditCustomerName && s.storeCreditCustomerName.toLowerCase().includes(q)) ||
          (s.paymentMethod === 'online' && ('online'.includes(q) || 'web'.includes(q) || 'internet'.includes(q))) ||
          (s.paymentMethod === 'traded_out' && ('trade out'.includes(q) || 'traded out'.includes(q) || q === 'out'))
      );
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'newest') return b.timestamp - a.timestamp;
      if (sortBy === 'oldest') return a.timestamp - b.timestamp;
      if (sortBy === 'amount-high') return b.amount - a.amount;
      if (sortBy === 'amount-low') return a.amount - b.amount;
      return 0;
    });

    return result;
  }, [sales, selectedPaymentFilter, selectedVendor, searchQuery, sortBy]);

  const filteredTotalRevenue = useMemo(() => {
    return filteredSales.reduce((sum, s) => sum + s.amount, 0);
  }, [filteredSales]);

  const renderPaymentBadge = (method: PaymentMethod | string) => {
    if (method === 'cash') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <Banknote className="w-3.5 h-3.5 text-emerald-600" />
          Cash
        </span>
      );
    }
    if (method === 'online') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-violet-100 text-violet-900 border border-violet-300 shadow-2xs">
          <Globe className="w-3.5 h-3.5 text-violet-600" />
          Online Sale
        </span>
      );
    }
    if (method === 'traded_out') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
          <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700" />
          Trade Out
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
        <CreditCard className="w-3.5 h-3.5 text-blue-600" />
        Card
      </span>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-xs" id="card-sales-ledger">
      {/* Header with Title and Search Controls */}
      <div className="p-4 sm:p-5 border-b border-zinc-100 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Today's Sales Records</h2>
            <p className="text-xs text-zinc-500">
              Showing {filteredSales.length} of {sales.length} transactions (Cash, Card & Trade Out)
            </p>
          </div>

          <div className="text-right">
            <span className="text-xs text-zinc-400 font-medium">Filtered Total:</span>{' '}
            <span className="text-base font-extrabold text-zinc-900">{formatCurrency(filteredTotalRevenue)}</span>
          </div>
        </div>

        {/* Search and Filters Bar */}
        <div className="flex flex-col md:flex-row gap-2.5 pt-1">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-zinc-400" />
            <input
              type="text"
              id="input-search-sales"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item, vendor name, or sale memo..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 text-zinc-900 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-xs text-zinc-400 hover:text-zinc-600"
              >
                Clear
              </button>
            )}
          </div>

          {/* Payment Filter Pills (Cash, Card, or Trade Out) */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200 text-xs w-full md:w-auto">
            <button
              type="button"
              id="filter-payment-all"
              onClick={() => onSelectPaymentFilter('all')}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg font-medium transition-all cursor-pointer text-center whitespace-nowrap ${
                selectedPaymentFilter === 'all'
                  ? 'bg-white text-zinc-900 shadow-xs font-bold'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              All Sales
            </button>
            <button
              type="button"
              id="filter-payment-cash"
              onClick={() => onSelectPaymentFilter('cash')}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg font-medium flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                selectedPaymentFilter === 'cash'
                  ? 'bg-emerald-600 text-white shadow-xs font-bold'
                  : 'text-zinc-600 hover:text-emerald-700'
              }`}
            >
              <Banknote className="w-3 h-3 shrink-0" /> Cash
            </button>
            <button
              type="button"
              id="filter-payment-card"
              onClick={() => onSelectPaymentFilter('card')}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg font-medium flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                selectedPaymentFilter === 'card'
                  ? 'bg-blue-600 text-white shadow-xs font-bold'
                  : 'text-zinc-600 hover:text-blue-700'
              }`}
            >
              <CreditCard className="w-3 h-3 shrink-0" /> Card
            </button>
            <button
              type="button"
              id="filter-payment-traded-out"
              onClick={() => onSelectPaymentFilter('traded_out')}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg font-medium flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                selectedPaymentFilter === 'traded_out'
                  ? 'bg-amber-600 text-white shadow-xs font-bold'
                  : 'text-amber-800 hover:text-amber-900'
              }`}
            >
              <ArrowLeftRight className="w-3 h-3 shrink-0" /> Trade Out
            </button>
          </div>

          {/* Vendor Filter Dropdown with color dots */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
            <div className="w-full sm:w-44 min-w-0">
              <VendorDropdown
                id="select-vendor-filter"
                value={selectedVendor}
                onChange={handleSelectVendor}
                vendors={allVendors}
                includeAllOption={true}
                allOptionLabel="All Vendors"
                placeholder="All Vendors"
              />
            </div>

            {/* Sort Dropdown */}
            <select
              id="select-sort-by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="min-h-[38px] text-xs font-medium text-zinc-800 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-zinc-900/10 cursor-pointer w-full sm:w-auto"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amount-high">Amount: High to Low</option>
              <option value="amount-low">Amount: Low to High</option>
            </select>
          </div>
        </div>
      </div>

      {/* Sales Table / List View */}
      {filteredSales.length === 0 ? (
        <div className="text-center py-12 px-4">
          <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center mx-auto mb-3">
            <SlidersHorizontal className="w-6 h-6 text-zinc-400" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-800 mb-1">No sales records match your criteria</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            Try adjusting your search query, selecting "All Sales", or record a new sale above.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Locked Cards View (Prevents horizontal overflow and screen drifting) */}
          <div className="md:hidden divide-y divide-zinc-150">
            {filteredSales.map((sale) => {
              const dateObj = new Date(sale.timestamp);
              const timeString = dateObj.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              });
              const isMisc = Boolean(sale.isMiscellaneous) || sale.itemDescription?.trim().toLowerCase() === 'miscellaneous';
              const isTradeOut = sale.paymentMethod === 'traded_out';
              const vendorColor = cloudDb.getVendorColor(sale.salesmanName);

              return (
                <div
                  key={`mobile-${sale.id}`}
                  className={`p-3.5 space-y-2 transition-colors ${
                    isTradeOut ? 'bg-amber-50/40' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 shadow-2xs border border-white ring-1 ring-zinc-900/15"
                        style={getVendorSwatchStyle(vendorColor)}
                      />
                      <span className="font-bold text-xs text-zinc-900 truncate">
                        {sale.salesmanName}
                      </span>
                      <span className="text-[10px] text-zinc-400 font-medium flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {timeString}
                      </span>
                    </div>
                    <div className="shrink-0">
                      {renderPaymentBadge(sale.paymentMethod)}
                    </div>
                  </div>

                  <div className="text-xs text-zinc-800 font-semibold break-words">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isMisc ? (
                        <span className="inline-flex items-center gap-1 font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded text-[11px] border border-zinc-200">
                          Miscellaneous
                        </span>
                      ) : (
                        <span>{sale.itemDescription}</span>
                      )}
                      {sale.basketItemCount && sale.basketItemCount > 1 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                          Basket ({sale.basketItemCount})
                        </span>
                      )}
                      {sale.splitSummary && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                          Split
                        </span>
                      )}
                      {sale.storeCreditCustomerName && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
                          <Ticket className="w-2.5 h-2.5 text-purple-700" />
                          Store Credit: {sale.storeCreditCustomerName}
                          {typeof sale.storeCreditAmount === 'number' && sale.storeCreditAmount > 0
                            ? ` (${formatCurrency(sale.storeCreditAmount)})`
                            : ''}
                        </span>
                      )}
                      {sale.giftCardBarcode && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                          <Gift className="w-2.5 h-2.5 text-rose-700" />
                          Gift Card #{sale.giftCardBarcode}
                          {typeof sale.giftCardAmount === 'number' && sale.giftCardAmount > 0
                            ? ` (${formatCurrency(sale.giftCardAmount)})`
                            : ''}
                        </span>
                      )}
                      {sale.discountAmount && sale.discountAmount > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                          <Tag className="w-2.5 h-2.5 text-rose-600" />
                          {sale.discountLabel || `-${formatCurrency(sale.discountAmount)}`}
                        </span>
                      )}
                      {sale.operatorName && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                          <UserCheck className="w-2.5 h-2.5 text-sky-600" />
                          Rang by {sale.operatorName}
                        </span>
                      )}
                    </div>
                    {sale.notes && (
                      <p className="text-[11px] text-zinc-500 font-normal italic mt-0.5 break-words">
                        Memo: {sale.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-zinc-100">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-sm font-black text-zinc-950 tabular-nums">
                        {formatCurrency(sale.amount)}
                      </span>
                      {sale.discountAmount && sale.discountAmount > 0 && sale.originalAmount && (
                        <span className="text-[11px] text-zinc-400 line-through tabular-nums">
                          {formatCurrency(sale.originalAmount)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(buildReceiptFromSale(sale, sales))}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Send WhatsApp / SMS receipt"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditSale(sale)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-zinc-700 bg-zinc-100 hover:text-zinc-900 hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {deleteConfirmId === sale.id ? (
                        <div className="flex items-center gap-1 animate-fade-in">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteSale(sale.id);
                              setDeleteConfirmId(null);
                            }}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 cursor-pointer shadow-xs"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(null)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-zinc-200 text-zinc-700 font-medium text-xs hover:bg-zinc-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(sale.id)}
                          className="min-h-[36px] min-w-[36px] p-2 rounded-lg text-zinc-500 hover:text-rose-600 hover:bg-rose-50 text-xs font-semibold flex items-center justify-center cursor-pointer"
                          title="Delete transaction"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50/80 text-zinc-500 font-semibold uppercase tracking-wider border-b border-zinc-100">
              <tr>
                <th scope="col" className="py-3 px-4">Time</th>
                <th scope="col" className="py-3 px-4">Vendor</th>
                <th scope="col" className="py-3 px-4">Item Sold</th>
                <th scope="col" className="py-3 px-4 text-right">Gross Price</th>
                <th scope="col" className="py-3 px-4 text-center">Payment / Settlement</th>
                <th scope="col" className="py-3 px-4">Notes</th>
                <th scope="col" className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredSales.map((sale) => {
                const dateObj = new Date(sale.timestamp);
                const timeString = dateObj.toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                });
                const isMisc = Boolean(sale.isMiscellaneous) || sale.itemDescription?.trim().toLowerCase() === 'miscellaneous';
                const isTradeOut = sale.paymentMethod === 'traded_out';
                const vendorColor = cloudDb.getVendorColor(sale.salesmanName);

                return (
                  <tr
                    key={sale.id}
                    className={`transition-colors group ${
                      isTradeOut
                        ? 'bg-amber-50/30 hover:bg-amber-50/60'
                        : 'hover:bg-zinc-50/70'
                    }`}
                  >
                    {/* Timestamp */}
                    <td className="py-3 px-4 whitespace-nowrap text-zinc-500 font-medium">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        {timeString}
                      </span>
                    </td>

                    {/* Vendor Name */}
                    <td className="py-3 px-4 whitespace-nowrap font-bold text-zinc-900">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                          style={getVendorSwatchStyle(vendorColor)}
                        />
                        <span>{sale.salesmanName}</span>
                      </div>
                      {sale.operatorName && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                          <UserCheck className="w-2.5 h-2.5 text-sky-600" />
                          <span>Rang by {sale.operatorName}</span>
                        </div>
                      )}
                    </td>

                    {/* Item Description */}
                    <td className="py-3 px-4 font-medium text-zinc-800 max-w-[260px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isMisc ? (
                          <span className="inline-flex items-center gap-1 font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded text-[11px] border border-zinc-200">
                            Miscellaneous
                          </span>
                        ) : (
                          <span className="break-words">{sale.itemDescription}</span>
                        )}
                        {isTradeOut && (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded text-[10px] border border-amber-300">
                            <ArrowLeftRight className="w-2.5 h-2.5 text-amber-700" />
                            Trade Out
                          </span>
                        )}
                        {sale.basketItemCount && sale.basketItemCount > 1 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            Basket ({sale.basketItemCount})
                          </span>
                        )}
                        {sale.splitSummary && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                            Split
                          </span>
                        )}
                        {sale.storeCreditCustomerName && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
                            <Ticket className="w-2.5 h-2.5 text-purple-700" />
                            Store Credit: {sale.storeCreditCustomerName}
                            {typeof sale.storeCreditAmount === 'number' && sale.storeCreditAmount > 0
                              ? ` (${formatCurrency(sale.storeCreditAmount)})`
                              : ''}
                          </span>
                        )}
                        {sale.giftCardBarcode && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                            <Gift className="w-2.5 h-2.5 text-rose-700" />
                            Gift Card #{sale.giftCardBarcode}
                            {typeof sale.giftCardAmount === 'number' && sale.giftCardAmount > 0
                              ? ` (${formatCurrency(sale.giftCardAmount)})`
                              : ''}
                          </span>
                        )}
                        {sale.discountAmount && sale.discountAmount > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            <Tag className="w-2.5 h-2.5 text-rose-600" />
                            {sale.discountLabel || `-${formatCurrency(sale.discountAmount)}`}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Amount */}
                    <td className="py-3 px-4 whitespace-nowrap text-right font-black text-sm text-zinc-950 tabular-nums">
                      <div>{formatCurrency(sale.amount)}</div>
                      {sale.discountAmount && sale.discountAmount > 0 && sale.originalAmount && (
                        <div className="text-[10px] font-medium text-zinc-400 line-through">
                          {formatCurrency(sale.originalAmount)}
                        </div>
                      )}
                    </td>

                    {/* Payment Method Badge */}
                    <td className="py-3 px-4 whitespace-nowrap text-center">
                      {renderPaymentBadge(sale.paymentMethod)}
                    </td>

                    {/* Notes */}
                    <td className="py-3 px-4 text-zinc-500 max-w-[180px] truncate" title={sale.notes}>
                      {sale.notes || '—'}
                    </td>

                    {/* Action buttons */}
                    <td className="py-3 px-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(buildReceiptFromSale(sale, sales))}
                          className="p-1.5 rounded-md text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer"
                          title="Customer Receipt (WhatsApp / SMS)"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditSale(sale)}
                          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                          title="Edit transaction"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {deleteConfirmId === sale.id ? (
                          <div className="flex items-center gap-1 animate-fade-in">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSale(sale.id);
                                setDeleteConfirmId(null);
                              }}
                              className="px-2 py-1 rounded bg-rose-600 text-white font-bold text-[11px] hover:bg-rose-700 cursor-pointer shadow-xs"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-1.5 py-1 rounded bg-zinc-200 text-zinc-700 font-medium text-[11px] hover:bg-zinc-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(sale.id)}
                            className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete transaction"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
      )}

      <CustomerReceiptModal
        isOpen={Boolean(activeReceipt)}
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
};
