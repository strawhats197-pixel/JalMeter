import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { Power, Users, BarChart3, Settings } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from './firebase';
import {
  addFarm,
  addFarmer,
  addManualSession,
  deleteExistingSession,
  deleteFarm,
  deleteFarmerAndFarms,
  ensureUserWorkspace,
  getLocalDeviceName,
  getOrCreateLocalDeviceId,
  joinWorkspaceByInviteCode,
  pauseMotorSession,
  registerOrUpdateDevice,
  removeDevice,
  resumeMotorSession,
  setLocalDeviceName,
  startMotorSession,
  stopMotorSession,
  switchActiveWorkspace,
  syncWorkspaceMemberUids,
  updateExistingSession,
  updateFarm,
  updateFarmer,
  updateWorkspaceSettings,
} from './services/pumpService';
import {
  type ConnectedDevice,
  type Farm,
  type Farmer,
  type MotorSession,
  type MotorState,
  type SyncStatus,
  type Workspace,
  type WorkspaceMember,
  type WorkspaceMembership,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { SyncStatusHeader, type AppTab } from './components/SyncStatusHeader';
import { MotorTab } from './components/MotorTab';
import { FarmersTab } from './components/FarmersTab';
import { ReportsTab } from './components/ReportsTab';
import { SettingsTab } from './components/SettingsTab';
import { SessionModal } from './components/SessionModal';
import { ConfirmModal } from './components/ConfirmModal';

type DeleteConfirmTarget =
  | { kind: 'session'; session: MotorSession }
  | { kind: 'farmer'; farmer: Farmer; farmsForFarmer: Farm[] }
  | { kind: 'farm'; farm: Farm }
  | null;

function JalMeterApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [fromCacheOnly, setFromCacheOnly] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('motor');
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [memberships, setMemberships] = useState<WorkspaceMembership[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [devices, setDevices] = useState<ConnectedDevice[]>([]);
  const [motorState, setMotorState] = useState<MotorState | null>(null);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [sessions, setSessions] = useState<MotorSession[]>([]);

  const [deviceId] = useState(() => getOrCreateLocalDeviceId());
  const [deviceName, setDeviceNameState] = useState(() => getLocalDeviceName());

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<MotorSession | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<DeleteConfirmTarget>(null);
  const [deleting, setDeleting] = useState(false);

  const registeredDeviceKeyRef = useRef<string>('');

  // Startup connection validation
  useEffect(() => {
    void testConnection();
  }, []);

  // Browser online/offline tracking
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setActiveWorkspaceId(null);
        setWorkspace(null);
        setMemberships([]);
        setMembers([]);
        setDevices([]);
        setMotorState(null);
        setFarmers([]);
        setFarms([]);
        setSessions([]);
        return;
      }
      try {
        const wsId = await ensureUserWorkspace(nextUser);
        setActiveWorkspaceId(wsId);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize workspace.');
      }
    });
    return () => unsub();
  }, []);

  // Listen to user profile + memberships when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubUser = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (typeof data.activeWorkspaceId === 'string' && data.activeWorkspaceId) {
            setActiveWorkspaceId(data.activeWorkspaceId);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
    );

    const unsubMemberships = onSnapshot(
      collection(db, 'users', user.uid, 'memberships'),
      (snap) => {
        setMemberships(
          snap.docs.map((d) => ({
            workspaceId: d.id,
            workspaceName: String(d.data().workspaceName || 'Pump Station'),
            role: d.data().role === 'operator' ? 'operator' : 'owner',
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/memberships`)
    );

    return () => {
      unsubUser();
      unsubMemberships();
    };
  }, [authReady, user]);

  // Listen to active workspace collections in real time
  useEffect(() => {
    if (!authReady || !user || !activeWorkspaceId) return;

    const pendingFlags = {
      ws: false,
      motor: false,
      farmers: false,
      farms: false,
      sessions: false,
    };
    const cacheFlags = {
      ws: false,
      motor: false,
    };
    const refreshSyncMeta = () => {
      setHasPendingWrites(Object.values(pendingFlags).some(Boolean));
      setFromCacheOnly(cacheFlags.ws || cacheFlags.motor);
    };

    const unsubs: Unsubscribe[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', activeWorkspaceId),
        { includeMetadataChanges: true },
        (snap) => {
          pendingFlags.ws = snap.metadata.hasPendingWrites;
          cacheFlags.ws = snap.metadata.fromCache;
          refreshSyncMeta();
          if (snap.exists()) {
            const d = snap.data();
            setWorkspace({
              id: snap.id,
              name: String(d.name || 'Pump Station'),
              ownerUid: String(d.ownerUid),
              memberUids: Array.isArray(d.memberUids) ? d.memberUids : [String(d.ownerUid)],
              hourlyRate: Number(d.hourlyRate || 100),
              inviteCode: String(d.inviteCode || ''),
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `workspaces/${activeWorkspaceId}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', activeWorkspaceId, 'motorState', 'current'),
        { includeMetadataChanges: true },
        (snap) => {
          pendingFlags.motor = snap.metadata.hasPendingWrites;
          cacheFlags.motor = snap.metadata.fromCache;
          refreshSyncMeta();
          if (snap.exists()) {
            const d = snap.data();
            setMotorState({
              status: d.status,
              sessionId: d.sessionId ?? null,
              farmerId: d.farmerId ?? null,
              farmerName: d.farmerName ?? null,
              farmId: d.farmId ?? null,
              farmName: d.farmName ?? null,
              startedAtMs: d.startedAtMs ?? null,
              pausedAtMs: d.pausedAtMs ?? null,
              accumulatedPausedMs: Number(d.accumulatedPausedMs || 0),
              hourlyRateAtStart: Number(d.hourlyRateAtStart || 0),
              startedByUid: d.startedByUid ?? null,
              startedByDeviceId: d.startedByDeviceId ?? null,
              startedByDeviceName: d.startedByDeviceName ?? null,
              ownerUid: String(d.ownerUid),
              memberUids: Array.isArray(d.memberUids) ? d.memberUids : [],
            });
          }
        },
        (err) =>
          handleFirestoreError(
            err,
            OperationType.GET,
            `workspaces/${activeWorkspaceId}/motorState/current`
          )
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', activeWorkspaceId, 'farmers'),
          where('memberUids', 'array-contains', user.uid)
        ),
        { includeMetadataChanges: true },
        (snap) => {
          pendingFlags.farmers = snap.metadata.hasPendingWrites;
          refreshSyncMeta();
          const list = snap.docs.map((d) => ({
            id: d.id,
            name: String(d.data().name),
            mobile: String(d.data().mobile),
            ownerUid: String(d.data().ownerUid),
            memberUids: Array.isArray(d.data().memberUids) ? d.data().memberUids : [],
          }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setFarmers(list);
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/farmers`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', activeWorkspaceId, 'farms'),
          where('memberUids', 'array-contains', user.uid)
        ),
        { includeMetadataChanges: true },
        (snap) => {
          pendingFlags.farms = snap.metadata.hasPendingWrites;
          refreshSyncMeta();
          const list = snap.docs.map((d) => ({
            id: d.id,
            farmerId: String(d.data().farmerId),
            name: String(d.data().name),
            ownerUid: String(d.data().ownerUid),
            memberUids: Array.isArray(d.data().memberUids) ? d.data().memberUids : [],
          }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setFarms(list);
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/farms`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', activeWorkspaceId, 'sessions'),
          where('memberUids', 'array-contains', user.uid)
        ),
        { includeMetadataChanges: true },
        (snap) => {
          pendingFlags.sessions = snap.metadata.hasPendingWrites;
          refreshSyncMeta();
          const list: MotorSession[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              farmerId: String(data.farmerId),
              farmerName: String(data.farmerName),
              farmId: String(data.farmId),
              farmName: String(data.farmName),
              date: String(data.date),
              startTimeMs: Number(data.startTimeMs),
              stopTimeMs: Number(data.stopTimeMs),
              pausedMinutes: Number(data.pausedMinutes || 0),
              pausedMs: Number(data.pausedMs || 0),
              billableMinutes: Number(data.billableMinutes || 0),
              hourlyRateSnapshot: Number(data.hourlyRateSnapshot || 0),
              chargeAmount: Number(data.chargeAmount || 0),
              source: data.source === 'manual' ? 'manual' : 'live',
              notes: String(data.notes || ''),
              loggedByUid: String(data.loggedByUid),
              loggedByDeviceName: String(data.loggedByDeviceName || 'Phone'),
              ownerUid: String(data.ownerUid),
              memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
            };
          });
          setSessions(list);
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/sessions`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', activeWorkspaceId, 'devices'),
          where('memberUids', 'array-contains', user.uid)
        ),
        (snap) => {
          setDevices(
            snap.docs.map((d) => ({
              id: d.id,
              deviceName: String(d.data().deviceName),
              operatorUid: String(d.data().operatorUid),
              operatorName: String(d.data().operatorName),
              ownerUid: String(d.data().ownerUid),
              memberUids: Array.isArray(d.data().memberUids) ? d.data().memberUids : [],
            }))
          );
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/devices`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'workspaces', activeWorkspaceId, 'members'),
          where('memberUids', 'array-contains', user.uid)
        ),
        (snap) => {
          setMembers(
            snap.docs.map((d) => ({
              uid: d.id,
              displayName: String(d.data().displayName),
              email: String(d.data().email),
              role: d.data().role === 'operator' ? 'operator' : 'owner',
              inviteCodeUsed: String(d.data().inviteCodeUsed || ''),
              ownerUid: String(d.data().ownerUid),
              memberUids: Array.isArray(d.data().memberUids) ? d.data().memberUids : [],
            }))
          );
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/members`)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeWorkspaceId]);

  // Register this phone in workspace devices
  useEffect(() => {
    if (!user || !workspace) return;
    const key = `${workspace.id}:${user.uid}:${deviceName}:${workspace.memberUids.join(',')}`;
    if (registeredDeviceKeyRef.current === key) return;
    registeredDeviceKeyRef.current = key;
    void registerOrUpdateDevice(workspace, user, deviceId, deviceName);
  }, [user, workspace, deviceId, deviceName]);

  // Owner auto-syncs memberUids across workspace subcollections whenever a new phone account joins
  useEffect(() => {
    if (!user || !workspace || workspace.ownerUid !== user.uid) return;
    void syncWorkspaceMemberUids(
      workspace,
      farmers,
      farms,
      sessions,
      devices,
      members,
      motorState
    );
  }, [user, workspace, farmers, farms, sessions, devices, members, motorState]);

  const syncStatus: SyncStatus = useMemo(() => {
    if (!isOnline) {
      return hasPendingWrites ? 'offline-queued' : 'offline';
    }
    if (hasPendingWrites || (fromCacheOnly && !workspace)) {
      return 'syncing';
    }
    return 'synced';
  }, [isOnline, hasPendingWrites, fromCacheOnly, workspace]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleConfirmDelete = async () => {
    if (!workspace || !confirmTarget) return;
    setDeleting(true);
    try {
      if (confirmTarget.kind === 'session') {
        await deleteExistingSession(workspace.id, confirmTarget.session.id);
      } else if (confirmTarget.kind === 'farmer') {
        await deleteFarmerAndFarms(
          workspace.id,
          confirmTarget.farmer.id,
          confirmTarget.farmsForFarmer
        );
      } else if (confirmTarget.kind === 'farm') {
        await deleteFarm(workspace.id, confirmTarget.farm.id);
      }
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <p className="text-sm font-medium text-slate-600">Loading JalMeter...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <SignInScreen onSignIn={handleGoogleSignIn} loading={signingIn} error={authError} />
    );
  }

  if (!workspace) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <p className="text-base font-bold text-slate-900">Setting up your cloud logbook...</p>
          <p className="text-xs text-slate-500">Syncing farmers, farms, and live motor state</p>
        </div>
      </div>
    );
  }

  const mobileTabs: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'motor', label: 'Motor', icon: <Power className="w-5 h-5" /> },
    { id: 'farmers', label: 'Farmers', icon: <Users className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SyncStatusHeader
        workspaceName={workspace.name}
        syncStatus={syncStatus}
        connectedPhonesCount={devices.length}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-5 pb-24 lg:pb-10">
        {activeTab === 'motor' && (
          <MotorTab
            workspace={workspace}
            motorState={motorState}
            farmers={farmers}
            farms={farms}
            sessions={sessions}
            syncStatus={syncStatus}
            isOnline={isOnline}
            deviceId={deviceId}
            deviceName={deviceName}
            onStart={async (farmer, farm) => {
              await startMotorSession({
                workspace,
                farmer,
                farm,
                uid: user.uid,
                deviceId,
                deviceName,
                isOnline,
                localMotorState: motorState,
              });
            }}
            onPause={async () => {
              await pauseMotorSession(workspace.id);
            }}
            onResume={async () => {
              if (!motorState) return;
              await resumeMotorSession(workspace.id, motorState);
            }}
            onStop={async () => {
              if (!motorState) return;
              await stopMotorSession({
                workspace,
                motorState,
                uid: user.uid,
                deviceName,
              });
            }}
            onOpenAddSession={() => {
              setEditingSession(null);
              setSessionModalOpen(true);
            }}
            onEditSession={(session) => {
              setEditingSession(session);
              setSessionModalOpen(true);
            }}
            onDeleteSession={(session) => {
              setConfirmTarget({ kind: 'session', session });
            }}
            onGoToFarmers={() => setActiveTab('farmers')}
          />
        )}

        {activeTab === 'farmers' && (
          <FarmersTab
            farmers={farmers}
            farms={farms}
            sessions={sessions}
            onAddFarmer={async (name, mobile, initialFarmName) => {
              const created = await addFarmer(workspace, name, mobile);
              if (initialFarmName) {
                await addFarm(workspace, created.id, initialFarmName);
              }
            }}
            onUpdateFarmer={async (farmerId, name, mobile) => {
              await updateFarmer(workspace.id, farmerId, name, mobile);
            }}
            onDeleteFarmer={(farmer, farmsForFarmer) => {
              setConfirmTarget({ kind: 'farmer', farmer, farmsForFarmer });
            }}
            onAddFarm={async (farmerId, name) => {
              await addFarm(workspace, farmerId, name);
            }}
            onUpdateFarm={async (farmId, name) => {
              await updateFarm(workspace.id, farmId, name);
            }}
            onDeleteFarm={(farm) => {
              setConfirmTarget({ kind: 'farm', farm });
            }}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsTab
            farmers={farmers}
            farms={farms}
            sessions={sessions}
            onOpenAddSession={() => {
              setEditingSession(null);
              setSessionModalOpen(true);
            }}
            onEditSession={(session) => {
              setEditingSession(session);
              setSessionModalOpen(true);
            }}
            onDeleteSession={(session) => {
              setConfirmTarget({ kind: 'session', session });
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            user={user}
            workspace={workspace}
            memberships={memberships}
            members={members}
            devices={devices}
            currentDeviceId={deviceId}
            currentDeviceName={deviceName}
            onUpdateWorkspace={async (name, rate) => {
              await updateWorkspaceSettings(workspace.id, name, rate);
            }}
            onUpdateDeviceName={async (nextName) => {
              const cleaned = setLocalDeviceName(nextName);
              setDeviceNameState(cleaned);
              await registerOrUpdateDevice(workspace, user, deviceId, cleaned);
            }}
            onRemoveDevice={async (targetDeviceId) => {
              await removeDevice(workspace.id, targetDeviceId);
            }}
            onJoinWorkspace={async (code) => {
              const res = await joinWorkspaceByInviteCode(code, user);
              setActiveWorkspaceId(res.workspaceId);
            }}
            onSwitchWorkspace={async (wsId) => {
              await switchActiveWorkspace(user.uid, wsId);
              setActiveWorkspaceId(wsId);
            }}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (4 thumb-zone tabs) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Primary"
      >
        <div className="grid grid-cols-4 h-15">
          {mobileTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors cursor-pointer ${
                  active ? 'text-[#0F4C81] font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.icon}
                <span className="text-[11px] leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Add Forgotten / Edit Past Session Modal */}
      <SessionModal
        open={sessionModalOpen}
        editingSession={editingSession}
        farmers={farmers}
        farms={farms}
        currentHourlyRate={workspace.hourlyRate}
        onClose={() => {
          setSessionModalOpen(false);
          setEditingSession(null);
        }}
        onSave={async (data) => {
          if (editingSession) {
            await updateExistingSession({
              workspaceId: workspace.id,
              existingSession: editingSession,
              ...data,
            });
          } else {
            await addManualSession({
              workspace,
              ...data,
              uid: user.uid,
              deviceName,
            });
          }
        }}
      />

      {/* Safe Deletion Confirmation Modal */}
      <ConfirmModal
        open={confirmTarget !== null}
        title={
          confirmTarget?.kind === 'session'
            ? 'Delete Motor Session?'
            : confirmTarget?.kind === 'farmer'
            ? `Delete ${confirmTarget.farmer.name}?`
            : confirmTarget?.kind === 'farm'
            ? `Delete ${confirmTarget.farm.name}?`
            : 'Confirm'
        }
        message={
          confirmTarget?.kind === 'session'
            ? `This will remove the ${confirmTarget.session.farmerName} (${confirmTarget.session.farmName}) run and recalculate all report totals.`
            : confirmTarget?.kind === 'farmer'
            ? `This will remove ${confirmTarget.farmer.name} and their ${confirmTarget.farmsForFarmer.length} farm(s). Existing past billing sessions will remain in Reports.`
            : confirmTarget?.kind === 'farm'
            ? `Remove ${confirmTarget.farm.name}? Existing past billing sessions will remain in Reports.`
            : ''
        }
        loading={deleting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <JalMeterApp />
    </ErrorBoundary>
  );
}
