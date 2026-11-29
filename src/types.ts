export type MotorRunStatus = 'idle' | 'running' | 'paused';

export type SyncStatus = 'synced' | 'syncing' | 'offline-queued' | 'offline';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  activeWorkspaceId: string;
}

export interface WorkspaceMembership {
  workspaceId: string;
  workspaceName: string;
  role: 'owner' | 'operator';
}

export interface Workspace {
  id: string;
  name: string;
  ownerUid: string;
  memberUids: string[];
  hourlyRate: number;
  inviteCode: string;
}

export interface WorkspaceMember {
  uid: string;
  displayName: string;
  email: string;
  role: 'owner' | 'operator';
  inviteCodeUsed: string;
  ownerUid: string;
  memberUids: string[];
}

export interface ConnectedDevice {
  id: string;
  deviceName: string;
  operatorUid: string;
  operatorName: string;
  ownerUid: string;
  memberUids: string[];
  lastActiveAtMs?: number;
}

export interface MotorState {
  status: MotorRunStatus;
  sessionId: string | null;
  farmerId: string | null;
  farmerName: string | null;
  farmId: string | null;
  farmName: string | null;
  startedAtMs: number | null;
  pausedAtMs: number | null;
  accumulatedPausedMs: number;
  hourlyRateAtStart: number;
  startedByUid: string | null;
  startedByDeviceId: string | null;
  startedByDeviceName: string | null;
  ownerUid: string;
  memberUids: string[];
}

export interface Farmer {
  id: string;
  name: string;
  mobile: string;
  ownerUid: string;
  memberUids: string[];
}

export interface Farm {
  id: string;
  farmerId: string;
  name: string;
  ownerUid: string;
  memberUids: string[];
}

export interface MotorSession {
  id: string;
  farmerId: string;
  farmerName: string;
  farmId: string;
  farmName: string;
  date: string; // YYYY-MM-DD
  startTimeMs: number;
  stopTimeMs: number;
  pausedMinutes: number;
  pausedMs: number;
  billableMinutes: number;
  hourlyRateSnapshot: number;
  chargeAmount: number;
  source: 'live' | 'manual';
  notes: string;
  loggedByUid: string;
  loggedByDeviceName: string;
  ownerUid: string;
  memberUids: string[];
}

export function formatDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) {
    return `${mins} min`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function formatStopwatch(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function calculateCharge(billableMinutes: number, hourlyRate: number): number {
  const raw = (Math.max(0, billableMinutes) / 60) * Math.max(0, hourlyRate);
  return Math.round(raw * 100) / 100;
}

export function formatRupees(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rounded);
}

export function toLocalDateString(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toLocalTimeInputValue(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatClockTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function computeLiveActiveMs(motorState: MotorState | null, nowMs: number): number {
  if (!motorState || motorState.status === 'idle' || !motorState.startedAtMs) {
    return 0;
  }
  if (motorState.status === 'paused' && motorState.pausedAtMs) {
    return Math.max(0, motorState.pausedAtMs - motorState.startedAtMs - motorState.accumulatedPausedMs);
  }
  return Math.max(0, nowMs - motorState.startedAtMs - motorState.accumulatedPausedMs);
}

export function computeLivePausedMs(motorState: MotorState | null, nowMs: number): number {
  if (!motorState || motorState.status === 'idle') {
    return 0;
  }
  if (motorState.status === 'paused' && motorState.pausedAtMs) {
    return motorState.accumulatedPausedMs + Math.max(0, nowMs - motorState.pausedAtMs);
  }
  return motorState.accumulatedPausedMs;
}
