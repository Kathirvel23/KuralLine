/**
 * Payload-First Security Test Suite for KuralLine Firestore Rules.
 * Verifies all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collection: 'voiceAgents' | 'callLogs' | 'capturedRequests';
  operation: 'get' | 'list' | 'create' | 'update';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  reason: string;
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unauthenticated list on voiceAgents',
    collection: 'voiceAgents',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'request.auth is null',
  },
  {
    id: 2,
    name: 'Cross-tenant PII get on capturedRequests',
    collection: 'capturedRequests',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'existing().ownerId != request.auth.uid',
  },
  {
    id: 3,
    name: 'Blanket cross-tenant list on callLogs',
    collection: 'callLogs',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'resource.data.ownerId == request.auth.uid enforced server-side',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId on voiceAgents create',
    collection: 'voiceAgents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'other-user-uid', businessName: 'Spoofed Store' },
    reason: 'incoming().ownerId == request.auth.uid fails',
  },
  {
    id: 5,
    name: 'Unverified email write attempt',
    collection: 'voiceAgents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user-a', businessName: 'Unverified Store' },
    reason: 'request.auth.token.email_verified == true fails',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection',
    collection: 'voiceAgents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user-a', isVerified: true, role: 'admin' },
    reason: 'data.keys().hasOnly(...) rejects unknown keys',
  },
  {
    id: 7,
    name: 'Document ID poisoning (oversized/invalid characters)',
    collection: 'voiceAgents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId(agentId) rejects non-alphanumeric or >128 char IDs',
  },
  {
    id: 8,
    name: 'Orphaned callLog with nonexistent agentId',
    collection: 'callLogs',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { agentId: 'missing-agent-999' },
    reason: 'ownsAgent(incoming().agentId) requires existing parent agent',
  },
  {
    id: 9,
    name: 'Cross-tenant agent hijack on capturedRequests create',
    collection: 'capturedRequests',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { agentId: 'user-b-agent-id' },
    reason: 'parent voiceAgents doc ownerId != request.auth.uid',
  },
  {
    id: 10,
    name: 'Client timestamp forgery on create',
    collection: 'voiceAgents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    reason: 'incoming().createdAt == request.time fails',
  },
  {
    id: 11,
    name: 'Value poisoning on capturedRequests status update',
    collection: 'capturedRequests',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'super_admin_override' },
    reason: 'isValidCapturedRequest(incoming()) rejects invalid enum value',
  },
  {
    id: 12,
    name: 'Terminal state bypass on completed capturedRequest',
    collection: 'capturedRequests',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'new' },
    reason: 'Terminal state gate forbids updates once completed or cancelled',
  },
];
