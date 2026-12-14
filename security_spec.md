# KuralLine Firestore Security Specification

## 1. Data Invariants
1. **Strict Tenant Isolation & PII Protection**: Every `voiceAgents`, `callLogs`, and `capturedRequests` document belongs to a single verified `ownerId` (`request.auth.uid`). Customer PII (`callerPhone`, `customerPhone`, `customerName`, `deliveryOrSlot`) is strictly readable and writable only by its owning `ownerId`.
2. **Relational Parent Integrity**: A `callLogs` or `capturedRequests` document cannot be created unless its referenced `voiceAgents/{agentId}` exists and belongs to the same `request.auth.uid`.
3. **Immutable Lineage & Temporal Integrity**: `ownerId`, `createdAt`, `agentId`, and `callId` are immutable after creation. All `createdAt` and `updatedAt` fields must equal `request.time`.
4. **Terminal State Locking**: Once a `capturedRequests` document reaches a terminal status (`completed` or `cancelled`), no further updates are allowed.
5. **Immutable Audit Logs**: `callLogs` cannot be modified after creation (`allow update: if false`).
6. **Strict Schema & Size Bounds**: Every string field is bounded to its exact `firebase-blueprint.json` `maxLength`, every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and shadow fields are blocked via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated List**: Listing `/voiceAgents` without authentication.
2. **Cross-Tenant Read**: User B attempting `get` on User A's `/capturedRequests/{id}` (PII leak test).
3. **Cross-Tenant List**: User B listing `/callLogs` without matching `ownerId == request.auth.uid`.
4. **Identity Spoofing on Create**: User A creating a `/voiceAgents` doc with `ownerId: "user-b"`.
5. **Unverified Email Write**: User with `email_verified: false` creating a `/voiceAgents` doc.
6. **Shadow Field Injection**: Creating `/voiceAgents` with extra ghost field `isEnterpriseAdmin: true`.
7. **ID Poisoning**: Creating `/voiceAgents/` with an invalid 200-character or special-char document ID.
8. **Orphaned Call Log**: Creating `/callLogs/{id}` referencing a non-existent `agentId`.
9. **Cross-Tenant Parent Hijack**: Creating `/capturedRequests/{id}` referencing User B's `agentId`.
10. **Client Timestamp Forgery**: Creating `/voiceAgents/{id}` with a backdated client timestamp instead of `request.time`.
11. **Value Poisoning on Update**: Updating `capturedRequests/{id}` with `status: "hacked_status"` or a 5KB string.
12. **Terminal State Bypass**: Updating a `capturedRequests/{id}` whose existing status is `completed` back to `new`.
