import React, { useState } from 'react';
import { Search, PhoneCall } from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../data/templates';
import { formatDuration } from '../lib/audioUtils';
import type { CallLog, CallOutcome } from '../types';

interface CallLogsTabProps {
  calls: CallLog[];
  onGoToSimulator: () => void;
}

const LANGUAGE_MAP = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, `${l.label} (${l.nativeLabel})`])
);

const OUTCOME_LABEL: Record<CallOutcome, { label: string; color: string }> = {
  order_placed: { label: 'Order Placed', color: 'text-emerald-700' },
  appointment_booked: { label: 'Appointment Booked', color: 'text-teal-700' },
  enquiry_answered: { label: 'Enquiry Answered', color: 'text-slate-700' },
  incomplete: { label: 'Incomplete', color: 'text-amber-700' },
};

export const CallLogsTab: React.FC<CallLogsTabProps> = ({
  calls,
  onGoToSimulator,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(
    calls[0]?.id ?? null
  );

  const filtered = calls.filter((call) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      call.businessName.toLowerCase().includes(q) ||
      call.callerName.toLowerCase().includes(q) ||
      call.callerPhone.toLowerCase().includes(q) ||
      call.summary.toLowerCase().includes(q) ||
      call.transcriptText.toLowerCase().includes(q)
    );
  });

  const activeCall =
    filtered.find((c) => c.id === selectedCallId) || filtered[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transcripts, caller, or business..."
            className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 w-72"
          />
        </div>
        <p className="text-xs text-slate-500 font-mono tabular-nums">
          {filtered.length} recorded call{filtered.length === 1 ? '' : 's'}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">No call logs recorded yet</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            Run a live Tamil or regional voice conversation in the Call Simulator and save it to
            inspect complete transcripts here.
          </p>
          <button
            type="button"
            onClick={onGoToSimulator}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Start Test Call
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Call List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
            {filtered.map((call) => {
              const outcome = OUTCOME_LABEL[call.outcome] || OUTCOME_LABEL.enquiry_answered;
              const isSelected = activeCall?.id === call.id;
              const dateLabel = call.createdAt?.toDate
                ? call.createdAt.toDate().toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Just now';

              return (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => setSelectedCallId(call.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer space-y-1.5 ${
                    isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {call.callerName}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {formatDuration(call.durationSeconds)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    {call.businessName} ·{' '}
                    <span className="font-mono tabular-nums">{call.callerPhone}</span>
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                    <span className={`font-medium ${outcome.color}`}>{outcome.label}</span>
                    <span className="text-slate-400">{dateLabel}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Transcript Inspector */}
          {activeCall && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {activeCall.businessName} — Call Transcript
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Caller: {activeCall.callerName} ({activeCall.callerPhone}) · Line:{' '}
                    <span className="font-mono tabular-nums">{activeCall.agentPhoneNumber}</span>
                  </p>
                </div>
                <div className="text-xs text-slate-500 sm:text-right space-y-0.5 shrink-0">
                  <p className="font-medium text-slate-800">
                    {LANGUAGE_MAP[activeCall.language] || activeCall.language}
                  </p>
                  <p className="font-mono tabular-nums">
                    Duration {formatDuration(activeCall.durationSeconds)} ·{' '}
                    {activeCall.mode === 'live_voice' ? 'Live Mic' : 'Voice Simulator'}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">AI Call Summary</p>
                <p className="text-sm text-slate-800 leading-relaxed">{activeCall.summary}</p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Full Conversation Transcript</p>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 max-h-[420px] overflow-y-auto space-y-2.5">
                  {activeCall.transcriptText.split('\n').map((line, i) => (
                    <p key={i} className="text-sm text-slate-800 leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
