import React from 'react';
import {
  PhoneCall,
  Plus,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  INDUSTRY_OPTIONS,
  LANGUAGE_OPTIONS,
  TASK_LABELS,
} from '../data/templates';
import { formatDuration } from '../lib/audioUtils';
import type {
  CallLog,
  CapturedRequest,
  RequestStatus,
  VoiceAgent,
  WorkspaceTab,
} from '../types';

interface OverviewTabProps {
  agents: VoiceAgent[];
  calls: CallLog[];
  requests: CapturedRequest[];
  loading: boolean;
  seeding: boolean;
  onSeedStarters: () => Promise<void>;
  onDialAgent: (agentId: string) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenNewAgent: () => void;
  onUpdateRequestStatus: (requestId: string, status: RequestStatus) => Promise<void>;
}

const LANGUAGE_MAP = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, `${l.label} (${l.nativeLabel})`])
);
const INDUSTRY_MAP = Object.fromEntries(
  INDUSTRY_OPTIONS.map((i) => [i.value, i.label])
);

const STATUS_STYLE: Record<RequestStatus, { text: string; label: string }> = {
  new: { text: 'text-amber-700', label: 'New' },
  confirmed: { text: 'text-teal-700', label: 'Confirmed' },
  completed: { text: 'text-emerald-700', label: 'Completed' },
  cancelled: { text: 'text-red-700', label: 'Cancelled' },
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  agents,
  calls,
  requests,
  loading,
  seeding,
  onSeedStarters,
  onDialAgent,
  onNavigate,
  onOpenNewAgent,
  onUpdateRequestStatus,
}) => {
  const activeAgentsCount = agents.filter((a) => a.status === 'active').length;
  const pendingRequests = requests.filter(
    (r) => r.status === 'new' || r.status === 'confirmed'
  );
  const totalRevenue = requests
    .filter((r) => r.status !== 'cancelled')
    .reduce((acc, r) => acc + (Number(r.estimatedTotal) || 0), 0);
  const avgDuration =
    calls.length > 0
      ? Math.round(
          calls.reduce((acc, c) => acc + (Number(c.durationSeconds) || 0), 0) /
            calls.length
        )
      : 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Strip — Single-elevation hairline cards, tabular-nums */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Phone Lines</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {activeAgentsCount}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {agents.length}
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Dedicated business numbers</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Calls Handled</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {calls.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Avg duration {formatDuration(avgDuration)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Orders & Bookings</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {pendingRequests.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {requests.length} total captured from calls
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Captured Order Value</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 mt-1">Confirmed & pending INR</p>
        </div>
      </section>

      {/* Empty Workspace Onboarding */}
      {agents.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs font-medium text-teal-800">
              Workspace Setup · Ready for Regional Voice Lines
            </p>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Launch your first AI telephone voice agent in seconds
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Load five ready-to-call Indian business lines—including Annapoorna Super Market in
              Tamil, Kaveri Family Clinic, Madurai Muniyandi Mess, Chola Motors Service Hub, and
              Dakshin Homes Realty—or create a custom voice agent from scratch.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void onSeedStarters()}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {seeding ? 'Provisioning 5 Voice Lines...' : 'Load 5 Industry Demo Agents'}
              </button>
              <button
                type="button"
                onClick={onOpenNewAgent}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Custom Agent
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Business Lines Quick-Dial Table */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Dedicated Business Voice Lines
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dial any configured phone number to test live Tamil & regional calls
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                Manage all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {agents.slice(0, 6).map((agent) => (
                <div
                  key={agent.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 truncate">
                      <span className="truncate">{agent.businessName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums text-slate-700">
                        {agent.phoneNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{INDUSTRY_MAP[agent.industry] || agent.industry}</span>
                      <span aria-hidden="true">·</span>
                      <span>{LANGUAGE_MAP[agent.primaryLanguage] || agent.primaryLanguage}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <span
                      className={`text-xs font-medium ${
                        agent.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {agent.status === 'active' ? 'Active' : 'Paused'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDialAgent(agent.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Dial Line
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Pending Customer Orders & Bookings Queue */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Recent Orders & Bookings
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Captured live by your AI voice agents
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                View queue
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">
                  No orders or bookings captured yet
                </p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Dial your Tamil Supermarket or Clinic line in the Live Call Simulator to see
                  structured orders appear here immediately.
                </p>
                <button
                  type="button"
                  onClick={() => onDialAgent(agents[0].id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Place First Test Call
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {requests.slice(0, 5).map((req) => {
                  const st = STATUS_STYLE[req.status];
                  return (
                    <div key={req.id} className="px-6 py-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {req.customerName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {req.businessName} · {TASK_LABELS[req.requestType]}
                          </p>
                        </div>
                        <span className={`text-xs font-semibold shrink-0 ${st.text}`}>
                          {st.label}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed line-clamp-2">
                        {req.itemsSummary}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                          {req.estimatedTotal > 0
                            ? `₹${req.estimatedTotal.toLocaleString('en-IN')}`
                            : req.deliveryOrSlot || 'Slot pending'}
                        </span>

                        {req.status === 'new' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateRequestStatus(req.id, 'confirmed')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                        )}
                        {req.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateRequestStatus(req.id, 'completed')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Done
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
