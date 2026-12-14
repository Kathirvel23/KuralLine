import React, { useState } from 'react';
import {
  PhoneCall,
  Plus,
  Pencil,
  Trash2,
  Pause,
  Play,
  Search,
  X,
  Sparkles,
} from 'lucide-react';
import {
  INDUSTRY_OPTIONS,
  LANGUAGE_OPTIONS,
  STARTER_TEMPLATES,
  TASK_LABELS,
  VOICE_OPTIONS,
} from '../data/templates';
import { validateAgentInput, type VoiceAgentInput } from '../lib/firestoreService';
import type {
  AgentStatus,
  IndustryType,
  LanguageCode,
  TaskType,
  VoiceAgent,
  VoiceName,
} from '../types';

interface AgentsTabProps {
  agents: VoiceAgent[];
  initialCreateOpen?: boolean;
  onCreateAgent: (input: VoiceAgentInput) => Promise<void>;
  onUpdateAgent: (agentId: string, input: VoiceAgentInput) => Promise<void>;
  onToggleStatus: (agentId: string, status: AgentStatus) => Promise<void>;
  onDeleteAgent: (agentId: string) => Promise<void>;
  onDialAgent: (agentId: string) => void;
  onSeedStarters: () => Promise<void>;
  seeding: boolean;
}

const LANGUAGE_MAP = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, `${l.label} (${l.nativeLabel})`])
);
const INDUSTRY_MAP = Object.fromEntries(
  INDUSTRY_OPTIONS.map((i) => [i.value, i.label])
);

const EMPTY_FORM: VoiceAgentInput = {
  businessName: '',
  industry: 'supermarket',
  phoneNumber: '+91 44 4820 1100',
  primaryLanguage: 'ta-IN',
  voiceName: 'Kore',
  greetingText: 'வணக்கம் அண்ணா! உங்களுக்கு என்ன வேண்டும்?',
  instructions:
    'Speak naturally in Tamil. Understand customer requirements, clarify item variety or timing, collect customer name and delivery/appointment details, and read back for confirmation.',
  catalogText: '',
  taskType: 'order',
  status: 'active',
};

export const AgentsTab: React.FC<AgentsTabProps> = ({
  agents,
  initialCreateOpen = false,
  onCreateAgent,
  onUpdateAgent,
  onToggleStatus,
  onDeleteAgent,
  onDialAgent,
  onSeedStarters,
  seeding,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AgentStatus>('all');
  const [editorOpen, setEditorOpen] = useState(initialCreateOpen);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VoiceAgentInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredAgents = agents.filter((agent) => {
    if (statusFilter !== 'all' && agent.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      agent.businessName.toLowerCase().includes(q) ||
      agent.phoneNumber.toLowerCase().includes(q) ||
      agent.industry.toLowerCase().includes(q)
    );
  });

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setEditorOpen(true);
  }

  function openEdit(agent: VoiceAgent) {
    setEditingId(agent.id);
    setForm({
      businessName: agent.businessName,
      industry: agent.industry,
      phoneNumber: agent.phoneNumber,
      primaryLanguage: agent.primaryLanguage,
      voiceName: agent.voiceName,
      greetingText: agent.greetingText,
      instructions: agent.instructions,
      catalogText: agent.catalogText,
      taskType: agent.taskType,
      status: agent.status,
    });
    setFormError(null);
    setEditorOpen(true);
  }

  function applyPreset(industry: IndustryType) {
    const template = STARTER_TEMPLATES.find((t) => t.industry === industry);
    if (!template) return;
    setForm({
      businessName: template.businessName,
      industry: template.industry,
      phoneNumber: template.phoneNumber,
      primaryLanguage: template.primaryLanguage,
      voiceName: template.voiceName,
      greetingText: template.greetingText,
      instructions: template.instructions,
      catalogText: template.catalogText,
      taskType: template.taskType,
      status: 'active',
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateAgentInput(form);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateAgent(editingId, form);
      } else {
        await onCreateAgent(form);
      }
      setEditorOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save voice agent.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search business or phone..."
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 w-64"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(['all', 'active', 'paused'] as const).map((st) => (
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

        <div className="flex items-center gap-3">
          {agents.length === 0 && (
            <button
              type="button"
              onClick={() => void onSeedStarters()}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {seeding ? 'Loading...' : 'Load 5 Templates'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Voice Agent
          </button>
        </div>
      </div>

      {/* Create / Edit Form Panel */}
      {editorOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Voice Agent Configuration' : 'Configure New AI Voice Agent'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign a dedicated telephone number, regional language, voice persona, and catalog
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!editingId && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">
                Quick-fill from industry blueprint:
              </p>
              <div className="flex flex-wrap gap-2">
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.industry}
                    type="button"
                    onClick={() => applyPreset(tpl.industry)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    {tpl.businessName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {formError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="e.g., Annapoorna Super Market"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dedicated Telephone Number
              </label>
              <input
                type="text"
                required
                maxLength={24}
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                placeholder="+91 44 4812 9041"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Industry
              </label>
              <select
                value={form.industry}
                onChange={(e) => {
                  const nextIndustry = e.target.value as IndustryType;
                  const meta = INDUSTRY_OPTIONS.find((i) => i.value === nextIndustry);
                  setForm({
                    ...form,
                    industry: nextIndustry,
                    taskType: meta ? meta.defaultTask : form.taskType,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white"
              >
                {INDUSTRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Regional Language
              </label>
              <select
                value={form.primaryLanguage}
                onChange={(e) =>
                  setForm({ ...form, primaryLanguage: e.target.value as LanguageCode })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} — {lang.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                AI Voice Persona
              </label>
              <select
                value={form.voiceName}
                onChange={(e) =>
                  setForm({ ...form, voiceName: e.target.value as VoiceName })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label} — {v.tone}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Call Task
              </label>
              <select
                value={form.taskType}
                onChange={(e) => setForm({ ...form, taskType: e.target.value as TaskType })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white"
              >
                {(Object.keys(TASK_LABELS) as TaskType[]).map((t) => (
                  <option key={t} value={t}>
                    {TASK_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Opening Greeting Phrase (Spoken Immediately When Answering)
            </label>
            <input
              type="text"
              required
              maxLength={400}
              value={form.greetingText}
              onChange={(e) => setForm({ ...form, greetingText: e.target.value })}
              placeholder="வணக்கம் அண்ணா! உங்களுக்கு என்ன வேண்டும்?"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Conversation Instructions & Business Policies
              </label>
              <textarea
                rows={4}
                required
                maxLength={2500}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Products, Services, Doctors & Pricing Catalog
              </label>
              <textarea
                rows={4}
                maxLength={3500}
                value={form.catalogText}
                onChange={(e) => setForm({ ...form, catalogText: e.target.value })}
                placeholder="Ponni Boiled Rice - ₹64/kg&#10;Gingelly Oil - ₹420/litre"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Voice Agent'}
            </button>
          </div>
        </form>
      )}

      {/* Agents Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredAgents.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">No matching voice agents</p>
            <p className="text-xs text-slate-500">
              Create a new business line or clear your search filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Business & Greeting</th>
                  <th className="py-3 px-4">Dedicated Line</th>
                  <th className="py-3 px-4">Language & Voice</th>
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAgents.map((agent) => (
                  <tr key={agent.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 max-w-xs">
                      <p className="font-semibold text-slate-900 truncate">
                        {agent.businessName}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {INDUSTRY_MAP[agent.industry]} · “{agent.greetingText}”
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-800 whitespace-nowrap">
                      {agent.phoneNumber}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <p>{LANGUAGE_MAP[agent.primaryLanguage]}</p>
                      <p className="text-slate-500">{agent.voiceName}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {TASK_LABELS[agent.taskType]}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          agent.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                        }
                      >
                        {agent.status === 'active' ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onDialAgent(agent.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors cursor-pointer"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Dial
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleStatus(
                              agent.id,
                              agent.status === 'active' ? 'paused' : 'active'
                            )
                          }
                          title={agent.status === 'active' ? 'Pause line' : 'Activate line'}
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                        >
                          {agent.status === 'active' ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(agent)}
                          title="Edit agent"
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === agent.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteAgent(agent.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(agent.id)}
                            title="Delete agent"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
