import React, { useEffect, useState } from 'react';
import {
  PhoneOutgoing,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  PhoneCall,
  RefreshCw,
} from 'lucide-react';
import { LANGUAGE_OPTIONS, TASK_LABELS } from '../data/templates';
import { formatDuration } from '../lib/audioUtils';
import type { CallOutcome, LanguageCode, VoiceAgent } from '../types';
import type { SaveCallResultInput } from '../lib/firestoreService';

interface RealPhoneTabProps {
  agents: VoiceAgent[];
  selectedAgentId: string;
  onSelectAgent: (id: string) => void;
  onSaveCall: (input: SaveCallResultInput) => Promise<{ callId: string; requestId: string | null }>;
  onViewRequests: () => void;
}

interface TelephonyStatus {
  twilioConfigured: boolean;
  hasAccountSid: boolean;
  hasAuthToken: boolean;
  hasPhoneNumber: boolean;
  twilioPhoneNumber: string | null;
  webhookUrl: string;
  activeInboundBusiness: string;
  activeInboundLanguage: string;
}

interface PhoneCallSessionState {
  sessionId: string;
  direction: 'inbound' | 'outbound';
  status: 'initiating' | 'connected' | 'ended' | 'error';
  callerPhone: string;
  businessName: string;
  agentId: string;
  agentPhoneNumber: string;
  language: LanguageCode;
  taskType: 'order' | 'appointment' | 'service_booking' | 'enquiry';
  durationSeconds: number;
  transcript: Array<{ role: 'ai' | 'customer'; text: string; timestamp: string }>;
  summary?: string;
  extracted?: {
    customerName: string;
    itemsSummary: string;
    deliveryOrSlot: string;
    estimatedTotal: number;
    notes: string;
    outcome: CallOutcome;
    hasActionableRequest: boolean;
  } | null;
  error?: string | null;
}

const LANGUAGE_MAP = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, `${l.label} (${l.nativeLabel})`])
);

export const RealPhoneTab: React.FC<RealPhoneTabProps> = ({
  agents,
  selectedAgentId,
  onSelectAgent,
  onSaveCall,
  onViewRequests,
}) => {
  const selectedAgent =
    agents.find((a) => a.id === selectedAgentId) || agents[0] || null;

  const [telephony, setTelephony] = useState<TelephonyStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [targetPhone, setTargetPhone] = useState('+91');
  const [callingPhone, setCallingPhone] = useState(false);
  const [syncingInbound, setSyncingInbound] = useState(false);
  const [inboundSavedMsg, setInboundSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionState, setSessionState] = useState<PhoneCallSessionState | null>(null);
  const [recentSessions, setRecentSessions] = useState<PhoneCallSessionState[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  async function fetchStatus() {
    setLoadingStatus(true);
    try {
      const [statusRes, recentRes] = await Promise.all([
        fetch('/api/telephony/status'),
        fetch('/api/twilio/sessions'),
      ]);
      if (statusRes.ok) {
        setTelephony(await statusRes.json());
      }
      if (recentRes.ok) {
        const data = await recentRes.json();
        setRecentSessions(data.sessions || []);
      }
    } finally {
      setLoadingStatus(false);
    }
  }

  useEffect(() => {
    void fetchStatus();
  }, []);

  // Poll active call session while ringing/connected until ended & extracted
  useEffect(() => {
    if (!activeSessionId) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch(`/api/twilio/sessions/${activeSessionId}`);
        if (!res.ok || cancelled) return;
        const data: PhoneCallSessionState = await res.json();
        if (!cancelled) {
          setSessionState(data);
          setRecentSessions((prev) => {
            const rest = prev.filter((s) => s.sessionId !== data.sessionId);
            return [data, ...rest];
          });
        }
        if (data.status === 'ended' && (data.extracted !== undefined || data.transcript.length === 0)) {
          return;
        }
      } catch {
        // ignore transient poll error
      }
      if (!cancelled) {
        window.setTimeout(() => void poll(), 2000);
      }
    };

    void poll();
    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  async function handleCopyWebhook() {
    if (!telephony?.webhookUrl) return;
    await navigator.clipboard.writeText(telephony.webhookUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  }

  async function handleAssignInboundAgent() {
    if (!selectedAgent) return;
    setSyncingInbound(true);
    setInboundSavedMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/telephony/active-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent: {
            id: selectedAgent.id,
            businessName: selectedAgent.businessName,
            industry: selectedAgent.industry,
            phoneNumber: selectedAgent.phoneNumber,
            primaryLanguage: selectedAgent.primaryLanguage,
            voiceName: selectedAgent.voiceName,
            greetingText: selectedAgent.greetingText,
            instructions: selectedAgent.instructions,
            catalogText: selectedAgent.catalogText,
            taskType: selectedAgent.taskType,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not set inbound agent.');
      setInboundSavedMsg(
        `Incoming calls on your Twilio line will now be answered by ${selectedAgent.businessName}.`
      );
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update inbound agent.');
    } finally {
      setSyncingInbound(false);
    }
  }

  async function handleCallMyMobile(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAgent) return;
    const cleaned = targetPhone.replace(/\s+/g, '').trim();
    if (!/^\+[0-9]{10,15}$/.test(cleaned)) {
      setErrorMsg('Enter your full phone number with country code, e.g. +919840012345');
      return;
    }

    setErrorMsg(null);
    setCallingPhone(true);
    try {
      const res = await fetch('/api/twilio/call-me', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toPhone: cleaned,
          agent: {
            id: selectedAgent.id,
            businessName: selectedAgent.businessName,
            industry: selectedAgent.industry,
            phoneNumber: selectedAgent.phoneNumber,
            primaryLanguage: selectedAgent.primaryLanguage,
            voiceName: selectedAgent.voiceName,
            greetingText: selectedAgent.greetingText,
            instructions: selectedAgent.instructions,
            catalogText: selectedAgent.catalogText,
            taskType: selectedAgent.taskType,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to place Twilio phone call.');
      }

      setActiveSessionId(data.sessionId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not initiate phone call.');
    } finally {
      setCallingPhone(false);
    }
  }

  async function handleSavePhoneSession(session: PhoneCallSessionState) {
    const matchedAgent =
      agents.find((a) => a.id === session.agentId) || selectedAgent;
    if (!matchedAgent) {
      setErrorMsg('Create or load at least one voice agent in your workspace before saving.');
      return;
    }
    setSavingId(session.sessionId);
    setErrorMsg(null);
    try {
      const transcriptText =
        session.transcript
          .map((t) => `[${t.timestamp}] ${t.role === 'ai' ? 'AI Agent' : 'Customer'}: ${t.text}`)
          .join('\n') || 'Real telephone call completed.';

      await onSaveCall({
        agentId: matchedAgent.id,
        businessName: session.businessName || matchedAgent.businessName,
        agentPhoneNumber: telephony?.twilioPhoneNumber || matchedAgent.phoneNumber,
        callerPhone: session.callerPhone || '+91 00000 00000',
        callerName: session.extracted?.customerName || 'Phone Caller',
        language: session.language || matchedAgent.primaryLanguage,
        mode: 'live_voice',
        durationSeconds: Math.max(1, session.durationSeconds || 1),
        summary: session.summary || `Real phone call with ${session.businessName}`,
        transcriptText,
        outcome: session.extracted?.outcome || 'enquiry_answered',
        requestType: session.taskType || matchedAgent.taskType,
        itemsSummary: session.extracted?.itemsSummary || '',
        deliveryOrSlot: session.extracted?.deliveryOrSlot || '',
        estimatedTotal: session.extracted?.estimatedTotal || 0,
        notes: session.extracted?.notes || '',
        createCapturedRequest: Boolean(
          session.extracted?.itemsSummary && session.extracted.itemsSummary.trim().length >= 2
        ),
      });

      setSavedIds((prev) => ({ ...prev, [session.sessionId]: true }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save phone call.');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Configuration Readiness Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Twilio Real Telephone Bridge
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Connect your purchased Twilio number to answer real mobile calls and stream live
              Tamil & regional voice audio directly into Gemini Live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Status
          </button>
        </div>

        {loadingStatus ? (
          <p className="text-xs text-slate-500">Checking telephony configuration...</p>
        ) : telephony?.twilioConfigured ? (
          <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Twilio Connected
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              Line: {telephony.twilioPhoneNumber}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-600">
              Active Inbound Agent: <strong>{telephony.activeInboundBusiness}</strong>
            </span>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-2 text-xs text-amber-900">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Add your 3 Twilio keys in AI Studio → Settings &gt; Secrets
            </p>
            <p className="leading-relaxed">
              To keep your Twilio credentials secure on the server, add these three secrets in the
              AI Studio Secrets panel (never paste them in chat):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
              <div className="bg-white/80 border border-amber-200 rounded px-2.5 py-1.5">
                TWILIO_ACCOUNT_SID — {telephony?.hasAccountSid ? 'Set' : 'Missing'}
              </div>
              <div className="bg-white/80 border border-amber-200 rounded px-2.5 py-1.5">
                TWILIO_AUTH_TOKEN — {telephony?.hasAuthToken ? 'Set' : 'Missing'}
              </div>
              <div className="bg-white/80 border border-amber-200 rounded px-2.5 py-1.5">
                TWILIO_PHONE_NUMBER — {telephony?.hasPhoneNumber ? 'Set' : 'Missing'}
              </div>
            </div>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Two-Column Action Area: Outbound "Call My Phone" + Inbound Webhook Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Test Real Mobile Phone Call (Outbound) */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="space-y-1 border-b border-slate-200 pb-4">
            <h3 className="text-base font-semibold text-slate-900">
              1. Test on Your Real Mobile Phone (Outbound Call)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Have your selected Tamil/regional AI voice agent call your verified Indian mobile
              number right now—zero international charges on your SIM.
            </p>
          </div>

          <form onSubmit={(e) => void handleCallMyMobile(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Voice Agent to Answer
              </label>
              <select
                value={selectedAgent?.id || ''}
                onChange={(e) => onSelectAgent(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {agents.length === 0 ? (
                  <option value="">No agents loaded (load demo templates in Overview)</option>
                ) : (
                  agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.businessName} — {LANGUAGE_MAP[a.primaryLanguage]}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Your Verified Mobile Number (with +91)
              </label>
              <input
                type="tel"
                value={targetPhone}
                onChange={(e) => setTargetPhone(e.target.value)}
                placeholder="+919840012345"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                On a Twilio free trial, this number must be listed under Verified Caller IDs and
                India (+91) must be enabled in Geo Permissions.
              </p>
            </div>

            <button
              type="submit"
              disabled={callingPhone || !selectedAgent || !telephony?.twilioConfigured}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {callingPhone ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PhoneOutgoing className="w-4 h-4" />
              )}
              {callingPhone ? 'Dialing Your Mobile...' : 'Call My Mobile Phone Now'}
            </button>
          </form>

          {/* Active Outbound Call Live Feed */}
          {sessionState && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">
                  Live Phone Call: {sessionState.businessName}
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {sessionState.status.toUpperCase()} · {formatDuration(sessionState.durationSeconds)}
                </span>
              </div>

              {sessionState.error && (
                <p className="text-xs text-red-700">{sessionState.error}</p>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 max-h-48 overflow-y-auto space-y-2 text-xs">
                {sessionState.transcript.length === 0 ? (
                  <p className="text-slate-500">
                    Waiting for phone pickup and speech transcript...
                  </p>
                ) : (
                  sessionState.transcript.map((line, idx) => (
                    <p key={idx} className="text-slate-800 leading-relaxed">
                      <span className="font-semibold text-slate-600">
                        {line.role === 'ai' ? 'AI: ' : 'Caller: '}
                      </span>
                      {line.text}
                    </p>
                  ))
                )}
              </div>

              {sessionState.status === 'ended' && (
                <div className="space-y-2">
                  {sessionState.extracted?.itemsSummary && (
                    <p className="text-xs text-slate-700">
                      <strong>Captured:</strong> {sessionState.extracted.itemsSummary}
                      {sessionState.extracted.estimatedTotal > 0 &&
                        ` (₹${sessionState.extracted.estimatedTotal.toLocaleString('en-IN')})`}
                    </p>
                  )}
                  {savedIds[sessionState.sessionId] ? (
                    <button
                      type="button"
                      onClick={onViewRequests}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      Saved to dashboard · Open Orders & Bookings →
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={savingId === sessionState.sessionId}
                      onClick={() => void handleSavePhoneSession(sessionState)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {savingId === sessionState.sessionId
                        ? 'Saving...'
                        : 'Save Real Call & Order to Dashboard'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Inbound Webhook & Call Forwarding Setup */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="space-y-1 border-b border-slate-200 pb-4">
            <h3 className="text-base font-semibold text-slate-900">
              2. Answer Incoming Calls (Twilio Webhook)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Paste this webhook into your Twilio number&apos;s{' '}
              <strong>A call comes in → Webhook (HTTP POST)</strong> box so anyone dialing your
              Twilio number (or forwarded from your mobile) talks to your AI agent.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Twilio Voice Webhook URL (HTTP POST)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={telephony?.webhookUrl || 'Loading webhook URL...'}
                className="flex-1 px-3 py-2 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={() => void handleCopyWebhook()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedUrl ? 'Copied' : 'Copy URL'}
              </button>
            </div>
            {telephony?.webhookUrl?.includes('ais-dev-') ? (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-2 leading-relaxed">
                <strong>Important:</strong> This private <code>ais-dev</code> preview link requires
                Google login, so Twilio&apos;s servers cannot reach it yet. Click{' '}
                <strong>Deploy</strong> (top-right of AI Studio) to publish a public Cloud Run URL,
                then open the deployed app and copy its public Webhook URL here.
              </p>
            ) : (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Paste this public URL into Twilio&apos;s <strong>A call comes in → Webhook</strong>{' '}
                field (HTTP POST) and click Save.
              </p>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-700">
              Assign Active Agent for Incoming Calls
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!selectedAgent || syncingInbound}
                onClick={() => void handleAssignInboundAgent()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                {syncingInbound
                  ? 'Updating...'
                  : `Use "${selectedAgent?.businessName || 'Selected Agent'}" for Incoming Calls`}
              </button>
            </div>
            {inboundSavedMsg && (
              <p className="text-xs font-medium text-emerald-700">{inboundSavedMsg}</p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">Twilio Console Checklist:</p>
            <ol className="list-decimal list-inside space-y-1 leading-relaxed">
              <li>
                Open your Twilio number <strong>Configure</strong> tab → under{' '}
                <strong>Voice Configuration</strong>, set <strong>A call comes in</strong> to{' '}
                <strong>Webhook</strong>.
              </li>
              <li>
                Replace <code>https://demo.twilio.com/welcome/voice/</code> with the Webhook URL
                above, keep <strong>HTTP POST</strong>, and click <strong>Save configuration</strong>{' '}
                at the bottom.
              </li>
              <li>
                (Optional) To forward your mobile when busy/unanswered, open Phone Settings → Call
                Forwarding and point to your virtual number.
              </li>
            </ol>
          </div>
        </section>
      </div>

      {/* Recent Real Phone Calls Captured by Server */}
      {recentSessions.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Recent Real Telephone Calls (This Server Session)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Save any completed Twilio phone call directly into your persistent Orders &amp;
                Call Logs database
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {recentSessions.map((sess) => (
              <div
                key={sess.sessionId}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {sess.businessName} ·{' '}
                    <span className="font-mono tabular-nums font-normal text-slate-600">
                      {sess.callerPhone}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {sess.direction === 'outbound' ? 'Outbound Test Call' : 'Inbound Call'} ·{' '}
                    {TASK_LABELS[sess.taskType]} ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatDuration(sess.durationSeconds)}
                    </span>{' '}
                    · {sess.status}
                  </p>
                  {sess.extracted?.itemsSummary && (
                    <p className="text-xs text-slate-700 truncate">
                      Captured: {sess.extracted.itemsSummary}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  {savedIds[sess.sessionId] ? (
                    <span className="text-xs font-semibold text-emerald-700">Saved</span>
                  ) : (
                    <button
                      type="button"
                      disabled={sess.status !== 'ended' || savingId === sess.sessionId}
                      onClick={() => void handleSavePhoneSession(sess)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-40 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      {savingId === sess.sessionId ? 'Saving...' : 'Save to Dashboard'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
