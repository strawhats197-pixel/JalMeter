/**
 * Phase 0: Payload-First Security TDD Test Suite
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules invariants.
 * Run against Firebase Emulator Suite when testing locally with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  description: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read/Write',
    targetPath: '/workspaces/ws_1/sessions/sess_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    description: 'Requests with auth == null must always be rejected.'
  },
  {
    id: 2,
    name: 'Unverified Email Spoofing',
    targetPath: '/workspaces/ws_1/farmers/farmer_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    description: 'Users with email_verified == false must be rejected.'
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    targetPath: '/workspaces/ws_1/sessions/sess_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { isApproved: true, adminOverride: true },
    description: 'Extra undocumented fields must be rejected by hasOnly().'
  },
  {
    id: 4,
    name: 'Identity Spoofing on User Profile',
    targetPath: '/users/victim_uid',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { uid: 'victim_uid' },
    description: 'User cannot create or overwrite another user profile.'
  },
  {
    id: 5,
    name: 'Oversized Path ID Poisoning',
    targetPath: `/workspaces/ws_1/farmers/${'a'.repeat(200)}`,
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    description: 'Document IDs exceeding 128 chars or invalid regex must be rejected.'
  },
  {
    id: 6,
    name: 'Overlapping Motor Start Bypass',
    targetPath: '/workspaces/ws_1/motorState/current',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'running' },
    description: 'Cannot start a motor session when existing status is running or paused.'
  },
  {
    id: 7,
    name: 'Invalid Motor State Jump',
    targetPath: '/workspaces/ws_1/motorState/current',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'paused' },
    description: 'Cannot jump directly from idle to paused.'
  },
  {
    id: 8,
    name: 'Negative Billing / Tampered Math',
    targetPath: '/workspaces/ws_1/sessions/sess_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { chargeAmount: -150, hourlyRateSnapshot: 0, billableMinutes: -10 },
    description: 'Negative charges, zero rates, and negative durations must be rejected.'
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    targetPath: '/workspaces/ws_1/sessions/sess_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    description: 'createdAt and updatedAt must strictly equal server request.time.'
  },
  {
    id: 10,
    name: 'Orphaned Farm Creation',
    targetPath: '/workspaces/ws_1/farms/farm_orphan',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { farmerId: 'non_existent_farmer', name: 'Ghost Plot' },
    description: 'Farms referencing a missing farmer document must be rejected.'
  },
  {
    id: 11,
    name: 'Exceeding 4-Member Workspace Cap',
    targetPath: '/workspaces/ws_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { memberUids: ['u1', 'u2', 'u3', 'u4', 'u5'] },
    description: 'Workspaces are capped at 4 connected operator accounts.'
  },
  {
    id: 12,
    name: 'Blanket List Scraping',
    targetPath: '/workspaceInvites',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    description: 'Listing invite codes or unauthorized collections must be denied.'
  }
];
