import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Plus,
  Pencil,
  Trash2,
  UserPlus,
  Smartphone,
  ZapOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  calculateCharge,
  computeLiveActiveMs,
  computeLivePausedMs,
  formatClockTime,
  formatDuration,
  formatRupees,
  formatStopwatch,
  toLocalDateString,
  type Farm,
  type Farmer,
  type MotorSession,
  type MotorState,
  type SyncStatus,
  type Workspace,
} from '../types';

interface MotorTabProps {
  workspace: Workspace;
  motorState: MotorState | null;
  farmers: Farmer[];
  farms: Farm[];
  sessions: MotorSession[];
  syncStatus: SyncStatus;
  isOnline: boolean;
  deviceId: string;
  deviceName: string;
  onStart: (farmer: Farmer, farm: Farm) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onStop: () => Promise<void>;
  onOpenAddSession: () => void;
  onEditSession: (session: MotorSession) => void;
  onDeleteSession: (session: MotorSession) => void;
  onGoToFarmers: () => void;
}

export const MotorTab: React.FC<MotorTabProps> = ({
  workspace,
  motorState,
  farmers,
  farms,
  sessions,
  isOnline,
  deviceId,
  onStart,
  onPause,
  onResume,
  onStop,
  onOpenAddSession,
  onEditSession,
  onDeleteSession,
  onGoToFarmers,
}) => {
  const [selectedFarmerId, setSelectedFarmerId] = useState('');
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastSavedBanner, setLastSavedBanner] = useState<string | null>(null);

  const isActive = motorState && motorState.status !== 'idle';

  // Live 1-second ticker when motor is running or paused
  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActive]);

  // Default selected farmer & farm
  useEffect(() => {
    if (farmers.length === 0) {
      setSelectedFarmerId('');
      setSelectedFarmId('');
      return;
    }
    if (!selectedFarmerId || !farmers.some((f) => f.id === selectedFarmerId)) {
      setSelectedFarmerId(farmers[0].id);
    }
  }, [farmers, selectedFarmerId]);

  const farmsForSelectedFarmer = useMemo(
    () => farms.filter((fm) => fm.farmerId === selectedFarmerId),
    [farms, selectedFarmerId]
  );

  useEffect(() => {
    if (farmsForSelectedFarmer.length === 0) {
      setSelectedFarmId('');
      return;
    }
    if (!selectedFarmId || !farmsForSelectedFarmer.some((fm) => fm.id === selectedFarmId)) {
      setSelectedFarmId(farmsForSelectedFarmer[0].id);
    }
  }, [farmsForSelectedFarmer, selectedFarmId]);

  const activeMs = computeLiveActiveMs(motorState, nowMs);
  const pausedMs = computeLivePausedMs(motorState, nowMs);
  const liveBillableMinutes = Math.round(activeMs / 60000);
  const liveEstimatedCharge = calculateCharge(activeMs / 60000, workspace.hourlyRate);

  const todayStr = toLocalDateString(nowMs);
  const todaysSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.date === todayStr)
        .sort((a, b) => b.startTimeMs - a.startTimeMs),
    [sessions, todayStr]
  );

  const todayTotals = useMemo(() => {
    return todaysSessions.reduce(
      (acc, s) => ({
        minutes: acc.minutes + s.billableMinutes,
        charge: acc.charge + s.chargeAmount,
      }),
      { minutes: 0, charge: 0 }
    );
  }, [todaysSessions]);

  const handleStartClick = async () => {
    setActionError(null);
    setLastSavedBanner(null);
    const farmer = farmers.find((f) => f.id === selectedFarmerId);
    const farm = farmsForSelectedFarmer.find((fm) => fm.id === selectedFarmId);
    if (!farmer || !farm) {
      setActionError('Select both a farmer and a farm before starting the motor.');
      return;
    }
    setBusyAction('start');
    try {
      await onStart(farmer, farm);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not start motor session.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePauseClick = async () => {
    setActionError(null);
    setBusyAction('pause');
    try {
      await onPause();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not pause motor session.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResumeClick = async () => {
    setActionError(null);
    setBusyAction('resume');
    try {
      await onResume();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not resume motor session.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopClick = async () => {
    setActionError(null);
    setBusyAction('stop');
    try {
      const savedMins = liveBillableMinutes;
      const farmerLabel = motorState?.farmerName || 'Farmer';
      await onStop();
      setLastSavedBanner(
        `Saved ${formatDuration(savedMins)} for ${farmerLabel} (${formatRupees(
          calculateCharge(savedMins, workspace.hourlyRate)
        )})`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not stop motor session.');
    } finally {
      setBusyAction(null);
    }
  };

  const startedOnOtherPhone =
    isActive && motorState?.startedByDeviceId && motorState.startedByDeviceId !== deviceId;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left / Primary Column: Live Motor Control */}
      <section className="lg:col-span-7 space-y-4">
        {!isOnline && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-3 text-amber-900">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold">Offline mode active</p>
              <p>
                Changes on this phone are queued locally and will sync automatically when signal returns. Check other phones if nearby to avoid starting overlapping runs.
              </p>
            </div>
          </div>
        )}

        {lastSavedBanner && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 text-emerald-900">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{lastSavedBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setLastSavedBanner(null)}
              className="text-xs font-semibold text-emerald-800 hover:underline px-2 py-1 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {actionError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-800">
            {actionError}
          </div>
        )}

        {/* Single Active Motor Card */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs">
          {!isActive ? (
            /* IDLE STATE: Select Farmer & Farm -> Start */
            <div>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Motor Ready</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Rate: <span className="font-mono-tabular font-semibold text-slate-700">{formatRupees(workspace.hourlyRate)}/hr</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    No active session
                  </p>
                </div>
              </div>

              {farmers.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm font-semibold text-slate-800 mb-1">
                    Add your first farmer &amp; farm
                  </p>
                  <p className="text-xs text-slate-500 mb-5 max-w-sm mx-auto">
                    Register farmers with their farm plots once, then select them here with a single tap whenever the pump runs.
                  </p>
                  <button
                    type="button"
                    onClick={onGoToFarmers}
                    className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-xl bg-[#0F4C81] text-white font-semibold text-sm hover:bg-[#0c3d68] transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Farmer &amp; Farm
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-slate-700">
                        1. Select Farmer
                      </label>
                      <button
                        type="button"
                        onClick={onGoToFarmers}
                        className="text-xs font-semibold text-[#0F4C81] hover:underline cursor-pointer"
                      >
                        Manage Farmers
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-0.5">
                      {farmers.map((farmer) => {
                        const selected = farmer.id === selectedFarmerId;
                        const count = farms.filter((fm) => fm.farmerId === farmer.id).length;
                        return (
                          <button
                            key={farmer.id}
                            type="button"
                            onClick={() => setSelectedFarmerId(farmer.id)}
                            className={`min-h-[52px] text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#0F4C81] bg-sky-50 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <p className="text-sm font-semibold truncate">{farmer.name}</p>
                            <p className="text-xs text-slate-500 font-mono-tabular truncate">
                              {farmer.mobile} · {count} {count === 1 ? 'farm' : 'farms'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      2. Select Farm / Plot
                    </label>
                    {farmsForSelectedFarmer.length === 0 ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-xs text-amber-900">
                          This farmer has no farms added yet.
                        </span>
                        <button
                          type="button"
                          onClick={onGoToFarmers}
                          className="text-xs font-semibold text-[#0F4C81] hover:underline shrink-0 cursor-pointer"
                        >
                          Add Farm
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {farmsForSelectedFarmer.map((farm) => {
                          const selected = farm.id === selectedFarmId;
                          return (
                            <button
                              key={farm.id}
                              type="button"
                              onClick={() => setSelectedFarmId(farm.id)}
                              className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#0F4C81] bg-sky-50 text-slate-900 font-semibold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              <span className="text-sm block truncate">{farm.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleStartClick}
                    disabled={busyAction !== null || !selectedFarmerId || !selectedFarmId}
                    className="w-full h-16 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-lg flex items-center justify-center gap-3 shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="w-6 h-6 fill-current" />
                    <span>{busyAction === 'start' ? 'Starting Motor...' : 'START MOTOR'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* ACTIVE / PAUSED STATE: Single Active Lock Across All Phones */
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  {motorState?.status === 'running' ? (
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-emerald-700">
                      <Play className="w-4 h-4 fill-current" />
                      Motor Running
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-amber-700">
                      <ZapOff className="w-4 h-4" />
                      Paused · Power Cut
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {startedOnOtherPhone
                      ? `Started on ${motorState?.startedByDeviceName || 'another phone'}`
                      : `Started on ${motorState?.startedByDeviceName || 'this phone'}`}
                  </span>
                </div>
              </div>

              {/* Farmer & Farm details */}
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {motorState?.farmerName}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {motorState?.farmName}
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    Started {motorState?.startedAtMs ? formatClockTime(motorState.startedAtMs) : ''}
                  </p>
                </div>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  Rate {formatRupees(workspace.hourlyRate)}/hr
                </p>
              </div>

              {/* Live Digital Readout */}
              <div
                className={`mt-5 rounded-2xl border p-5 ${
                  motorState?.status === 'running'
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <div className="sm:col-span-2">
                    <p className="text-xs font-semibold text-slate-600">
                      Active Billable Time
                    </p>
                    <p className="text-4xl sm:text-5xl font-bold font-mono-tabular text-slate-900 tracking-tight mt-1">
                      {formatStopwatch(activeMs)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1.5 font-mono-tabular">
                      Billable: <span className="font-semibold text-slate-900">{formatDuration(liveBillableMinutes)}</span>
                      <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
                      Power cut paused: <span className="font-semibold text-slate-900">{formatStopwatch(pausedMs)}</span>
                    </p>
                  </div>

                  <div className="sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-200/70">
                    <p className="text-xs font-semibold text-slate-600">Est. Charge</p>
                    <p className="text-3xl font-bold font-mono-tabular text-[#0F4C81] mt-1">
                      {formatRupees(liveEstimatedCharge)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Large Touch Controls: Pause/Resume & Stop */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {motorState?.status === 'running' ? (
                  <button
                    type="button"
                    onClick={handlePauseClick}
                    disabled={busyAction !== null}
                    className="h-16 rounded-2xl bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white font-bold text-base flex items-center justify-center gap-2.5 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Pause className="w-5 h-5 fill-current" />
                    <span>{busyAction === 'pause' ? 'Pausing...' : 'PAUSE (POWER CUT)'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleResumeClick}
                    disabled={busyAction !== null}
                    className="h-16 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-base flex items-center justify-center gap-2.5 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>{busyAction === 'resume' ? 'Resuming...' : 'RESUME MOTOR'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStopClick}
                  disabled={busyAction !== null}
                  className="h-16 rounded-2xl bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold text-base flex items-center justify-center gap-2.5 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Square className="w-5 h-5 fill-current" />
                  <span>{busyAction === 'stop' ? 'Saving...' : 'STOP & SAVE'}</span>
                </button>
              </div>

              <p className="text-xs text-slate-500 mt-4 text-center">
                Locked across all connected phones until stopped. Paused minutes are excluded from billing.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Right / Secondary Column: Today's Logged Runs & Manual Entry */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Today’s Runs</h2>
            <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
              {todaysSessions.length} {todaysSessions.length === 1 ? 'session' : 'sessions'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {formatDuration(todayTotals.minutes)}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {formatRupees(todayTotals.charge)}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddSession}
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Past Run</span>
          </button>
        </div>

        {todaysSessions.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-slate-700">No sessions saved today yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Start the motor or tap “Add Past Run” to log a forgotten session.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 mt-1">
            {todaysSessions.map((session) => (
              <div key={session.id} className="py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {session.farmerName} · {session.farmName}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                    {formatClockTime(session.startTimeMs)} – {formatClockTime(session.stopTimeMs)}
                    {session.pausedMinutes > 0 && (
                      <span> · {session.pausedMinutes} min cut</span>
                    )}
                    {session.source === 'manual' && <span> · Manual</span>}
                  </p>
                  {session.notes && (
                    <p className="text-xs text-slate-500 mt-1 truncate">{session.notes}</p>
                  )}
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold font-mono-tabular text-slate-900">
                    {formatRupees(session.chargeAmount)}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-tabular">
                    {formatDuration(session.billableMinutes)} · {formatRupees(session.hourlyRateSnapshot)}/hr
                  </p>
                  <div className="flex items-center justify-end gap-1 mt-1">
                    <button
                      type="button"
                      onClick={() => onEditSession(session)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      aria-label={`Edit session for ${session.farmerName}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={`Delete session for ${session.farmerName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
