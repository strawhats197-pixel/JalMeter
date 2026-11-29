import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  calculateCharge,
  formatDuration,
  formatRupees,
  toLocalDateString,
  toLocalTimeInputValue,
  type Farm,
  type Farmer,
  type MotorSession,
} from '../types';

interface SessionModalProps {
  open: boolean;
  editingSession: MotorSession | null;
  farmers: Farmer[];
  farms: Farm[];
  currentHourlyRate: number;
  onClose: () => void;
  onSave: (data: {
    farmer: Farmer;
    farm: Farm;
    startTimeMs: number;
    stopTimeMs: number;
    pausedMinutes: number;
    notes: string;
  }) => Promise<void>;
}

export const SessionModal: React.FC<SessionModalProps> = ({
  open,
  editingSession,
  farmers,
  farms,
  currentHourlyRate,
  onClose,
  onSave,
}) => {
  const [farmerId, setFarmerId] = useState('');
  const [farmId, setFarmId] = useState('');
  const [dateStr, setDateStr] = useState(toLocalDateString(Date.now()));
  const [startTimeStr, setStartTimeStr] = useState('08:00');
  const [stopTimeStr, setStopTimeStr] = useState('09:00');
  const [pausedMinutesInput, setPausedMinutesInput] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingSession) {
      setFarmerId(editingSession.farmerId);
      setFarmId(editingSession.farmId);
      setDateStr(editingSession.date);
      setStartTimeStr(toLocalTimeInputValue(editingSession.startTimeMs));
      setStopTimeStr(toLocalTimeInputValue(editingSession.stopTimeMs));
      setPausedMinutesInput(String(editingSession.pausedMinutes));
      setNotes(editingSession.notes || '');
    } else {
      const firstFarmer = farmers[0];
      const fId = firstFarmer?.id || '';
      setFarmerId(fId);
      const firstFarm = farms.find((fm) => fm.farmerId === fId);
      setFarmId(firstFarm?.id || '');
      const now = new Date();
      const oneHrAgo = new Date(now.getTime() - 60 * 60000);
      setDateStr(toLocalDateString(oneHrAgo.getTime()));
      setStartTimeStr(toLocalTimeInputValue(oneHrAgo.getTime()));
      setStopTimeStr(toLocalTimeInputValue(now.getTime()));
      setPausedMinutesInput('0');
      setNotes('');
    }
  }, [open, editingSession, farmers, farms]);

  const farmerFarms = useMemo(
    () => farms.filter((f) => f.farmerId === farmerId),
    [farms, farmerId]
  );

  useEffect(() => {
    if (!farmerId) return;
    if (!farmerFarms.some((f) => f.id === farmId)) {
      setFarmId(farmerFarms[0]?.id || '');
    }
  }, [farmerId, farmerFarms, farmId]);

  const computedPreview = useMemo(() => {
    if (!dateStr || !startTimeStr || !stopTimeStr) {
      return { valid: false, billableMinutes: 0, charge: 0, reason: 'Select date and times.' };
    }
    const [y, m, d] = dateStr.split('-').map(Number);
    const [sh, sm] = startTimeStr.split(':').map(Number);
    const [eh, em] = stopTimeStr.split(':').map(Number);
    const startMs = new Date(y, m - 1, d, sh, sm, 0, 0).getTime();
    let stopMs = new Date(y, m - 1, d, eh, em, 0, 0).getTime();
    // Handle overnight pump run if stop clock is earlier than start clock?
    // Keep strict same-day unless user intends next-day, or allow overnight only explicitly?
    // Better: show clear error if stop <= start, OR handle overnight if stop < start?
    // Wait: for manual editing of same-day sessions, flagging stop < start prevents accidental AM/PM typos!
    if (stopMs < startMs) {
      return { valid: false, billableMinutes: 0, charge: 0, reason: 'Stop time must be after start time.' };
    }
    const totalMins = Math.round((stopMs - startMs) / 60000);
    const paused = Math.max(0, Math.round(Number(pausedMinutesInput) || 0));
    if (paused > totalMins) {
      return {
        valid: false,
        billableMinutes: 0,
        charge: 0,
        reason: 'Paused outage minutes cannot exceed total run time.',
      };
    }
    const billable = Math.max(0, totalMins - paused);
    const rate = editingSession ? editingSession.hourlyRateSnapshot : currentHourlyRate;
    const charge = calculateCharge(billable, rate);
    return { valid: true, startMs, stopMs, paused, billableMinutes: billable, charge, rate, reason: null };
  }, [dateStr, startTimeStr, stopTimeStr, pausedMinutesInput, editingSession, currentHourlyRate]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const selectedFarmer = farmers.find((f) => f.id === farmerId);
    const selectedFarm = farms.find((fm) => fm.id === farmId);
    if (!selectedFarmer) {
      setError('Select a farmer.');
      return;
    }
    if (!selectedFarm) {
      setError('Select one of this farmer’s farms.');
      return;
    }
    if (!computedPreview.valid || !computedPreview.startMs || !computedPreview.stopMs) {
      setError(computedPreview.reason || 'Check start and stop times.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        farmer: selectedFarmer,
        farm: selectedFarm,
        startTimeMs: computedPreview.startMs,
        stopTimeMs: computedPreview.stopMs,
        pausedMinutes: computedPreview.paused || 0,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save session.');
    } finally {
      setSaving(false);
    }
  };

  const activeRate = editingSession ? editingSession.hourlyRateSnapshot : currentHourlyRate;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col shadow-xl">
        <div className="px-5 pt-3 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <h2 className="text-lg font-bold text-slate-900">
              {editingSession ? 'Edit Motor Session' : 'Add Forgotten Session'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {farmers.length === 0 ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
              Add a farmer and farm in the Farmers tab before logging a session.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Farmer
                  </label>
                  <select
                    value={farmerId}
                    onChange={(e) => setFarmerId(e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    required
                  >
                    <option value="">Select farmer...</option>
                    {farmers.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Farm / Plot
                  </label>
                  <select
                    value={farmId}
                    onChange={(e) => setFarmId(e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    required
                    disabled={farmerFarms.length === 0}
                  >
                    {farmerFarms.length === 0 ? (
                      <option value="">No farms added yet</option>
                    ) : (
                      farmerFarms.map((fm) => (
                        <option key={fm.id} value={fm.id}>
                          {fm.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTimeStr}
                    onChange={(e) => setStartTimeStr(e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Stop Time
                  </label>
                  <input
                    type="time"
                    value={stopTimeStr}
                    onChange={(e) => setStopTimeStr(e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Power Cut (min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={pausedMinutesInput}
                    onChange={(e) => setPausedMinutesInput(e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Power cut 2:10–2:15 PM"
                  className="w-full h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                />
              </div>

              {/* Recalculated billing preview */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    Billable Duration · {formatRupees(activeRate)}/hr
                  </p>
                  <p className="text-base font-bold font-mono-tabular text-slate-900 mt-0.5">
                    {computedPreview.valid
                      ? formatDuration(computedPreview.billableMinutes)
                      : '—'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Calculated Charge</p>
                  <p className="text-xl font-bold font-mono-tabular text-[#0F4C81] mt-0.5">
                    {computedPreview.valid ? formatRupees(computedPreview.charge) : '—'}
                  </p>
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-12 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || farmers.length === 0 || farmerFarms.length === 0 || !computedPreview.valid}
              className="flex-1 h-12 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white font-semibold text-sm disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : editingSession ? 'Save Changes' : 'Save Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
