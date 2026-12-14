import type { Timestamp } from 'firebase/firestore';

export type IndustryType =
  | 'supermarket'
  | 'restaurant'
  | 'hospital'
  | 'automobile'
  | 'realestate'
  | 'general';

export type LanguageCode =
  | 'ta-IN'
  | 'ta-en'
  | 'hi-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'en-IN';

export type VoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type TaskType = 'order' | 'appointment' | 'service_booking' | 'enquiry';

export type AgentStatus = 'active' | 'paused';

export type CallOutcome =
  | 'order_placed'
  | 'appointment_booked'
  | 'enquiry_answered'
  | 'incomplete';

export type RequestStatus = 'new' | 'confirmed' | 'completed' | 'cancelled';

export interface VoiceAgent {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CallLog {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp | null;
}

export interface CapturedRequest {
  id: string;
  ownerId: string;
  agentId: string;
  callId: string;
  businessName: string;
  requestType: TaskType;
  customerName: string;
  customerPhone: string;
  language: LanguageCode;
  itemsSummary: string;
  deliveryOrSlot: string;
  estimatedTotal: number;
  notes: string;
  status: RequestStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExtractedCallState {
  customerName: string;
  itemsSummary: string;
  deliveryOrSlot: string;
  estimatedTotal: number;
  notes: string;
  isConfirmed: boolean;
  outcome: CallOutcome;
}

export interface TranscriptMessage {
  id: string;
  role: 'ai' | 'customer';
  text: string;
  englishTranslation?: string;
  timestamp: string;
  audioBase64?: string | null;
}

export type WorkspaceTab =
  | 'overview'
  | 'simulator'
  | 'phone'
  | 'agents'
  | 'requests'
  | 'calls';
