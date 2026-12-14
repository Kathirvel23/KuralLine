import React, { useState } from 'react';
import { Search, CheckCircle2, XCircle, PhoneCall } from 'lucide-react';
import { LANGUAGE_OPTIONS, TASK_LABELS } from '../data/templates';
import type { CapturedRequest, RequestStatus } from '../types';

interface RequestsTabProps {
  requests: CapturedRequest[];
  onUpdateStatus: (requestId: string, status: RequestStatus) => Promise<void>;
  onGoToSimulator: () => void;
}

const LANGUAGE_MAP = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, l.label])
);

const STATUS_META: Record<RequestStatus, { color: string; label: string }> = {
  new: { color: 'text-amber-700', label: 'New' },
  confirmed: { color: 'text-teal-700', label: 'Confirmed' },
  completed: { color: 'text-emerald-700', label: 'Completed' },
  cancelled: { color: 'text-red-700', label: 'Cancelled' },
};

export const RequestsTab: React.FC<RequestsTabProps> = ({
  requests,
  onUpdateStatus,
  onGoToSimulator,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filtered = requests.filter((req) => {
    if (statusFilter !== 'all' && req.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      req.customerName.toLowerCase().includes(q) ||
      req.customerPhone.toLowerCase().includes(q) ||
      req.businessName.toLowerCase().includes(q) ||
      req.itemsSummary.toLowerCase().includes(q)
    );
  });

  async function handleStatusChange(id: string, nextStatus: RequestStatus) {
    setUpdatingId(id);
    try {
      await onUpdateStatus(id, nextStatus);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, item, or business..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 w-72"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(['all', 'new', 'confirmed', 'completed', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-500 font-mono tabular-nums">
          Showing {filtered.length} of {requests.length} captured records
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              No captured orders or bookings found
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              Every confirmed supermarket order, clinic appointment, or service booking captured on
              an AI voice call appears here automatically.
            </p>
            <button
              type="button"
              onClick={onGoToSimulator}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Open Live Call Simulator
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Customer</th>
                  <th className="py-3 px-4">Business & Type</th>
                  <th className="py-3 px-4">Captured Details</th>
                  <th className="py-3 px-4">Delivery / Slot</th>
                  <th className="py-3 px-4 text-right">Estimate</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Fulfillment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((req) => {
                  const st = STATUS_META[req.status];
                  const isLocked = req.status === 'completed' || req.status === 'cancelled';
                  const createdLabel = req.createdAt?.toDate
                    ? req.createdAt.toDate().toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Just now';

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70 transition-colors align-top">
                      <td className="py-4 px-5 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{req.customerName}</p>
                        <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                          {req.customerPhone}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{createdLabel}</p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className="text-xs font-semibold text-slate-900">{req.businessName}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {TASK_LABELS[req.requestType]} · {LANGUAGE_MAP[req.language] || req.language}
                        </p>
                      </td>
                      <td className="py-4 px-4 max-w-xs">
                        <p className="text-xs text-slate-800 leading-relaxed">
                          {req.itemsSummary}
                        </p>
                        {req.notes && (
                          <p className="text-[11px] text-slate-500 mt-1">Note: {req.notes}</p>
                        )}
                      </td>
                      <td className="py-4 px-4 max-w-[180px] text-xs text-slate-600">
                        {req.deliveryOrSlot || '—'}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {req.estimatedTotal > 0
                          ? `₹${req.estimatedTotal.toLocaleString('en-IN')}`
                          : '—'}
                      </td>
                      <td className="py-4 px-4 text-xs font-semibold whitespace-nowrap">
                        <span className={st.color}>{st.label}</span>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        {isLocked ? (
                          <span className="text-xs text-slate-400">Finalized</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            {req.status === 'new' && (
                              <button
                                type="button"
                                disabled={updatingId === req.id}
                                onClick={() => void handleStatusChange(req.id, 'confirmed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Confirm
                              </button>
                            )}
                            {req.status === 'confirmed' && (
                              <button
                                type="button"
                                disabled={updatingId === req.id}
                                onClick={() => void handleStatusChange(req.id, 'completed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Complete
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={updatingId === req.id}
                              onClick={() => void handleStatusChange(req.id, 'cancelled')}
                              title="Cancel request"
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
