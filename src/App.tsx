import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  LayoutDashboard,
  PhoneCall,
  Smartphone,
  Bot,
  ClipboardList,
  History,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  createVoiceAgent,
  deleteVoiceAgent,
  saveCompletedCall,
  seedStarterAgents,
  toggleVoiceAgentStatus,
  updateCapturedRequestStatus,
  updateVoiceAgent,
  type SaveCallResultInput,
  type VoiceAgentInput,
} from './lib/firestoreService';
import { LandingView } from './components/LandingView';
import { OverviewTab } from './components/OverviewTab';
import { LiveCallSimulator } from './components/LiveCallSimulator';
import { RealPhoneTab } from './components/RealPhoneTab';
import { AgentsTab } from './components/AgentsTab';
import { RequestsTab } from './components/RequestsTab';
import { CallLogsTab } from './components/CallLogsTab';
import type {
  AgentStatus,
  CallLog,
  CapturedRequest,
  RequestStatus,
  VoiceAgent,
  WorkspaceTab,
} from './types';

const FALLBACK_AVATAR = `${import.meta.env.BASE_URL}src/assets/images/avatar_business_lead_1797259575498.jpg`;

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'simulator', label: 'Live Call Simulator', icon: PhoneCall },
  { id: 'phone', label: 'Real Phone Line', icon: Smartphone },
  { id: 'agents', label: 'Voice Agents', icon: Bot },
  { id: 'requests', label: 'Orders & Bookings', icon: ClipboardList },
  { id: 'calls', label: 'Call Logs', icon: History },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  overview: 'Operations Overview',
  simulator: 'Live Telephone Call Simulator',
  phone: 'Real Phone Line (Twilio Bridge)',
  agents: 'Business Voice Agents',
  requests: 'Captured Orders & Bookings',
  calls: 'Call Logs & Regional Transcripts',
};

function sortByCreatedDesc<T extends { createdAt?: { toMillis?: () => number } | null }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aMs = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [openAgentCreate, setOpenAgentCreate] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string>(FALLBACK_AVATAR);

  const [agents, setAgents] = useState<VoiceAgent[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [requests, setRequests] = useState<CapturedRequest[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAvatarSrc(nextUser?.photoURL || FALLBACK_AVATAR);
      setAuthReady(true);
      if (!nextUser) {
        setAgents([]);
        setCalls([]);
        setRequests([]);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  // Live Firestore subscriptions gated strictly on authReady && uid, bounded with limit(50)
  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);

    const agentsQuery = query(
      collection(db, 'voiceAgents'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubAgents = onSnapshot(
      agentsQuery,
      (snap) => {
        const docs = snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<VoiceAgent, 'id'>) }) as VoiceAgent
        );
        const sorted = sortByCreatedDesc(docs);
        setAgents(sorted);
        setSelectedAgentId((prev) =>
          prev && sorted.some((a) => a.id === prev) ? prev : sorted[0]?.id || ''
        );
        setDataLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'voiceAgents');
      }
    );

    const callsQuery = query(
      collection(db, 'callLogs'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubCalls = onSnapshot(
      callsQuery,
      (snap) => {
        const docs = snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<CallLog, 'id'>) }) as CallLog
        );
        setCalls(sortByCreatedDesc(docs));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'callLogs');
      }
    );

    const reqQuery = query(
      collection(db, 'capturedRequests'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubReqs = onSnapshot(
      reqQuery,
      (snap) => {
        const docs = snap.docs.map(
          (d) =>
            ({ id: d.id, ...(d.data() as Omit<CapturedRequest, 'id'>) }) as CapturedRequest
        );
        setRequests(sortByCreatedDesc(docs));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'capturedRequests');
      }
    );

    return () => {
      unsubAgents();
      unsubCalls();
      unsubReqs();
    };
  }, [authReady, uid]);

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'new').length,
    [requests]
  );

  async function handleSignIn() {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSeedStarters() {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      await seedStarterAgents(uid);
    } finally {
      setSeeding(false);
    }
  }

  function handleDialAgent(agentId: string) {
    setSelectedAgentId(agentId);
    setActiveTab('simulator');
    setMobileNavOpen(false);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        onSignIn={handleSignIn}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            KuralLine
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setOpenAgentCreate(false);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'requests' && openRequestsCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-teal-800">
                    {openRequestsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account Footer */}
        <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={avatarSrc}
              alt={user.displayName || 'Workspace Owner'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarSrc(FALLBACK_AVATAR)}
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Business Owner'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            title="Sign out"
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span
                className="text-lg font-bold tracking-tight text-slate-900"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                KuralLine
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpenAgentCreate(false);
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Workspace Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Dial Voice Agent
          </button>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewTab
              agents={agents}
              calls={calls}
              requests={requests}
              loading={dataLoading}
              seeding={seeding}
              onSeedStarters={handleSeedStarters}
              onDialAgent={handleDialAgent}
              onNavigate={setActiveTab}
              onOpenNewAgent={() => {
                setOpenAgentCreate(true);
                setActiveTab('agents');
              }}
              onUpdateRequestStatus={(id: string, status: RequestStatus) =>
                updateCapturedRequestStatus(id, status)
              }
            />
          )}

          {activeTab === 'simulator' && (
            <LiveCallSimulator
              agents={agents}
              selectedAgentId={selectedAgentId}
              onSelectAgent={setSelectedAgentId}
              onSaveCall={(input: SaveCallResultInput) => saveCompletedCall(user.uid, input)}
              onViewRequests={() => setActiveTab('requests')}
            />
          )}

          {activeTab === 'phone' && (
            <RealPhoneTab
              agents={agents}
              selectedAgentId={selectedAgentId}
              onSelectAgent={setSelectedAgentId}
              onSaveCall={(input: SaveCallResultInput) => saveCompletedCall(user.uid, input)}
              onViewRequests={() => setActiveTab('requests')}
            />
          )}

          {activeTab === 'agents' && (
            <AgentsTab
              agents={agents}
              initialCreateOpen={openAgentCreate}
              onCreateAgent={async (input: VoiceAgentInput) => {
                const id = await createVoiceAgent(user.uid, input);
                setSelectedAgentId(id);
                setOpenAgentCreate(false);
              }}
              onUpdateAgent={(agentId: string, input: VoiceAgentInput) =>
                updateVoiceAgent(agentId, input)
              }
              onToggleStatus={(agentId: string, status: AgentStatus) =>
                toggleVoiceAgentStatus(agentId, status)
              }
              onDeleteAgent={(agentId: string) => deleteVoiceAgent(agentId)}
              onDialAgent={handleDialAgent}
              onSeedStarters={handleSeedStarters}
              seeding={seeding}
            />
          )}

          {activeTab === 'requests' && (
            <RequestsTab
              requests={requests}
              onUpdateStatus={(id: string, status: RequestStatus) =>
                updateCapturedRequestStatus(id, status)
              }
              onGoToSimulator={() => setActiveTab('simulator')}
            />
          )}

          {activeTab === 'calls' && (
            <CallLogsTab
              calls={calls}
              onGoToSimulator={() => setActiveTab('simulator')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
