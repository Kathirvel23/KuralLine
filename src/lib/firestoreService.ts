import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { STARTER_TEMPLATES } from '../data/templates';
import type {
  AgentStatus,
  CallOutcome,
  IndustryType,
  LanguageCode,
  RequestStatus,
  TaskType,
  VoiceName,
} from '../types';

export interface VoiceAgentInput {
  businessName: string;
  industry: IndustryType;
  phoneNumber: string;
  primaryLanguage: LanguageCode;
  voiceName: VoiceName;
  greetingText: string;
  instructions: string;
  catalogText: string;
  taskType: TaskType;
  status: AgentStatus;
}

export interface SaveCallResultInput {
  agentId: string;
  businessName: string;
  agentPhoneNumber: string;
  callerPhone: string;
  callerName: string;
  language: LanguageCode;
  mode: 'live_voice' | 'voice_simulator';
  durationSeconds: number;
  summary: string;
  transcriptText: string;
  outcome: CallOutcome;
  requestType: TaskType;
  itemsSummary: string;
  deliveryOrSlot: string;
  estimatedTotal: number;
  notes: string;
  createCapturedRequest: boolean;
}

const PHONE_REGEX = /^\+?[0-9\s\-]{8,24}$/;

function clampText(value: string, maxLength: number, fallback = ''): string {
  const cleaned = (value || '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

function sanitizePhone(value: string, fallback: string): string {
  const cleaned = (value || '').replace(/[^0-9+\-\s]/g, '').trim().slice(0, 24);
  if (cleaned.length >= 8 && PHONE_REGEX.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export function validateAgentInput(input: VoiceAgentInput): string | null {
  if (input.businessName.trim().length < 2) {
    return 'Business name must be at least 2 characters.';
  }
  if (!PHONE_REGEX.test(input.phoneNumber.trim())) {
    return 'Phone number must be 8–24 digits (spaces, hyphens, and leading + allowed).';
  }
  if (input.greetingText.trim().length < 5) {
    return 'Greeting phrase must be at least 5 characters.';
  }
  if (input.instructions.trim().length < 10) {
    return 'Agent instructions must be at least 10 characters.';
  }
  return null;
}

export async function createVoiceAgent(
  ownerId: string,
  input: VoiceAgentInput
): Promise<string> {
  const path = 'voiceAgents';
  try {
    const newRef = doc(collection(db, path));
    await setDoc(newRef, {
      ownerId,
      businessName: clampText(input.businessName, 120, 'My Business'),
      industry: input.industry,
      phoneNumber: sanitizePhone(input.phoneNumber, '+91 44 4000 1000'),
      primaryLanguage: input.primaryLanguage,
      voiceName: input.voiceName,
      greetingText: clampText(input.greetingText, 400, 'வணக்கம்! உங்களுக்கு என்ன வேண்டும்?'),
      instructions: clampText(input.instructions, 2500, 'Assist callers politely and capture all order details.'),
      catalogText: clampText(input.catalogText, 3500, ''),
      taskType: input.taskType,
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVoiceAgent(
  agentId: string,
  input: VoiceAgentInput
): Promise<void> {
  const path = `voiceAgents/${agentId}`;
  try {
    await updateDoc(doc(db, 'voiceAgents', agentId), {
      businessName: clampText(input.businessName, 120, 'My Business'),
      industry: input.industry,
      phoneNumber: sanitizePhone(input.phoneNumber, '+91 44 4000 1000'),
      primaryLanguage: input.primaryLanguage,
      voiceName: input.voiceName,
      greetingText: clampText(input.greetingText, 400, 'வணக்கம்! உங்களுக்கு என்ன வேண்டும்?'),
      instructions: clampText(input.instructions, 2500, 'Assist callers politely and capture all order details.'),
      catalogText: clampText(input.catalogText, 3500, ''),
      taskType: input.taskType,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleVoiceAgentStatus(
  agentId: string,
  nextStatus: AgentStatus
): Promise<void> {
  const path = `voiceAgents/${agentId}`;
  try {
    await updateDoc(doc(db, 'voiceAgents', agentId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVoiceAgent(agentId: string): Promise<void> {
  const path = `voiceAgents/${agentId}`;
  try {
    await deleteDoc(doc(db, 'voiceAgents', agentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterAgents(ownerId: string): Promise<void> {
  const path = 'voiceAgents';
  try {
    const batch = writeBatch(db);
    for (const template of STARTER_TEMPLATES) {
      const ref = doc(collection(db, path));
      batch.set(ref, {
        ownerId,
        businessName: clampText(template.businessName, 120),
        industry: template.industry,
        phoneNumber: sanitizePhone(template.phoneNumber, '+91 44 4812 9041'),
        primaryLanguage: template.primaryLanguage,
        voiceName: template.voiceName,
        greetingText: clampText(template.greetingText, 400),
        instructions: clampText(template.instructions, 2500),
        catalogText: clampText(template.catalogText, 3500),
        taskType: template.taskType,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCompletedCall(
  ownerId: string,
  input: SaveCallResultInput
): Promise<{ callId: string; requestId: string | null }> {
  const path = 'callLogs';
  try {
    const batch = writeBatch(db);
    const callRef = doc(collection(db, 'callLogs'));
    const safeCallerName = clampText(input.callerName, 100, 'Walk-in Caller');
    const safeCallerPhone = sanitizePhone(input.callerPhone, '+91 98400 12345');

    batch.set(callRef, {
      ownerId,
      agentId: input.agentId,
      businessName: clampText(input.businessName, 120, 'Business'),
      agentPhoneNumber: sanitizePhone(input.agentPhoneNumber, '+91 44 4000 1000'),
      callerPhone: safeCallerPhone,
      callerName: safeCallerName,
      language: input.language,
      mode: input.mode,
      durationSeconds: Math.max(1, Math.min(7200, Math.round(input.durationSeconds || 1))),
      summary: clampText(input.summary, 800, 'Customer phone conversation completed.'),
      transcriptText: clampText(input.transcriptText, 12000, 'Call connected.'),
      outcome: input.outcome,
      createdAt: serverTimestamp(),
    });

    let requestId: string | null = null;
    if (input.createCapturedRequest && input.itemsSummary.trim().length >= 2) {
      const reqRef = doc(collection(db, 'capturedRequests'));
      requestId = reqRef.id;
      batch.set(reqRef, {
        ownerId,
        agentId: input.agentId,
        callId: callRef.id,
        businessName: clampText(input.businessName, 120, 'Business'),
        requestType: input.requestType,
        customerName: safeCallerName,
        customerPhone: safeCallerPhone,
        language: input.language,
        itemsSummary: clampText(input.itemsSummary, 1500, 'Customer request'),
        deliveryOrSlot: clampText(input.deliveryOrSlot, 300, ''),
        estimatedTotal: Math.max(
          0,
          Math.min(10000000, Number.isFinite(input.estimatedTotal) ? Math.round(input.estimatedTotal) : 0)
        ),
        notes: clampText(input.notes, 600, ''),
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { callId: callRef.id, requestId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCapturedRequestStatus(
  requestId: string,
  status: RequestStatus
): Promise<void> {
  const path = `capturedRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'capturedRequests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
