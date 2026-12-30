import { SaleRecord, PaymentMethod } from '../types';
import { formatCurrency } from '../db/cloudDatabase';

export const RECEIPT_LOGO_URL =
  'https://i.ibb.co/gMM3whg9/Untitled-02-November-2026-at-16-02-23-2.png';

export const RECEIPT_STORE_NAME = 'Newtons Cards & Collectables';

export interface ReceiptLineItem {
  description: string;
  vendorName: string;
  amount: number;
  originalAmount?: number;
}

export interface CustomerReceiptData {
  receiptNumber: string;
  timestamp: number;
  dateKey: string;
  items: ReceiptLineItem[];
  subtotal: number;
  discountAmount: number;
  discountLabel?: string;
  storeCreditUsed: number;
  storeCreditCustomerName?: string;
  giftCardUsed: number;
  giftCardBarcode?: string;
  totalPaid: number;
  paymentLabel: string;
  operatorName?: string;
  notes?: string;
}

export function formatPaymentMethodLabel(method: PaymentMethod | string): string {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'card':
      return 'Card';
    case 'online':
      return 'Online';
    case 'traded_out':
      return 'Trade Out / Credit';
    default:
      return String(method || 'Card');
  }
}

export function generateReceiptRef(seedId: string, timestamp: number): string {
  const clean = (seedId || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const tail = clean.slice(-4) || String(timestamp).slice(-4);
  const datePart = new Date(timestamp)
    .toISOString()
    .slice(2, 10)
    .replace(/-/g, '');
  return `NC-${datePart}-${tail}`;
}

/**
 * Builds a unified customer receipt from a SaleRecord.
 * If the sale belongs to a multi-item or split-payment checkoutGroupId,
 * automatically merges all sibling records in that checkout into one clean customer receipt.
 */
export function buildReceiptFromSale(
  sale: SaleRecord,
  allSales: SaleRecord[] = []
): CustomerReceiptData {
  const groupSales =
    sale.checkoutGroupId && allSales.length > 0
      ? allSales.filter((s) => s.checkoutGroupId === sale.checkoutGroupId)
      : [sale];

  const records = groupSales.length > 0 ? groupSales : [sale];

  // Combine split rows that refer to the exact same item within the same checkoutGroupId
  const itemMap = new Map<string, ReceiptLineItem>();
  let subtotal = 0;
  let totalDiscount = 0;
  let totalPaid = 0;
  let discountLabel: string | undefined;
  let storeCreditUsed = 0;
  let storeCreditCustomerName: string | undefined;
  let giftCardUsed = 0;
  let giftCardBarcode: string | undefined;
  let splitSummary: string | undefined;
  let operatorName: string | undefined;
  let notes: string | undefined;

  const paymentTotals = new Map<PaymentMethod, number>();

  for (const rec of records) {
    const netAmt = Number(rec.amount) || 0;
    const discAmt = Number(rec.discountAmount) || 0;
    const origAmt = rec.originalAmount && rec.originalAmount > netAmt ? rec.originalAmount : netAmt + discAmt;

    totalPaid += netAmt;
    totalDiscount += discAmt;
    subtotal += origAmt;

    if (!discountLabel && rec.discountLabel) discountLabel = rec.discountLabel;
    if (!splitSummary && rec.splitSummary) splitSummary = rec.splitSummary;
    if (!operatorName && rec.operatorName) operatorName = rec.operatorName;
    if (!notes && rec.notes) notes = rec.notes;

    if (rec.storeCreditAmount && rec.storeCreditAmount > storeCreditUsed) {
      storeCreditUsed = rec.storeCreditAmount;
      storeCreditCustomerName = rec.storeCreditCustomerName;
    }
    if (rec.giftCardAmount && rec.giftCardAmount > giftCardUsed) {
      giftCardUsed = rec.giftCardAmount;
      giftCardBarcode = rec.giftCardBarcode;
    }

    paymentTotals.set(
      rec.paymentMethod,
      Math.round(((paymentTotals.get(rec.paymentMethod) || 0) + netAmt) * 100) / 100
    );

    const desc = (rec.itemDescription || 'Miscellaneous').trim();
    const vendor = (rec.salesmanName || '').trim();
    const mergeKey = `${vendor.toLowerCase()}::${desc.toLowerCase()}`;

    const existing = itemMap.get(mergeKey);
    if (existing && records.length > 1 && paymentTotals.size > 1 && rec.splitSummary) {
      // Split payment created multiple rows for the same item — merge them back cleanly
      existing.amount = Math.round((existing.amount + netAmt) * 100) / 100;
      if (existing.originalAmount !== undefined) {
        existing.originalAmount = Math.round((existing.originalAmount + origAmt) * 100) / 100;
      }
    } else {
      const uniqueKey = itemMap.has(mergeKey) ? `${mergeKey}::${rec.id}` : mergeKey;
      itemMap.set(uniqueKey, {
        description: desc,
        vendorName: vendor,
        amount: Math.round(netAmt * 100) / 100,
        originalAmount: origAmt > netAmt ? Math.round(origAmt * 100) / 100 : undefined,
      });
    }
  }

  let paymentLabel = '';
  if (splitSummary) {
    paymentLabel = splitSummary;
  } else if (paymentTotals.size > 1) {
    paymentLabel = Array.from(paymentTotals.entries())
      .filter(([, amt]) => amt > 0)
      .map(([method, amt]) => `${formatPaymentMethodLabel(method)} ${formatCurrency(amt)}`)
      .join(' + ');
  } else {
    paymentLabel = formatPaymentMethodLabel(sale.paymentMethod);
  }

  return {
    receiptNumber: generateReceiptRef(sale.checkoutGroupId || sale.id, sale.timestamp),
    timestamp: sale.timestamp,
    dateKey: sale.dateKey,
    items: Array.from(itemMap.values()),
    subtotal: Math.round(subtotal * 100) / 100,
    discountAmount: Math.round(totalDiscount * 100) / 100,
    discountLabel,
    storeCreditUsed: Math.round(storeCreditUsed * 100) / 100,
    storeCreditCustomerName,
    giftCardUsed: Math.round(giftCardUsed * 100) / 100,
    giftCardBarcode,
    totalPaid: Math.round(totalPaid * 100) / 100,
    paymentLabel,
    operatorName,
    notes,
  };
}

/**
 * Formats a UK or international mobile number for wa.me links (digits only, no '+').
 * Converts UK numbers starting with 07... or 0... into 44...
 */
export function normalizePhoneForWhatsApp(rawPhone: string): string {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return '';
  let digits = trimmed.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 11) {
    digits = '44' + digits.slice(1);
  }
  return digits.replace(/\D/g, '');
}

/**
 * Formats phone for sms: URI
 */
export function normalizePhoneForSms(rawPhone: string): string {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/[^\d+]/g, '');
}

export function formatReceiptDateTime(timestamp: number): string {
  const d = new Date(timestamp);
  const datePart = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} at ${timePart}`;
}

export function formatReceiptText(
  receipt: CustomerReceiptData,
  customerName?: string,
  includeLogoLink = false
): string {
  const lines: string[] = [];
  lines.push(`*${RECEIPT_STORE_NAME.toUpperCase()}*`);
  lines.push(`Customer Receipt #${receipt.receiptNumber}`);
  lines.push(`Date: ${formatReceiptDateTime(receipt.timestamp)}`);
  if (customerName && customerName.trim()) {
    lines.push(`Customer: ${customerName.trim()}`);
  }
  lines.push('------------------------------');

  receipt.items.forEach((item, idx) => {
    const prefix = receipt.items.length > 1 ? `${idx + 1}. ` : '';
    lines.push(`${prefix}${item.description} — ${formatCurrency(item.amount)}`);
  });

  lines.push('------------------------------');

  if (receipt.discountAmount > 0) {
    lines.push(`Subtotal: ${formatCurrency(receipt.subtotal)}`);
    lines.push(
      `Discount${receipt.discountLabel ? ` (${receipt.discountLabel})` : ''}: -${formatCurrency(receipt.discountAmount)}`
    );
  }

  if (receipt.storeCreditUsed > 0) {
    lines.push(
      `Store Credit Used: ${formatCurrency(receipt.storeCreditUsed)}${
        receipt.storeCreditCustomerName ? ` (${receipt.storeCreditCustomerName})` : ''
      }`
    );
  }

  if (receipt.giftCardUsed > 0) {
    lines.push(
      `Gift Card Used: ${formatCurrency(receipt.giftCardUsed)}${
        receipt.giftCardBarcode ? ` (#${receipt.giftCardBarcode})` : ''
      }`
    );
  }

  lines.push(`*TOTAL PAID: ${formatCurrency(receipt.totalPaid)}*`);
  lines.push(`Payment: ${receipt.paymentLabel}`);

  if (receipt.operatorName) {
    lines.push(`Served by: ${receipt.operatorName}`);
  }

  if (receipt.notes) {
    lines.push(`Notes: ${receipt.notes}`);
  }

  lines.push('------------------------------');
  lines.push('Thank you for shopping with us!');

  if (includeLogoLink) {
    lines.push(RECEIPT_LOGO_URL);
  }

  return lines.join('\n');
}

export function buildWhatsAppReceiptUrl(
  receipt: CustomerReceiptData,
  phone?: string,
  customerName?: string
): string {
  const digits = normalizePhoneForWhatsApp(phone || '');
  const text = formatReceiptText(receipt, customerName, false);
  const encoded = encodeURIComponent(text);
  return digits
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildSmsReceiptUrl(
  receipt: CustomerReceiptData,
  phone?: string,
  customerName?: string
): string {
  const cleanPhone = normalizePhoneForSms(phone || '');
  // Plain text without WhatsApp asterisks for SMS
  const text = formatReceiptText(receipt, customerName, false).replace(/\*/g, '');
  const encoded = encodeURIComponent(text);
  return cleanPhone ? `sms:${cleanPhone}?&body=${encoded}` : `sms:?&body=${encoded}`;
}

function loadImageForCanvas(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = url;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

/**
 * Renders a crisp high-DPI branded PNG receipt image (including the store logo)
 * ready for native WhatsApp/SMS image sharing or downloading.
 */
export async function renderReceiptToPngBlob(
  receipt: CustomerReceiptData,
  customerName?: string
): Promise<Blob> {
  const width = 760;
  const padX = 56;
  const contentW = width - padX * 2;
  const logoImg = await loadImageForCanvas(RECEIPT_LOGO_URL);

  // Measure height dynamically first
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.font = '600 24px system-ui, -apple-system, sans-serif';

  let logoDrawW = 0;
  let logoDrawH = 0;
  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const maxLogoW = 360;
    const maxLogoH = 160;
    const ratio = Math.min(maxLogoW / logoImg.naturalWidth, maxLogoH / logoImg.naturalHeight, 1);
    logoDrawW = Math.round(logoImg.naturalWidth * ratio);
    logoDrawH = Math.round(logoImg.naturalHeight * ratio);
  }

  let estimatedY = 48; // top padding
  estimatedY += logoDrawH > 0 ? logoDrawH + 22 : 52;
  estimatedY += 34; // store name
  estimatedY += 28; // receipt number
  estimatedY += 28; // date
  if (customerName && customerName.trim()) estimatedY += 30;
  estimatedY += 36; // divider

  const wrappedItems = receipt.items.map((item) => ({
    item,
    lines: wrapCanvasText(mCtx, item.description, contentW - 150),
  }));

  for (const entry of wrappedItems) {
    estimatedY += entry.lines.length * 30 + 20;
  }

  estimatedY += 28; // divider
  if (receipt.discountAmount > 0) estimatedY += 68;
  if (receipt.storeCreditUsed > 0) estimatedY += 34;
  if (receipt.giftCardUsed > 0) estimatedY += 34;
  estimatedY += 74; // total paid box
  estimatedY += 38; // payment label
  if (receipt.operatorName) estimatedY += 30;
  if (receipt.notes) {
    mCtx.font = '500 20px system-ui, -apple-system, sans-serif';
    const noteLines = wrapCanvasText(mCtx, `Notes: ${receipt.notes}`, contentW);
    estimatedY += noteLines.length * 26 + 16;
  }
  estimatedY += 92; // footer + bottom padding

  const height = Math.max(540, estimatedY);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // White paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Top dark accent bar
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, width, 14);

  let y = 44;

  // Draw logo centered if loaded
  if (logoImg && logoDrawW > 0 && logoDrawH > 0) {
    const logoX = Math.round((width - logoDrawW) / 2);
    ctx.drawImage(logoImg, logoX, y, logoDrawW, logoDrawH);
    y += logoDrawH + 22;
  } else {
    ctx.fillStyle = '#09090b';
    ctx.font = '900 32px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(RECEIPT_STORE_NAME.toUpperCase(), width / 2, y + 30);
    y += 52;
  }

  // Store subtitle & receipt meta
  ctx.textAlign = 'center';
  ctx.fillStyle = '#18181b';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL CUSTOMER RECEIPT', width / 2, y + 18);
  y += 34;

  ctx.fillStyle = '#52525b';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`Receipt #${receipt.receiptNumber}`, width / 2, y + 16);
  y += 28;

  ctx.fillStyle = '#71717a';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(formatReceiptDateTime(receipt.timestamp), width / 2, y + 16);
  y += 28;

  if (customerName && customerName.trim()) {
    ctx.fillStyle = '#18181b';
    ctx.font = '700 19px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Customer: ${customerName.trim()}`, width / 2, y + 18);
    y += 30;
  }

  const drawDashedDivider = (posY: number) => {
    ctx.save();
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(padX, posY);
    ctx.lineTo(width - padX, posY);
    ctx.stroke();
    ctx.restore();
  };

  y += 14;
  drawDashedDivider(y);
  y += 28;

  // Items
  for (const entry of wrappedItems) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#09090b';
    ctx.font = '700 23px system-ui, -apple-system, sans-serif';

    entry.lines.forEach((line, lineIdx) => {
      ctx.fillText(line, padX, y + lineIdx * 30);
    });

    ctx.textAlign = 'right';
    ctx.font = '800 24px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(formatCurrency(entry.item.amount), width - padX, y);

    y += entry.lines.length * 30 + 18;
  }

  y += 6;
  drawDashedDivider(y);
  y += 28;

  // Subtotal / Discounts / Credits
  if (receipt.discountAmount > 0) {
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#52525b';
    ctx.textAlign = 'left';
    ctx.fillText('Subtotal', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatCurrency(receipt.subtotal), width - padX, y);
    y += 32;

    ctx.fillStyle = '#be123c';
    ctx.textAlign = 'left';
    ctx.fillText(
      receipt.discountLabel ? `Discount (${receipt.discountLabel})` : 'Discount',
      padX,
      y
    );
    ctx.textAlign = 'right';
    ctx.fillText(`-${formatCurrency(receipt.discountAmount)}`, width - padX, y);
    y += 34;
  }

  if (receipt.storeCreditUsed > 0) {
    ctx.font = '600 19px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#6b21a8';
    ctx.textAlign = 'left';
    ctx.fillText('Store Credit Applied', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatCurrency(receipt.storeCreditUsed), width - padX, y);
    y += 32;
  }

  if (receipt.giftCardUsed > 0) {
    ctx.font = '600 19px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#9f1239';
    ctx.textAlign = 'left';
    ctx.fillText(
      receipt.giftCardBarcode ? `Gift Card (#${receipt.giftCardBarcode})` : 'Gift Card Applied',
      padX,
      y
    );
    ctx.textAlign = 'right';
    ctx.fillText(formatCurrency(receipt.giftCardUsed), width - padX, y);
    y += 32;
  }

  // Highlighted Total Paid Box
  ctx.fillStyle = '#f4f4f5';
  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(padX - 8, y - 6, contentW + 16, 62, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#09090b';
  ctx.font = '900 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL PAID', padX + 12, y + 34);

  ctx.textAlign = 'right';
  ctx.font = '900 30px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(formatCurrency(receipt.totalPaid), width - padX - 12, y + 35);
  y += 82;

  // Payment method & served by
  ctx.textAlign = 'center';
  ctx.fillStyle = '#27272a';
  ctx.font = '700 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Payment Method: ${receipt.paymentLabel}`, width / 2, y);
  y += 30;

  if (receipt.operatorName) {
    ctx.fillStyle = '#71717a';
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Served by ${receipt.operatorName}`, width / 2, y);
    y += 28;
  }

  if (receipt.notes) {
    ctx.fillStyle = '#52525b';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    const noteLines = wrapCanvasText(ctx, `Notes: ${receipt.notes}`, contentW);
    noteLines.forEach((line) => {
      ctx.fillText(line, width / 2, y);
      y += 24;
    });
    y += 8;
  }

  // Footer
  y += 12;
  drawDashedDivider(y);
  y += 34;

  ctx.fillStyle = '#18181b';
  ctx.font = '800 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('Thank you for shopping with us!', width / 2, y);

  // Bottom dark accent bar
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, height - 10, width, 10);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not generate receipt image.'));
      },
      'image/png',
      1
    );
  });
}
