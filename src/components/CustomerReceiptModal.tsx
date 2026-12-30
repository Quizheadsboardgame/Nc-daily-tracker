import React, { useState, useEffect } from 'react';
import {
  X,
  MessageCircle,
  MessageSquare,
  Copy,
  Check,
  Download,
  Share2,
  Printer,
  Phone,
  User,
  Receipt,
  Loader2,
} from 'lucide-react';
import { formatCurrency } from '../db/cloudDatabase';
import {
  CustomerReceiptData,
  RECEIPT_LOGO_URL,
  RECEIPT_STORE_NAME,
  formatReceiptDateTime,
  formatReceiptText,
  buildWhatsAppReceiptUrl,
  buildSmsReceiptUrl,
  renderReceiptToPngBlob,
} from '../utils/receiptGenerator';

interface CustomerReceiptModalProps {
  isOpen: boolean;
  receipt: CustomerReceiptData | null;
  onClose: () => void;
}

export const CustomerReceiptModal: React.FC<CustomerReceiptModalProps> = ({
  isOpen,
  receipt,
  onClose,
}) => {
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [copiedText, setCopiedText] = useState(false);
  const [isExportingImage, setIsExportingImage] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCopiedText(false);
      setImageFeedback(null);
      setLogoLoadError(false);
    }
  }, [isOpen, receipt?.receiptNumber]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !receipt) return null;

  const whatsAppUrl = buildWhatsAppReceiptUrl(receipt, customerPhone, customerName);
  const smsUrl = buildSmsReceiptUrl(receipt, customerPhone, customerName);

  const handleCopyText = async () => {
    const text = formatReceiptText(receipt, customerName, false).replace(/\*/g, '');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    }
  };

  const triggerPngDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `receipt-${receipt.receiptNumber.toLowerCase()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleShareReceiptImage = async () => {
    if (isExportingImage) return;
    setIsExportingImage(true);
    setImageFeedback(null);
    try {
      const blob = await renderReceiptToPngBlob(receipt, customerName);
      const file = new File([blob], `receipt-${receipt.receiptNumber.toLowerCase()}.png`, {
        type: 'image/png',
      });

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: `Receipt #${receipt.receiptNumber}`,
          text: `Receipt from ${RECEIPT_STORE_NAME} (${formatCurrency(receipt.totalPaid)})`,
          files: [file],
        });
        setImageFeedback('Receipt image shared!');
      } else {
        triggerPngDownload(blob);
        setImageFeedback('Receipt image saved — attach it in WhatsApp or Text!');
      }
      setTimeout(() => setImageFeedback(null), 4000);
    } catch (err: any) {
      // Ignore user cancelling native share sheet
      if (err?.name !== 'AbortError') {
        setImageFeedback('Could not share image — try WhatsApp or Text button.');
        setTimeout(() => setImageFeedback(null), 4000);
      }
    } finally {
      setIsExportingImage(false);
    }
  };

  const handleDownloadPng = async () => {
    if (isExportingImage) return;
    setIsExportingImage(true);
    setImageFeedback(null);
    try {
      const blob = await renderReceiptToPngBlob(receipt, customerName);
      triggerPngDownload(blob);
      setImageFeedback('Branded PNG receipt downloaded!');
      setTimeout(() => setImageFeedback(null), 3500);
    } catch {
      setImageFeedback('Download failed — try Copy Text or Print.');
      setTimeout(() => setImageFeedback(null), 3500);
    } finally {
      setIsExportingImage(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/75 backdrop-blur-xs animate-fade-in receipt-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Customer Receipt"
      onClick={onClose}
    >
      <div
        className="bg-zinc-100 rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-zinc-300 flex flex-col receipt-modal-shell"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (Hidden on Print) */}
        <div className="px-4 py-3 bg-zinc-950 text-white rounded-t-2xl flex items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
              <Receipt className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-tight">Customer Receipt</h3>
              <p className="text-[11px] text-zinc-400 font-medium">
                Send via WhatsApp, Text, or branded image
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Close receipt modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3.5">
          {/* Optional Customer Phone & Name Inputs (Hidden on Print) */}
          <div className="bg-white rounded-xl border border-zinc-200 p-3 space-y-2 print:hidden">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Optional Customer Details (for direct WhatsApp / SMS)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400 pointer-events-none" />
                <input
                  type="tel"
                  id="input-receipt-customer-phone"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Mobile e.g. 07700 900123"
                  className="w-full pl-8 pr-2.5 py-2 text-xs font-medium rounded-lg border border-zinc-200 bg-zinc-50 focus:bg-white focus:outline-hidden focus:border-emerald-500 text-zinc-900"
                />
              </div>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  id="input-receipt-customer-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer name (optional)"
                  className="w-full pl-8 pr-2.5 py-2 text-xs font-medium rounded-lg border border-zinc-200 bg-zinc-50 focus:bg-white focus:outline-hidden focus:border-emerald-500 text-zinc-900"
                />
              </div>
            </div>
          </div>

          {/* Printable Branded Receipt Preview Card */}
          <div
            id="printable-customer-receipt"
            className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden"
          >
            {/* Top dark strip */}
            <div className="h-2 bg-zinc-950 w-full" />

            <div className="p-5 space-y-4">
              {/* Store Logo & Meta */}
              <div className="text-center space-y-1.5">
                {!logoLoadError ? (
                  <div className="flex justify-center pb-1">
                    <img
                      src={RECEIPT_LOGO_URL}
                      alt={RECEIPT_STORE_NAME}
                      onError={() => setLogoLoadError(true)}
                      className="max-h-24 sm:max-h-28 max-w-[240px] w-auto object-contain mx-auto"
                    />
                  </div>
                ) : (
                  <h4 className="text-lg font-black uppercase tracking-tight text-zinc-950">
                    {RECEIPT_STORE_NAME}
                  </h4>
                )}

                <p className="text-[11px] font-extrabold uppercase tracking-widest text-zinc-800">
                  Official Customer Receipt
                </p>
                <p className="text-xs font-mono font-bold text-zinc-600">
                  #{receipt.receiptNumber}
                </p>
                <p className="text-[11px] text-zinc-500 font-medium">
                  {formatReceiptDateTime(receipt.timestamp)}
                </p>
                {customerName.trim() && (
                  <p className="text-xs font-bold text-zinc-900 pt-0.5">
                    Customer: {customerName.trim()}
                  </p>
                )}
              </div>

              {/* Dashed Divider */}
              <div className="border-t-2 border-dashed border-zinc-200" />

              {/* Itemized List */}
              <div className="space-y-2.5">
                {receipt.items.map((item, idx) => (
                  <div key={`${item.description}-${idx}`} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-zinc-950 break-words leading-snug">
                        {item.description}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs sm:text-sm font-black font-mono text-zinc-950 tabular-nums">
                        {formatCurrency(item.amount)}
                      </p>
                      {item.originalAmount && item.originalAmount > item.amount && (
                        <p className="text-[10px] font-mono text-zinc-400 line-through tabular-nums">
                          {formatCurrency(item.originalAmount)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Dashed Divider */}
              <div className="border-t-2 border-dashed border-zinc-200" />

              {/* Totals Breakdown */}
              <div className="space-y-1.5 text-xs">
                {receipt.discountAmount > 0 && (
                  <>
                    <div className="flex items-center justify-between text-zinc-600 font-medium">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatCurrency(receipt.subtotal)}</span>
                    </div>
                    <div className="flex items-center justify-between text-rose-700 font-bold">
                      <span>
                        Discount{receipt.discountLabel ? ` (${receipt.discountLabel})` : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(receipt.discountAmount)}
                      </span>
                    </div>
                  </>
                )}

                {receipt.storeCreditUsed > 0 && (
                  <div className="flex items-center justify-between text-purple-800 font-semibold">
                    <span>
                      Store Credit
                      {receipt.storeCreditCustomerName ? ` (${receipt.storeCreditCustomerName})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(receipt.storeCreditUsed)}
                    </span>
                  </div>
                )}

                {receipt.giftCardUsed > 0 && (
                  <div className="flex items-center justify-between text-rose-800 font-semibold">
                    <span>
                      Gift Card{receipt.giftCardBarcode ? ` (#${receipt.giftCardBarcode})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(receipt.giftCardUsed)}
                    </span>
                  </div>
                )}

                <div className="mt-2 p-3 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-between">
                  <span className="text-sm font-black uppercase tracking-wide text-zinc-950">
                    Total Paid
                  </span>
                  <span className="text-lg font-black font-mono text-zinc-950 tabular-nums">
                    {formatCurrency(receipt.totalPaid)}
                  </span>
                </div>
              </div>

              {/* Payment Method & Footer */}
              <div className="text-center space-y-1 pt-1">
                <p className="text-xs font-bold text-zinc-800">
                  Payment: {receipt.paymentLabel}
                </p>
                {receipt.operatorName && (
                  <p className="text-[11px] font-medium text-zinc-500">
                    Served by {receipt.operatorName}
                  </p>
                )}
                {receipt.notes && (
                  <p className="text-[11px] italic text-zinc-500 pt-0.5">
                    Notes: {receipt.notes}
                  </p>
                )}
              </div>

              <div className="border-t-2 border-dashed border-zinc-200 pt-3 text-center">
                <p className="text-xs font-extrabold text-zinc-900">
                  Thank you for shopping with us!
                </p>
              </div>
            </div>

            <div className="h-1.5 bg-zinc-950 w-full" />
          </div>

          {/* Feedback Banner */}
          {imageFeedback && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center print:hidden">
              {imageFeedback}
            </div>
          )}

          {/* Share & Send Buttons (Hidden on Print) */}
          <div className="space-y-2 print:hidden">
            {/* Primary Row: Share Branded Image (sends actual logo PNG to WhatsApp/Messages on mobile) */}
            <button
              type="button"
              id="btn-receipt-share-image"
              onClick={handleShareReceiptImage}
              disabled={isExportingImage}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {isExportingImage ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4 text-emerald-400" />
              )}
              <span>Share Receipt Image with Logo (WhatsApp / Text)</span>
            </button>

            {/* Direct WhatsApp & SMS Links */}
            <div className="grid grid-cols-2 gap-2">
              <a
                id="link-receipt-whatsapp"
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-zinc-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp Text</span>
              </a>

              <a
                id="link-receipt-sms"
                href={smsUrl}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Send SMS</span>
              </a>
            </div>

            {/* Utility Row: Copy Text, Save PNG, Print */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                id="btn-receipt-copy-text"
                onClick={handleCopyText}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  copiedText
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedText ? 'Copied!' : 'Copy'}</span>
              </button>

              <button
                type="button"
                id="btn-receipt-download-png"
                onClick={handleDownloadPng}
                disabled={isExportingImage}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-zinc-300 text-zinc-800 hover:bg-zinc-50 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save PNG</span>
              </button>

              <button
                type="button"
                id="btn-receipt-print"
                onClick={handlePrint}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-zinc-300 text-zinc-800 hover:bg-zinc-50 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
