import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  Smartphone,
  Trash2,
  UserCheck,
  IndianRupee,
  Link2,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import {
  formatRupees,
  type ConnectedDevice,
  type Workspace,
  type WorkspaceMember,
  type WorkspaceMembership,
} from '../types';

interface SettingsTabProps {
  user: User;
  workspace: Workspace;
  memberships: WorkspaceMembership[];
  members: WorkspaceMember[];
  devices: ConnectedDevice[];
  currentDeviceId: string;
  currentDeviceName: string;
  onUpdateWorkspace: (name: string, hourlyRate: number) => Promise<void>;
  onUpdateDeviceName: (name: string) => Promise<void>;
  onRemoveDevice: (deviceId: string) => Promise<void>;
  onJoinWorkspace: (inviteCode: string) => Promise<void>;
  onSwitchWorkspace: (workspaceId: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  user,
  workspace,
  memberships,
  members,
  devices,
  currentDeviceId,
  currentDeviceName,
  onUpdateWorkspace,
  onUpdateDeviceName,
  onRemoveDevice,
  onJoinWorkspace,
  onSwitchWorkspace,
  onSignOut,
}) => {
  const isOwner = workspace.ownerUid === user.uid;

  const [wsName, setWsName] = useState(workspace.name);
  const [rateInput, setRateInput] = useState(String(workspace.hourlyRate));
  const [deviceLabel, setDeviceLabel] = useState(currentDeviceName);
  const [inviteInput, setInviteInput] = useState('');

  const [savingRate, setSavingRate] = useState(false);
  const [savingDevice, setSavingDevice] = useState(false);
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setWsName(workspace.name);
    setRateInput(String(workspace.hourlyRate));
  }, [workspace.name, workspace.hourlyRate]);

  useEffect(() => {
    setDeviceLabel(currentDeviceName);
  }, [currentDeviceName]);

  const handleSaveRateAndName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const parsedRate = Number(rateInput);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setErrorMsg('Enter a valid hourly rate greater than ₹0.');
      return;
    }
    setSavingRate(true);
    try {
      await onUpdateWorkspace(wsName, parsedRate);
      setStatusMsg(
        `Saved rate ${formatRupees(parsedRate)}/hr. Existing past sessions keep their original rate.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSavingRate(false);
    }
  };

  const handleSaveDeviceName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setSavingDevice(true);
    try {
      await onUpdateDeviceName(deviceLabel);
      setStatusMsg('Phone name updated across connected devices.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update device name.');
    } finally {
      setSavingDevice(false);
    }
  };

  const handleCopyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(workspace.inviteCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setJoining(true);
    try {
      await onJoinWorkspace(inviteInput);
      setInviteInput('');
      setStatusMsg('Connected to shared pump workspace.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join workspace.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Settings &amp; Connected Phones</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure hourly billing rate and link 2–3 additional operator phones
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Billing Rate & Station Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <IndianRupee className="w-5 h-5 text-[#0F4C81]" />
            <h2 className="text-base font-bold text-slate-900">Billing Rate &amp; Pump Station</h2>
          </div>

          <form onSubmit={handleSaveRateAndName} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pump Station Name
              </label>
              <input
                type="text"
                maxLength={80}
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                disabled={!isOwner}
                className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Hourly Rate (₹ / hour)
              </label>
              <input
                type="number"
                min={1}
                max={50000}
                step="0.5"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                disabled={!isOwner}
                className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold font-mono-tabular text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
              />
              <p className="text-xs text-slate-500 mt-1.5">
                Billed proportionally by exact minutes used: (Billable Min / 60) × Rate. Changing this rate never alters past saved sessions.
              </p>
            </div>

            {isOwner ? (
              <button
                type="submit"
                disabled={savingRate}
                className="w-full h-12 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white font-semibold text-sm disabled:opacity-50 cursor-pointer"
              >
                {savingRate ? 'Saving...' : 'Save Rate & Station Name'}
              </button>
            ) : (
              <p className="text-xs text-slate-500">
                Only the workspace owner can change the hourly rate.
              </p>
            )}
          </form>
        </section>

        {/* Multi-Phone Sync & Pairing */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Link2 className="w-5 h-5 text-[#0F4C81]" />
            <h2 className="text-base font-bold text-slate-900">Connect Additional Phones</h2>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Option 1: Sign in with the same Google account ({user.email}) on 2–3 other phones for automatic live sync.
            </p>
            <p className="text-xs text-slate-600">
              Option 2: Share this Workspace Code with another operator’s Google account (up to 4 total accounts):
            </p>
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-2xl font-bold font-mono-tabular tracking-widest text-slate-900">
                {workspace.inviteCode}
              </span>
              <button
                type="button"
                onClick={handleCopyInviteCode}
                className="h-10 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleJoinSubmit} className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Join Another Phone’s Workspace
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                placeholder="6-char code"
                className="flex-1 h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono-tabular uppercase tracking-wider text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
              />
              <button
                type="submit"
                disabled={joining || inviteInput.trim().length < 6}
                className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {joining ? 'Joining...' : 'Connect'}
              </button>
            </div>
          </form>

          {memberships.length > 1 && (
            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Switch Workspace
              </label>
              <div className="flex flex-wrap gap-2">
                {memberships.map((m) => (
                  <button
                    key={m.workspaceId}
                    type="button"
                    onClick={() => onSwitchWorkspace(m.workspaceId)}
                    className={`h-10 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      m.workspaceId === workspace.id
                        ? 'border-[#0F4C81] bg-sky-50 text-[#0F4C81]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {m.workspaceName} ({m.role})
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* This Phone Name & Connected Devices */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Smartphone className="w-5 h-5 text-[#0F4C81]" />
            <h2 className="text-base font-bold text-slate-900">
              Connected Phones ({devices.length})
            </h2>
          </div>

          <form onSubmit={handleSaveDeviceName} className="flex gap-2">
            <input
              type="text"
              maxLength={80}
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              placeholder="e.g., Field Phone 1"
              className="flex-1 h-11 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            />
            <button
              type="submit"
              disabled={savingDevice}
              className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 cursor-pointer"
            >
              {savingDevice ? 'Saving...' : 'Rename'}
            </button>
          </form>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {devices.map((dev) => {
              const isThisDevice = dev.id === currentDeviceId;
              return (
                <div key={dev.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {dev.deviceName}
                      {isThisDevice && (
                        <span className="text-xs font-normal text-[#0F4C81] ml-1.5">
                          · This phone
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{dev.operatorName}</p>
                  </div>
                  {!isThisDevice && (
                    <button
                      type="button"
                      onClick={() => onRemoveDevice(dev.id)}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={`Remove device ${dev.deviceName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Account & Authorized Operators */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <UserCheck className="w-5 h-5 text-[#0F4C81]" />
              <h2 className="text-base font-bold text-slate-900">Google Account &amp; Operators</h2>
            </div>

            <div className="text-sm">
              <p className="font-semibold text-slate-900">{user.displayName || 'Operator'}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {members.map((m) => (
                <div key={m.uid} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{m.displayName}</p>
                    <p className="text-slate-500 truncate">{m.email}</p>
                  </div>
                  <span className="text-slate-500 capitalize shrink-0">{m.role}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full h-12 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </section>
      </div>
    </div>
  );
};
