import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { type User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  calculateCharge,
  toLocalDateString,
  type ConnectedDevice,
  type Farm,
  type Farmer,
  type MotorSession,
  type MotorState,
  type Workspace,
  type WorkspaceMember,
} from '../types';

export function generateId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${random}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getOrCreateLocalDeviceId(): string {
  const key = 'jalmeter_device_id';
  let existing = localStorage.getItem(key);
  if (!existing || !/^[a-zA-Z0-9_\-]{6,64}$/.test(existing)) {
    existing = generateId('dev');
    localStorage.setItem(key, existing);
  }
  return existing;
}

export function getLocalDeviceName(): string {
  const key = 'jalmeter_device_name';
  const saved = localStorage.getItem(key);
  if (saved && saved.trim().length > 0) {
    return saved.trim().slice(0, 80);
  }
  const ua = navigator.userAgent || '';
  let defaultName = 'Operator Phone';
  if (/Android/i.test(ua)) {
    defaultName = 'Android Phone';
  } else if (/iPhone|iPad/i.test(ua)) {
    defaultName = 'iPhone';
  } else if (/Mac|Windows|Linux/i.test(ua)) {
    defaultName = 'Desk Browser';
  }
  localStorage.setItem(key, defaultName);
  return defaultName;
}

export function setLocalDeviceName(name: string): string {
  const cleaned = name.trim().slice(0, 80) || 'Operator Phone';
  localStorage.setItem('jalmeter_device_name', cleaned);
  return cleaned;
}

export async function ensureUserWorkspace(user: User): Promise<string> {
  const uid = user.uid;
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Operator').slice(0, 100);
  const email = (user.email || '').slice(0, 150);

  const userRef = doc(db, 'users', uid);
  let activeWorkspaceId: string | null = null;

  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const data = userSnap.data();
      if (typeof data.activeWorkspaceId === 'string' && data.activeWorkspaceId.length > 0) {
        activeWorkspaceId = data.activeWorkspaceId;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (activeWorkspaceId) {
    return activeWorkspaceId;
  }

  // Check if user already owns a workspace (e.g., signing in on a 2nd phone or after reinstall)
  try {
    const ownedQuery = query(
      collection(db, 'workspaces'),
      where('ownerUid', '==', uid),
      limit(1)
    );
    const ownedSnap = await getDocs(ownedQuery);
    if (!ownedSnap.empty) {
      const existingWs = ownedSnap.docs[0];
      const wsId = existingWs.id;
      const wsName = String(existingWs.data().name || 'Main Pump Station').slice(0, 80);
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'users', uid, 'memberships', wsId),
        {
          workspaceId: wsId,
          workspaceName: wsName,
          role: 'owner',
          joinedAt: serverTimestamp(),
        },
        { merge: false }
      );
      batch.set(userRef, {
        uid,
        displayName,
        email,
        activeWorkspaceId: wsId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return wsId;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workspaces');
  }

  // Brand-new account: create primary workspace + initial motorState + user profile
  const wsId = generateId('ws');
  const inviteCode = generateInviteCode();
  const wsName = 'Main Pump Station';

  try {
    await setDoc(doc(db, 'workspaces', wsId), {
      id: wsId,
      name: wsName,
      ownerUid: uid,
      memberUids: [uid],
      hourlyRate: 100,
      inviteCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${wsId}`);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaceInvites', inviteCode), {
      inviteCode,
      workspaceId: wsId,
      workspaceName: wsName,
      ownerUid: uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', wsId, 'members', uid), {
      uid,
      displayName,
      email,
      role: 'owner',
      inviteCodeUsed: inviteCode,
      ownerUid: uid,
      memberUids: [uid],
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', wsId, 'motorState', 'current'), {
      status: 'idle',
      sessionId: null,
      farmerId: null,
      farmerName: null,
      farmId: null,
      farmName: null,
      startedAtMs: null,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      hourlyRateAtStart: 0,
      startedByUid: null,
      startedByDeviceId: null,
      startedByDeviceName: null,
      ownerUid: uid,
      memberUids: [uid],
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'memberships', wsId), {
      workspaceId: wsId,
      workspaceName: wsName,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    batch.set(userRef, {
      uid,
      displayName,
      email,
      activeWorkspaceId: wsId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return wsId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${wsId}`);
  }
}

export async function switchActiveWorkspace(uid: string, workspaceId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeWorkspaceId: workspaceId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function registerOrUpdateDevice(
  workspace: Workspace,
  user: User,
  deviceId: string,
  deviceName: string
): Promise<void> {
  const path = `workspaces/${workspace.id}/devices/${deviceId}`;
  const ref = doc(db, 'workspaces', workspace.id, 'devices', deviceId);
  const operatorName = (user.displayName || user.email?.split('@')[0] || 'Operator').slice(0, 100);
  const cleanedDeviceName = deviceName.trim().slice(0, 80) || 'Operator Phone';

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        deviceName: cleanedDeviceName,
        operatorName,
        memberUids: workspace.memberUids,
        lastActiveAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: deviceId,
        deviceName: cleanedDeviceName,
        operatorUid: user.uid,
        operatorName,
        ownerUid: workspace.ownerUid,
        memberUids: workspace.memberUids,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Allow offline boot without crashing; Firestore will sync when back online
    if (error instanceof Error && error.message.toLowerCase().includes('offline')) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeDevice(workspaceId: string, deviceId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/devices/${deviceId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'devices', deviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function joinWorkspaceByInviteCode(
  rawCode: string,
  user: User
): Promise<{ workspaceId: string; workspaceName: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error('Enter a valid 6-character workspace invite code.');
  }

  const inviteRef = doc(db, 'workspaceInvites', code);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found. Check the code on the primary phone.');
  }

  const inviteData = inviteSnap.data();
  const workspaceId = String(inviteData.workspaceId);
  const workspaceName = String(inviteData.workspaceName || 'Pump Station').slice(0, 80);
  const ownerUid = String(inviteData.ownerUid);

  if (ownerUid === user.uid) {
    await switchActiveWorkspace(user.uid, workspaceId);
    return { workspaceId, workspaceName };
  }

  const displayName = (user.displayName || user.email?.split('@')[0] || 'Operator').slice(0, 100);
  const email = (user.email || '').slice(0, 150);

  const batch = writeBatch(db);
  batch.set(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    email,
    role: 'operator',
    inviteCodeUsed: code,
    ownerUid,
    memberUids: [ownerUid, user.uid],
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'workspaces', workspaceId), {
    memberUids: arrayUnion(user.uid),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'memberships', workspaceId), {
    workspaceId,
    workspaceName,
    role: 'operator',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', user.uid), {
    activeWorkspaceId: workspaceId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { workspaceId, workspaceName };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      throw new Error('Could not join workspace. It may already have 4 connected accounts or the code expired.');
    }
    throw error;
  }
}

export async function syncWorkspaceMemberUids(
  workspace: Workspace,
  farmers: Farmer[],
  farms: Farm[],
  sessions: MotorSession[],
  devices: ConnectedDevice[],
  members: WorkspaceMember[],
  motorState: MotorState | null
): Promise<void> {
  const target = workspace.memberUids;
  const targetKey = [...target].sort().join(',');
  const needsSync = (list: string[]) => [...list].sort().join(',') !== targetKey;

  const ops: Array<() => void> = [];
  const batch = writeBatch(db);

  if (motorState && needsSync(motorState.memberUids)) {
    ops.push(() =>
      batch.update(doc(db, 'workspaces', workspace.id, 'motorState', 'current'), {
        memberUids: target,
        updatedAt: serverTimestamp(),
      })
    );
  }

  for (const m of members) {
    if (needsSync(m.memberUids)) {
      ops.push(() =>
        batch.update(doc(db, 'workspaces', workspace.id, 'members', m.uid), {
          memberUids: target,
        })
      );
    }
  }

  for (const d of devices) {
    if (needsSync(d.memberUids)) {
      ops.push(() =>
        batch.update(doc(db, 'workspaces', workspace.id, 'devices', d.id), {
          memberUids: target,
        })
      );
    }
  }

  for (const f of farmers) {
    if (needsSync(f.memberUids)) {
      ops.push(() =>
        batch.update(doc(db, 'workspaces', workspace.id, 'farmers', f.id), {
          memberUids: target,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const fm of farms) {
    if (needsSync(fm.memberUids)) {
      ops.push(() =>
        batch.update(doc(db, 'workspaces', workspace.id, 'farms', fm.id), {
          memberUids: target,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const s of sessions) {
    if (needsSync(s.memberUids)) {
      ops.push(() =>
        batch.update(doc(db, 'workspaces', workspace.id, 'sessions', s.id), {
          memberUids: target,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  if (ops.length === 0) return;

  // Execute up to 400 updates safely in batch
  for (const op of ops.slice(0, 400)) {
    op();
  }
  await batch.commit();
}

export async function updateWorkspaceSettings(
  workspaceId: string,
  name: string,
  hourlyRate: number
): Promise<void> {
  const cleanedName = name.trim().slice(0, 80);
  if (!cleanedName) throw new Error('Workspace name cannot be empty.');
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0 || hourlyRate > 50000) {
    throw new Error('Hourly rate must be between ₹1 and ₹50,000.');
  }

  const path = `workspaces/${workspaceId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      name: cleanedName,
      hourlyRate: Math.round(hourlyRate * 100) / 100,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startMotorSession(params: {
  workspace: Workspace;
  farmer: Farmer;
  farm: Farm;
  uid: string;
  deviceId: string;
  deviceName: string;
  isOnline: boolean;
  localMotorState: MotorState | null;
}): Promise<void> {
  const { workspace, farmer, farm, uid, deviceId, deviceName, isOnline, localMotorState } = params;
  const motorRef = doc(db, 'workspaces', workspace.id, 'motorState', 'current');
  const sessionId = generateId('ses');
  const nowMs = Date.now();

  const payload = {
    status: 'running' as const,
    sessionId,
    farmerId: farmer.id,
    farmerName: farmer.name.slice(0, 100),
    farmId: farm.id,
    farmName: farm.name.slice(0, 100),
    startedAtMs: nowMs,
    pausedAtMs: null,
    accumulatedPausedMs: 0,
    hourlyRateAtStart: workspace.hourlyRate,
    startedByUid: uid,
    startedByDeviceId: deviceId,
    startedByDeviceName: deviceName.slice(0, 80),
    updatedAt: serverTimestamp(),
  };

  if (!isOnline) {
    if (localMotorState && localMotorState.status !== 'idle') {
      throw new Error(
        `Motor is already ${localMotorState.status} for ${localMotorState.farmerName} (${localMotorState.farmName}).`
      );
    }
    try {
      await updateDoc(motorRef, payload);
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, motorRef.path);
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(motorRef);
      if (!snap.exists()) {
        throw new Error('Motor lock state is still initializing. Please try again in a moment.');
      }
      const current = snap.data() as MotorState;
      if (current.status !== 'idle') {
        throw new Error(
          `Motor is already ${current.status} for ${current.farmerName || 'another farmer'} (${current.farmName || 'plot'}) on ${current.startedByDeviceName || 'another phone'}.`
        );
      }
      tx.update(motorRef, payload);
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Motor is already')) {
      throw error;
    }
    // If network dropped right at tap time, queue offline update if locally idle
    if (
      error instanceof Error &&
      (error.message.includes('offline') || error.message.includes('unavailable'))
    ) {
      if (localMotorState && localMotorState.status !== 'idle') {
        throw new Error(
          `Motor is already ${localMotorState.status} for ${localMotorState.farmerName}.`
        );
      }
      await updateDoc(motorRef, payload);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, motorRef.path);
  }
}

export async function pauseMotorSession(workspaceId: string): Promise<void> {
  const motorRef = doc(db, 'workspaces', workspaceId, 'motorState', 'current');
  try {
    await updateDoc(motorRef, {
      status: 'paused',
      pausedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, motorRef.path);
  }
}

export async function resumeMotorSession(workspaceId: string, motorState: MotorState): Promise<void> {
  const motorRef = doc(db, 'workspaces', workspaceId, 'motorState', 'current');
  const nowMs = Date.now();
  const pausedDelta = motorState.pausedAtMs ? Math.max(0, nowMs - motorState.pausedAtMs) : 0;
  try {
    await updateDoc(motorRef, {
      status: 'running',
      pausedAtMs: null,
      accumulatedPausedMs: motorState.accumulatedPausedMs + pausedDelta,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, motorRef.path);
  }
}

export async function stopMotorSession(params: {
  workspace: Workspace;
  motorState: MotorState;
  uid: string;
  deviceName: string;
}): Promise<MotorSession> {
  const { workspace, motorState, uid, deviceName } = params;
  if (
    motorState.status === 'idle' ||
    !motorState.sessionId ||
    !motorState.farmerId ||
    !motorState.farmId ||
    !motorState.startedAtMs
  ) {
    throw new Error('No active motor session to stop.');
  }

  const stopTimeMs = Date.now();
  const extraPausedMs =
    motorState.status === 'paused' && motorState.pausedAtMs
      ? Math.max(0, stopTimeMs - motorState.pausedAtMs)
      : 0;
  const totalPausedMs = motorState.accumulatedPausedMs + extraPausedMs;
  const activeMs = Math.max(0, stopTimeMs - motorState.startedAtMs - totalPausedMs);

  const billableMinutes = Math.round(activeMs / 60000);
  const pausedMinutes = Math.round(totalPausedMs / 60000);
  const hourlyRateSnapshot = workspace.hourlyRate;
  const chargeAmount = calculateCharge(billableMinutes, hourlyRateSnapshot);
  const date = toLocalDateString(motorState.startedAtMs);

  const sessionData: MotorSession = {
    id: motorState.sessionId,
    farmerId: motorState.farmerId,
    farmerName: (motorState.farmerName || 'Farmer').slice(0, 100),
    farmId: motorState.farmId,
    farmName: (motorState.farmName || 'Farm').slice(0, 100),
    date,
    startTimeMs: motorState.startedAtMs,
    stopTimeMs,
    pausedMinutes,
    pausedMs: totalPausedMs,
    billableMinutes,
    hourlyRateSnapshot,
    chargeAmount,
    source: 'live',
    notes: '',
    loggedByUid: uid,
    loggedByDeviceName: deviceName.slice(0, 80) || 'Operator Phone',
    ownerUid: workspace.ownerUid,
    memberUids: workspace.memberUids,
  };

  const motorRef = doc(db, 'workspaces', workspace.id, 'motorState', 'current');
  const sessionRef = doc(db, 'workspaces', workspace.id, 'sessions', sessionData.id);

  try {
    const batch = writeBatch(db);
    batch.update(motorRef, {
      status: 'idle',
      sessionId: null,
      farmerId: null,
      farmerName: null,
      farmId: null,
      farmName: null,
      startedAtMs: null,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      hourlyRateAtStart: 0,
      startedByUid: null,
      startedByDeviceId: null,
      startedByDeviceName: null,
      updatedAt: serverTimestamp(),
    });
    batch.set(sessionRef, {
      ...sessionData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return sessionData;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionRef.path);
  }
}

export async function addFarmer(
  workspace: Workspace,
  name: string,
  mobile: string
): Promise<Farmer> {
  const cleanedName = name.trim().slice(0, 100);
  const cleanedMobile = mobile.trim().slice(0, 20);
  if (!cleanedName) throw new Error('Farmer name is required.');
  if (!/^[0-9+\-\s()]{5,20}$/.test(cleanedMobile)) {
    throw new Error('Enter a valid mobile number (5–20 digits).');
  }

  const id = generateId('frm');
  const farmer: Farmer = {
    id,
    name: cleanedName,
    mobile: cleanedMobile,
    ownerUid: workspace.ownerUid,
    memberUids: workspace.memberUids,
  };

  const ref = doc(db, 'workspaces', workspace.id, 'farmers', id);
  try {
    await setDoc(ref, {
      ...farmer,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return farmer;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ref.path);
  }
}

export async function updateFarmer(
  workspaceId: string,
  farmerId: string,
  name: string,
  mobile: string
): Promise<void> {
  const cleanedName = name.trim().slice(0, 100);
  const cleanedMobile = mobile.trim().slice(0, 20);
  if (!cleanedName) throw new Error('Farmer name is required.');
  if (!/^[0-9+\-\s()]{5,20}$/.test(cleanedMobile)) {
    throw new Error('Enter a valid mobile number (5–20 digits).');
  }

  const ref = doc(db, 'workspaces', workspaceId, 'farmers', farmerId);
  try {
    await updateDoc(ref, {
      name: cleanedName,
      mobile: cleanedMobile,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function deleteFarmerAndFarms(
  workspaceId: string,
  farmerId: string,
  farmsForFarmer: Farm[]
): Promise<void> {
  const path = `workspaces/${workspaceId}/farmers/${farmerId}`;
  try {
    const batch = writeBatch(db);
    for (const farm of farmsForFarmer) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'farms', farm.id));
    }
    batch.delete(doc(db, 'workspaces', workspaceId, 'farmers', farmerId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addFarm(
  workspace: Workspace,
  farmerId: string,
  name: string
): Promise<Farm> {
  const cleanedName = name.trim().slice(0, 100);
  if (!cleanedName) throw new Error('Farm name is required.');

  const id = generateId('plot');
  const farm: Farm = {
    id,
    farmerId,
    name: cleanedName,
    ownerUid: workspace.ownerUid,
    memberUids: workspace.memberUids,
  };

  const ref = doc(db, 'workspaces', workspace.id, 'farms', id);
  try {
    await setDoc(ref, {
      ...farm,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return farm;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ref.path);
  }
}

export async function updateFarm(
  workspaceId: string,
  farmId: string,
  name: string
): Promise<void> {
  const cleanedName = name.trim().slice(0, 100);
  if (!cleanedName) throw new Error('Farm name is required.');
  const ref = doc(db, 'workspaces', workspaceId, 'farms', farmId);
  try {
    await updateDoc(ref, {
      name: cleanedName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function deleteFarm(workspaceId: string, farmId: string): Promise<void> {
  const ref = doc(db, 'workspaces', workspaceId, 'farms', farmId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}

export async function addManualSession(params: {
  workspace: Workspace;
  farmer: Farmer;
  farm: Farm;
  startTimeMs: number;
  stopTimeMs: number;
  pausedMinutes: number;
  notes: string;
  uid: string;
  deviceName: string;
}): Promise<MotorSession> {
  const { workspace, farmer, farm, startTimeMs, stopTimeMs, pausedMinutes, notes, uid, deviceName } =
    params;

  if (stopTimeMs < startTimeMs) {
    throw new Error('Stop time must be after start time.');
  }
  const totalElapsedMins = (stopTimeMs - startTimeMs) / 60000;
  const cleanPausedMins = Math.max(0, Math.round(pausedMinutes));
  if (cleanPausedMins > totalElapsedMins) {
    throw new Error('Power-cut paused minutes cannot exceed total elapsed duration.');
  }

  const pausedMs = cleanPausedMins * 60000;
  const billableMinutes = Math.max(0, Math.round((stopTimeMs - startTimeMs - pausedMs) / 60000));
  const hourlyRateSnapshot = workspace.hourlyRate;
  const chargeAmount = calculateCharge(billableMinutes, hourlyRateSnapshot);
  const id = generateId('ses');

  const session: MotorSession = {
    id,
    farmerId: farmer.id,
    farmerName: farmer.name.slice(0, 100),
    farmId: farm.id,
    farmName: farm.name.slice(0, 100),
    date: toLocalDateString(startTimeMs),
    startTimeMs,
    stopTimeMs,
    pausedMinutes: cleanPausedMins,
    pausedMs,
    billableMinutes,
    hourlyRateSnapshot,
    chargeAmount,
    source: 'manual',
    notes: notes.trim().slice(0, 300),
    loggedByUid: uid,
    loggedByDeviceName: deviceName.slice(0, 80) || 'Operator Phone',
    ownerUid: workspace.ownerUid,
    memberUids: workspace.memberUids,
  };

  const ref = doc(db, 'workspaces', workspace.id, 'sessions', id);
  try {
    await setDoc(ref, {
      ...session,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return session;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ref.path);
  }
}

export async function updateExistingSession(params: {
  workspaceId: string;
  existingSession: MotorSession;
  farmer: Farmer;
  farm: Farm;
  startTimeMs: number;
  stopTimeMs: number;
  pausedMinutes: number;
  notes: string;
}): Promise<void> {
  const { workspaceId, existingSession, farmer, farm, startTimeMs, stopTimeMs, pausedMinutes, notes } =
    params;

  if (stopTimeMs < startTimeMs) {
    throw new Error('Stop time must be after start time.');
  }
  const totalElapsedMins = (stopTimeMs - startTimeMs) / 60000;
  const cleanPausedMins = Math.max(0, Math.round(pausedMinutes));
  if (cleanPausedMins > totalElapsedMins) {
    throw new Error('Power-cut paused minutes cannot exceed total elapsed duration.');
  }

  const pausedMs = cleanPausedMins * 60000;
  const billableMinutes = Math.max(0, Math.round((stopTimeMs - startTimeMs - pausedMs) / 60000));
  // Preserve historical hourlyRateSnapshot when editing a session!
  const chargeAmount = calculateCharge(billableMinutes, existingSession.hourlyRateSnapshot);

  const ref = doc(db, 'workspaces', workspaceId, 'sessions', existingSession.id);
  try {
    await updateDoc(ref, {
      farmerId: farmer.id,
      farmerName: farmer.name.slice(0, 100),
      farmId: farm.id,
      farmName: farm.name.slice(0, 100),
      date: toLocalDateString(startTimeMs),
      startTimeMs,
      stopTimeMs,
      pausedMinutes: cleanPausedMins,
      pausedMs,
      billableMinutes,
      chargeAmount,
      notes: notes.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function deleteExistingSession(workspaceId: string, sessionId: string): Promise<void> {
  const ref = doc(db, 'workspaces', workspaceId, 'sessions', sessionId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}
