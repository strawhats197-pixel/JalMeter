import React from 'react';
import { CheckCircle2, RefreshCw, WifiOff, Droplets } from 'lucide-react';
import { type SyncStatus } from '../types';

export type AppTab = 'motor' | 'farmers' | 'reports' | 'settings';

interface SyncStatusHeaderProps {
  workspaceName: string;
  syncStatus: SyncStatus;
  connectedPhonesCount: number;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export const SyncStatusHeader: React.FC<SyncStatusHeaderProps> = ({
  workspaceName,
  syncStatus,
  connectedPhonesCount,
  activeTab,
  onSelectTab,
}) => {
  const renderSyncIndicator = () => {
    if (syncStatus === 'synced') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Synced</span>
        </span>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap shrink-0">
          <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
          <span>Syncing...</span>
        </span>
      );
    }
    if (syncStatus === 'offline-queued') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline - Changes queued</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>Offline</span>
      </span>
    );
  };

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'motor', label: 'Motor' },
    { id: 'farmers', label: 'Farmers' },
    { id: 'reports', label: 'Reports' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('motor')}
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Droplets className="w-5 h-5 text-[#0F4C81] shrink-0" />
          <span>JalMeter</span>
        </button>

        {/* Zone 2: Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  active
                    ? 'border-[#0F4C81] text-[#0F4C81] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Real-time sync state + workspace context */}
        <div className="flex items-center gap-2.5 text-right min-w-0 shrink-0">
          {renderSyncIndicator()}
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-xs text-slate-500 truncate max-w-[160px]">
            {workspaceName}
          </span>
          {connectedPhonesCount > 1 && (
            <>
              <span className="hidden md:inline text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
                {connectedPhonesCount} phones
              </span>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
