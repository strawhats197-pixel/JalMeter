import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Copy, Check, Download } from 'lucide-react';
import {
  formatClockTime,
  formatDisplayDate,
  formatDuration,
  formatRupees,
  toLocalDateString,
  type Farm,
  type Farmer,
  type MotorSession,
} from '../types';

type DateFilterMode = 'single' | 'range' | 'all';

interface ReportsTabProps {
  farmers: Farmer[];
  farms: Farm[];
  sessions: MotorSession[];
  onOpenAddSession: () => void;
  onEditSession: (session: MotorSession) => void;
  onDeleteSession: (session: MotorSession) => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  farmers,
  farms,
  sessions,
  onOpenAddSession,
  onEditSession,
  onDeleteSession,
}) => {
  const today = toLocalDateString(Date.now());
  const firstOfMonth = `${today.slice(0, 8)}01`;

  const [selectedFarmerId, setSelectedFarmerId] = useState<string>('all');
  const [selectedFarmId, setSelectedFarmId] = useState<string>('all');
  const [dateMode, setDateMode] = useState<DateFilterMode>('range');
  const [singleDate, setSingleDate] = useState<string>(today);
  const [fromDate, setFromDate] = useState<string>(firstOfMonth);
  const [toDate, setToDate] = useState<string>(today);
  const [copied, setCopied] = useState(false);

  const availableFarms = useMemo(() => {
    if (selectedFarmerId === 'all') return [];
    return farms.filter((fm) => fm.farmerId === selectedFarmerId);
  }, [farms, selectedFarmerId]);

  const handleFarmerChange = (nextFarmerId: string) => {
    setSelectedFarmerId(nextFarmerId);
    setSelectedFarmId('all');
  };

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (selectedFarmerId !== 'all' && s.farmerId !== selectedFarmerId) return false;
        if (selectedFarmId !== 'all' && s.farmId !== selectedFarmId) return false;
        if (dateMode === 'single' && singleDate && s.date !== singleDate) return false;
        if (dateMode === 'range') {
          if (fromDate && s.date < fromDate) return false;
          if (toDate && s.date > toDate) return false;
        }
        return true;
      })
      .sort((a, b) => b.startTimeMs - a.startTimeMs);
  }, [sessions, selectedFarmerId, selectedFarmId, dateMode, singleDate, fromDate, toDate]);

  const totals = useMemo(() => {
    return filteredSessions.reduce(
      (acc, s) => ({
        count: acc.count + 1,
        billableMinutes: acc.billableMinutes + s.billableMinutes,
        pausedMinutes: acc.pausedMinutes + s.pausedMinutes,
        chargeAmount: Math.round((acc.chargeAmount + s.chargeAmount) * 100) / 100,
      }),
      { count: 0, billableMinutes: 0, pausedMinutes: 0, chargeAmount: 0 }
    );
  }, [filteredSessions]);

  const handleCopySummary = async () => {
    const farmerLabel =
      selectedFarmerId === 'all'
        ? 'All Farmers'
        : farmers.find((f) => f.id === selectedFarmerId)?.name || 'Farmer';
    const farmLabel =
      selectedFarmId === 'all'
        ? 'All Farms'
        : availableFarms.find((fm) => fm.id === selectedFarmId)?.name || 'Farm';
    const dateLabel =
      dateMode === 'single'
        ? formatDisplayDate(singleDate)
        : dateMode === 'range'
        ? `${formatDisplayDate(fromDate)} to ${formatDisplayDate(toDate)}`
        : 'All Dates';

    const lines = [
      `JalMeter Pump Bill — ${farmerLabel} (${farmLabel})`,
      `Period: ${dateLabel}`,
      `Total Runs: ${totals.count}`,
      `Total Billable Time: ${formatDuration(totals.billableMinutes)}`,
      `Total Charge: ${formatRupees(totals.chargeAmount)}`,
      '',
      ...filteredSessions.map(
        (s) =>
          `• ${formatDisplayDate(s.date)} | ${s.farmerName} - ${s.farmName} | ${formatClockTime(
            s.startTimeMs
          )}–${formatClockTime(s.stopTimeMs)} | ${formatDuration(
            s.billableMinutes
          )} @ ${formatRupees(s.hourlyRateSnapshot)}/hr = ${formatRupees(s.chargeAmount)}`
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Farmer',
      'Farm',
      'Start Time',
      'Stop Time',
      'Paused Minutes',
      'Billable Minutes',
      'Rate Per Hour (INR)',
      'Charge (INR)',
      'Source',
      'Notes',
    ];
    const escapeCell = (val: string | number) => {
      const str = String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = filteredSessions.map((s) => [
      s.date,
      s.farmerName,
      s.farmName,
      formatClockTime(s.startTimeMs),
      formatClockTime(s.stopTimeMs),
      s.pausedMinutes,
      s.billableMinutes,
      s.hourlyRateSnapshot,
      s.chargeAmount,
      s.source,
      s.notes,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jalmeter-report-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports &amp; Billing</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Filter sessions by farmer, farm, single date, or custom date range
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={filteredSessions.length === 0}
            className="h-11 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied Bill' : 'Copy Bill'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredSessions.length === 0}
            className="h-11 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenAddSession}
            className="h-11 px-4 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Past Run</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Farmer</label>
            <select
              value={selectedFarmerId}
              onChange={(e) => handleFarmerChange(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              <option value="all">All Farmers</option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Farm / Plot</label>
            <select
              value={selectedFarmId}
              onChange={(e) => setSelectedFarmId(e.target.value)}
              disabled={selectedFarmerId === 'all'}
              className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
            >
              <option value="all">
                {selectedFarmerId === 'all' ? 'Select a farmer first' : 'All Farms'}
              </option>
              {availableFarms.map((fm) => (
                <option key={fm.id} value={fm.id}>
                  {fm.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date Mode</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl h-11">
              {(['range', 'single', 'all'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDateMode(mode)}
                  className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    dateMode === mode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode === 'range' ? 'Range' : mode === 'single' ? 'Date' : 'All'}
                </button>
              ))}
            </div>
          </div>

          {dateMode === 'single' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Selected Date
              </label>
              <input
                type="date"
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
              />
            </div>
          )}

          {dateMode === 'range' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F4C81]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Summary Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Charge</p>
          <p className="text-2xl font-bold font-mono-tabular text-[#0F4C81] mt-1">
            {formatRupees(totals.chargeAmount)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Billable Time</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
            {formatDuration(totals.billableMinutes)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Sessions</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">{totals.count}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Outage Excluded</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-700 mt-1">
            {formatDuration(totals.pausedMinutes)}
          </p>
        </div>
      </div>

      {/* Filtered Sessions List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        {filteredSessions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">No sessions match these filters</p>
            <p className="text-xs text-slate-500 mt-1">
              Try expanding the date range or selecting All Farmers.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSessions.map((session) => (
              <div
                key={session.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-sm font-bold text-slate-900">{session.farmerName}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-sm font-medium text-slate-700">{session.farmName}</span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono-tabular mt-1">
                    {formatDisplayDate(session.date)}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {formatClockTime(session.startTimeMs)} – {formatClockTime(session.stopTimeMs)}
                    {session.pausedMinutes > 0 && (
                      <span> · {session.pausedMinutes} min power cut</span>
                    )}
                    {session.source === 'manual' && <span> · Manual</span>}
                  </p>
                  {session.notes && (
                    <p className="text-xs text-slate-600 mt-1">{session.notes}</p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="sm:text-right">
                    <p className="text-base font-bold font-mono-tabular text-slate-900">
                      {formatRupees(session.chargeAmount)}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {formatDuration(session.billableMinutes)} @{' '}
                      {formatRupees(session.hourlyRateSnapshot)}/hr
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditSession(session)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      aria-label={`Edit session for ${session.farmerName}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={`Delete session for ${session.farmerName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
