import React, { useState, useEffect, useMemo } from 'react';
import {
  Award,
  PlusCircle,
  Search,
  Download,
  Phone,
  CheckCircle2,
  Copy,
  Check,
  Trash2,
  ArrowLeft,
  X,
  MessageSquare,
  Send,
  PackageCheck,
  Clock,
  Sparkles,
} from 'lucide-react';
import { cloudDb, getLocalDateKey, formatDisplayDate } from '../db/cloudDatabase';
import {
  AceGradingSubmission,
  AceGradingOwnerType,
  AceServiceTier,
  AceLabelStyle,
  AceGradingStatus,
} from '../types';
import { VendorDropdown } from './VendorDropdown';

interface AceGradingTabProps {
  currentDateKey: string;
  knownVendors: string[];
  onNavigateToLedger?: () => void;
}

type StageFilter =
  | 'active'
  | 'ready_to_send'
  | 'in_progress'
  | 'returned_ready'
  | 'collected'
  | 'all';

const ACE_TIERS: AceServiceTier[] = ['Standard', 'Plus', 'Premier', 'Ultra', 'Bulk'];
const ACE_LABELS: AceLabelStyle[] = ['ACE Label', 'Colour Match', 'Standard Label'];
const QUICK_ACE_GRADES = ['ACE 10', 'ACE 9', 'ACE 8', 'ACE 7', 'ACE 6', 'ACE 5'];

const STATUS_CONFIG: Record<
  AceGradingStatus,
  { label: string; badgeClass: string; next?: AceGradingStatus; nextLabel?: string }
> = {
  ready_to_send: {
    label: 'Ready to Send',
    badgeClass: 'bg-zinc-100 text-zinc-800 border border-zinc-300',
    next: 'sent_to_ace',
    nextLabel: 'Mark Sent to ACE',
  },
  sent_to_ace: {
    label: 'Sent to ACE',
    badgeClass: 'bg-sky-100 text-sky-800 border border-sky-200',
    next: 'at_ace',
    nextLabel: 'Received at ACE',
  },
  at_ace: {
    label: 'At ACE Grading',
    badgeClass: 'bg-indigo-100 text-indigo-800 border border-indigo-200',
    next: 'returned_ready',
    nextLabel: 'Back from ACE!',
  },
  returned_ready: {
    label: 'Returned — Ready for Pickup',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    next: 'collected',
    nextLabel: 'Mark Collected',
  },
  collected: {
    label: 'Collected / Complete',
    badgeClass: 'bg-zinc-200 text-zinc-700 border border-zinc-300',
  },
};

export const AceGradingTab: React.FC<AceGradingTabProps> = ({
  currentDateKey,
  knownVendors,
  onNavigateToLedger,
}) => {
  const [submissions, setSubmissions] = useState<AceGradingSubmission[]>(() =>
    cloudDb.getAceGradingSubmissions()
  );
  const [overview, setOverview] = useState(() => cloudDb.getAceGradingOverview());

  // Add form state
  const [ownerType, setOwnerType] = useState<AceGradingOwnerType>('customer');
  const [customerName, setCustomerName] = useState('');
  const [vendorOwner, setVendorOwner] = useState('Newtons');
  const [customerPhone, setCustomerPhone] = useState('');
  const [cardDescription, setCardDescription] = useState('');
  const [batchName, setBatchName] = useState('');
  const [serviceTier, setServiceTier] = useState<AceServiceTier>('Standard');
  const [labelStyle, setLabelStyle] = useState<AceLabelStyle>('ACE Label');
  const [gradingFee, setGradingFee] = useState('15');
  const [feePaid, setFeePaid] = useState(true);
  const [expectedReturnDateKey, setExpectedReturnDateKey] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Filters
  const [stageFilter, setStageFilter] = useState<StageFilter>('active');
  const [ownerFilter, setOwnerFilter] = useState<'all' | 'customer' | 'vendor'>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline grade/cert editor modal state
  const [gradingModalSub, setGradingModalSub] = useState<AceGradingSubmission | null>(null);
  const [modalGrade, setModalGrade] = useState('');
  const [modalCert, setModalCert] = useState('');
  const [modalMarkReturned, setModalMarkReturned] = useState(true);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      setSubmissions(cloudDb.getAceGradingSubmissions());
      setOverview(cloudDb.getAceGradingOverview());
    };
    refresh();
    return cloudDb.subscribe(refresh);
  }, []);

  const distinctBatches = useMemo(() => {
    const set = new Set<string>();
    submissions.forEach((s) => {
      if (s.batchName?.trim()) set.add(s.batchName.trim());
    });
    return Array.from(set).sort();
  }, [submissions]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const resolvedOwner = ownerType === 'customer' ? customerName.trim() : vendorOwner.trim();
    if (!resolvedOwner) {
      setFormError(
        ownerType === 'customer' ? 'Please enter the customer name.' : 'Please select a vendor.'
      );
      return;
    }
    if (!cardDescription.trim()) {
      setFormError('Please enter the card name / set.');
      return;
    }

    const parsedFee = parseFloat(gradingFee);
    await cloudDb.createAceGradingSubmission({
      ownerType,
      ownerName: resolvedOwner,
      customerPhone: ownerType === 'customer' ? customerPhone.trim() || undefined : undefined,
      cardDescription: cardDescription.trim(),
      batchName: batchName.trim() || undefined,
      serviceTier,
      labelStyle,
      gradingFee: !isNaN(parsedFee) && parsedFee >= 0 ? parsedFee : 0,
      feePaid,
      expectedReturnDateKey: expectedReturnDateKey || undefined,
      notes: notes.trim() || undefined,
      dateKey: currentDateKey,
    });

    setCardDescription('');
    setNotes('');
    if (ownerType === 'customer') {
      setCustomerName('');
      setCustomerPhone('');
    }
    setFormSuccess('ACE Grading submission logged and synced across devices!');
    setTimeout(() => setFormSuccess(''), 3000);
  };

  const openGradeModal = (sub: AceGradingSubmission) => {
    setGradingModalSub(sub);
    setModalGrade(sub.gradeReceived || 'ACE 10');
    setModalCert(sub.certNumber || '');
    setModalMarkReturned(sub.status !== 'collected');
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingModalSub) return;
    await cloudDb.updateAceGradingSubmission(gradingModalSub.id, {
      gradeReceived: modalGrade.trim() || undefined,
      certNumber: modalCert.trim() || undefined,
      status:
        modalMarkReturned && gradingModalSub.status !== 'collected'
          ? 'returned_ready'
          : gradingModalSub.status,
    });
    setGradingModalSub(null);
  };

  const handleCopyWhatsApp = async (sub: AceGradingSubmission) => {
    const gradeText = sub.gradeReceived ? `\nFinal Grade: *${sub.gradeReceived}*` : '';
    const certText = sub.certNumber ? ` (Cert #${sub.certNumber})` : '';
    const feeText = !sub.feePaid && sub.gradingFee > 0 ? `\nBalance due on pickup: £${sub.gradingFee.toFixed(2)}` : '';

    let statusLine = '';
    if (sub.status === 'returned_ready') {
      statusLine = `Your ACE Grading submission is BACK and ready to collect at NEWTONS COLLECTABLES! 🏆`;
    } else if (sub.status === 'sent_to_ace' || sub.status === 'at_ace') {
      statusLine = `Quick update from NEWTONS COLLECTABLES — your card is currently with ACE Grading (${sub.serviceTier} tier).`;
    } else {
      statusLine = `Your ACE Grading submission is logged with NEWTONS COLLECTABLES and ready for the next batch!`;
    }

    const message =
      `Hi ${sub.ownerName}! ${statusLine}\n` +
      `Card: *${sub.cardDescription}* (${sub.labelStyle})` +
      `${gradeText}${certText}${feeText}`;

    try {
      await navigator.clipboard.writeText(message);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = message;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(sub.id);
    setTimeout(() => setCopiedId((prev) => (prev === sub.id ? null : prev)), 2500);
  };

  const filteredSubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((s) => {
      if (stageFilter === 'active' && s.status === 'collected') return false;
      if (stageFilter === 'ready_to_send' && s.status !== 'ready_to_send') return false;
      if (stageFilter === 'in_progress' && s.status !== 'sent_to_ace' && s.status !== 'at_ace') {
        return false;
      }
      if (stageFilter === 'returned_ready' && s.status !== 'returned_ready') return false;
      if (stageFilter === 'collected' && s.status !== 'collected') return false;

      if (ownerFilter !== 'all' && s.ownerType !== ownerFilter) return false;
      if (batchFilter !== 'all' && (s.batchName || '') !== batchFilter) return false;

      if (q) {
        const hay = [
          s.ownerName,
          s.customerPhone,
          s.cardDescription,
          s.batchName,
          s.serviceTier,
          s.labelStyle,
          s.gradeReceived,
          s.certNumber,
          s.notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [submissions, stageFilter, ownerFilter, batchFilter, searchQuery]);

  const handleExportCsv = () => {
    const csv = cloudDb.exportAceGradingToCsv(filteredSubs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `newtons-ace-grading-${getLocalDateKey()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div id="ace-grading-tab" className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-zinc-950 text-violet-400 flex items-center justify-center shadow-xs">
              <Award className="w-5 h-5" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-950">
              ACE Grading Tracker
            </h2>
            <span className="px-2.5 py-0.5 rounded-lg bg-violet-100 text-violet-800 border border-violet-200 text-[11px] font-black uppercase tracking-wider">
              ACE Only
            </span>
          </div>
          <p className="text-xs font-medium text-zinc-500 mt-1.5">
            Track customer and vendor ACE Grading submissions, batches, ACE Labels, fees, grades received, and pickup status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredSubs.length === 0}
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
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Ready to Send
            </span>
            <Clock className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-zinc-950 tabular-nums">
            {overview.readyToSendCount}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
            Waiting for next ACE batch
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-violet-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
              At ACE Grading
            </span>
            <Send className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-violet-700 tabular-nums">
            {overview.inProgressCount}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
            Sent / currently being graded
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Back &amp; Ready
            </span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-emerald-700 tabular-nums">
            {overview.returnedReadyCount}
          </div>
          <p className="text-[11px] font-semibold text-zinc-500 mt-0.5">
            {overview.collectedCount} collected all-time
          </p>
        </div>

        <div className="bg-zinc-950 text-white rounded-2xl border border-zinc-800 p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
            Unpaid Grading Fees
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-black text-white tabular-nums">
            £{overview.unpaidFeesTotal.toFixed(2)}
          </div>
          <p className="text-[11px] font-semibold text-zinc-400 mt-0.5 tabular-nums">
            Total logged fees: £{overview.totalFeesValue.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Add ACE Submission Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-zinc-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-violet-400" />
            <h3 className="text-sm font-black tracking-tight">Log New ACE Grading Card</h3>
          </div>

          <div className="inline-flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setOwnerType('customer')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                ownerType === 'customer'
                  ? 'bg-violet-400 text-zinc-950 font-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Customer Card
            </button>
            <button
              type="button"
              onClick={() => setOwnerType('vendor')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                ownerType === 'vendor'
                  ? 'bg-emerald-400 text-zinc-950 font-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Vendor / Shop Card
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ownerType === 'customer' ? (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Sam Taylor"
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
                    placeholder="e.g. 07700 900456"
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                  />
                </div>
              </>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                  Vendor / Owner *
                </label>
                <VendorDropdown
                  id="ace-vendor-owner"
                  value={vendorOwner}
                  onChange={setVendorOwner}
                  vendors={knownVendors}
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                Card Name, Set &amp; Number *
              </label>
              <input
                type="text"
                value={cardDescription}
                onChange={(e) => setCardDescription(e.target.value)}
                placeholder="e.g. Charizard ex #199/165 — Pokémon 151"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                ACE Batch / Order #
              </label>
              <input
                type="text"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="e.g. Dec Batch #1"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                ACE Service Tier
              </label>
              <select
                value={serviceTier}
                onChange={(e) => setServiceTier(e.target.value as AceServiceTier)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white text-zinc-900"
              >
                {ACE_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    ACE {tier}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                ACE Label Style
              </label>
              <select
                value={labelStyle}
                onChange={(e) => setLabelStyle(e.target.value as AceLabelStyle)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white text-zinc-900"
              >
                {ACE_LABELS.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                  Fee (£)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={gradingFee}
                  onChange={(e) => setGradingFee(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                  Est. Return
                </label>
                <input
                  type="date"
                  value={expectedReturnDateKey}
                  onChange={(e) => setExpectedReturnDateKey(e.target.value)}
                  className="w-full px-2 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes (e.g. slight whitening on back top left, customer wants subgrades)..."
              className="flex-1 px-3 py-2 text-xs font-semibold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
            />

            <button
              type="button"
              onClick={() => setFeePaid((p) => !p)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                feePaid
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
              }`}
            >
              <CheckCircle2 className={`w-3.5 h-3.5 ${feePaid ? 'text-emerald-600' : 'text-amber-500'}`} />
              <span>{feePaid ? 'Fee Paid' : 'Fee Unpaid'}</span>
            </button>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Award className="w-4 h-4 text-violet-400" />
              <span>Add ACE Submission</span>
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
      <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-2xs flex flex-col xl:flex-row xl:items-center gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'active', label: `Active (${overview.totalSubmissions - overview.collectedCount})` },
              { id: 'ready_to_send', label: `Ready (${overview.readyToSendCount})` },
              { id: 'in_progress', label: `At ACE (${overview.inProgressCount})` },
              { id: 'returned_ready', label: `Back (${overview.returnedReadyCount})` },
              { id: 'collected', label: 'Collected' },
              { id: 'all', label: 'All' },
            ] as { id: StageFilter; label: string }[]
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStageFilter(st.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                stageFilter === st.id
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
          <div className="inline-flex bg-zinc-100 p-1 rounded-xl border border-zinc-200">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'customer', label: 'Customers' },
                { id: 'vendor', label: 'Vendors' },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOwnerFilter(o.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  ownerFilter === o.id
                    ? 'bg-white text-zinc-950 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>

          {distinctBatches.length > 0 && (
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold border border-zinc-300 bg-white text-zinc-800"
            >
              <option value="all">All Batches</option>
              {distinctBatches.map((b) => (
                <option key={b} value={b}>
                  Batch: {b}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search card, owner, cert..."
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
      </div>

      {/* Submissions List */}
      {filteredSubs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-10 text-center shadow-2xs">
          <Award className="w-8 h-8 text-zinc-300 mx-auto mb-2.5" />
          <h3 className="text-base font-black text-zinc-900">No ACE Submissions Found</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Log a customer or vendor card above to track it through ACE Grading.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSubs.map((sub) => {
            const cfg = STATUS_CONFIG[sub.status];
            const isCopied = copiedId === sub.id;
            const vendorColor =
              sub.ownerType === 'vendor' ? cloudDb.getVendorColor(sub.ownerName) : null;

            return (
              <div
                key={sub.id}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden ${
                  sub.status === 'returned_ready'
                    ? 'border-emerald-300'
                    : sub.status === 'at_ace' || sub.status === 'sent_to_ace'
                    ? 'border-violet-200'
                    : 'border-zinc-200'
                }`}
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left Details */}
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${cfg.badgeClass}`}>
                        {cfg.label}
                      </span>

                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-violet-100 text-violet-800 border border-violet-200">
                        ACE {sub.serviceTier} • {sub.labelStyle}
                      </span>

                      {sub.batchName && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-100 text-zinc-700 border border-zinc-200">
                          Batch: {sub.batchName}
                        </span>
                      )}

                      {sub.gradeReceived && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-black bg-zinc-950 text-amber-300 border border-amber-400/50">
                          <Sparkles className="w-3 h-3 text-amber-400" />
                          <span>{sub.gradeReceived}</span>
                          {sub.certNumber && (
                            <span className="text-zinc-400 font-semibold">#{sub.certNumber}</span>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="text-base font-black text-zinc-950 leading-snug">
                      {sub.cardDescription}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-zinc-900">
                        {vendorColor && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: vendorColor }}
                          />
                        )}
                        <span>
                          {sub.ownerType === 'vendor' ? `Vendor: ${sub.ownerName}` : sub.ownerName}
                        </span>
                      </span>

                      {sub.customerPhone && (
                        <span className="inline-flex items-center gap-1 font-semibold text-zinc-700">
                          <Phone className="w-3 h-3 text-emerald-600" />
                          <span>{sub.customerPhone}</span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          cloudDb.updateAceGradingSubmission(sub.id, { feePaid: !sub.feePaid })
                        }
                        className={`px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums border cursor-pointer transition-colors ${
                          sub.feePaid
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                        }`}
                        title="Click to toggle fee paid status"
                      >
                        £{sub.gradingFee.toFixed(2)} • {sub.feePaid ? 'Paid' : 'Unpaid'}
                      </button>

                      {sub.sentDateKey && (
                        <span className="text-zinc-500">
                          Sent: <strong className="text-zinc-700">{formatDisplayDate(sub.sentDateKey)}</strong>
                        </span>
                      )}

                      {sub.expectedReturnDateKey && sub.status !== 'returned_ready' && sub.status !== 'collected' && (
                        <span className="text-zinc-500">
                          Est. Return:{' '}
                          <strong className="text-zinc-700">
                            {formatDisplayDate(sub.expectedReturnDateKey)}
                          </strong>
                        </span>
                      )}
                    </div>

                    {sub.notes && (
                      <p className="text-xs text-zinc-500 italic">{sub.notes}</p>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cfg.next && (
                      <button
                        type="button"
                        onClick={() =>
                          cfg.next === 'returned_ready'
                            ? openGradeModal(sub)
                            : cloudDb.updateAceGradingSubmission(sub.id, { status: cfg.next })
                        }
                        className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black transition-colors cursor-pointer"
                      >
                        {cfg.nextLabel}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openGradeModal(sub)}
                      className="px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      {sub.gradeReceived ? 'Edit Grade' : 'Add Grade / Cert'}
                    </button>

                    {sub.ownerType === 'customer' && (
                      <button
                        type="button"
                        onClick={() => handleCopyWhatsApp(sub)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isCopied
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5" />
                            <Copy className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </>
                        )}
                      </button>
                    )}

                    {confirmDeleteId === sub.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await cloudDb.deleteAceGradingSubmission(sub.id);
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
                        onClick={() => setConfirmDeleteId(sub.id)}
                        className="p-2 rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete ACE submission"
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

      {/* Record ACE Grade & Cert Modal */}
      {gradingModalSub && (
        <div
          onClick={() => setGradingModalSub(null)}
          className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveGrade}
            className="w-full max-w-md bg-white rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-zinc-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-black">Record ACE Grade</h3>
              </div>
              <button
                type="button"
                onClick={() => setGradingModalSub(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-zinc-50 rounded-xl p-3 border border-zinc-200 text-xs">
                <div className="font-black text-zinc-950">{gradingModalSub.cardDescription}</div>
                <div className="text-zinc-500 mt-0.5">
                  {gradingModalSub.ownerName} • ACE {gradingModalSub.serviceTier} ({gradingModalSub.labelStyle})
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1.5">
                  Quick Select ACE Grade
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_ACE_GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setModalGrade(g)}
                      className={`py-2 rounded-xl text-xs font-black border transition-colors cursor-pointer ${
                        modalGrade === g
                          ? 'bg-zinc-950 text-amber-300 border-zinc-950'
                          : 'bg-zinc-50 text-zinc-800 border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                    ACE Grade
                  </label>
                  <input
                    type="text"
                    value={modalGrade}
                    onChange={(e) => setModalGrade(e.target.value)}
                    placeholder="e.g. ACE 10"
                    className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-600 uppercase tracking-wider mb-1">
                    ACE Cert #
                  </label>
                  <input
                    type="text"
                    value={modalCert}
                    onChange={(e) => setModalCert(e.target.value)}
                    placeholder="Optional cert number"
                    className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-zinc-300 bg-zinc-50 focus:bg-white"
                  />
                </div>
              </div>

              {gradingModalSub.status !== 'collected' && (
                <label className="flex items-center gap-2 text-xs font-bold text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modalMarkReturned}
                    onChange={(e) => setModalMarkReturned(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  <span>Mark status as &ldquo;Returned — Ready for Pickup&rdquo;</span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGradingModalSub(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black cursor-pointer"
                >
                  Save Grade
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
