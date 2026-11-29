# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Master Source of Truth**: Every farmer, farm, session, connected device, and motor lock belongs to a `/workspaces/{workspaceId}` document. Access is strictly restricted to the workspace `ownerUid` or an authorized `member` present in `/workspaces/{workspaceId}/members/{request.auth.uid}` (bounded to max 4 members).
2. **PII Isolation**: User emails and mobile numbers are never publicly readable or listable without workspace authorization. `/users/{userId}` is strictly restricted to `request.auth.uid == userId`.
3. **Single Active Motor Session Lock**: `/workspaces/{workspaceId}/motorState/current` enforces valid state machine transitions (`idle -> running -> paused -> running -> idle`). A second phone cannot start a run when `existing().status != 'idle'`.
4. **Immortal & System Fields**: `ownerUid`, `createdAt`, `uid`, `id`, and `loggedByUid` cannot be forged or altered after creation. Timestamps (`createdAt`, `updatedAt`, `joinedAt`, `lastActiveAt`) must strictly equal `request.time`.
5. **Relational Integrity**: Farms cannot be created without an existing parent `farmerId` in the same workspace. Sessions cannot be created without existing `farmerId` and `farmId` documents in the same workspace.
6. **Zero Query Trust**: Every `allow list` rule explicitly evaluates `resource.data.ownerUid == request.auth.uid || (resource.data.memberUids is list && request.auth.uid in resource.data.memberUids)` without relying on `get()` or `exists()` inside list rules.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read/Write**: Unauthenticated user attempts `get` or `create` on `/workspaces/ws1/sessions/s1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` attempts to create a farmer -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Member attempts to create a session with an extra ghost key `isApproved: true` -> `PERMISSION_DENIED` (`hasOnly` rejects).
4. **Identity Spoofing on User Profile**: User A attempts to write `/users/userB` or set `uid: "userB"` -> `PERMISSION_DENIED`.
5. **Oversized Path ID Poisoning**: User attempts to write `/workspaces/ws1/farmers/${'a'.repeat(200)}` -> `PERMISSION_DENIED` (`isValidId` rejects).
6. **Overlapping Motor Start Race/Bypass**: Phone B attempts to transition `motorState/current` to `running` while `existing().status == 'running'` or `'paused'` -> `PERMISSION_DENIED`.
7. **Invalid Motor State Jump**: Operator attempts to jump `motorState/current` directly from `idle` to `paused` -> `PERMISSION_DENIED`.
8. **Negative Billing / Tampered Math**: Operator attempts to create a session with `chargeAmount: -100` or `hourlyRateSnapshot: 0` or `stopTimeMs < startTimeMs` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Operator creates a session with `createdAt` set to a backdated client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Orphaned Farm Creation**: Operator creates a farm referencing a non-existent `farmerId: "ghost-farmer"` -> `PERMISSION_DENIED` (`exists()` check fails).
11. **Exceeding 4-Member Workspace Cap**: 5th user attempts to join workspace (`memberUids.size() == 5`) -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Non-member user runs `list` query on `/workspaces` or `/workspaces/ws1/sessions` or `/workspaceInvites` -> `PERMISSION_DENIED`.
