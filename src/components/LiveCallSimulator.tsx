import React, { useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  CheckCircle2,
  Loader2,
  Radio,
  MessageSquare,
  RotateCcw,
  BookOpen,
  Square,
} from 'lucide-react';
import {
  getSamplePhrasesForAgent,
  LANGUAGE_OPTIONS,
  TASK_LABELS,
} from '../data/templates';
import {
  blobToBase64,
  float32ToBase64Pcm16,
  formatDuration,
  PcmStreamPlayer,
  playBase64Wav,
} from '../lib/audioUtils';
import type {
  CallOutcome,
  ExtractedCallState,
  LanguageCode,
  TranscriptMessage,
  VoiceAgent,
} from '../types';
import type { SaveCallResultInput } from '../lib/firestoreService';

interface LiveCallSimulatorProps {
  agents: VoiceAgent[];
  selectedAgentId: string;
  onSelectAgent: (id: string) => void;
  onSaveCall: (input: SaveCallResultInput) => Promise<{ callId: string; requestId: string | null }>;
  onViewRequests: () => void;
}

const LANGUAGE_MAP = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, `${l.label} (${l.nativeLabel})`])
);

const INITIAL_EXTRACTED: ExtractedCallState = {
  customerName: '',
  itemsSummary: '',
  deliveryOrSlot: '',
  estimatedTotal: 0,
  notes: '',
  isConfirmed: false,
  outcome: 'incomplete',
};

type CallMode = 'voice_simulator' | 'live_voice';

export const LiveCallSimulator: React.FC<LiveCallSimulatorProps> = ({
  agents,
  selectedAgentId,
  onSelectAgent,
  onSaveCall,
  onViewRequests,
}) => {
  const selectedAgent =
    agents.find((a) => a.id === selectedAgentId) || agents[0] || null;

  const [mode, setMode] = useState<CallMode>('voice_simulator');
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'active' | 'ended'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [callerPhone, setCallerPhone] = useState('+91 98401 55210');
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sendingTurn, setSendingTurn] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [showTranslations, setShowTranslations] = useState(true);
  const [showCatalog, setShowCatalog] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedCallState>(INITIAL_EXTRACTED);
  const [callSummary, setCallSummary] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState<LanguageCode>('ta-IN');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingCall, setSavingCall] = useState(false);
  const [savedNotice, setSavedNotice] = useState<{ callId: string; requestId: string | null } | null>(null);

  // Push-to-talk recording state for Voice Simulator mode
  const [recordingPtt, setRecordingPtt] = useState(false);
  const [transcribingPtt, setTranscribingPtt] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const pttChunksRef = useRef<Blob[]>([]);

  // Live Gemini 4 Voice WebSocket & WebAudio refs
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [extractingLive, setExtractingLive] = useState(false);
  const micMutedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmPlayerRef = useRef<PcmStreamPlayer | null>(null);
  const activeWavRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Keep micMutedRef synced
  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  // Call duration timer
  useEffect(() => {
    if (callState !== 'active') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callState]);

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Cleanup audio & WS on unmount
  useEffect(() => {
    return () => {
      cleanupLiveResources();
      if (activeWavRef.current) {
        activeWavRef.current.pause();
      }
    };
  }, []);

  function cleanupLiveResources() {
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    if (pcmPlayerRef.current) {
      pcmPlayerRef.current.close();
      pcmPlayerRef.current = null;
    }
    setMicLevel(0);
  }

  function resetCallState() {
    cleanupLiveResources();
    if (activeWavRef.current) {
      activeWavRef.current.pause();
      activeWavRef.current = null;
    }
    setCallState('idle');
    setElapsedSeconds(0);
    setMessages([]);
    setExtracted(INITIAL_EXTRACTED);
    setCallSummary('');
    setErrorMsg(null);
    setSavedNotice(null);
    setMicMuted(false);
  }

  function appendOrMergeLiveTranscript(role: 'ai' | 'customer', text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const joined = last.text.endsWith(trimmed)
          ? last.text
          : `${last.text} ${trimmed}`.replace(/\s+/g, ' ').trim();
        return [...prev.slice(0, -1), { ...last, text: joined }];
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role,
          text: trimmed,
          timestamp: nowTime,
        },
      ];
    });
  }

  // Start call in Interactive Voice & Quick-Reply Simulator mode
  async function startSimulatorCall() {
    if (!selectedAgent) return;
    resetCallState();
    setCallState('connecting');
    setDetectedLanguage(selectedAgent.primaryLanguage);
    setErrorMsg(null);

    const greetingTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    let greetingAudio: string | null = null;
    if (audioEnabled) {
      try {
        const res = await fetch('/api/voice/greeting', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: selectedAgent.greetingText,
            voiceName: selectedAgent.voiceName,
            language: selectedAgent.primaryLanguage,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          greetingAudio = data.audioBase64 || null;
        }
      } catch {
        // Proceed with text greeting even if TTS fails
      }
    }

    setMessages([
      {
        id: `ai-greeting-${Date.now()}`,
        role: 'ai',
        text: selectedAgent.greetingText,
        englishTranslation: `Greeting from ${selectedAgent.businessName}`,
        timestamp: greetingTime,
        audioBase64: greetingAudio,
      },
    ]);
    setCallState('active');

    if (greetingAudio && audioEnabled) {
      if (activeWavRef.current) activeWavRef.current.pause();
      activeWavRef.current = playBase64Wav(greetingAudio);
    }
  }

  // Start call in Real-Time Live Mic Call mode (Gemini 4 Live via WebSocket)
  async function startLiveMicCall() {
    if (!selectedAgent) return;
    resetCallState();
    setCallState('connecting');
    setDetectedLanguage(selectedAgent.primaryLanguage);
    setErrorMsg(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-call`);
      wsRef.current = ws;
      pcmPlayerRef.current = new PcmStreamPlayer();

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputAudioCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (event) => {
        if (micMutedRef.current) {
          setMicLevel(0);
          return;
        }
        const channelData = event.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < channelData.length; i++) {
          sumSq += channelData[i] * channelData[i];
        }
        const rms = Math.sqrt(sumSq / channelData.length);
        setMicLevel(Math.min(100, Math.round(rms * 360)));

        if (ws.readyState === WebSocket.OPEN) {
          const base64Pcm = float32ToBase64Pcm16(channelData);
          ws.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
        }
      };

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            agent: {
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
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          setCallState('active');
        } else if (msg.type === 'audio' && msg.data && audioEnabled) {
          pcmPlayerRef.current?.enqueueBase64Pcm(msg.data);
        } else if (msg.type === 'interrupted') {
          pcmPlayerRef.current?.interrupt();
        } else if (msg.type === 'inputTranscript' && msg.text) {
          appendOrMergeLiveTranscript('customer', msg.text);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          appendOrMergeLiveTranscript('ai', msg.text);
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message || 'Live voice stream error.');
          cleanupLiveResources();
          setCallState('ended');
        } else if (msg.type === 'closed') {
          cleanupLiveResources();
          setCallState((prev) => (prev === 'active' ? 'ended' : prev));
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket voice connection failed. Try Voice & Quick-Reply mode.');
        cleanupLiveResources();
        setCallState('idle');
      };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Microphone access was denied. Enable mic permissions or switch to Voice & Quick-Reply mode.';
      setErrorMsg(message);
      cleanupLiveResources();
      setCallState('idle');
    }
  }

  async function sendCustomerTurn(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || !selectedAgent || sendingTurn || callState !== 'active') return;

    if (mode === 'live_voice' && wsRef.current?.readyState === WebSocket.OPEN) {
      appendOrMergeLiveTranscript('customer', clean);
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      setInputText('');
      return;
    }

    setErrorMsg(null);
    setSendingTurn(true);
    setInputText('');

    const customerMsg: TranscriptMessage = {
      id: `cust-${Date.now()}`,
      role: 'customer',
      text: clean,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };

    const nextHistory = [...messages, customerMsg];
    setMessages(nextHistory);

    try {
      const res = await fetch('/api/voice/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent: {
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
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          userMessage: clean,
          speakAudio: audioEnabled,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice agent failed to reply.');
      }

      const aiMsg: TranscriptMessage = {
        id: `ai-${Date.now()}`,
        role: 'ai',
        text: data.replyText || '',
        englishTranslation: data.englishTranslation || '',
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        audioBase64: data.audioBase64 || null,
      };

      setMessages((prev) => [...prev, aiMsg]);

      if (data.detectedLanguage) {
        const validLangs: LanguageCode[] = [
          'ta-IN',
          'ta-en',
          'hi-IN',
          'te-IN',
          'kn-IN',
          'ml-IN',
          'en-IN',
        ];
        if (validLangs.includes(data.detectedLanguage)) {
          setDetectedLanguage(data.detectedLanguage);
        }
      }
      if (data.summary) setCallSummary(data.summary);
      if (data.extracted) {
        setExtracted({
          customerName: data.extracted.customerName || '',
          itemsSummary: data.extracted.itemsSummary || '',
          deliveryOrSlot: data.extracted.deliveryOrSlot || '',
          estimatedTotal: Number(data.extracted.estimatedTotal) || 0,
          notes: data.extracted.notes || '',
          isConfirmed: Boolean(data.extracted.isConfirmed),
          outcome: (data.extracted.outcome as CallOutcome) || 'incomplete',
        });
      }

      if (data.audioBase64 && audioEnabled) {
        if (activeWavRef.current) activeWavRef.current.pause();
        activeWavRef.current = playBase64Wav(data.audioBase64);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI voice service.');
    } finally {
      setSendingTurn(false);
    }
  }

  // Push-to-talk recording in Voice Simulator mode
  async function togglePushToTalk() {
    if (recordingPtt) {
      mediaRecorderRef.current?.stop();
      setRecordingPtt(false);
      return;
    }

    if (!selectedAgent || callState !== 'active') return;
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      pttChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) pttChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(pttChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 200) return;

        setTranscribingPtt(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: recorder.mimeType || 'audio/webm',
              language: selectedAgent.primaryLanguage,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Transcription failed.');
          if (data.transcript) {
            await sendCustomerTurn(data.transcript);
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not transcribe voice input.');
        } finally {
          setTranscribingPtt(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingPtt(true);
    } catch {
      setErrorMsg('Microphone permission required to speak. You can also type or click a Tamil phrase below.');
    }
  }

  async function handleHangUp() {
    const wasLive = mode === 'live_voice';
    cleanupLiveResources();
    if (activeWavRef.current) {
      activeWavRef.current.pause();
      activeWavRef.current = null;
    }
    setCallState('ended');

    // If Live Mic Call ended and we have transcript turns, extract structured order/booking
    if (wasLive && selectedAgent && messages.length > 0) {
      setExtractingLive(true);
      try {
        const transcriptText = messages
          .map((m) => `${m.role === 'ai' ? 'AI' : 'Customer'}: ${m.text}`)
          .join('\n');
        const res = await fetch('/api/voice/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent: {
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
            transcriptText,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setCallSummary(data.summary || 'Live voice call completed.');
          setExtracted({
            customerName: data.customerName || '',
            itemsSummary: data.itemsSummary || '',
            deliveryOrSlot: data.deliveryOrSlot || '',
            estimatedTotal: Number(data.estimatedTotal) || 0,
            notes: data.notes || '',
            isConfirmed: Boolean(data.hasActionableRequest),
            outcome: (data.outcome as CallOutcome) || 'enquiry_answered',
          });
        }
      } catch {
        // user can still save raw call log
      } finally {
        setExtractingLive(false);
      }
    }
  }

  async function handleSaveToDashboard() {
    if (!selectedAgent || savingCall) return;
    setSavingCall(true);
    setErrorMsg(null);
    try {
      const transcriptText =
        messages
          .map((m) => `[${m.timestamp}] ${m.role === 'ai' ? 'AI Agent' : 'Customer'}: ${m.text}`)
          .join('\n') || 'Call connected and ended.';

      const result = await onSaveCall({
        agentId: selectedAgent.id,
        businessName: selectedAgent.businessName,
        agentPhoneNumber: selectedAgent.phoneNumber,
        callerPhone,
        callerName: extracted.customerName || 'Walk-in Caller',
        language: detectedLanguage || selectedAgent.primaryLanguage,
        mode,
        durationSeconds: Math.max(1, elapsedSeconds),
        summary:
          callSummary ||
          (extracted.itemsSummary
            ? `Captured: ${extracted.itemsSummary}`
            : `Telephone conversation with ${selectedAgent.businessName}`),
        transcriptText,
        outcome: extracted.outcome || 'enquiry_answered',
        requestType: selectedAgent.taskType,
        itemsSummary: extracted.itemsSummary,
        deliveryOrSlot: extracted.deliveryOrSlot,
        estimatedTotal: extracted.estimatedTotal,
        notes: extracted.notes,
        createCapturedRequest: extracted.itemsSummary.trim().length >= 2,
      });

      setSavedNotice(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save call record.');
    } finally {
      setSavingCall(false);
    }
  }

  if (!selectedAgent) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <p className="text-base font-semibold text-slate-900">No voice agents configured</p>
        <p className="text-sm text-slate-600">
          Create a voice agent or load the 5 industry demo lines from Overview first.
        </p>
      </div>
    );
  }

  const quickPhrases = getSamplePhrasesForAgent(
    selectedAgent.industry,
    selectedAgent.primaryLanguage
  );

  return (
    <div className="space-y-6">
      {/* Call Control Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div>
            <label
              htmlFor="agent-line-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Select Business Phone Line
            </label>
            <select
              id="agent-line-select"
              value={selectedAgent.id}
              disabled={callState === 'active' || callState === 'connecting'}
              onChange={(e) => {
                resetCallState();
                onSelectAgent(e.target.value);
              }}
              className="px-3 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.businessName} — {a.phoneNumber}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 space-y-0.5 sm:pt-4">
            <p>
              Language:{' '}
              <span className="font-medium text-slate-800">
                {LANGUAGE_MAP[selectedAgent.primaryLanguage]}
              </span>{' '}
              · Voice: <span className="font-medium text-slate-800">{selectedAgent.voiceName}</span>
            </p>
            <p>
              Task:{' '}
              <span className="font-medium text-slate-800">
                {TASK_LABELS[selectedAgent.taskType]}
              </span>
            </p>
          </div>
        </div>

        {/* Mode Segmented Control */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              disabled={callState === 'active' || callState === 'connecting'}
              onClick={() => {
                resetCallState();
                setMode('voice_simulator');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                mode === 'voice_simulator'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Voice & Quick-Reply
            </button>
            <button
              type="button"
              disabled={callState === 'active' || callState === 'connecting'}
              onClick={() => {
                resetCallState();
                setMode('live_voice');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                mode === 'live_voice'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              Live Mic Stream
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCatalog((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {showCatalog ? 'Hide Catalog' : 'View Catalog'}
          </button>
        </div>
      </div>

      {/* Optional Collapsible Business Catalog Reference */}
      {showCatalog && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-2">
              Catalog & Pricing Loaded into AI Agent
            </h3>
            <pre className="text-xs text-slate-600 whitespace-pre-wrap font-sans leading-relaxed">
              {selectedAgent.catalogText || 'No catalog items configured.'}
            </pre>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-2">
              Voice Persona & Operating Rules
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {selectedAgent.instructions}
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Main Split: Left Phone Handset + Live Transcript | Right Live Structured Extraction */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Telephone Call Console */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {/* Dark Telecom Handset Header */}
          <div className="bg-slate-900 text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                {callState === 'active' && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"
                    aria-hidden="true"
                  />
                )}
                <span className="font-mono tabular-nums">{selectedAgent.phoneNumber}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {callState === 'idle' && 'Line ready'}
                  {callState === 'connecting' && 'Dialing line...'}
                  {callState === 'active' &&
                    (mode === 'live_voice' ? 'Live voice connected' : 'Voice call connected')}
                  {callState === 'ended' && 'Call ended'}
                </span>
              </div>
              <h2 className="text-lg font-semibold tracking-tight">
                {selectedAgent.businessName}
              </h2>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono tabular-nums text-base font-medium text-slate-200 min-w-[52px] text-right">
                {formatDuration(elapsedSeconds)}
              </span>

              <button
                type="button"
                onClick={() => setAudioEnabled((v) => !v)}
                aria-label={audioEnabled ? 'Mute speaker' : 'Unmute speaker'}
                className="p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              {callState === 'idle' || callState === 'ended' ? (
                <button
                  type="button"
                  onClick={() =>
                    void (mode === 'live_voice' ? startLiveMicCall() : startSimulatorCall())
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                  {callState === 'ended' ? 'Dial Again' : 'Dial Number'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleHangUp()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  Hang Up
                </button>
              )}
            </div>
          </div>

          {/* Live Mic Audio Meter when in live_voice mode */}
          {mode === 'live_voice' && callState === 'active' && (
            <div className="px-6 py-3 bg-slate-800 text-slate-200 border-t border-slate-700 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <button
                  type="button"
                  onClick={() => setMicMuted((m) => !m)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    micMuted
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-700 hover:bg-slate-600 text-white'
                  }`}
                >
                  {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {micMuted ? 'Mic Muted' : 'Mic Live'}
                </button>
                <div className="flex-1 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-transform duration-75 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.03, micLevel / 100)})` }}
                  />
                </div>
              </div>
              <span className="text-xs text-slate-400 whitespace-nowrap">
                Speak naturally in {LANGUAGE_MAP[selectedAgent.primaryLanguage]}
              </span>
            </div>
          )}

          {/* Transcript Viewport */}
          <div className="p-6 min-h-[340px] max-h-[430px] overflow-y-auto space-y-5 bg-slate-50/60">
            {callState === 'idle' && (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center space-y-3 px-4">
                <div className="w-12 h-12 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-sm font-semibold text-slate-900">
                    Ready to dial {selectedAgent.businessName}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {mode === 'voice_simulator'
                      ? 'Click Dial Number to hear the AI answer with real spoken voice audio. Reply by holding the mic button, clicking a Tamil customer phrase, or typing naturally.'
                      : 'Click Dial Number to open a full-duplex real-time voice phone call using your microphone and Gemini Live streaming audio.'}
                  </p>
                </div>
              </div>
            )}

            {callState === 'connecting' && (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center space-y-3 text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
                <p className="text-sm font-medium">
                  Connecting to {selectedAgent.phoneNumber}...
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'customer' ? 'items-end' : 'items-start'
                }`}
              >
                <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
                  <span className="font-medium">
                    {msg.role === 'ai' ? `${selectedAgent.businessName} AI` : 'Customer'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{msg.timestamp}</span>
                  {msg.audioBase64 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (activeWavRef.current) activeWavRef.current.pause();
                        activeWavRef.current = playBase64Wav(msg.audioBase64!);
                      }}
                      className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-medium cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      Play
                    </button>
                  )}
                </div>

                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'customer'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-900'
                  }`}
                >
                  <p>{msg.text}</p>
                  {showTranslations && msg.role === 'ai' && msg.englishTranslation && (
                    <p className="text-xs text-slate-500 mt-1.5 pt-1.5 border-t border-slate-100">
                      {msg.englishTranslation}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {sendingTurn && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                AI agent is speaking...
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Quick-Reply Caller Prompts & Input Bar */}
          {callState === 'active' && (
            <div className="border-t border-slate-200 bg-white p-4 space-y-3">
              {/* Quick Test Caller Phrases */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">
                    Quick caller test phrases (click to speak as customer)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showTranslations}
                      onChange={(e) => setShowTranslations(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    Staff English translation
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {quickPhrases.map((phrase) => (
                    <button
                      key={phrase.label}
                      type="button"
                      disabled={sendingTurn || transcribingPtt}
                      onClick={() => void sendCustomerTurn(phrase.text)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors cursor-pointer text-left"
                    >
                      {phrase.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Form + Push-to-Talk */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendCustomerTurn(inputText);
                }}
                className="flex items-center gap-2"
              >
                {mode === 'voice_simulator' && (
                  <button
                    type="button"
                    onClick={() => void togglePushToTalk()}
                    disabled={sendingTurn || transcribingPtt}
                    title={recordingPtt ? 'Stop recording' : 'Speak with microphone'}
                    className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      recordingPtt
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                    }`}
                  >
                    {transcribingPtt ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : recordingPtt ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                    {transcribingPtt
                      ? 'Transcribing...'
                      : recordingPtt
                        ? 'Stop Mic'
                        : 'Speak'}
                  </button>
                )}

                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={sendingTurn || transcribingPtt}
                  placeholder="Type or speak in Tamil, Tanglish, Hindi, or English..."
                  className="flex-1 px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />

                <button
                  type="submit"
                  disabled={!inputText.trim() || sendingTurn || transcribingPtt}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          )}
        </section>

        {/* Right: Live Captured Order / Appointment Ticket */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Live Captured {TASK_LABELS[selectedAgent.taskType]}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Structured details extracted automatically as the customer speaks
              </p>
            </div>
            {extracted.isConfirmed && (
              <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
                Confirmed by caller
              </span>
            )}
          </div>

          {extractingLive ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
              <p className="text-xs font-medium">
                Extracting structured order details from voice transcript...
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Caller Phone
                  </label>
                  <input
                    type="text"
                    value={callerPhone}
                    onChange={(e) => setCallerPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={extracted.customerName}
                    onChange={(e) =>
                      setExtracted((prev) => ({ ...prev, customerName: e.target.value }))
                    }
                    placeholder="Captured during call"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Items / Appointment / Service Details
                </label>
                <textarea
                  rows={3}
                  value={extracted.itemsSummary}
                  onChange={(e) =>
                    setExtracted((prev) => ({ ...prev, itemsSummary: e.target.value }))
                  }
                  placeholder="e.g., 10 kg Ponni Boiled Rice (₹640), 1 L Gingelly Oil (₹420)"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Delivery Address / Time Slot
                  </label>
                  <input
                    type="text"
                    value={extracted.deliveryOrSlot}
                    onChange={(e) =>
                      setExtracted((prev) => ({ ...prev, deliveryOrSlot: e.target.value }))
                    }
                    placeholder="Address or slot"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Estimated Total (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={extracted.estimatedTotal}
                    onChange={(e) =>
                      setExtracted((prev) => ({
                        ...prev,
                        estimatedTotal: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Special Notes
                </label>
                <input
                  type="text"
                  value={extracted.notes}
                  onChange={(e) =>
                    setExtracted((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Any customer preferences"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {callSummary && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-[11px] font-medium text-slate-500">AI Call Summary</p>
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed">{callSummary}</p>
                </div>
              )}
            </div>
          )}

          {/* Save Call & Order Actions */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            {savedNotice ? (
              <div className="space-y-3">
                <p className="text-sm font-medium text-emerald-700 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Call transcript {savedNotice.requestId ? '& order ticket ' : ''}saved to
                  dashboard.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onViewRequests}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open Orders & Bookings
                  </button>
                  <button
                    type="button"
                    onClick={resetCallState}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Call
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={messages.length === 0 || savingCall || extractingLive}
                  onClick={async () => {
                    if (callState === 'active') {
                      await handleHangUp();
                    }
                    await handleSaveToDashboard();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {savingCall ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {savingCall ? 'Saving Record...' : 'Complete & Save to Dashboard'}
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={resetCallState}
                    className="px-3 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
